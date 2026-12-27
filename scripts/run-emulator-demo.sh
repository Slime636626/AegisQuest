#!/usr/bin/env bash
set -euo pipefail

# 1-Command AegisQuest Android Emulator Launcher — 100% Firebase Cloud (aegisquest-1a37c)
# ZERO local backend servers, ZERO Vite dev server, ZERO adb reverse!
#   1. Auto-rebuilds app-debug.apk if missing or older than Android sources
#   2. Boots Android Emulator "Main" with -dns-server 8.8.8.8,1.1.1.1
#   3. Installs app-debug.apk & grants Standard Guard permissions (non-fatal)
#   4. Launches MainActivity directly against Firebase Auth + Cloud Firestore

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SDK_DIR="${ANDROID_HOME:-/home/slime/Android/Sdk}"
ADB="$SDK_DIR/platform-tools/adb"
EMULATOR="$SDK_DIR/emulator/emulator"
AVD_NAME="${AVD_NAME:-Main}"
EMU_MEMORY="${EMU_MEMORY:-4096}"
EMU_GPU="${EMU_GPU:-host}"
APK_PATH="$REPO_ROOT/agents/android-dpc/app/build/outputs/apk/debug/app-debug.apk"
PKG="app.aegisquest.dpc"

EMU_PID=""

cleanup() {
    echo ""
    echo "[demo] Zastavujem emulátor..."
    if [[ -n "$EMU_PID" ]]; then
        "$ADB" emu kill >/dev/null 2>&1 || true
        kill "$EMU_PID" >/dev/null 2>&1 || true
    fi
    echo "[demo] Hotovo."
}
trap cleanup EXIT INT TERM

if [[ ! -r /dev/kvm || ! -w /dev/kvm ]]; then
    echo "[demo] VAROVANIE: /dev/kvm nie je prístupné (pridaj používateľa do skupiny kvm)."
fi

# Auto-rebuild APK if missing or any source/build file is newer
NEEDS_BUILD=0
if [[ ! -f "$APK_PATH" ]]; then
    NEEDS_BUILD=1
elif [[ -n "$(find "$REPO_ROOT/agents/android-dpc/app/src" "$REPO_ROOT/agents/android-dpc/app/build.gradle.kts" -type f -newer "$APK_PATH" 2>/dev/null | head -n 1)" ]]; then
    NEEDS_BUILD=1
fi
if [[ "$NEEDS_BUILD" -eq 1 ]]; then
    echo "[demo] Zostavujem aktuálny app-debug.apk (Gradle assembleDebug)..."
    (cd "$REPO_ROOT/agents/android-dpc" && ANDROID_HOME="$SDK_DIR" ./gradlew assembleDebug --no-daemon)
fi

if ! pgrep -f 'qemu-system|emulator -avd' >/dev/null 2>&1; then
    rm -f "$HOME/.android/avd/"*.avd/*.lock 2>/dev/null || true
fi

if ! "$ADB" get-state >/dev/null 2>&1; then
    echo "[demo] Spúšťam Android Emulátor '$AVD_NAME' (RAM=${EMU_MEMORY}MB, GPU=$EMU_GPU, DNS=8.8.8.8,1.1.1.1)..."
    env -u WAYLAND_DISPLAY \
        QT_QPA_PLATFORM="${QT_QPA_PLATFORM:-xcb}" \
        QT_ENABLE_HIGHDPI_SCALING=0 \
        QT_AUTO_SCREEN_SCALE_FACTOR=0 \
        QT_SCALE_FACTOR=1 \
        "$EMULATOR" \
        -avd "$AVD_NAME" \
        -no-snapshot-load \
        -no-snapshot-save \
        -dns-server 8.8.8.8,1.1.1.1 \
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

echo "[demo] Inštalujem AegisQuest APK..."
"$ADB" install -r -t "$APK_PATH" >/dev/null
"$ADB" shell appops set "$PKG" GET_USAGE_STATS allow >/dev/null 2>&1 || true
"$ADB" shell appops set "$PKG" SYSTEM_ALERT_WINDOW allow >/dev/null 2>&1 || true
"$ADB" shell dpm set-active-admin "$PKG/.dpc.AegisQuestDeviceAdminReceiver" >/dev/null 2>&1 || true
"$ADB" shell settings put secure enabled_accessibility_services "$PKG/.guard.AegisQuestAccessibilityService" >/dev/null 2>&1 || true
"$ADB" shell settings put secure accessibility_enabled 1 >/dev/null 2>&1 || true
"$ADB" shell am start -W -n "$PKG/.MainActivity" >/dev/null

echo ""
echo "=========================================================="
echo "  AegisQuest BEŽÍ NA 100% FIREBASE (aegisquest-1a37c)"
echo "  Žiadne lokálne servery! (Cloud Auth + Firestore Sync)"
echo "  Android App: $PKG (emulátor '$AVD_NAME')"
echo "  Stlač Ctrl+C pre čisté zastavenie."
echo "=========================================================="

wait
