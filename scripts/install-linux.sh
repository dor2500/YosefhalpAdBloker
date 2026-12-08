#!/usr/bin/env bash
set -euo pipefail

# YosefhalpAdBloker Linux Installer
# Usage: curl -sSL https://raw.githubusercontent.com/dor2500/YosefhalpAdBloker/main/scripts/install-linux.sh | sudo bash

REPO="dor2500/YosefhalpAdBloker"
INSTALL_DIR="/opt/YosefhalpAdBloker"
BIN_PATH="${INSTALL_DIR}/YosefhalpAdBloker"

if [ "$(id -u)" -ne 0 ]; then
    echo "Please run as root (use: sudo bash $0)"
    exit 1
fi

ARCH_RAW="$(uname -m)"
case "$ARCH_RAW" in
    x86_64|amd64)
        ARCH="amd64"
        ;;
    aarch64|arm64)
        ARCH="arm64"
        ;;
    armv7l|armhf)
        ARCH="armv7"
        ;;
    *)
        echo "Unsupported architecture: $ARCH_RAW"
        exit 1
        ;;
esac

echo "============================================"
echo "  YosefhalpAdBloker Linux Installer ($ARCH)"
echo "============================================"

mkdir -p "$INSTALL_DIR"
DOWNLOAD_URL="https://github.com/${REPO}/releases/latest/download/YosefhalpAdBloker-linux-${ARCH}"

echo "[1/3] Downloading YosefhalpAdBloker binary..."
if command -v curl >/dev/null 2>&1; then
    curl -fsSL "$DOWNLOAD_URL" -o "$BIN_PATH"
elif command -v wget >/dev/null 2>&1; then
    wget -qO "$BIN_PATH" "$DOWNLOAD_URL"
else
    echo "Error: curl or wget is required."
    exit 1
fi

chmod +x "$BIN_PATH"

echo "[2/3] Installing systemd service..."
if "$BIN_PATH" -s status >/dev/null 2>&1; then
    "$BIN_PATH" -s stop || true
    "$BIN_PATH" -s uninstall || true
fi
"$BIN_PATH" -s install

echo "[3/3] Done!"
IP_ADDR="$(hostname -I 2>/dev/null | awk '{print $1}' || echo '127.0.0.1')"
echo ""
echo "YosefhalpAdBloker is installed and running!"
echo "Open the setup wizard at: http://${IP_ADDR}:3000"
echo ""
echo "Useful commands:"
echo "  sudo ${BIN_PATH} -s status"
echo "  sudo ${BIN_PATH} -s restart"
echo "  sudo ${BIN_PATH} -s uninstall"
