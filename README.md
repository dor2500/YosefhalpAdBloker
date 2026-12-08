<p align="center">
  <img src="client/public/assets/yosefhalp-logo.jpg" alt="YosefhalpAdBloker Logo" width="180" style="border-radius: 50%;" />
</p>

<h1 align="center">YosefhalpAdBloker</h1>

<p align="center">
  <strong>Network-wide DNS Ad Blocker & Privacy Shield — AdGuard Home + Pi-hole Power Suite</strong><br/>
  Built for Linux &amp; Windows by <strong>@Yosefhalp</strong>
</p>

---

## Features

**YosefhalpAdBloker** combines the core DNS engine and web dashboard of **AdGuard Home** with a dedicated **Pi-hole Tools** suite and custom **Yosefhalp** branding across the entire UI:

- **YosefhalpAdBloker Custom Branding**: Custom emblem, favicon, login screen, dashboard hero banner, and footer badge.
- **Full Hebrew (`עברית` + RTL) & Multilingual Support**: Built-in Hebrew translation (`he`) with automatic RTL layout alongside 35+ languages.
- **Domain Inspector (`pihole -q`)**: Test any domain (`A`, `AAAA`, `CNAME`, `TXT`) against active blocklists, allowlists, and custom rules without sending a live DNS query — plus one-click **Block** / **Allow**.
- **Teleporter (Backup & Restore)**: Export and restore custom rules, blocklists, allowlists, DNS rewrites, and upstream DNS settings in a portable JSON bundle (`yosefhalp-teleporter-backup.json`).
- **Gravity Hub**: One-click installation of popular Pi-hole & AdGuard blocklists (*StevenBlack Unified Hosts*, *HaGeZi Multi PRO*, *OISD Big*, *Firebog / AdGuard DNS*).
- **Live DNS Tail (`pihole -t`)**: Real-time auto-refreshing DNS query stream with color-coded Blocked / Cached / Allowed badges and instant Block/Allow actions.
- **System Telemetry & Cache Controls**: Live CPU, RAM, Goroutines, Uptime, one-click **Flush DNS Cache** (`pihole restartdns`), **Update Gravity Lists** (`pihole -g`), and **Quick Regex Rule Builder** (Smart TV telemetry, TikTok/ByteDance, Windows telemetry, crypto miners).
- **Home Control Suite**: **Home Bedtime & Study Mode** (timed network-wide distraction block with auto-restore), **LAN Device Scanner & Wake-on-LAN (WoL)** magic-packet sender, and **Smart Home / HomeLab Port Checker** (Router, Home Assistant, NAS, Plex).

---

## UI/UX Screenshots

### YosefhalpAdBloker Cyber-Shield Dashboard (English & Hebrew RTL)
<p align="center">
  <img src="docs/screenshots/dashboard.png" alt="YosefhalpAdBloker Dashboard (English)" width="900" />
</p>
<p align="center">
  <img src="docs/screenshots/dashboard-he.png" alt="YosefhalpAdBloker Dashboard (Hebrew RTL)" width="900" />
</p>

### Login Screen
<p align="center">
  <img src="docs/screenshots/login.png" alt="YosefhalpAdBloker Login" width="900" />
</p>

### Pi-hole Power Suite (English & Hebrew RTL)
<p align="center">
  <img src="docs/screenshots/pihole-tools.png" alt="YosefhalpAdBloker Pi-hole Tools" width="900" />
</p>
<p align="center">
  <img src="docs/screenshots/pihole-tools-he.png" alt="YosefhalpAdBloker Pi-hole Tools (Hebrew RTL)" width="900" />
</p>

### Category Shields & Focus Mode (One-Click Network Blocking)
<p align="center">
  <img src="docs/screenshots/pihole-shields.png" alt="YosefhalpAdBloker Category Shields" width="900" />
</p>

### Live Upstream DNS Speed Benchmark & Local DNS Manager
<p align="center">
  <img src="docs/screenshots/pihole-benchmark.png" alt="YosefhalpAdBloker DNS Benchmark" width="900" />
</p>

### Pi-hole Interactive Web CLI & Debug Diagnostics (`pihole -d`)
<p align="center">
  <img src="docs/screenshots/pihole-cli.png" alt="YosefhalpAdBloker Web CLI and Debug" width="900" />
</p>

### Home Control (Bedtime Timer, LAN Devices + Wake-on-LAN, Smart Home Port Checker)
<p align="center">
  <img src="docs/screenshots/pihole-home.png" alt="YosefhalpAdBloker Home Control" width="900" />
</p>

### DNS Blocklists, Query Log, DNS Settings & Setup Guide
<p align="center">
  <img src="docs/screenshots/filters.png" alt="YosefhalpAdBloker DNS Blocklists" width="900" />
</p>
<p align="center">
  <img src="docs/screenshots/query-log.png" alt="YosefhalpAdBloker Query Log" width="900" />
</p>
<p align="center">
  <img src="docs/screenshots/settings-dns.png" alt="YosefhalpAdBloker DNS Settings" width="900" />
</p>
<p align="center">
  <img src="docs/screenshots/setup-guide.png" alt="YosefhalpAdBloker Setup Guide" width="900" />
</p>

---

## Linux Installation (Ubuntu / Debian / Raspberry Pi / Fedora / Arch)

### One-Line Installer (Recommended)
Supports `amd64` (`x86_64`), `arm64` (`aarch64`), and `armv7` (`armhf`):

```bash
curl -sSL https://raw.githubusercontent.com/dor2500/YosefhalpAdBloker/main/scripts/install-linux.sh | sudo bash
```

### Manual Linux Installation
1. Download the binary for your architecture from the [Releases](https://github.com/dor2500/YosefhalpAdBloker/releases) page:
   ```bash
   sudo mkdir -p /opt/YosefhalpAdBloker
   sudo curl -fSL https://github.com/dor2500/YosefhalpAdBloker/releases/latest/download/YosefhalpAdBloker-linux-amd64 -o /opt/YosefhalpAdBloker/YosefhalpAdBloker
   sudo chmod +x /opt/YosefhalpAdBloker/YosefhalpAdBloker
   ```
2. Install and start as a `systemd` service:
   ```bash
   sudo /opt/YosefhalpAdBloker/YosefhalpAdBloker -s install
   ```
3. Open `http://<YOUR_SERVER_IP>:3000` in your browser to complete the setup wizard.

> **Note for Ubuntu/Debian with `systemd-resolved`:** If port `53` is in use by `systemd-resolved`, disable its stub listener or bind YosefhalpAdBloker to your LAN IP during setup.

---

## Windows Installation

### PowerShell Installer (Run as Administrator)
```powershell
irm https://raw.githubusercontent.com/dor2500/YosefhalpAdBloker/main/scripts/install-windows.ps1 | iex
```

### Manual Windows Run
Download `YosefhalpAdBloker-windows-amd64.exe` from [Releases](https://github.com/dor2500/YosefhalpAdBloker/releases) and run:
```powershell
.\YosefhalpAdBloker-windows-amd64.exe
```
Then open `http://127.0.0.1:3000` in your browser.

---

## Build From Source (Linux & Windows)

Requirements: **Node.js 20+** and **Go 1.27+**.

```bash
git clone https://github.com/dor2500/YosefhalpAdBloker.git
cd YosefhalpAdBloker

# 1. Build the React dashboard
cd client
npm ci
npm run build-prod
cd ..

# 2. Build the Go binary (Linux)
GOOS=linux GOARCH=amd64 go build -o YosefhalpAdBloker .

# Or build for Windows
GOOS=windows GOARCH=amd64 go build -o YosefhalpAdBloker.exe .
```

---

## New API Endpoints

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/control/pihole/system_info` | Live system telemetry, uptime, memory, filter & rule counts |
| `GET` | `/control/pihole/teleporter/export` | Export Teleporter JSON backup |
| `POST` | `/control/pihole/teleporter/import` | Restore custom rules from Teleporter JSON |
| `POST` | `/control/pihole/quick_rule` | Add a Block, Allow, or Regex rule in one click |
