#!/usr/bin/env bash
# Emulator check for the Android TV app (run by .github/workflows/android.yml):
# install, open, ask the local service a few things, press remote keys, keep screenshots and logs.
set -u
apk="$1"
out="$2"
mkdir -p "$out"
fail=0
shot() { adb exec-out screencap -p > "$out/$1.png"; echo "screenshot $1"; }
check() { if [ "$1" = ok ]; then echo "PASS $2"; else echo "FAIL $2"; fail=1; fi; }

adb install -r "$apk" || { echo "FAIL install"; exit 1; }
adb logcat -c
adb shell am start -W -n com.stremio7m.tv/.MainActivity
adb forward tcp:8095 tcp:8095
sleep 8

info="$(curl -s -m 10 http://127.0.0.1:8095/api/info)"
echo "info: $info"
echo "$info" | grep -q '"version":7' && check ok "service /api/info" || check no "service /api/info"

page="$(curl -s -m 10 -o /dev/null -w '%{http_code}' http://127.0.0.1:8095/app/index.html)"
[ "$page" = 200 ] && check ok "start page served" || check no "start page served ($page)"

ph="$(curl -s -m 30 -X POST -H 'Content-Type: application/json' --data '{"url":"https://api.github.com/zen"}' http://127.0.0.1:8095/api/phttp)"
echo "phttp: $(echo "$ph" | cut -c1-200)"
echo "$ph" | grep -q '"status":200' && check ok "plugin request /api/phttp" || check no "plugin request /api/phttp"

remote="$(curl -s -m 10 -o /dev/null -w '%{http_code}' http://127.0.0.1:8095/)"
[ "$remote" = 200 ] && check ok "phone remote page" || check no "phone remote page ($remote)"

# The app loads app.js from GitHub/jsDelivr and starts; give it time on the slow emulator.
for i in $(seq 1 18); do
  sleep 10
  if adb logcat -d -s Stremio7M | grep -qiE 'console: .*(boot|router|home|profile|start)'; then break; fi
done
shot 1-start
sleep 20
shot 2-loaded
adb shell input keyevent KEYCODE_DPAD_DOWN
sleep 2
adb shell input keyevent KEYCODE_DPAD_RIGHT
sleep 2
shot 3-after-arrows
adb shell input keyevent KEYCODE_DPAD_CENTER
sleep 6
shot 4-after-ok
adb shell input keyevent KEYCODE_BACK
sleep 4
shot 5-after-back
adb shell dumpsys activity activities | grep -E 'mResumedActivity|topResumedActivity' | head -3 | tee "$out/activity.txt"
grep -q stremio7m "$out/activity.txt" && check ok "app still open after Back (page handled it)" || check no "app still open after Back"

adb logcat -d > "$out/logcat.txt"
grep -E 'Stremio7M|chromium' "$out/logcat.txt" | tail -200 > "$out/app-log.txt"
grep -qE 'FATAL EXCEPTION.*|AndroidRuntime: Process: com.stremio7m' "$out/logcat.txt" && check no "no crash" || check ok "no crash"
echo "---- app log (last 60) ----"
tail -60 "$out/app-log.txt"
exit $fail
