#!/usr/bin/env bash
set -euo pipefail

# Installs AegisQuest Linux daemon assets into /etc/aegisquest/ and /run/aegisquest/.
# Must be run explicitly by an administrator; never invoked automatically during build/tests.

if [[ "${EUID:-$(id -u)}" -ne 0 ]]; then
  echo "Error: install-linux-agent.sh must be run as root." >&2
  exit 1
fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PKG_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"

CONFIG_DIR="/etc/aegisquest"
RUN_DIR="/run/aegisquest"
STATE_DIR="/var/lib/aegisquest"
INSTALL_DIR="/opt/aegisquest/linux-daemon"
SYSTEMD_UNIT="/etc/systemd/system/aegisquest-daemon.service"

mkdir -p "$CONFIG_DIR" "$RUN_DIR" "$STATE_DIR" "$INSTALL_DIR"
chmod 0750 "$CONFIG_DIR" "$RUN_DIR"
chmod 0700 "$STATE_DIR"

cp -r "${PKG_DIR}/dist" "${INSTALL_DIR}/dist"
cp "${PKG_DIR}/package.json" "${INSTALL_DIR}/package.json"
cp "${PKG_DIR}/systemd/aegisquest-daemon.service" "$SYSTEMD_UNIT"

if [[ ! -f "${CONFIG_DIR}/config.json" ]]; then
  cat > "${CONFIG_DIR}/config.json" <<'EOF'
{
  "dnsFilterPort": 5353,
  "ipcPort": 17890,
  "statePath": "/var/lib/aegisquest/ledger.json",
  "runDir": "/run/aegisquest"
}
EOF
  chmod 0640 "${CONFIG_DIR}/config.json"
fi

echo "Installed AegisQuest Linux agent to ${INSTALL_DIR} (config: ${CONFIG_DIR}, runtime: ${RUN_DIR})."
echo "Enable with: systemctl daemon-reload && systemctl enable --now aegisquest-daemon.service"
