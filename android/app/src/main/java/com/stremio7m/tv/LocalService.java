package com.stremio7m.tv;

import android.content.Context;
import android.content.res.AssetManager;
import android.media.AudioManager;
import android.util.Base64;
import android.util.Log;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.NetworkInterface;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.URL;
import java.net.URLDecoder;
import java.nio.ByteBuffer;
import java.nio.charset.Charset;
import java.nio.charset.CharsetDecoder;
import java.nio.charset.CodingErrorAction;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Random;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.zip.GZIPInputStream;
import java.util.zip.Inflater;
import java.util.zip.InflaterInputStream;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

/**
 * The Android copy of the Samsung TV service (service/remote-service.js), on the same port 8095.
 * The web app talks to http://127.0.0.1:8095 exactly as on the TV: plugin and add-on requests
 * (/api/phttp, /api/pimg), the skip-time proxy (/api/fetch), subtitles (/api/subzip,
 * /api/subtimeline), backup, and the phone remote (pages + events). It also serves the app's
 * start page (/app/), so the page has a real http origin (YouTube trailers need one).
 * Keep the routes in step with service/remote-service.js when that file changes.
 */
public final class LocalService {
    private static final String TAG = "Stremio7M";
    static final int SERVICE_VERSION = 7;
    static final int PORT = 8095;
    private static final long HOLD_MS = 25000;
    private static final int KEEP = 50;
    private static final String BROWSER_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";
    private static final int BACKUP_MAX = 6 * 1024 * 1024;

    private static LocalService instance;

    private final Context ctx;
    private final AssetManager assets;
    private final String pin = String.valueOf(1000 + new Random().nextInt(9000));
    private final ExecutorService pool = Executors.newCachedThreadPool();
    private ServerSocket server;

    private final List<JSONObject> events = new ArrayList<>();
    private int nextId = 1;
    private String browseData = null;
    private String nowPlaying = null;
    private long nowPlayingAt = 0;
    private String backupBlob = null;
    private String restoreBlob = null;
    private final Map<String, JSONObject> subTimelineCache = Collections.synchronizedMap(new LinkedHashMap<String, JSONObject>(8, 0.75f, true) {
        @Override
        protected boolean removeEldestEntry(Map.Entry<String, JSONObject> e) {
            return size() > 4;
        }
    });

    private LocalService(Context c) {
        ctx = c.getApplicationContext();
        assets = ctx.getAssets();
    }

    static synchronized LocalService start(Context c) {
        if (instance == null) {
            instance = new LocalService(c);
            instance.listen();
        }
        return instance;
    }

    private void listen() {
        try {
            server = new ServerSocket();
            server.setReuseAddress(true);
            server.bind(new InetSocketAddress(PORT), 50);
        } catch (IOException e) {
            Log.e(TAG, "service: port " + PORT + " busy", e);
            return;
        }
        Thread t = new Thread(new Runnable() {
            @Override
            public void run() {
                while (!server.isClosed()) {
                    try {
                        final Socket s = server.accept();
                        pool.execute(new Runnable() {
                            @Override
                            public void run() {
                                serve(s);
                            }
                        });
                    } catch (IOException e) {
                        if (server.isClosed()) return;
                    }
                }
            }
        }, "7m-service");
        t.setDaemon(true);
        t.start();
    }

    // ---------------- tiny HTTP/1.1 server ----------------

    private static final class Req {
        String method;
        String path;
        Map<String, String> query = new HashMap<>();
        Map<String, String> headers = new HashMap<>();
        byte[] body = new byte[0];
        boolean local;

        String q(String k) {
            String v = query.get(k);
            return v == null ? "" : v;
        }

        String bodyText() {
            return new String(body, UTF8);
        }
    }

    private static final Charset UTF8 = Charset.forName("UTF-8");

    private static final class Res {
        final OutputStream out;
        boolean sent;

        Res(OutputStream o) {
            out = o;
        }

        void head(int status, Map<String, String> h, long length) throws IOException {
            sent = true;
            StringBuilder sb = new StringBuilder();
            sb.append("HTTP/1.1 ").append(status).append(' ').append(reason(status)).append("\r\n");
            for (Map.Entry<String, String> e : h.entrySet()) sb.append(e.getKey()).append(": ").append(e.getValue()).append("\r\n");
            if (length >= 0) sb.append("Content-Length: ").append(length).append("\r\n");
            sb.append("Connection: close\r\n\r\n");
            out.write(sb.toString().getBytes(UTF8));
        }
    }

    private static String reason(int s) {
        switch (s) {
            case 200: return "OK";
            case 204: return "No Content";
            case 206: return "Partial Content";
            case 400: return "Bad Request";
            case 401: return "Unauthorized";
            case 403: return "Forbidden";
            case 404: return "Not Found";
            case 500: return "Internal Server Error";
            case 502: return "Bad Gateway";
            default: return "Status";
        }
    }

    private void serve(Socket s) {
        try {
            s.setSoTimeout(60000);
            InputStream in = s.getInputStream();
            Req req = readRequest(in);
            if (req == null) return;
            InetAddress a = s.getInetAddress();
            req.local = a != null && a.isLoopbackAddress();
            Res res = new Res(s.getOutputStream());
            try {
                handle(req, res);
            } catch (Throwable e) {
                Log.w(TAG, "service " + req.path, e);
                if (!res.sent) sendJson(res, 500, err(String.valueOf(e.getMessage())));
            }
            res.out.flush();
        } catch (Throwable e) {
            /* client went away */
        } finally {
            try {
                s.close();
            } catch (IOException ignored) {
            }
        }
    }

    private static Req readRequest(InputStream in) throws IOException {
        ByteArrayOutputStream head = new ByteArrayOutputStream();
        int state = 0;
        while (true) {
            int b = in.read();
            if (b < 0) return null;
            head.write(b);
            if (head.size() > 65536) return null;
            if (b == '\r' && (state == 0 || state == 2)) state++;
            else if (b == '\n' && (state == 1 || state == 3)) state++;
            else state = 0;
            if (state == 4) break;
        }
        String[] lines = head.toString("ISO-8859-1").split("\r\n");
        String[] first = lines[0].split(" ");
        if (first.length < 2) return null;
        Req r = new Req();
        r.method = first[0].toUpperCase(Locale.ROOT);
        String target = first[1];
        int qi = target.indexOf('?');
        r.path = qi < 0 ? target : target.substring(0, qi);
        if (qi >= 0) {
            for (String part : target.substring(qi + 1).split("&")) {
                if (part.isEmpty()) continue;
                int eq = part.indexOf('=');
                String k = eq < 0 ? part : part.substring(0, eq);
                String v = eq < 0 ? "" : part.substring(eq + 1);
                try {
                    k = URLDecoder.decode(k, "UTF-8");
                    v = URLDecoder.decode(v, "UTF-8");
                } catch (IllegalArgumentException ignored) {
                }
                if (!r.query.containsKey(k)) r.query.put(k, v);
            }
        }
        for (int i = 1; i < lines.length; i++) {
            int c = lines[i].indexOf(':');
            if (c > 0) r.headers.put(lines[i].substring(0, c).trim().toLowerCase(Locale.ROOT), lines[i].substring(c + 1).trim());
        }
        String cl = r.headers.get("content-length");
        if (cl != null) {
            int n = Integer.parseInt(cl.trim());
            if (n > BACKUP_MAX + 65536) return null;
            byte[] body = new byte[n];
            int off = 0;
            while (off < n) {
                int k = in.read(body, off, n - off);
                if (k < 0) break;
                off += k;
            }
            r.body = body;
        } else if ("chunked".equalsIgnoreCase(r.headers.get("transfer-encoding"))) {
            r.body = readChunked(in);
        }
        return r;
    }

    private static byte[] readChunked(InputStream in) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        while (true) {
            StringBuilder line = new StringBuilder();
            int b;
            while ((b = in.read()) >= 0 && b != '\n') if (b != '\r') line.append((char) b);
            String sz = line.toString().split(";")[0].trim();
            if (sz.isEmpty()) continue;
            int n = Integer.parseInt(sz, 16);
            if (n == 0) {
                while ((b = in.read()) >= 0 && b != '\n') { /* trailer */ }
                return out.toByteArray();
            }
            byte[] buf = new byte[n];
            int off = 0;
            while (off < n) {
                int k = in.read(buf, off, n - off);
                if (k < 0) return out.toByteArray();
                off += k;
            }
            out.write(buf);
            if (out.size() > BACKUP_MAX + 65536) return out.toByteArray();
            in.read();
            in.read();
        }
    }

    private static Map<String, String> cors(String type) {
        Map<String, String> h = new LinkedHashMap<>();
        h.put("Content-Type", type);
        h.put("Access-Control-Allow-Origin", "*");
        h.put("Access-Control-Allow-Headers", "x-client-id, content-type");
        h.put("Cache-Control", "no-store");
        return h;
    }

    private static void send(Res res, int status, String body, String type) throws IOException {
        byte[] b = body.getBytes(UTF8);
        res.head(status, cors(type), b.length);
        res.out.write(b);
    }

    private static void sendJson(Res res, int status, Object body) throws IOException {
        send(res, status, String.valueOf(body), "application/json; charset=utf-8");
    }

    private static JSONObject err(String msg) {
        JSONObject o = new JSONObject();
        try {
            o.put("error", msg);
        } catch (Exception ignored) {
        }
        return o;
    }

    private static JSONObject ok(boolean v) {
        JSONObject o = new JSONObject();
        try {
            o.put("ok", v);
        } catch (Exception ignored) {
        }
        return o;
    }

    // ---------------- events (phone remote) ----------------

    // The phone page sends Samsung key codes; the app on Android expects the browser's codes.
    private static int androidKey(int code) {
        switch (code) {
            case 10009: return 461; // Return / Back
            case 10252: return 179; // Play / pause
            case 427: return 33; // Channel up
            case 428: return 34; // Channel down
            default: return code;
        }
    }

    private void push(JSONObject ev) {
        synchronized (events) {
            try {
                ev.put("id", nextId++);
            } catch (Exception ignored) {
            }
            events.add(ev);
            if (events.size() > KEEP) events.remove(0);
            events.notifyAll();
        }
    }

    private JSONArray since(int id) {
        JSONArray a = new JSONArray();
        for (JSONObject e : events) if (e.optInt("id") > id) a.put(e);
        return a;
    }

    private JSONObject eventsReply(int after) throws Exception {
        JSONObject o = new JSONObject();
        o.put("events", since(after));
        o.put("last", nextId - 1);
        return o;
    }

    // ---------------- routes ----------------

    private boolean pinOk(Req r) {
        return pin.equals(r.query.get("pin"));
    }

    private void handle(Req r, Res res) throws Exception {
        String p = r.path;
        if ("OPTIONS".equals(r.method)) {
            send(res, 204, "", "application/json; charset=utf-8");
            return;
        }
        if (p.equals("/app") || p.startsWith("/app/")) {
            serveAsset(r, res, p.equals("/app") || p.equals("/app/") ? "/app/index.html" : p);
            return;
        }

        boolean localOnly = p.equals("/api/fetch") || p.equals("/api/subtimeline") || p.equals("/api/phttp") || p.equals("/api/pimg")
                || p.equals("/api/subzip") || p.equals("/api/exit") || p.equals("/api/info") || p.equals("/api/events")
                || p.equals("/api/backup") || p.equals("/api/backup-info") || p.equals("/api/backup-prev") || p.equals("/api/restore-data")
                || ((p.equals("/api/state") || p.equals("/api/browse")) && "POST".equals(r.method));
        if (localOnly && !r.local) {
            sendJson(res, 403, err("local only"));
            return;
        }

        switch (p) {
            case "/api/fetch": skipFetch(r, res); return;
            case "/api/subtimeline": {
                JSONObject out;
                try {
                    out = subtitleTimeline(r.q("url"));
                } catch (Exception e) {
                    out = err(String.valueOf(e.getMessage()));
                }
                sendJson(res, 200, out);
                return;
            }
            case "/api/phttp":
                if ("POST".equals(r.method)) {
                    pluginRoute(r, res);
                    return;
                }
                break;
            case "/api/pimg": pimg(r, res); return;
            case "/api/subzip": subzip(r, res); return;
            case "/api/exit": sendJson(res, 200, ok(true)); return; // nothing to restart here
            case "/api/info": {
                JSONObject o = new JSONObject();
                o.put("ip", tvIp());
                o.put("port", PORT);
                o.put("pin", pin);
                o.put("last", nextId - 1);
                o.put("version", SERVICE_VERSION);
                o.put("platform", "android");
                sendJson(res, 200, o);
                return;
            }
            case "/api/events": {
                int after = parseInt(r.q("since"), 0);
                if (after > nextId) after = 0;
                JSONObject o;
                synchronized (events) {
                    long until = System.currentTimeMillis() + HOLD_MS;
                    while (since(after).length() == 0) {
                        long left = until - System.currentTimeMillis();
                        if (left <= 0) break;
                        events.wait(left);
                    }
                    o = eventsReply(after);
                }
                sendJson(res, 200, o);
                return;
            }
            case "/api/backup":
                if ("POST".equals(r.method)) {
                    String body = r.bodyText();
                    if (!isBackup(body)) {
                        sendJson(res, 400, ok(false));
                        return;
                    }
                    backupBlob = body;
                    boolean saved = saveBackupFile(body);
                    JSONObject o = ok(true);
                    o.put("onTv", saved);
                    sendJson(res, 200, o);
                } else {
                    String b = backupBlob != null ? backupBlob : readFile(backupFile());
                    if (b != null) send(res, 200, b, "application/json; charset=utf-8");
                    else sendJson(res, 404, err("no backup"));
                }
                return;
            case "/api/backup-info": {
                JSONObject o = new JSONObject();
                String cur = readFile(backupFile());
                String prev = readFile(new File(backupFile().getPath() + ".prev"));
                o.put("file", cur != null ? backupFile().getPath() : "");
                o.put("at", cur != null ? backupAt(cur) : backupBlob != null ? backupAt(backupBlob) : 0);
                o.put("prevAt", prev != null ? backupAt(prev) : 0);
                sendJson(res, 200, o);
                return;
            }
            case "/api/backup-prev": {
                String pv = readFile(new File(backupFile().getPath() + ".prev"));
                if (pv != null) send(res, 200, pv, "application/json; charset=utf-8");
                else sendJson(res, 404, err("none"));
                return;
            }
            case "/api/restore-data": {
                String rb = restoreBlob;
                restoreBlob = null;
                if (rb != null) send(res, 200, rb, "application/json; charset=utf-8");
                else sendJson(res, 404, err("nothing"));
                return;
            }
            case "/backup":
            case "/backup.html":
                send(res, 200, assetText("remote/backup.html", "Backup page missing"), "text/html; charset=utf-8");
                return;
            case "/api/backup-file": {
                if (!pinOk(r)) {
                    sendJson(res, 401, ok(false));
                    return;
                }
                String f = backupBlob != null ? backupBlob : readFile(backupFile());
                if (f == null) {
                    sendJson(res, 404, ok(false));
                    return;
                }
                byte[] b = f.getBytes(UTF8);
                Map<String, String> h = new LinkedHashMap<>();
                h.put("Content-Type", "application/json; charset=utf-8");
                h.put("Content-Disposition", "attachment; filename=\"stremio7m-backup.json\"");
                h.put("Cache-Control", "no-store");
                res.head(200, h, b.length);
                res.out.write(b);
                return;
            }
            case "/api/restore":
                if ("POST".equals(r.method)) {
                    if (!pinOk(r)) {
                        sendJson(res, 401, ok(false));
                        return;
                    }
                    String body = r.bodyText();
                    if (!isBackup(body)) {
                        sendJson(res, 400, ok(false));
                        return;
                    }
                    restoreBlob = body;
                    push(new JSONObject().put("type", "restore"));
                    sendJson(res, 200, ok(true));
                    return;
                }
                break;
            case "/":
            case "/index.html":
                send(res, 200, assetText("remote/remote.html", ""), "text/html; charset=utf-8");
                return;
            case "/setup":
            case "/setup.html":
                send(res, 200, assetText("remote/setup.html", "Setup page missing"), "text/html; charset=utf-8");
                return;
            case "/api/keys":
                if ("POST".equals(r.method)) {
                    keysRoute(r, res);
                    return;
                }
                break;
            case "/api/check":
                sendJson(res, pinOk(r) ? 200 : 401, ok(pinOk(r)));
                return;
            case "/api/key":
                if ("POST".equals(r.method)) {
                    if (!pinOk(r)) {
                        sendJson(res, 401, ok(false));
                        return;
                    }
                    int code = parseInt(r.q("code"), 0);
                    if (!(code > 0 && code < 70000)) {
                        sendJson(res, 400, ok(false));
                        return;
                    }
                    push(new JSONObject().put("type", "key").put("code", androidKey(code)));
                    sendJson(res, 200, ok(true));
                    return;
                }
                break;
            case "/api/search":
                if ("POST".equals(r.method)) {
                    if (!pinOk(r)) {
                        sendJson(res, 401, ok(false));
                        return;
                    }
                    push(new JSONObject().put("type", "search").put("text", cut(r.bodyText(), 200)));
                    sendJson(res, 200, ok(true));
                    return;
                }
                break;
            case "/api/browse":
                if ("POST".equals(r.method)) {
                    try {
                        new JSONObject(r.bodyText());
                        browseData = r.bodyText();
                    } catch (Exception ignored) {
                        /* keep the last good lists */
                    }
                    sendJson(res, 200, ok(true));
                } else {
                    if (!pinOk(r)) {
                        sendJson(res, 401, ok(false));
                        return;
                    }
                    send(res, 200, browseData != null ? browseData : "{\"continueWatching\":[],\"newEpisodes\":[],\"library\":[]}", "application/json; charset=utf-8");
                }
                return;
            case "/api/open":
                if ("POST".equals(r.method)) {
                    if (!pinOk(r)) {
                        sendJson(res, 401, ok(false));
                        return;
                    }
                    String type = r.q("type");
                    if (r.q("id").isEmpty() || !(type.equals("movie") || type.equals("series"))) {
                        sendJson(res, 400, ok(false));
                        return;
                    }
                    push(new JSONObject().put("type", "open").put("kind", type).put("item", cut(r.q("id"), 200)).put("video", cut(r.q("video"), 200)));
                    sendJson(res, 200, ok(true));
                    return;
                }
                break;
            case "/api/state":
                if ("POST".equals(r.method)) {
                    try {
                        nowPlaying = String.valueOf(new JSONObject(r.bodyText()));
                    } catch (Exception e) {
                        nowPlaying = null;
                    }
                    nowPlayingAt = System.currentTimeMillis();
                    sendJson(res, 200, ok(true));
                } else {
                    if (!pinOk(r)) {
                        sendJson(res, 401, ok(false));
                        return;
                    }
                    boolean fresh = nowPlaying != null && System.currentTimeMillis() - nowPlayingAt < 45000;
                    JSONObject o = new JSONObject();
                    o.put("playing", fresh ? new JSONObject(nowPlaying) : JSONObject.NULL);
                    o.put("at", nowPlayingAt);
                    sendJson(res, 200, o);
                }
                return;
            case "/api/seek":
                if ("POST".equals(r.method)) {
                    if (!pinOk(r)) {
                        sendJson(res, 401, ok(false));
                        return;
                    }
                    int to = parseInt(r.q("to"), -1);
                    if (to < 0) {
                        sendJson(res, 400, ok(false));
                        return;
                    }
                    push(new JSONObject().put("type", "seek").put("to", to));
                    sendJson(res, 200, ok(true));
                    return;
                }
                break;
            case "/api/volume":
                if ("POST".equals(r.method)) {
                    if (!pinOk(r)) {
                        sendJson(res, 401, ok(false));
                        return;
                    }
                    String dir = r.q("dir");
                    int adj = dir.equals("up") ? AudioManager.ADJUST_RAISE : dir.equals("down") ? AudioManager.ADJUST_LOWER : dir.equals("mute") ? AudioManager.ADJUST_TOGGLE_MUTE : 0;
                    if (adj == 0 && !dir.equals("mute")) {
                        sendJson(res, 400, ok(false));
                        return;
                    }
                    AudioManager am = (AudioManager) ctx.getSystemService(Context.AUDIO_SERVICE);
                    am.adjustStreamVolume(AudioManager.STREAM_MUSIC, adj, AudioManager.FLAG_SHOW_UI);
                    sendJson(res, 200, ok(true));
                    return;
                }
                break;
            case "/api/text":
                if ("POST".equals(r.method)) {
                    if (!pinOk(r)) {
                        sendJson(res, 401, ok(false));
                        return;
                    }
                    push(new JSONObject().put("type", "text").put("text", cut(r.bodyText(), 500)).put("submit", "1".equals(r.q("submit"))));
                    sendJson(res, 200, ok(true));
                    return;
                }
                break;
            default:
                break;
        }
        sendJson(res, 404, err("not found"));
    }

    private void keysRoute(Req r, Res res) throws Exception {
        if (!pinOk(r)) {
            sendJson(res, 401, ok(false));
            return;
        }
        String[] allowed = {"traktClientId", "traktClientSecret", "simklClientId", "tmdbKey", "mdblistKey", "rpdbKey", "omdbKey", "comicvineKey", "subdlKey", "animeSkipClientId", "realDebridKey", "torboxKey", "premiumizeKey"};
        JSONObject keys = new JSONObject();
        int n = 0;
        JSONObject data;
        try {
            data = new JSONObject(r.body.length == 0 ? "{}" : r.bodyText());
        } catch (Exception e) {
            sendJson(res, 400, ok(false));
            return;
        }
        for (String k : allowed) {
            String v = data.optString(k, "").trim();
            if (!v.isEmpty() && v.length() <= 200 && v.matches("^[\\w.\\-:]+$")) {
                keys.put(k, v);
                n++;
            }
        }
        for (String k : new String[]{"iptvHost", "mangaRepo"}) {
            String v = data.optString(k, "").trim();
            if (!v.isEmpty() && v.length() <= 500 && Pattern.compile("^https?://[^\\s\"'<>]+$", Pattern.CASE_INSENSITIVE).matcher(v).matches()) {
                keys.put(k, v);
                n++;
            }
        }
        for (String k : new String[]{"iptvUser", "iptvPass"}) {
            String v = data.optString(k, "").trim();
            if (!v.isEmpty() && v.length() <= 200 && !Pattern.compile("[\\s\"'<>]").matcher(v).find()) {
                keys.put(k, v);
                n++;
            }
        }
        if (n == 0) {
            sendJson(res, 400, ok(false));
            return;
        }
        push(new JSONObject().put("type", "keys").put("keys", keys));
        JSONObject o = ok(true);
        o.put("count", n);
        sendJson(res, 200, o);
    }

    // ---------------- app page (assets/www) ----------------

    private void serveAsset(Req r, Res res, String path) throws IOException {
        String rel = path.substring("/app/".length());
        if (rel.contains("..")) {
            sendJson(res, 400, err("bad path"));
            return;
        }
        byte[] data;
        try {
            data = readAll(assets.open("www/" + rel));
        } catch (IOException e) {
            sendJson(res, 404, err("not found"));
            return;
        }
        Map<String, String> h = new LinkedHashMap<>();
        h.put("Content-Type", mime(rel));
        h.put("Cache-Control", "no-cache");
        res.head(200, h, data.length);
        if (!"HEAD".equals(r.method)) res.out.write(data);
    }

    private static String mime(String name) {
        String n = name.toLowerCase(Locale.ROOT);
        if (n.endsWith(".html")) return "text/html; charset=utf-8";
        if (n.endsWith(".js")) return "application/javascript; charset=utf-8";
        if (n.endsWith(".css")) return "text/css; charset=utf-8";
        if (n.endsWith(".json")) return "application/json; charset=utf-8";
        if (n.endsWith(".png")) return "image/png";
        if (n.endsWith(".jpg") || n.endsWith(".jpeg")) return "image/jpeg";
        if (n.endsWith(".svg")) return "image/svg+xml";
        if (n.endsWith(".webp")) return "image/webp";
        if (n.endsWith(".woff2")) return "font/woff2";
        if (n.endsWith(".woff")) return "font/woff";
        if (n.endsWith(".ttf")) return "font/ttf";
        return "application/octet-stream";
    }

    private String assetText(String name, String fallback) {
        try {
            return new String(readAll(assets.open(name)), UTF8);
        } catch (IOException e) {
            return fallback;
        }
    }

    // ---------------- outgoing requests ----------------

    private static final class Fetched {
        int status;
        Map<String, String> headers = new LinkedHashMap<>();
        byte[] body;
        String url;
    }

    private static boolean httpUrl(URL u) {
        return u != null && ("http".equals(u.getProtocol()) || "https".equals(u.getProtocol())) && u.getHost() != null && !u.getHost().isEmpty();
    }

    private static URL parse(String s) {
        try {
            return new URL(s);
        } catch (Exception e) {
            return null;
        }
    }

    /** One request, redirects not followed. maxBytes < 0: no limit check. */
    private static Fetched request(URL u, String method, Map<String, String> headers, byte[] body, int timeoutMs, long maxBytes) throws IOException {
        HttpURLConnection c = (HttpURLConnection) u.openConnection();
        c.setInstanceFollowRedirects(false);
        c.setConnectTimeout(timeoutMs);
        c.setReadTimeout(timeoutMs);
        c.setUseCaches(false);
        try {
            c.setRequestMethod(method);
        } catch (Exception e) {
            c.setRequestMethod("POST");
            c.setRequestProperty("X-HTTP-Method-Override", method);
        }
        for (Map.Entry<String, String> e : headers.entrySet()) c.setRequestProperty(e.getKey(), e.getValue());
        if (body != null) {
            c.setDoOutput(true);
            c.setFixedLengthStreamingMode(body.length);
            OutputStream o = c.getOutputStream();
            o.write(body);
            o.close();
        }
        Fetched f = new Fetched();
        f.status = c.getResponseCode();
        f.url = u.toString();
        for (Map.Entry<String, List<String>> e : c.getHeaderFields().entrySet()) {
            if (e.getKey() == null) continue;
            StringBuilder sb = new StringBuilder();
            for (String v : e.getValue()) {
                if (sb.length() > 0) sb.append(", ");
                sb.append(v);
            }
            f.headers.put(e.getKey().toLowerCase(Locale.ROOT), sb.toString());
        }
        InputStream in = null;
        try {
            in = c.getInputStream();
        } catch (IOException e) {
            in = c.getErrorStream();
        }
        f.body = in == null ? new byte[0] : readAll(in, maxBytes);
        c.disconnect();
        return f;
    }

    private static URL resolve(URL base, String loc) {
        try {
            return new URL(base, loc);
        } catch (Exception e) {
            return null;
        }
    }

    private void skipFetch(Req r, Res res) throws Exception {
        URL target = parse(r.q("url"));
        String[] okHosts = {"api.introdb.app", "api.aniskip.com", "arm.haglund.dev", "api.anime-skip.com", "api.tiffara.com", "api.mdblist.com", "api.subdl.com", "api.torbox.app", "api.mangadex.org"};
        boolean hostOk = false;
        if (target != null && "https".equals(target.getProtocol())) for (String h : okHosts) if (h.equals(target.getHost())) hostOk = true;
        if (!hostOk) {
            sendJson(res, 400, err("host not allowed"));
            return;
        }
        boolean isPost = "POST".equals(r.method);
        boolean postOk = ("api.anime-skip.com".equals(target.getHost()) && "/graphql".equals(target.getPath()))
                || ("api.torbox.app".equals(target.getHost()) && "/v1/api/user/auth/device/token".equals(target.getPath()));
        if (isPost && !postOk) {
            sendJson(res, 400, err("post not allowed"));
            return;
        }
        Map<String, String> h = new LinkedHashMap<>();
        h.put("Accept", "application/json");
        h.put("User-Agent", "stremio-kai-tizen");
        String id = r.headers.get("x-client-id");
        if (id != null && id.trim().matches("^[\\w.\\-]{1,128}$")) h.put("X-Client-ID", id.trim());
        if (isPost) h.put("Content-Type", "application/json");
        try {
            Fetched f = request(target, isPost ? "POST" : "GET", h, isPost ? r.body : null, 8000, 15728640);
            send(res, f.status > 0 ? f.status : 502, new String(f.body, UTF8), "application/json; charset=utf-8");
        } catch (IOException e) {
            sendJson(res, 502, err("upstream failed"));
        }
    }

    private void pluginRoute(Req r, Res res) throws Exception {
        JSONObject o;
        try {
            o = new JSONObject(r.body.length == 0 ? "{}" : r.bodyText());
        } catch (Exception e) {
            sendJson(res, 400, err("bad json"));
            return;
        }
        URL u = parse(o.optString("url", ""));
        if (!httpUrl(u)) {
            sendJson(res, 400, err("bad url"));
            return;
        }
        try {
            sendJson(res, 200, pluginFetch(u, o, 0));
        } catch (Exception e) {
            sendJson(res, 502, err(String.valueOf(e.getMessage())));
        }
    }

    private JSONObject pluginFetch(URL target, JSONObject o, int hops) throws Exception {
        Map<String, String> headers = new LinkedHashMap<>();
        headers.put("User-Agent", BROWSER_UA);
        headers.put("Accept", "*/*");
        headers.put("Accept-Encoding", "gzip, deflate");
        JSONObject src = o.optJSONObject("headers");
        if (src != null) {
            Iterator<String> it = src.keys();
            while (it.hasNext()) {
                String k = it.next();
                String lk = k.toLowerCase(Locale.ROOT);
                if (lk.equals("host") || lk.equals("content-length") || lk.equals("connection") || lk.equals("accept-encoding") || lk.equals("transfer-encoding")) continue;
                // replace a default header whatever its case
                for (Iterator<String> d = headers.keySet().iterator(); d.hasNext(); ) if (d.next().equalsIgnoreCase(k)) d.remove();
                headers.put(k, src.optString(k));
            }
        }
        String method = o.optString("method", "GET").toUpperCase(Locale.ROOT);
        Object b = o.opt("body");
        byte[] body = b instanceof String ? ((String) b).getBytes(UTF8) : null;
        int timeout = Math.min(o.optInt("timeoutMs", 20000) > 0 ? o.optInt("timeoutMs", 20000) : 20000, 40000);
        Fetched f = request(target, method, headers, body, timeout, 15728640);
        String loc = f.headers.get("location");
        if (f.status >= 300 && f.status < 400 && loc != null && !"manual".equals(o.optString("redirect")) && hops < 6) {
            URL next = resolve(target, loc);
            if (next == null) throw new IOException("bad redirect");
            JSONObject o2 = o;
            if (f.status == 303 || ((f.status == 301 || f.status == 302) && method.equals("POST"))) {
                o2 = new JSONObject();
                if (o.has("headers")) o2.put("headers", o.get("headers"));
                o2.put("method", "GET");
                if (o.has("responseType")) o2.put("responseType", o.get("responseType"));
                if (o.has("timeoutMs")) o2.put("timeoutMs", o.get("timeoutMs"));
            }
            return pluginFetch(next, o2, hops + 1);
        }
        byte[] data = f.body;
        String enc = f.headers.containsKey("content-encoding") ? f.headers.get("content-encoding").toLowerCase(Locale.ROOT) : "";
        try {
            if (enc.equals("gzip")) data = readAll(new GZIPInputStream(new ByteArrayInputStream(data)));
            else if (enc.equals("deflate")) data = inflateAny(data);
        } catch (IOException ignored) {
            /* keep as is */
        }
        JSONObject out = new JSONObject();
        out.put("status", f.status);
        out.put("ok", f.status >= 200 && f.status < 300);
        JSONObject h = new JSONObject();
        for (Map.Entry<String, String> e : f.headers.entrySet()) h.put(e.getKey(), e.getValue());
        out.put("headers", h);
        out.put("body", "base64".equals(o.optString("responseType")) ? Base64.encodeToString(data, Base64.NO_WRAP) : new String(data, UTF8));
        out.put("url", target.toString());
        return out;
    }

    private static byte[] inflateAny(byte[] data) throws IOException {
        try {
            return readAll(new InflaterInputStream(new ByteArrayInputStream(data)));
        } catch (IOException e) {
            return readAll(new InflaterInputStream(new ByteArrayInputStream(data), new Inflater(true)));
        }
    }

    private void pimg(Req r, Res res) throws Exception {
        URL u = parse(r.q("u"));
        if (!httpUrl(u)) {
            sendJson(res, 400, err("bad url"));
            return;
        }
        Map<String, String> h = new LinkedHashMap<>();
        h.put("User-Agent", r.q("ua").isEmpty() ? BROWSER_UA : r.q("ua"));
        h.put("Accept", "image/*,*/*;q=0.8");
        if (!r.q("r").isEmpty()) h.put("Referer", r.q("r"));
        try {
            Fetched f = null;
            for (int hops = 0; hops <= 5; hops++) {
                f = request(u, "GET", h, null, 20000, 26214400);
                String loc = f.headers.get("location");
                if (f.status >= 300 && f.status < 400 && loc != null && hops < 5) {
                    u = resolve(u, loc);
                    if (u == null) break;
                    continue;
                }
                break;
            }
            Map<String, String> out = new LinkedHashMap<>();
            String type = f.headers.get("content-type");
            out.put("Content-Type", type != null ? type : "image/jpeg");
            out.put("Access-Control-Allow-Origin", "*");
            out.put("Cache-Control", "max-age=86400");
            res.head(f.status > 0 ? f.status : 502, out, f.body.length);
            res.out.write(f.body);
        } catch (IOException e) {
            sendJson(res, 502, err("upstream failed"));
        }
    }

    // ---------------- SubDL zip ----------------

    private void subzip(Req r, Res res) throws Exception {
        URL u = parse(r.q("url"));
        if (u == null || !"https".equals(u.getProtocol()) || !"dl.subdl.com".equals(u.getHost())) {
            sendJson(res, 400, err("host not allowed"));
            return;
        }
        byte[] buf;
        try {
            buf = fetchBinary(u);
        } catch (IOException e) {
            sendJson(res, 502, err("download failed"));
            return;
        }
        String text = subFromZip(buf, r.q("ep"));
        if (text == null) sendJson(res, 404, err("no subtitle in zip"));
        else send(res, 200, text, "text/plain; charset=utf-8");
    }

    private static byte[] fetchBinary(URL u) throws IOException {
        Map<String, String> h = new LinkedHashMap<>();
        h.put("User-Agent", "stremio-7m-tizen");
        for (int hops = 0; hops <= 5; hops++) {
            Fetched f = request(u, "GET", h, null, 15000, 5242880);
            String loc = f.headers.get("location");
            if (f.status >= 300 && f.status < 400 && loc != null && hops < 5) {
                u = resolve(u, loc);
                if (u == null) break;
                continue;
            }
            if (f.status != 200) throw new IOException("HTTP " + f.status);
            return f.body;
        }
        throw new IOException("too many redirects");
    }

    private static String subFromZip(byte[] buf, String ep) {
        try {
            List<String> names = new ArrayList<>();
            List<byte[]> datas = new ArrayList<>();
            ZipInputStream z = new ZipInputStream(new ByteArrayInputStream(buf));
            ZipEntry e;
            while ((e = z.getNextEntry()) != null) {
                if (e.isDirectory()) continue;
                if (!Pattern.compile("\\.(srt|vtt|ass|ssa)$", Pattern.CASE_INSENSITIVE).matcher(e.getName()).find()) continue;
                names.add(e.getName());
                datas.add(readAll(z, 26214400));
            }
            if (names.isEmpty()) return null;
            int pick = 0;
            Matcher m = Pattern.compile("^S(\\d+)E(\\d+)$", Pattern.CASE_INSENSITIVE).matcher(ep == null ? "" : ep);
            if (m.matches() && names.size() > 1) {
                int s = Integer.parseInt(m.group(1));
                int ep2 = Integer.parseInt(m.group(2));
                Pattern re = Pattern.compile("(s0*" + s + "[ ._-]*e0*" + ep2 + "(?!\\d))|(\\b" + s + "x0*" + ep2 + "(?!\\d))", Pattern.CASE_INSENSITIVE);
                for (int k = 0; k < names.size(); k++) if (re.matcher(names.get(k)).find()) {
                    pick = k;
                    break;
                }
            }
            return decodeSub(datas.get(pick));
        } catch (Exception ex) {
            return null;
        }
    }

    private static String decodeSub(byte[] b) {
        if (b.length >= 2 && (b[0] & 0xff) == 0xff && (b[1] & 0xff) == 0xfe) return new String(b, 2, b.length - 2, Charset.forName("UTF-16LE"));
        try {
            CharsetDecoder d = UTF8.newDecoder().onMalformedInput(CodingErrorAction.REPORT).onUnmappableCharacter(CodingErrorAction.REPORT);
            String s = d.decode(ByteBuffer.wrap(b)).toString();
            return s.startsWith("﻿") ? s.substring(1) : s;
        } catch (Exception e) {
            try {
                return new String(b, Charset.forName("windows-1256"));
            } catch (Exception e2) {
                return new String(b, Charset.forName("ISO-8859-1"));
            }
        }
    }

    // ---------------- subtitle timeline (Matroska cues) ----------------

    private static final long EBML = 0x1A45DFA3L, SEGMENT = 0x18538067L, SEEKHEAD = 0x114D9B74L, SEEK = 0x4DBB, SEEKID = 0x53AB, SEEKPOS = 0x53AC,
            INFO = 0x1549A966L, TIMESCALE = 0x2AD7B1, TRACKS = 0x1654AE6BL, TRACK = 0xAE, TNUM = 0xD7, TTYPE = 0x83, CODEC = 0x86,
            LANG = 0x22B59C, LANGBCP = 0x22B59D, TNAME = 0x536E, FORCED = 0x55AA, CUES = 0x1C53BB6BL, CUEPOINT = 0xBB,
            CUETIME = 0xB3, CUEPOS = 0xB7, CUETRACK = 0xF7, CUEDUR = 0xB2;

    private static final class El {
        long id;
        int start, end;
        boolean cut;
    }

    private static final class Range {
        byte[] data;
        long total;
    }

    private static Range rangeGet(URL u, long start, long end) throws IOException {
        Map<String, String> h = new LinkedHashMap<>();
        h.put("User-Agent", BROWSER_UA);
        h.put("Range", "bytes=" + start + "-" + end);
        h.put("Accept", "*/*");
        int want = (int) (end - start + 1);
        for (int hops = 0; hops <= 6; hops++) {
            HttpURLConnection c = (HttpURLConnection) u.openConnection();
            c.setInstanceFollowRedirects(false);
            c.setConnectTimeout(20000);
            c.setReadTimeout(20000);
            for (Map.Entry<String, String> e : h.entrySet()) c.setRequestProperty(e.getKey(), e.getValue());
            int st = c.getResponseCode();
            String loc = c.getHeaderField("Location");
            if (st >= 300 && st < 400 && loc != null && hops < 6) {
                c.disconnect();
                u = resolve(u, loc);
                if (u == null) throw new IOException("bad redirect");
                continue;
            }
            if (st != 206 && st != 200) {
                c.disconnect();
                throw new IOException("HTTP " + st);
            }
            Range r = new Range();
            String cr = c.getHeaderField("Content-Range");
            Matcher m = Pattern.compile("/(\\d+)\\s*$").matcher(cr == null ? "" : cr);
            if (m.find()) r.total = Long.parseLong(m.group(1));
            else if (st == 200) r.total = c.getContentLength();
            InputStream in = c.getInputStream();
            // A server that ignores Range sends the whole file: skip to the part we asked for.
            if (st == 200) {
                long skip = start;
                while (skip > 0) {
                    long k = in.skip(skip);
                    if (k <= 0) break;
                    skip -= k;
                }
            }
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[16384];
            while (out.size() < want) {
                int k = in.read(buf, 0, Math.min(buf.length, want - out.size()));
                if (k < 0) break;
                out.write(buf, 0, k);
            }
            c.disconnect();
            r.data = out.toByteArray();
            return r;
        }
        throw new IOException("too many redirects");
    }

    private static long[] ebmlId(byte[] b, int p) {
        if (p >= b.length) return null;
        int f = b[p] & 0xff;
        int len = (f & 0x80) != 0 ? 1 : (f & 0x40) != 0 ? 2 : (f & 0x20) != 0 ? 3 : (f & 0x10) != 0 ? 4 : 0;
        if (len == 0 || p + len > b.length) return null;
        long v = 0;
        for (int i = 0; i < len; i++) v = v * 256 + (b[p + i] & 0xff);
        return new long[]{v, len};
    }

    private static long[] ebmlSize(byte[] b, int p) {
        if (p >= b.length) return null;
        int f = b[p] & 0xff;
        int len = 1;
        int mask = 0x80;
        while (len <= 8 && (f & mask) == 0) {
            len++;
            mask >>= 1;
        }
        if (len > 8 || p + len > b.length) return null;
        long v = f & (mask - 1);
        boolean all = v == mask - 1;
        for (int i = 1; i < len; i++) {
            v = v * 256 + (b[p + i] & 0xff);
            if ((b[p + i] & 0xff) != 0xff) all = false;
        }
        return new long[]{all ? -1 : v, len};
    }

    private static List<El> children(byte[] b, int from, int to) {
        List<El> out = new ArrayList<>();
        int p = from;
        while (p < to) {
            long[] id = ebmlId(b, p);
            if (id == null) break;
            long[] sz = ebmlSize(b, p + (int) id[1]);
            if (sz == null) break;
            int ds = p + (int) id[1] + (int) sz[1];
            long de = sz[0] < 0 ? to : ds + sz[0];
            El e = new El();
            e.id = id[0];
            e.start = ds;
            e.end = (int) Math.min(de, Integer.MAX_VALUE);
            e.cut = de > b.length;
            out.add(e);
            if (de > b.length) break;
            p = (int) de;
        }
        return out;
    }

    private static long uint(byte[] b, El e) {
        long v = 0;
        for (int i = e.start; i < e.end && i < b.length; i++) v = v * 256 + (b[i] & 0xff);
        return v;
    }

    private static String str(byte[] b, El e) {
        int end = Math.min(e.end, b.length);
        return new String(b, e.start, Math.max(0, end - e.start), UTF8).replaceAll("\u0000+$", "");
    }

    private static El firstOf(List<El> list, long id) {
        for (El e : list) if (e.id == id) return e;
        return null;
    }

    private static List<JSONObject> parseTracks(byte[] b, El el) throws Exception {
        List<JSONObject> out = new ArrayList<>();
        for (El te : children(b, el.start, Math.min(el.end, b.length))) {
            if (te.id != TRACK) continue;
            List<El> k = children(b, te.start, Math.min(te.end, b.length));
            El type = firstOf(k, TTYPE);
            if (type == null || uint(b, type) != 17) continue;
            JSONObject t = new JSONObject();
            El n = firstOf(k, TNUM), c = firstOf(k, CODEC), lb = firstOf(k, LANGBCP), l = firstOf(k, LANG), nm = firstOf(k, TNAME), fo = firstOf(k, FORCED);
            t.put("number", n != null ? uint(b, n) : 0);
            t.put("codec", c != null ? str(b, c) : "");
            t.put("lang", lb != null ? str(b, lb) : l != null ? str(b, l) : "eng");
            t.put("name", nm != null ? str(b, nm) : "");
            t.put("forced", fo != null && uint(b, fo) == 1);
            out.add(t);
        }
        return out;
    }

    private static final class At {
        byte[] buf;
        El el;
    }

    private static At readAt(URL u, long pos) throws IOException {
        byte[] h = rangeGet(u, pos, pos + 31).data;
        if (h.length < 4) throw new IOException("short");
        long[] id = ebmlId(h, 0);
        long[] sz = id == null ? null : ebmlSize(h, (int) id[1]);
        if (sz == null || sz[0] < 0 || sz[0] > 12582912) throw new IOException("bad element");
        int hl = (int) (id[1] + sz[1]);
        At a = new At();
        a.buf = rangeGet(u, pos, pos + hl + sz[0] - 1).data;
        a.el = new El();
        a.el.id = id[0];
        a.el.start = hl;
        a.el.end = (int) (hl + sz[0]);
        return a;
    }

    private JSONObject subtitleTimeline(String mediaUrl) throws Exception {
        JSONObject cached = subTimelineCache.get(mediaUrl);
        if (cached != null) return cached;
        URL u = parse(mediaUrl);
        if (!httpUrl(u)) throw new IOException("bad url");
        byte[] b = rangeGet(u, 0, 262143).data;
        List<El> top = children(b, 0, b.length);
        if (top.isEmpty() || top.get(0).id != EBML) throw new IOException("not a Matroska file");
        El seg = firstOf(top, SEGMENT);
        if (seg == null) throw new IOException("no segment");
        int segStart = seg.start;
        List<El> kids = children(b, segStart, b.length);
        long scale = 1000000;
        El info = firstOf(kids, INFO);
        if (info != null && !info.cut) {
            El ts = firstOf(children(b, info.start, info.end), TIMESCALE);
            if (ts != null && uint(b, ts) > 0) scale = uint(b, ts);
        }
        Map<Long, Long> seeks = new HashMap<>();
        El sh = firstOf(kids, SEEKHEAD);
        if (sh != null) {
            for (El s : children(b, sh.start, Math.min(sh.end, b.length))) {
                if (s.id != SEEK) continue;
                List<El> k = children(b, s.start, s.end);
                El idEl = firstOf(k, SEEKID), posEl = firstOf(k, SEEKPOS);
                if (idEl != null && posEl != null) seeks.put(uint(b, idEl), segStart + uint(b, posEl));
            }
        }
        List<JSONObject> tracks;
        El tr = firstOf(kids, TRACKS);
        if (tr != null && !tr.cut) tracks = parseTracks(b, tr);
        else if (seeks.containsKey(TRACKS)) {
            List<JSONObject> t0;
            try {
                At a = readAt(u, seeks.get(TRACKS));
                t0 = parseTracks(a.buf, a.el);
            } catch (Exception e) {
                t0 = new ArrayList<>();
            }
            tracks = t0;
        } else tracks = new ArrayList<>();
        List<JSONObject> text = new ArrayList<>();
        for (JSONObject t : tracks) if (!Pattern.compile("PGS|VOBSUB|DVB", Pattern.CASE_INSENSITIVE).matcher(t.optString("codec")).find()) text.add(t);
        if (text.isEmpty()) throw new IOException("no text subtitles in the file");
        Long cuesPos = seeks.get(CUES);
        if (cuesPos == null) throw new IOException("no index");
        At a = readAt(u, cuesPos);
        if (a.el.id != CUES) throw new IOException("index not found");
        Map<Long, List<long[]>> byTrack = new HashMap<>();
        for (JSONObject t : text) byTrack.put(t.optLong("number"), new ArrayList<long[]>());
        double ms = scale / 1000000.0;
        byte[] buf = a.buf;
        for (El cp : children(buf, a.el.start, a.el.end)) {
            if (cp.id != CUEPOINT) continue;
            List<El> k = children(buf, cp.start, cp.end);
            El timeEl = firstOf(k, CUETIME);
            if (timeEl == null) continue;
            double tm = uint(buf, timeEl) * ms;
            for (El p : k) {
                if (p.id != CUEPOS) continue;
                List<El> pk = children(buf, p.start, p.end);
                El trEl = firstOf(pk, CUETRACK);
                List<long[]> list = trEl == null ? null : byTrack.get(uint(buf, trEl));
                if (list == null) continue;
                El durEl = firstOf(pk, CUEDUR);
                list.add(new long[]{Math.round(tm), durEl != null ? Math.round(uint(buf, durEl) * ms) : 0});
            }
        }
        JSONArray outTracks = new JSONArray();
        for (JSONObject t : text) {
            List<long[]> list = byTrack.get(t.optLong("number"));
            if (list.size() < 20) continue;
            Collections.sort(list, (x, y) -> Long.compare(x[0], y[0]));
            JSONArray cues = new JSONArray();
            for (long[] c : list) cues.put(new JSONArray().put(c[0]).put(c[1]));
            t.put("cues", cues);
            outTracks.put(t);
        }
        if (outTracks.length() == 0) throw new IOException("the index has no subtitle lines");
        JSONObject out = new JSONObject();
        out.put("tracks", outTracks);
        subTimelineCache.put(mediaUrl, out);
        return out;
    }

    // ---------------- backup file ----------------

    private File backupFile() {
        return new File(ctx.getFilesDir(), "stremio7m-backup.json");
    }

    private boolean saveBackupFile(String text) {
        File f = backupFile();
        try {
            String cur = readFile(f);
            if (cur != null) writeFile(new File(f.getPath() + ".prev"), cur);
            writeFile(f, text);
            return true;
        } catch (IOException e) {
            return false;
        }
    }

    private static boolean isBackup(String text) {
        try {
            JSONObject o = new JSONObject(text);
            return "stremio7m".equals(o.optString("app")) && o.optJSONObject("data") != null;
        } catch (Exception e) {
            return false;
        }
    }

    private static long backupAt(String text) {
        try {
            return new JSONObject(text).optLong("at", 0);
        } catch (Exception e) {
            return 0;
        }
    }

    private static String readFile(File f) {
        try {
            return new String(readAll(new FileInputStream(f)), UTF8);
        } catch (IOException e) {
            return null;
        }
    }

    private static void writeFile(File f, String text) throws IOException {
        FileOutputStream o = new FileOutputStream(f);
        try {
            o.write(text.getBytes(UTF8));
        } finally {
            o.close();
        }
    }

    // ---------------- helpers ----------------

    /** The address phones reach the TV on: a home-network (private) IPv4 first. */
    static String tvIp() {
        String other = "";
        try {
            for (NetworkInterface ni : Collections.list(NetworkInterface.getNetworkInterfaces())) {
                if (!ni.isUp() || ni.isLoopback()) continue;
                for (InetAddress a : Collections.list(ni.getInetAddresses())) {
                    if (!(a instanceof Inet4Address) || a.isLoopbackAddress()) continue;
                    String s = a.getHostAddress();
                    if (s.matches("^(192\\.168\\.|10\\.|172\\.(1[6-9]|2\\d|3[01])\\.).*")) return s;
                    if (other.isEmpty()) other = s;
                }
            }
        } catch (Exception ignored) {
        }
        return other;
    }

    private static int parseInt(String s, int def) {
        try {
            return Integer.parseInt(s.trim());
        } catch (Exception e) {
            return def;
        }
    }

    private static String cut(String s, int n) {
        return s.length() > n ? s.substring(0, n) : s;
    }

    private static byte[] readAll(InputStream in) throws IOException {
        return readAll(in, -1);
    }

    private static byte[] readAll(InputStream in, long max) throws IOException {
        try {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[16384];
            int k;
            while ((k = in.read(buf)) > 0) {
                out.write(buf, 0, k);
                if (max >= 0 && out.size() > max) throw new IOException("too big");
            }
            return out.toByteArray();
        } finally {
            if (!(in instanceof ZipInputStream)) in.close();
        }
    }
}
