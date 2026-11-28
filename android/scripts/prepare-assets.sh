#!/usr/bin/env bash
# Copies the web app into the APK: dist/ (start page, loader, a fallback app.js/app.css, avatars...)
# under assets/www, and the phone pages (remote, key setup, backup) under assets/remote.
set -eu
root="$(cd "$(dirname "$0")/../.." && pwd)"
assets="$root/android/app/src/main/assets"
rm -rf "$assets"
mkdir -p "$assets/www" "$assets/remote"
cp -R "$root/dist/." "$assets/www/"
rm -f "$assets/www/remote-service.js"
cp "$root/src/remote/remote.html" "$root/src/remote/setup.html" "$root/src/remote/backup.html" "$assets/remote/"
echo "assets: $(du -sh "$assets" | cut -f1)"
