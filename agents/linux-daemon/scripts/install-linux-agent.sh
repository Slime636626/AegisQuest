#!/usr/bin/env bash
set -euo pipefail

# AegisQuest All-in-One Linux Installer + Higher Enforcement Wizard
# Installs BOTH `aegisquest-daemon.service` AND the visual Child Launcher (`aegisquest-launcher.desktop`).
# Must be run explicitly by an administrator; never invoked automatically during build/tests.

MODE=""
CHILD_UID=""
IPC_PORT=47891
DNS_PORT=5353

while [[ $# -gt 0 ]]; do
  case "$1" in
    --mode)
      MODE="${2:-}"
      shift 2
      ;;
    --child-uid)
      CHILD_UID="${2:-}"
      shift 2
      ;;
    --ipc-port)
      IPC_PORT="${2:-47891}"
      shift 2
      ;;
    -h|--help)
      echo "Usage: sudo $0 [--mode standard|fortress] [--child-uid <uid>] [--ipc-port <port>]"
      exit 0
      ;;
    *)
      echo "Error: Unknown argument: $1" >&2
      exit 1
      ;;
  esac
done

if [[ "${EUID:-$(id -u)}" -ne 0 ]]; then
  echo "Error: install-linux-agent.sh must be run as root." >&2
  exit 1
fi

# Interactive Enforcement Level Wizard fallback when --mode is not supplied
if [[ -z "$MODE" ]]; then
  if [[ -t 0 ]]; then
    echo "============================================================"
    echo "  AegisQuest All-in-One Linux Installer & Enforcement Wizard"
    echo "============================================================"
    echo "  [1] Standard Guard  — Visual Child Launcher + daemon IPC/ledger"
    echo "  [2] Fortress Mode   — Standard + strict per-UID nftables (DNS/DoH/QUIC)"
    read -r -p "Select enforcement mode [1/2] (default 1): " CHOICE
    case "${CHOICE:-1}" in
      2) MODE="fortress" ;;
      *) MODE="standard" ;;
    esac
  else
    MODE="standard"
  fi
fi

if [[ "$MODE" != "standard" && "$MODE" != "fortress" ]]; then
  echo "Error: --mode must be 'standard' or 'fortress', got: $MODE" >&2
  exit 1
fi

if [[ -z "$CHILD_UID" && -t 0 ]]; then
  read -r -p "Optional child Linux UID to enforce (leave blank to configure later): " CHILD_UID
fi

if [[ -n "$CHILD_UID" && ! "$CHILD_UID" =~ ^[0-9]+$ ]]; then
  echo "Error: --child-uid must be a numeric UID, got: $CHILD_UID" >&2
  exit 1
fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PKG_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
LAUNCHER_SRC="${PKG_DIR}/../../apps/child-launcher/dist"

CONFIG_DIR="/etc/aegisquest"
RUN_DIR="/run/aegisquest"
STATE_DIR="/var/lib/aegisquest"
INSTALL_DIR="/opt/aegisquest/linux-daemon"
LAUNCHER_DIR="/opt/aegisquest/child-launcher"
SYSTEMD_UNIT="/etc/systemd/system/aegisquest-daemon.service"
LAUNCHER_BIN="/usr/local/bin/aegisquest-launcher"
DESKTOP_ENTRY="/usr/share/applications/aegisquest-launcher.desktop"

mkdir -p "$CONFIG_DIR" "$RUN_DIR" "$STATE_DIR" "$INSTALL_DIR" "$LAUNCHER_DIR"
chmod 0750 "$CONFIG_DIR" "$RUN_DIR"
chmod 0700 "$STATE_DIR"

cp -r "${PKG_DIR}/dist" "${INSTALL_DIR}/dist"
cp "${PKG_DIR}/package.json" "${INSTALL_DIR}/package.json"
cp "${PKG_DIR}/systemd/aegisquest-daemon.service" "$SYSTEMD_UNIT"

if [[ -d "$LAUNCHER_SRC" ]]; then
  rm -rf "${LAUNCHER_DIR:?}"/*
  cp -r "${LAUNCHER_SRC}/." "$LAUNCHER_DIR/"
  chmod -R a+rX "$LAUNCHER_DIR"
else
  echo "Warning: Bundled Child Launcher not found at ${LAUNCHER_SRC}; run npm run build --workspace=@aegisquest/child-launcher first." >&2
fi

# Install 1-click visual Child Launcher wrapper
cat > "$LAUNCHER_BIN" <<EOF
#!/usr/bin/env bash
URL="http://127.0.0.1:${IPC_PORT}/app/"
if command -v chromium >/dev/null 2>&1; then
  exec chromium --app="\${URL}" "\$@"
elif command -v google-chrome >/dev/null 2>&1; then
  exec google-chrome --app="\${URL}" "\$@"
elif command -v xdg-open >/dev/null 2>&1; then
  exec xdg-open "\${URL}"
else
  echo "Open AegisQuest Child Launcher at: \${URL}"
fi
EOF
chmod 0755 "$LAUNCHER_BIN"

# Install desktop menu entry
mkdir -p "$(dirname "$DESKTOP_ENTRY")"
cat > "$DESKTOP_ENTRY" <<EOF
[Desktop Entry]
Type=Application
Name=AegisQuest Child Launcher
Comment=Safe kid-friendly launcher & quest dashboard powered by AegisQuest
Exec=${LAUNCHER_BIN}
Icon=security-high
Terminal=false
Categories=Education;Utility;
EOF
chmod 0644 "$DESKTOP_ENTRY"

# Write configuration (preserving existing file if present unless newly created)
if [[ ! -f "${CONFIG_DIR}/config.json" ]]; then
  CHILD_UID_JSON="null"
  if [[ -n "$CHILD_UID" ]]; then
    CHILD_UID_JSON="$CHILD_UID"
  fi
  cat > "${CONFIG_DIR}/config.json" <<EOF
{
  "enforcementMode": "${MODE}",
  "childUid": ${CHILD_UID_JSON},
  "dnsFilterPort": ${DNS_PORT},
  "ipcPort": ${IPC_PORT},
  "launcherDistDir": "${LAUNCHER_DIR}",
  "statePath": "${STATE_DIR}/ledger.json",
  "runDir": "${RUN_DIR}"
}
EOF
  chmod 0640 "${CONFIG_DIR}/config.json"
fi

echo "Installed AegisQuest All-in-One Linux package (mode: ${MODE}):"
echo "  - Daemon:   ${INSTALL_DIR} (unit: ${SYSTEMD_UNIT})"
echo "  - Launcher: ${LAUNCHER_DIR} (shortcut: ${DESKTOP_ENTRY})"
echo "  - Config:   ${CONFIG_DIR}/config.json"
echo "  - Runtime:  ${RUN_DIR}"
echo ""
echo "Next steps:"
echo "  1. systemctl daemon-reload && systemctl enable --now aegisquest-daemon.service"
if [[ "$MODE" == "fortress" ]]; then
  echo "  2. Fortress Mode: review and load strict per-UID nftables ruleset generated by aegisquest-daemon (DNS/DoH/QUIC)."
fi
echo "  3. Launch visual Child Launcher via app menu or: ${LAUNCHER_BIN}"
