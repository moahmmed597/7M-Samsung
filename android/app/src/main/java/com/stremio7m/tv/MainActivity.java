package com.stremio7m.tv;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.util.Log;
import android.view.KeyEvent;
import android.view.View;
import android.view.WindowManager;
import android.webkit.ConsoleMessage;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

/**
 * Stremio 7M for Android TV / Google TV: one full-screen WebView that opens the same start page as
 * the Samsung app (index.html + loader.js, which loads the newest app.js/app.css from GitHub), served
 * by LocalService on http://127.0.0.1:8095/app/. Remote keys the page doesn't get by itself (Back,
 * media, channel and colour keys) are passed to it with the key codes the app expects.
 */
public class MainActivity extends Activity {
    private static final String TAG = "Stremio7M";
    static final String START_URL = "http://127.0.0.1:" + LocalService.PORT + "/app/index.html";

    private WebView web;
    private FrameLayout root;
    private View customView;
    private WebChromeClient.CustomViewCallback customCallback;

    /** Called from the page as window.Stremio7MAndroid. */
    public final class Bridge {
        @JavascriptInterface
        public void exit() {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    finish();
                }
            });
        }

        @JavascriptInterface
        public String version() {
            return BuildConfig.VERSION_NAME;
        }

        @JavascriptInterface
        public String model() {
            return Build.MANUFACTURER + " " + Build.MODEL;
        }

        @JavascriptInterface
        public String ip() {
            return LocalService.tvIp();
        }
    }

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        LocalService.start(this);

        root = new FrameLayout(this);
        root.setBackgroundColor(Color.parseColor("#0b0f19"));
        web = new WebView(this);
        web.setBackgroundColor(Color.parseColor("#0b0f19"));
        root.addView(web, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        setContentView(root);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        // The page is laid out for 1920×1080 (meta viewport): scale it to the screen.
        s.setUseWideViewPort(true);
        s.setLoadWithOverviewMode(true);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setTextZoom(100);
        s.setUserAgentString(s.getUserAgentString() + " Stremio7M-Android/" + BuildConfig.VERSION_NAME);
        web.addJavascriptInterface(new Bridge(), "Stremio7MAndroid");
        web.setWebViewClient(new WebViewClient());
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onConsoleMessage(ConsoleMessage m) {
                Log.i(TAG, "console: " + m.message() + " (" + m.sourceId() + ":" + m.lineNumber() + ")");
                return true;
            }

            @Override
            public void onShowCustomView(View view, CustomViewCallback callback) {
                if (customView != null) {
                    callback.onCustomViewHidden();
                    return;
                }
                customView = view;
                customCallback = callback;
                root.addView(view, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
            }

            @Override
            public void onHideCustomView() {
                if (customView == null) return;
                root.removeView(customView);
                customView = null;
                if (customCallback != null) customCallback.onCustomViewHidden();
                customCallback = null;
                web.requestFocus();
            }
        });
        web.setFocusable(true);
        web.setFocusableInTouchMode(true);
        web.requestFocus();
        if (savedInstanceState != null) web.restoreState(savedInstanceState);
        else web.loadUrl(START_URL);
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        if (web != null) web.saveState(out);
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (web != null) {
            web.onResume();
            web.resumeTimers();
            web.requestFocus();
        }
    }

    @Override
    protected void onPause() {
        if (web != null) web.onPause();
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        if (web != null) {
            root.removeView(web);
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }

    /** Android key → the key code the app's keydown handlers expect (0 = let the WebView handle it). */
    static int pageKey(int keyCode) {
        switch (keyCode) {
            case KeyEvent.KEYCODE_BACK:
            case KeyEvent.KEYCODE_ESCAPE:
                return 461; // nav.js KEY.BACK outside Tizen
            case KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE:
            case KeyEvent.KEYCODE_HEADSETHOOK:
                return 179;
            case KeyEvent.KEYCODE_MEDIA_PLAY:
                return 415;
            case KeyEvent.KEYCODE_MEDIA_PAUSE:
                return 19;
            case KeyEvent.KEYCODE_MEDIA_STOP:
                return 413;
            case KeyEvent.KEYCODE_MEDIA_FAST_FORWARD:
            case KeyEvent.KEYCODE_MEDIA_NEXT:
                return 417;
            case KeyEvent.KEYCODE_MEDIA_REWIND:
            case KeyEvent.KEYCODE_MEDIA_PREVIOUS:
                return 412;
            case KeyEvent.KEYCODE_PROG_RED:
                return 403;
            case KeyEvent.KEYCODE_PROG_GREEN:
                return 404;
            case KeyEvent.KEYCODE_PROG_YELLOW:
                return 405;
            case KeyEvent.KEYCODE_PROG_BLUE:
                return 406;
            case KeyEvent.KEYCODE_CHANNEL_UP:
            case KeyEvent.KEYCODE_PAGE_UP:
                return 33;
            case KeyEvent.KEYCODE_CHANNEL_DOWN:
            case KeyEvent.KEYCODE_PAGE_DOWN:
                return 34;
            default:
                return 0;
        }
    }

    @Override
    public boolean dispatchKeyEvent(KeyEvent e) {
        // A video the page put in full screen: Back leaves full screen.
        if (customView != null && e.getKeyCode() == KeyEvent.KEYCODE_BACK) {
            if (e.getAction() == KeyEvent.ACTION_UP && customCallback != null) customCallback.onCustomViewHidden();
            return true;
        }
        int code = pageKey(e.getKeyCode());
        if (code == 0 || web == null) return super.dispatchKeyEvent(e);
        // (While the on-screen keyboard is open it takes Back itself, before this.)
        String type = e.getAction() == KeyEvent.ACTION_DOWN ? "keydown" : e.getAction() == KeyEvent.ACTION_UP ? "keyup" : null;
        if (type != null) fireKey(code, type, e.getRepeatCount() > 0);
        return true;
    }

    // Same event shape as the phone remote (src/js/lib/phone.js): the app's handlers read keyCode.
    private void fireKey(int code, String type, boolean repeat) {
        String js = "(function(){var e=document.createEvent('Event');e.initEvent('" + type + "',true,true);e.keyCode=" + code
                + ";e.which=" + code + ";e.repeat=" + repeat + ";(document.activeElement||document.body).dispatchEvent(e);})()";
        if (!repeat) Log.d(TAG, "key " + type + " " + code);
        web.evaluateJavascript(js, null);
    }
}
