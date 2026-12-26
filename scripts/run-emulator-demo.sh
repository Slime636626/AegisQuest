#!/usr/bin/env bash
set -euo pipefail

# 1-Command AegisQuest Live Demo Launcher:
#   1. Checks /dev/kvm & clears stale AVD lock files (only if no emulator is running)
#   2. Starts live Backend (http://0.0.0.0:4000) — clean empty state (zero mock families!)
#   3. Starts Parent Guard Web UI (http://localhost:5173)
#   4. Boots Android Emulator "Main" with a visible GUI window (-no-snapshot-load -memory 4096 -gpu host)
#   5. Installs fresh All-in-One app-debug.apk and launches MainActivity
# Press Ctrl+C to cleanly stop all started services.

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SDK_DIR="${ANDROID_HOME:-/home/slime/Android/Sdk}"
ADB="$SDK_DIR/platform-tools/adb"
EMULATOR="$SDK_DIR/emulator/emulator"
AVD_NAME="${AVD_NAME:-Main}"
EMU_MEMORY="${EMU_MEMORY:-4096}"
EMU_GPU="${EMU_GPU:-host}"
APK_PATH="$REPO_ROOT/agents/android-dpc/app/build/outputs/apk/debug/app-debug.apk"
PKG="app.aegisquest.dpc"

BACKEND_PID=""
PARENT_PID=""
EMU_PID=""

cleanup() {
    echo ""
    echo "[demo] Zastavujem všetky spustené služby..."
    if [[ -n "$EMU_PID" ]]; then
        "$ADB" emu kill >/dev/null 2>&1 || true
        kill "$EMU_PID" >/dev/null 2>&1 || true
    fi
    [[ -n "$PARENT_PID" ]] && kill "$PARENT_PID" >/dev/null 2>&1 || true
    [[ -n "$BACKEND_PID" ]] && kill "$BACKEND_PID" >/dev/null 2>&1 || true
    echo "[demo] Hotovo."
}
trap cleanup EXIT INT TERM

if [[ ! -r /dev/kvm || ! -w /dev/kvm ]]; then
    echo "[demo] VAROVANIE: /dev/kvm nie je prístupné (pridaj používateľa do skupiny kvm)."
fi

if [[ ! -f "$APK_PATH" ]]; then
    echo "[demo] APK nenájdené: $APK_PATH — spúšťam Gradle build..."
    (cd "$REPO_ROOT/agents/android-dpc" && ANDROID_HOME="$SDK_DIR" ./gradlew assembleDebug --no-daemon)
fi

# Clean stale *.lock files only if no emulator/qemu process is running
if ! pgrep -f 'qemu-system|emulator -avd' >/dev/null 2>&1; then
    rm -f "$HOME/.android/avd/"*.avd/*.lock 2>/dev/null || true
fi

# 1. Start Backend on 0.0.0.0:4000
echo "[demo] Spúšťam Backend (http://localhost:4000)..."
(cd "$REPO_ROOT" && AEGIS_IN_MEMORY=1 PORT=4000 HOST=0.0.0.0 npm start --workspace=@aegisquest/backend >/tmp/aegisquest-demo-backend.log 2>&1) &
BACKEND_PID=$!

for _ in $(seq 1 30); do
    if curl -sf http://127.0.0.1:4000/api/health >/dev/null 2>&1; then
        break
    fi
    sleep 1
done

# 2. Start Parent Guard Web UI on :5173
echo "[demo] Spúšťam Parent Guard Web (http://localhost:5173)..."
(cd "$REPO_ROOT" && npm run dev --workspace=@aegisquest/parent-app -- --port 5173 >/tmp/aegisquest-demo-parent.log 2>&1) &
PARENT_PID=$!

# 3. Boot Emulator Main with visible GUI (xcb avoids Wayland Qt glitches)
if ! "$ADB" get-state >/dev/null 2>&1; then
    echo "[demo] Spúšťam Android Emulátor '$AVD_NAME' (RAM=${EMU_MEMORY}MB, GPU=$EMU_GPU, -no-snapshot-load)..."
    env -u WAYLAND_DISPLAY \
        QT_QPA_PLATFORM="${QT_QPA_PLATFORM:-xcb}" \
        QT_ENABLE_HIGHDPI_SCALING=0 \
        QT_AUTO_SCREEN_SCALE_FACTOR=0 \
        QT_SCALE_FACTOR=1 \
        "$EMULATOR" \
        -avd "$AVD_NAME" \
        -no-snapshot-load \
        -no-snapshot-save \
        -memory "$EMU_MEMORY" \
        -gpu "$EMU_GPU" >/tmp/aegisquest-demo-emu.log 2>&1 &
    EMU_PID=$!

    for _ in $(seq 1 60); do
        if "$ADB" shell getprop sys.boot_completed 2>/dev/null | tr -d '\r' | grep -q '^1$'; then
            break
        fi
        sleep 3
    done
else
    echo "[demo] Používam už bežiaci Android Emulátor."
fi

# 4. Install, auto-enable Standard Guard permissions (non-fatal), & launch All-in-One APK
echo "[demo] Inštalujem AegisQuest All-in-One APK..."
"$ADB" install -r -t "$APK_PATH" >/dev/null
"$ADB" shell appops set "$PKG" GET_USAGE_STATS allow >/dev/null 2>&1 || true
"$ADB" shell appops set "$PKG" SYSTEM_ALERT_WINDOW allow >/dev/null 2>&1 || true
"$ADB" shell dpm set-active-admin "$PKG/.dpc.AegisQuestDeviceAdminReceiver" >/dev/null 2>&1 || true
"$ADB" shell settings put secure enabled_accessibility_services "$PKG/.guard.AegisQuestAccessibilityService" >/dev/null 2>&1 || true
"$ADB" shell settings put secure accessibility_enabled 1 >/dev/null 2>&1 || true
"$ADB" shell am start -W -n "$PKG/.MainActivity" >/dev/null

echo ""
echo "=========================================="
echo "  AegisQuest LIVE DEMO BEŽÍ!"
echo "  Parent Guard: http://localhost:5173"
echo "  Backend API:  http://localhost:4000"
echo "  Android App:  $PKG (beží v emulátore '$AVD_NAME')"
echo "  Stlač Ctrl+C pre čisté zastavenie."
echo "=========================================="

wait
