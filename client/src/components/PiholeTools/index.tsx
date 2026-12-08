import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import PageTitle from '../ui/PageTitle';

interface SystemInfo {
    app_name: string;
    version: string;
    go_version: string;
    os: string;
    arch: string;
    uptime_seconds: number;
    num_cpu: number;
    num_goroutine: number;
    mem_alloc_mb: number;
    mem_sys_mb: number;
    protection_enabled: boolean;
    filters_count: number;
    allowlists_count: number;
    user_rules_count: number;
    rewrites_count: number;
}

interface CheckHostResult {
    reason: string;
    filter_id?: number;
    rule?: string;
    rules?: Array<{ filter_list_id: number; text: string }>;
}

interface QueryLogEntry {
    time: string;
    question?: {
        name?: string;
        type?: string;
    };
    client?: string;
    reason?: string;
    cached?: boolean;
}

interface DNSBenchmarkItem {
    name: string;
    address: string;
    latency_ms: number;
    status: string;
}

interface ShieldState {
    id: string;
    name: string;
    enabled: boolean;
    domains: string[];
}

interface DebugReportResp {
    report: string;
    protection_enabled: boolean;
    enabled_filters: number;
    total_filters: number;
    user_rules_count: number;
    dns_port: number;
    http_port: number;
}

interface HomeDevice {
    ip: string;
    mac: string;
    type: string;
}

interface PortCheckResult {
    host: string;
    port: string;
    online: boolean;
    latency_ms: number;
    error?: string;
}

interface BedtimeState {
    active: boolean;
    until_unix: number;
    remaining_sec: number;
}

type ActiveTab = 'inspector' | 'shields' | 'network' | 'cli' | 'gravity' | 'home';

const GRAVITY_PRESETS = [
    {
        name: 'StevenBlack Unified Hosts (Adware + Malware)',
        url: 'https://raw.githubusercontent.com/StevenBlack/hosts/master/hosts',
        desc: 'Classic Pi-hole default unified hosts file.',
    },
    {
        name: 'HaGeZi Multi PRO',
        url: 'https://cdn.jsdelivr.net/gh/hagezi/dns-blocklists@latest/adblock/pro.txt',
        desc: 'Comprehensive tracker, ad, and telemetry blocker.',
    },
    {
        name: 'OISD Big Blocklist',
        url: 'https://big.oisd.nl/',
        desc: 'Low false-positive all-in-one DNS blocklist.',
    },
    {
        name: 'Firebog AdGuard DNS Filter',
        url: 'https://adguardteam.github.io/AdGuardSDNSFilter/Filters/filter.txt',
        desc: 'AdGuard DNS optimized blocklist.',
    },
];

const REGEX_PRESETS = [
    { label: 'Smart TV Telemetry', pattern: '/^(ads|telemetry|logging|metrics)\\..*(samsung|lge|vizio)\\./' },
    { label: 'TikTok / ByteDance', pattern: '/.*(tiktokv|byteoversea|ibytedtos)\\.com$/' },
    { label: 'Windows Telemetry', pattern: '/^(telemetry|vortex|watson)\\..*\\.microsoft\\.com$/' },
    { label: 'Crypto Miners', pattern: '/.*(coinhive|cryptoloot|minero|coin-hive)\\./' },
];

const formatUptime = (secs: number) => {
    const d = Math.floor(secs / 86400);
    const h = Math.floor((secs % 86400) / 3600);
    const m = Math.floor((secs % 3600) / 60);
    const s = secs % 60;
    if (d > 0) return `${d}d ${h}h ${m}m`;
    if (h > 0) return `${h}h ${m}m ${s}s`;
    return `${m}m ${s}s`;
};

const PiholeTools = () => {
    const { i18n } = useTranslation();
    const isHe = i18n.language === 'he';
    const location = useLocation();
    const getTabFromSearch = (search: string): ActiveTab => {
        const t = new URLSearchParams(search).get('tab');
        if (t === 'shields' || t === 'network' || t === 'cli' || t === 'gravity' || t === 'inspector' || t === 'home') {
            return t;
        }
        return 'inspector';
    };

    const [activeTab, setActiveTab] = useState<ActiveTab>(() => getTabFromSearch(location.search));
    const [sysInfo, setSysInfo] = useState<SystemInfo | null>(null);
    const [bannerMsg, setBannerMsg] = useState<{ type: 'success' | 'danger' | 'info'; text: string } | null>(null);

    // Domain Inspector (pihole -q)
    const [inspectDomain, setInspectDomain] = useState('doubleclick.net');
    const [inspectQtype, setInspectQtype] = useState('A');
    const [inspectLoading, setInspectLoading] = useState(false);
    const [inspectResult, setInspectResult] = useState<CheckHostResult | null>(null);

    // Quick Rule / Regex Builder
    const [quickDomain, setQuickDomain] = useState('');
    const [quickAction, setQuickAction] = useState<'block' | 'allow' | 'regex'>('block');

    // Shields
    const [shields, setShields] = useState<ShieldState[]>([]);
    const [shieldLoading, setShieldLoading] = useState<string | null>(null);

    // DNS Benchmark & Local DNS
    const [benchResults, setBenchResults] = useState<DNSBenchmarkItem[]>([]);
    const [benchRunning, setBenchRunning] = useState(false);
    const [localDomain, setLocalDomain] = useState('');
    const [localTarget, setLocalTarget] = useState('');

    // Web CLI & Debug Report (pihole -d)
    const [cliInput, setCliInput] = useState('');
    const [cliHistory, setCliHistory] = useState<string[]>([
        'YosefhalpAdBloker Web CLI v1.0 (AdGuard Home + Pi-hole Engine)',
        'Type "help" for available commands (e.g. pihole status, pihole -q doubleclick.net, pihole -d, pihole bench)',
    ]);
    const [debugReport, setDebugReport] = useState<DebugReportResp | null>(null);

    // Live Tail (pihole -t)
    const [tailEnabled, setTailEnabled] = useState(true);
    const [tailLogs, setTailLogs] = useState<QueryLogEntry[]>([]);
    const fileInputRef = useRef<HTMLInputElement | null>(null);

    // Home Control (Bedtime, LAN Devices + WoL, Port Checker)
    const [bedtime, setBedtime] = useState<BedtimeState>({ active: false, until_unix: 0, remaining_sec: 0 });
    const [homeDevices, setHomeDevices] = useState<HomeDevice[]>([]);
    const [devicesLoading, setDevicesLoading] = useState(false);
    const [manualMac, setManualMac] = useState('');
    const [checkHost, setCheckHost] = useState('192.168.1.1');
    const [checkPort, setCheckPort] = useState('80');
    const [portResult, setPortResult] = useState<PortCheckResult | null>(null);
    const [portChecking, setPortChecking] = useState(false);

    const notify = (type: 'success' | 'danger' | 'info', text: string) => {
        setBannerMsg({ type, text });
    };

    const loadSystemInfo = useCallback(async () => {
        try {
            const res = await fetch('control/pihole/system_info');
            if (res.ok) setSysInfo(await res.json());
        } catch {
            // ignore
        }
    }, []);

    const loadShields = useCallback(async () => {
        try {
            const res = await fetch('control/pihole/shields');
            if (res.ok) setShields(await res.json());
        } catch {
            // ignore
        }
    }, []);

    const loadTailLogs = useCallback(async () => {
        try {
            const res = await fetch('control/querylog?limit=20');
            if (res.ok) {
                const data = await res.json();
                setTailLogs(Array.isArray(data.data) ? data.data : []);
            }
        } catch {
            // ignore
        }
    }, []);

    const loadBedtime = useCallback(async () => {
        try {
            const res = await fetch('control/pihole/bedtime');
            if (res.ok) setBedtime(await res.json());
        } catch {
            // ignore
        }
    }, []);

    const loadHomeDevices = useCallback(async () => {
        setDevicesLoading(true);
        try {
            const res = await fetch('control/pihole/home_devices');
            if (res.ok) setHomeDevices(await res.json());
        } catch {
            // ignore
        } finally {
            setDevicesLoading(false);
        }
    }, []);

    useEffect(() => {
        setActiveTab(getTabFromSearch(location.search));
    }, [location.search]);

    useEffect(() => {
        loadSystemInfo();
        loadShields();
        loadTailLogs();
        loadBedtime();
        loadHomeDevices();
    }, [loadSystemInfo, loadShields, loadTailLogs, loadBedtime, loadHomeDevices]);

    useEffect(() => {
        if (!tailEnabled) return undefined;
        const id = window.setInterval(() => {
            loadTailLogs();
            loadSystemInfo();
        }, 2500);
        return () => window.clearInterval(id);
    }, [tailEnabled, loadTailLogs, loadSystemInfo]);

    const handleInspect = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!inspectDomain.trim()) return;
        setInspectLoading(true);
        try {
            const params = new URLSearchParams({
                name: inspectDomain.trim(),
                qtype: inspectQtype,
            });
            const res = await fetch(`control/filtering/check_host?${params.toString()}`);
            if (!res.ok) throw new Error(await res.text());
            setInspectResult(await res.json());
        } catch (err: any) {
            notify('danger', `Domain check failed: ${err?.message || 'Unknown error'}`);
        } finally {
            setInspectLoading(false);
        }
    };

    const handleQuickRule = async (action: 'block' | 'allow' | 'regex', domainValue: string) => {
        const clean = domainValue.trim();
        if (!clean) return;
        try {
            const res = await fetch('control/pihole/quick_rule', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action, domain: clean }),
            });
            if (!res.ok) throw new Error(await res.text());
            const data = await res.json();
            notify('success', data.added ? `Rule added: ${data.rule}` : `Rule already active: ${data.rule}`);
            loadSystemInfo();
        } catch (err: any) {
            notify('danger', `Failed to add rule: ${err?.message || 'Unknown error'}`);
        }
    };

    const handleFlushCache = async () => {
        try {
            const res = await fetch('control/cache_clear', { method: 'POST' });
            if (!res.ok) throw new Error(await res.text());
            notify('success', 'DNS cache flushed successfully (pihole restartdns).');
        } catch (err: any) {
            notify('danger', `Failed to flush DNS cache: ${err?.message || 'Unknown error'}`);
        }
    };

    const handleFlushLogs = async () => {
        try {
            const res = await fetch('control/querylog_clear', { method: 'POST' });
            if (!res.ok) throw new Error(await res.text());
            setTailLogs([]);
            notify('success', 'Query logs flushed successfully (pihole -f).');
        } catch (err: any) {
            notify('danger', `Failed to flush query logs: ${err?.message || 'Unknown error'}`);
        }
    };

    const handleRefreshGravity = async () => {
        try {
            const res = await fetch('control/filtering/refresh', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ whitelist: false }),
            });
            if (!res.ok) throw new Error(await res.text());
            const data = await res.json();
            notify('success', `Gravity update complete: ${data.updated ?? 0} list(s) updated.`);
            loadSystemInfo();
        } catch (err: any) {
            notify('danger', `Gravity update failed: ${err?.message || 'Unknown error'}`);
        }
    };

    const handleAddPresetList = async (preset: { name: string; url: string }) => {
        try {
            const res = await fetch('control/filtering/add_url', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name: preset.name, url: preset.url, whitelist: false }),
            });
            if (!res.ok) throw new Error(await res.text());
            notify('success', `Added blocklist: ${preset.name}`);
            loadSystemInfo();
        } catch (err: any) {
            notify('danger', `Could not add "${preset.name}": ${err?.message || 'Already exists or unreachable'}`);
        }
    };

    const handleTeleporterImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
            const text = await file.text();
            const res = await fetch('control/pihole/teleporter/import', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: text,
            });
            if (!res.ok) throw new Error(await res.text());
            const data = await res.json();
            notify('success', `Teleporter restore complete: ${data.imported_rules} custom rules applied.`);
            loadSystemInfo();
            loadShields();
        } catch (err: any) {
            notify('danger', `Teleporter import failed: ${err?.message || 'Invalid backup file'}`);
        } finally {
            e.target.value = '';
        }
    };

    const handleToggleShield = async (id: string, nextEnabled: boolean) => {
        setShieldLoading(id);
        try {
            const res = await fetch('control/pihole/shields/toggle', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ id, enabled: nextEnabled }),
            });
            if (!res.ok) throw new Error(await res.text());
            await loadShields();
            await loadSystemInfo();
            notify('success', `Shield "${id}" ${nextEnabled ? 'enabled' : 'disabled'}.`);
        } catch (err: any) {
            notify('danger', `Failed to update shield: ${err?.message || 'Unknown error'}`);
        } finally {
            setShieldLoading(null);
        }
    };

    const handleRunBenchmark = async () => {
        setBenchRunning(true);
        try {
            const res = await fetch('control/pihole/dns_benchmark', { method: 'POST' });
            if (!res.ok) throw new Error(await res.text());
            setBenchResults(await res.json());
        } catch (err: any) {
            notify('danger', `DNS benchmark failed: ${err?.message || 'Unknown error'}`);
        } finally {
            setBenchRunning(false);
        }
    };

    const handleAddLocalDNS = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!localDomain.trim() || !localTarget.trim()) return;
        try {
            const res = await fetch('control/pihole/local_dns', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    record_type: 'AUTO',
                    domain: localDomain.trim(),
                    target: localTarget.trim(),
                }),
            });
            if (!res.ok) throw new Error(await res.text());
            const data = await res.json();
            notify('success', `Local DNS record saved: ${data.rule}`);
            setLocalDomain('');
            setLocalTarget('');
            loadSystemInfo();
        } catch (err: any) {
            notify('danger', `Failed to save Local DNS record: ${err?.message || 'Unknown error'}`);
        }
    };

    const handleSetBedtime = async (enable: boolean, minutes = 0) => {
        try {
            const res = await fetch('control/pihole/bedtime/set', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ enable, minutes }),
            });
            if (!res.ok) throw new Error(await res.text());
            const data: BedtimeState = await res.json();
            setBedtime(data);
            loadSystemInfo();
            notify(
                'success',
                enable
                    ? isHe
                        ? `מצב שעת שינה הופעל ל-${minutes} דקות`
                        : `Bedtime Mode enabled for ${minutes} minutes`
                    : isHe
                      ? 'מצב שעת שינה כובה'
                      : 'Bedtime Mode disabled',
            );
        } catch (err: any) {
            notify('danger', `Bedtime error: ${err?.message || 'Unknown error'}`);
        }
    };

    const handleSendWOL = async (mac: string) => {
        const clean = mac.trim();
        if (!clean) return;
        try {
            const res = await fetch('control/pihole/wol', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ mac: clean }),
            });
            if (!res.ok) throw new Error(await res.text());
            const data = await res.json();
            notify(
                'success',
                isHe
                    ? `חבילת הדלקה (Wake-on-LAN) נשלחה אל ${data.mac}`
                    : `Wake-on-LAN magic packet sent to ${data.mac}`,
            );
        } catch (err: any) {
            notify('danger', `Wake-on-LAN failed: ${err?.message || 'Invalid MAC'}`);
        }
    };

    const handleCheckPort = async (hostVal: string, portVal: string) => {
        setPortChecking(true);
        try {
            const res = await fetch('control/pihole/port_check', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ host: hostVal.trim(), port: portVal.trim() }),
            });
            if (!res.ok) throw new Error(await res.text());
            setPortResult(await res.json());
        } catch (err: any) {
            notify('danger', `Port check failed: ${err?.message || 'Unknown error'}`);
        } finally {
            setPortChecking(false);
        }
    };

    const handleFetchDebugReport = async () => {
        try {
            const res = await fetch('control/pihole/debug_report');
            if (!res.ok) throw new Error(await res.text());
            const data: DebugReportResp = await res.json();
            setDebugReport(data);
            return data.report;
        } catch (err: any) {
            notify('danger', `Failed to run diagnostics: ${err?.message || 'Unknown error'}`);
            return null;
        }
    };

    const runCliCommand = async (raw: string) => {
        const cmd = raw.trim();
        if (!cmd) return;
        const append = (lines: string[]) => setCliHistory((prev) => [...prev, `$ ${cmd}`, ...lines]);

        const parts = cmd.split(/\s+/);
        const lower = cmd.toLowerCase();

        if (lower === 'help') {
            append([
                'Available commands:',
                '  pihole status            - Show DNS protection & filter summary',
                '  pihole -q <domain>       - Query active blocklists/rules for a domain',
                '  pihole -b <domain>       - Block a domain immediately',
                '  pihole -w <domain>       - Whitelist/allow a domain immediately',
                '  pihole -g                - Update Gravity / refresh blocklists',
                '  pihole -f                - Flush DNS query logs',
                '  pihole restartdns        - Flush DNS resolver cache',
                '  pihole -d                - Run full system & DNS debug diagnostics',
                '  pihole bench             - Run live upstream DNS latency benchmark',
                '  clear                    - Clear terminal output',
            ]);
            return;
        }

        if (lower === 'clear') {
            setCliHistory([]);
            return;
        }

        if (lower === 'pihole status') {
            const res = await fetch('control/pihole/system_info');
            const info: SystemInfo = await res.json();
            append([
                `[✓] App: ${info.app_name} v${info.version} (${info.os}/${info.arch})`,
                `[✓] DNS Shield: ${info.protection_enabled ? 'ACTIVE' : 'PAUSED'}`,
                `[✓] Active Blocklists: ${info.filters_count} | Custom Rules: ${info.user_rules_count}`,
                `[✓] Memory: ${info.mem_alloc_mb} MB | Uptime: ${formatUptime(info.uptime_seconds)}`,
            ]);
            return;
        }

        if (parts[0] === 'pihole' && parts[1] === '-q' && parts[2]) {
            const res = await fetch(`control/filtering/check_host?name=${encodeURIComponent(parts[2])}&qtype=A`);
            const data: CheckHostResult = await res.json();
            append([
                `Domain: ${parts[2]}`,
                `Result: ${data.reason || 'NotFilteredNotFound'}`,
                data.rule ? `Matched Rule: ${data.rule}` : 'No blocking rule matched.',
            ]);
            return;
        }

        if (parts[0] === 'pihole' && (parts[1] === '-b' || parts[1] === '-w') && parts[2]) {
            const action = parts[1] === '-b' ? 'block' : 'allow';
            const res = await fetch('control/pihole/quick_rule', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action, domain: parts[2] }),
            });
            const data = await res.json();
            append([`[✓] ${data.added ? 'Added' : 'Already present'}: ${data.rule}`]);
            loadSystemInfo();
            return;
        }

        if (lower === 'pihole -g') {
            await handleRefreshGravity();
            append(['[✓] Gravity blocklists refreshed.']);
            return;
        }

        if (lower === 'pihole -f') {
            await handleFlushLogs();
            append(['[✓] Query logs flushed.']);
            return;
        }

        if (lower === 'pihole restartdns') {
            await handleFlushCache();
            append(['[✓] DNS resolver cache cleared.']);
            return;
        }

        if (lower === 'pihole -d') {
            const report = await handleFetchDebugReport();
            append(report ? report.split('\n') : ['[x] Failed to generate debug report.']);
            return;
        }

        if (lower === 'pihole bench') {
            const res = await fetch('control/pihole/dns_benchmark', { method: 'POST' });
            const items: DNSBenchmarkItem[] = await res.json();
            setBenchResults(items);
            append(items.map((x) => `  ${x.name.padEnd(20)} ${x.address.padEnd(16)} ${x.latency_ms} ms (${x.status})`));
            return;
        }

        append([`Unknown command: "${cmd}". Type "help" for available commands.`]);
    };

    const isBlockedReason = (reason?: string) =>
        Boolean(reason && reason.toLowerCase().includes('filtered'));

    const tabBtn = (id: ActiveTab, label: string) => (
        <button
            type="button"
            className={`btn btn-sm ${activeTab === id ? 'btn-info' : 'btn-outline-primary'}`}
            onClick={() => setActiveTab(id)}>
            {label}
        </button>
    );

    return (
        <>
            <PageTitle
                title={
                    isHe
                        ? 'YosefhalpAdBloker — חבילת Pi-hole וכלי סייבר'
                        : 'YosefhalpAdBloker — Pi-hole & Cyber Ops Suite'
                }
            />

            {bannerMsg && (
                <div className={`alert alert-${bannerMsg.type} alert-dismissible`} role="alert">
                    {bannerMsg.text}
                    <button type="button" className="close" aria-label="Close" onClick={() => setBannerMsg(null)}>
                        <span aria-hidden="true">&times;</span>
                    </button>
                </div>
            )}

            {/* YosefhalpAdBloker Telemetry Banner */}
            <div
                className="card mb-4"
                style={{
                    background: 'linear-gradient(135deg, #161b2e 0%, #1d2846 60%, #2a1d47 100%)',
                    color: '#fff',
                    border: '1px solid rgba(92, 124, 250, 0.45)',
                }}>
                <div className="card-body">
                    <div className="d-flex flex-wrap align-items-center justify-content-between" style={{ gap: '16px' }}>
                        <div className="d-flex align-items-center" style={{ gap: '16px' }}>
                            <img
                                src="assets/yosefhalp-logo.jpg"
                                alt="YosefhalpAdBloker"
                                style={{
                                    width: '68px',
                                    height: '68px',
                                    borderRadius: '50%',
                                    objectFit: 'cover',
                                    border: '3px solid #22b8cf',
                                    boxShadow: '0 0 16px rgba(34, 184, 207, 0.5)',
                                }}
                            />
                            <div>
                                <h3 className="m-0" style={{ color: '#fff', fontWeight: 800 }}>
                                    {isHe ? 'חבילת הכוח של YosefhalpAdBloker' : 'YosefhalpAdBloker Power Suite'}
                                </h3>
                                <div className="mt-1" style={{ color: 'rgba(255,255,255,0.8)', fontSize: '0.88rem' }}>
                                    {sysInfo
                                        ? `v${sysInfo.version} • ${sysInfo.os}/${sysInfo.arch} • ${sysInfo.go_version} • ${isHe ? 'זמן פעולה' : 'Uptime'}: ${formatUptime(sysInfo.uptime_seconds)}`
                                        : isHe
                                          ? 'טוען נתוני מערכת...'
                                          : 'Loading system telemetry...'}
                                </div>
                            </div>
                        </div>

                        <div className="d-flex flex-wrap" style={{ gap: '8px' }}>
                            <button type="button" className="btn btn-sm btn-info" onClick={handleFlushCache}>
                                {isHe ? 'נקה מטמון DNS' : 'Flush DNS Cache'}
                            </button>
                            <button type="button" className="btn btn-sm btn-warning" onClick={handleFlushLogs}>
                                {isHe ? 'נקה יומן (pihole -f)' : 'Flush Logs (pihole -f)'}
                            </button>
                            <button type="button" className="btn btn-sm btn-success" onClick={handleRefreshGravity}>
                                {isHe ? 'עדכן רשימות Gravity' : 'Update Gravity'}
                            </button>
                        </div>
                    </div>

                    {sysInfo && (
                        <div className="row mt-4 text-center">
                            <div className="col-6 col-md-3 mb-2">
                                <div className="p-2 rounded" style={{ background: 'rgba(255,255,255,0.08)' }}>
                                    <div style={{ fontSize: '1.25rem', fontWeight: 700 }}>{sysInfo.filters_count}</div>
                                    <div style={{ fontSize: '0.78rem', opacity: 0.8 }}>{isHe ? 'רשימות חסימה פעילות' : 'Active Blocklists'}</div>
                                </div>
                            </div>
                            <div className="col-6 col-md-3 mb-2">
                                <div className="p-2 rounded" style={{ background: 'rgba(255,255,255,0.08)' }}>
                                    <div style={{ fontSize: '1.25rem', fontWeight: 700 }}>{sysInfo.user_rules_count}</div>
                                    <div style={{ fontSize: '0.78rem', opacity: 0.8 }}>{isHe ? 'חוקים מותאמים ומגינים' : 'Custom / Shield Rules'}</div>
                                </div>
                            </div>
                            <div className="col-6 col-md-3 mb-2">
                                <div className="p-2 rounded" style={{ background: 'rgba(255,255,255,0.08)' }}>
                                    <div style={{ fontSize: '1.25rem', fontWeight: 700 }}>{sysInfo.mem_alloc_mb} MB</div>
                                    <div style={{ fontSize: '0.78rem', opacity: 0.8 }}>{isHe ? `זיכרון (${sysInfo.num_cpu} ליבות)` : `Memory (${sysInfo.num_cpu} CPUs)`}</div>
                                </div>
                            </div>
                            <div className="col-6 col-md-3 mb-2">
                                <div className="p-2 rounded" style={{ background: 'rgba(255,255,255,0.08)' }}>
                                    <div style={{ fontSize: '1.25rem', fontWeight: 700 }}>{sysInfo.num_goroutine}</div>
                                    <div style={{ fontSize: '0.78rem', opacity: 0.8 }}>{isHe ? 'תהליכונים פעילים' : 'Active Goroutines'}</div>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Sub-navigation Tabs */}
                    <div className="d-flex flex-wrap mt-3 pt-3" style={{ gap: '8px', borderTop: '1px solid rgba(255,255,255,0.12)' }}>
                        {tabBtn('inspector', isHe ? 'בודק דומיינים ו-Teleporter' : 'Inspector & Teleporter')}
                        {tabBtn('shields', isHe ? 'מגיני קטגוריות (פוקוס)' : 'Category Shields (Focus)')}
                        {tabBtn('network', isHe ? 'בדיקת מהירות DNS ו-Local DNS' : 'DNS Benchmark & Local DNS')}
                        {tabBtn('cli', isHe ? 'טרמינל Pi-hole ודיאגנוסטיקה' : 'Pi-hole Web CLI & Debug')}
                        {tabBtn('gravity', isHe ? 'מאגר Gravity ויומן חי' : 'Gravity Hub & Live Tail')}
                        {tabBtn('home', isHe ? 'ניהול הבית (WoL ושינה)' : 'Home Control (WoL & Bedtime)')}
                    </div>
                </div>
            </div>

            {activeTab === 'home' && (
                <div className="row row-cards">
                    {/* Bedtime / Study Mode */}
                    <div className="col-lg-6">
                        <div className="card">
                            <div className="card-header d-flex justify-content-between align-items-center">
                                <h3 className="card-title">
                                    {isHe ? 'מצב שעת שינה / לימודים (חסימה זמנית)' : 'Home Bedtime & Study Mode'}
                                </h3>
                                <span className={`badge ${bedtime.active ? 'badge-danger' : 'badge-secondary'}`}>
                                    {bedtime.active
                                        ? isHe
                                            ? `פעיל (${Math.ceil(bedtime.remaining_sec / 60)} דק׳)`
                                            : `ACTIVE (${Math.ceil(bedtime.remaining_sec / 60)}m left)`
                                        : isHe
                                          ? 'כבוי'
                                          : 'OFF'}
                                </span>
                            </div>
                            <div className="card-body">
                                <p className="text-muted">
                                    {isHe
                                        ? 'חוסם זמנית את YouTube, TikTok, Instagram, Roblox, Twitch, Netflix ו-Discord לכל הרשת הביתית ומשחרר אוטומטית בסיום.'
                                        : 'Temporarily blocks YouTube, TikTok, Instagram, Roblox, Twitch, Netflix & Discord across the home network and auto-restores when time is up.'}
                                </p>
                                <div className="d-flex flex-wrap" style={{ gap: '8px' }}>
                                    {[15, 30, 60, 120, 480].map((mins) => (
                                        <button
                                            key={mins}
                                            type="button"
                                            className="btn btn-sm btn-outline-danger"
                                            onClick={() => handleSetBedtime(true, mins)}>
                                            {mins >= 60 ? `${mins / 60}h` : `${mins}m`}
                                        </button>
                                    ))}
                                    {bedtime.active && (
                                        <button
                                            type="button"
                                            className="btn btn-sm btn-success"
                                            onClick={() => handleSetBedtime(false, 0)}>
                                            {isHe ? 'בטל וחזור לשגרה' : 'Disable & Restore'}
                                        </button>
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Smart Home & HomeLab Port/Service Checker */}
                    <div className="col-lg-6">
                        <div className="card">
                            <div className="card-header">
                                <h3 className="card-title">
                                    {isHe ? 'בדיקת שירותי בית חכם ו-HomeLab' : 'Smart Home & HomeLab Service Checker'}
                                </h3>
                            </div>
                            <div className="card-body">
                                <div className="d-flex flex-wrap mb-2" style={{ gap: '8px' }}>
                                    <input
                                        type="text"
                                        className="form-control"
                                        style={{ flex: '1 1 160px' }}
                                        placeholder="192.168.1.1"
                                        value={checkHost}
                                        onChange={(e) => setCheckHost(e.target.value)}
                                    />
                                    <input
                                        type="text"
                                        className="form-control"
                                        style={{ width: '90px' }}
                                        placeholder="80"
                                        value={checkPort}
                                        onChange={(e) => setCheckPort(e.target.value)}
                                    />
                                    <button
                                        type="button"
                                        className="btn btn-info"
                                        disabled={portChecking}
                                        onClick={() => handleCheckPort(checkHost, checkPort)}>
                                        {portChecking ? (isHe ? 'בודק...' : 'Checking...') : isHe ? 'בדוק' : 'Ping Port'}
                                    </button>
                                </div>
                                <div className="d-flex flex-wrap mb-3" style={{ gap: '6px' }}>
                                    {[
                                        { label: 'Router :80', h: '192.168.1.1', p: '80' },
                                        { label: 'Home Assistant :8123', h: 'homeassistant.local', p: '8123' },
                                        { label: 'NAS :5000', h: '192.168.1.10', p: '5000' },
                                        { label: 'Plex :32400', h: '127.0.0.1', p: '32400' },
                                    ].map((pre) => (
                                        <button
                                            key={pre.label}
                                            type="button"
                                            className="btn btn-xs btn-outline-primary"
                                            onClick={() => {
                                                setCheckHost(pre.h);
                                                setCheckPort(pre.p);
                                                handleCheckPort(pre.h, pre.p);
                                            }}>
                                            {pre.label}
                                        </button>
                                    ))}
                                </div>
                                {portResult && (
                                    <div className="p-2 rounded border d-flex justify-content-between align-items-center">
                                        <div>
                                            <code>{portResult.host}:{portResult.port}</code>
                                        </div>
                                        <div>
                                            <span className={`badge ${portResult.online ? 'badge-success' : 'badge-danger'}`}>
                                                {portResult.online
                                                    ? `ONLINE (${portResult.latency_ms} ms)`
                                                    : 'OFFLINE'}
                                            </span>
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* LAN Devices & Wake-on-LAN */}
                    <div className="col-lg-12">
                        <div className="card">
                            <div className="card-header d-flex justify-content-between align-items-center flex-wrap" style={{ gap: '8px' }}>
                                <h3 className="card-title">
                                    {isHe ? 'מכשירים ברשת הביתית + Wake-on-LAN' : 'Home LAN Devices & Wake-on-LAN (WoL)'}
                                </h3>
                                <div className="d-flex align-items-center flex-wrap" style={{ gap: '8px' }}>
                                    <input
                                        type="text"
                                        className="form-control form-control-sm"
                                        style={{ width: '175px' }}
                                        placeholder="AA:BB:CC:DD:EE:FF"
                                        value={manualMac}
                                        onChange={(e) => setManualMac(e.target.value)}
                                    />
                                    <button
                                        type="button"
                                        className="btn btn-sm btn-warning"
                                        onClick={() => handleSendWOL(manualMac)}>
                                        {isHe ? 'הדלק MAC' : 'Wake MAC'}
                                    </button>
                                    <button
                                        type="button"
                                        className="btn btn-sm btn-outline-primary"
                                        disabled={devicesLoading}
                                        onClick={loadHomeDevices}>
                                        {devicesLoading ? (isHe ? 'סורק...' : 'Scanning...') : isHe ? 'סרוק רשת' : 'Scan LAN'}
                                    </button>
                                </div>
                            </div>
                            <div className="table-responsive">
                                <table className="table card-table table-vcenter text-nowrap">
                                    <thead>
                                        <tr>
                                            <th>{isHe ? 'כתובת IP' : 'IP Address'}</th>
                                            <th>{isHe ? 'כתובת MAC' : 'MAC Address'}</th>
                                            <th>{isHe ? 'סוג' : 'Type'}</th>
                                            <th>{isHe ? 'הדלקה מרחוק' : 'Wake-on-LAN'}</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {homeDevices.length === 0 ? (
                                            <tr>
                                                <td colSpan={4} className="text-center text-muted">
                                                    {isHe ? 'לא נמצאו מכשירים בטבלת ARP.' : 'No LAN devices found in ARP table.'}
                                                </td>
                                            </tr>
                                        ) : (
                                            homeDevices.slice(0, 20).map((dev) => (
                                                <tr key={`${dev.ip}-${dev.mac}`}>
                                                    <td><strong>{dev.ip}</strong></td>
                                                    <td><code>{dev.mac}</code></td>
                                                    <td><span className="badge badge-info">{dev.type}</span></td>
                                                    <td>
                                                        <button
                                                            type="button"
                                                            className="btn btn-xs btn-outline-warning"
                                                            onClick={() => handleSendWOL(dev.mac)}>
                                                            {isHe ? 'הדלק (WoL)' : 'Wake (WoL)'}
                                                        </button>
                                                    </td>
                                                </tr>
                                            ))
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {activeTab === 'inspector' && (
                <div className="row row-cards">
                    <div className="col-lg-6">
                        <div className="card">
                            <div className="card-header">
                                <h3 className="card-title">Domain Inspector (pihole -q)</h3>
                            </div>
                            <div className="card-body">
                                <p className="text-muted">
                                    Check which blocklist, allowlist, or custom rule matches a domain without sending a live DNS request.
                                </p>
                                <form onSubmit={handleInspect} className="d-flex flex-wrap" style={{ gap: '8px' }}>
                                    <input
                                        type="text"
                                        className="form-control"
                                        style={{ flex: '1 1 220px' }}
                                        placeholder="e.g. doubleclick.net"
                                        value={inspectDomain}
                                        onChange={(e) => setInspectDomain(e.target.value)}
                                    />
                                    <select
                                        className="form-control"
                                        style={{ width: '95px' }}
                                        value={inspectQtype}
                                        onChange={(e) => setInspectQtype(e.target.value)}>
                                        <option value="A">A</option>
                                        <option value="AAAA">AAAA</option>
                                        <option value="CNAME">CNAME</option>
                                        <option value="TXT">TXT</option>
                                    </select>
                                    <button type="submit" className="btn btn-primary" disabled={inspectLoading}>
                                        {inspectLoading ? 'Checking...' : 'Check Domain'}
                                    </button>
                                </form>

                                {inspectResult && (
                                    <div className="mt-3 p-3 rounded border">
                                        <div className="d-flex align-items-center justify-content-between flex-wrap" style={{ gap: '8px' }}>
                                            <div>
                                                <strong>Status: </strong>
                                                <span className={`badge ${isBlockedReason(inspectResult.reason) ? 'badge-danger' : 'badge-success'}`}>
                                                    {inspectResult.reason || 'NotFilteredNotFound'}
                                                </span>
                                            </div>
                                            <div className="d-flex" style={{ gap: '6px' }}>
                                                <button type="button" className="btn btn-xs btn-outline-danger" onClick={() => handleQuickRule('block', inspectDomain)}>
                                                    Block
                                                </button>
                                                <button type="button" className="btn btn-xs btn-outline-success" onClick={() => handleQuickRule('allow', inspectDomain)}>
                                                    Allow
                                                </button>
                                            </div>
                                        </div>
                                        {inspectResult.rule && (
                                            <div className="mt-2">
                                                <strong>Matched Rule: </strong>
                                                <code>{inspectResult.rule}</code>
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>

                    <div className="col-lg-6">
                        <div className="card">
                            <div className="card-header">
                                <h3 className="card-title">Teleporter (Backup &amp; Restore)</h3>
                            </div>
                            <div className="card-body">
                                <p className="text-muted">
                                    Export or restore your YosefhalpAdBloker custom rules, blocklists, rewrites, and DNS configuration as JSON.
                                </p>
                                <div className="d-flex flex-wrap mb-4" style={{ gap: '10px' }}>
                                    <a href="control/pihole/teleporter/export" className="btn btn-outline-primary" download="yosefhalp-teleporter-backup.json">
                                        Export Teleporter Backup
                                    </a>
                                    <button type="button" className="btn btn-outline-secondary" onClick={() => fileInputRef.current?.click()}>
                                        Import Teleporter JSON
                                    </button>
                                    <input ref={fileInputRef} type="file" accept=".json,application/json" style={{ display: 'none' }} onChange={handleTeleporterImport} />
                                </div>

                                <hr />
                                <h5>Quick Blacklist / Whitelist / Regex</h5>
                                <div className="d-flex flex-wrap mb-2" style={{ gap: '8px' }}>
                                    <select
                                        className="form-control"
                                        style={{ width: '115px' }}
                                        value={quickAction}
                                        onChange={(e) => setQuickAction(e.target.value as 'block' | 'allow' | 'regex')}>
                                        <option value="block">Block</option>
                                        <option value="allow">Allow</option>
                                        <option value="regex">Regex</option>
                                    </select>
                                    <input
                                        type="text"
                                        className="form-control"
                                        style={{ flex: '1 1 200px' }}
                                        placeholder={quickAction === 'regex' ? '/^ads\\..*/' : 'example.com'}
                                        value={quickDomain}
                                        onChange={(e) => setQuickDomain(e.target.value)}
                                    />
                                    <button
                                        type="button"
                                        className="btn btn-primary"
                                        onClick={() => {
                                            handleQuickRule(quickAction, quickDomain);
                                            setQuickDomain('');
                                        }}>
                                        Add Rule
                                    </button>
                                </div>
                                <div className="d-flex flex-wrap" style={{ gap: '6px' }}>
                                    {REGEX_PRESETS.map((preset) => (
                                        <button key={preset.label} type="button" className="btn btn-xs btn-outline-info" onClick={() => handleQuickRule('regex', preset.pattern)}>
                                            + {preset.label}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {activeTab === 'shields' && (
                <div className="card">
                    <div className="card-header">
                        <h3 className="card-title">Category Shields &amp; Focus Mode</h3>
                    </div>
                    <div className="card-body">
                        <p className="text-muted">
                            One-click network-wide category blocking (Social Media, Gaming, Smart TV Telemetry, Crypto Miners, AI Focus Mode).
                        </p>
                        <div className="row">
                            {shields.map((sh) => (
                                <div className="col-md-6 mb-3" key={sh.id}>
                                    <div className="p-3 border rounded d-flex justify-content-between align-items-center" style={{ gap: '12px' }}>
                                        <div>
                                            <div className="d-flex align-items-center" style={{ gap: '8px' }}>
                                                <strong>{sh.name}</strong>
                                                <span className={`badge ${sh.enabled ? 'badge-danger' : 'badge-secondary'}`}>
                                                    {sh.enabled ? 'BLOCKING' : 'OFF'}
                                                </span>
                                            </div>
                                            <div className="text-muted mt-1" style={{ fontSize: '0.78rem' }}>
                                                {sh.domains.join(', ')}
                                            </div>
                                        </div>
                                        <button
                                            type="button"
                                            disabled={shieldLoading === sh.id}
                                            className={`btn btn-sm ${sh.enabled ? 'btn-outline-success' : 'btn-danger'}`}
                                            style={{ whiteSpace: 'nowrap', flexShrink: 0 }}
                                            onClick={() => handleToggleShield(sh.id, !sh.enabled)}>
                                            {sh.enabled ? 'Disable' : 'Enable Shield'}
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            )}

            {activeTab === 'network' && (
                <div className="row row-cards">
                    <div className="col-lg-6">
                        <div className="card">
                            <div className="card-header d-flex justify-content-between align-items-center">
                                <h3 className="card-title">Live Upstream DNS Speed Benchmark</h3>
                                <button type="button" className="btn btn-sm btn-info" disabled={benchRunning} onClick={handleRunBenchmark}>
                                    {benchRunning ? 'Benchmarking...' : 'Run Speed Test'}
                                </button>
                            </div>
                            <div className="card-body">
                                <p className="text-muted">
                                    Tests real UDP DNS query latency from this server to major global resolvers.
                                </p>
                                {benchResults.length === 0 ? (
                                    <div className="text-muted">Click &quot;Run Speed Test&quot; to measure upstream resolver latency.</div>
                                ) : (
                                    <table className="table table-vcenter">
                                        <thead>
                                            <tr>
                                                <th>Provider</th>
                                                <th>IP</th>
                                                <th>Latency</th>
                                                <th>Status</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {benchResults.map((item, idx) => (
                                                <tr key={item.address}>
                                                    <td>
                                                        <strong>{item.name}</strong>
                                                        {idx === 0 && item.status === 'ok' && (
                                                            <span className="badge badge-success ml-2">FASTEST</span>
                                                        )}
                                                    </td>
                                                    <td><code>{item.address}</code></td>
                                                    <td>{item.status === 'ok' ? `${item.latency_ms} ms` : '-'}</td>
                                                    <td>
                                                        <span className={`badge ${item.status === 'ok' ? 'badge-info' : 'badge-danger'}`}>
                                                            {item.status}
                                                        </span>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                )}
                            </div>
                        </div>
                    </div>

                    <div className="col-lg-6">
                        <div className="card">
                            <div className="card-header">
                                <h3 className="card-title">Pi-hole Local DNS &amp; CNAME Records</h3>
                            </div>
                            <div className="card-body">
                                <p className="text-muted">
                                    Map custom local hostnames to LAN IPs (<code>router.lan → 192.168.1.1</code>) or CNAME targets (<code>nas.home → server.local</code>).
                                </p>
                                <form onSubmit={handleAddLocalDNS}>
                                    <div className="form-group">
                                        <label>Local Domain</label>
                                        <input
                                            type="text"
                                            className="form-control"
                                            placeholder="e.g. router.lan"
                                            value={localDomain}
                                            onChange={(e) => setLocalDomain(e.target.value)}
                                        />
                                    </div>
                                    <div className="form-group">
                                        <label>Target IP or CNAME Domain</label>
                                        <input
                                            type="text"
                                            className="form-control"
                                            placeholder="e.g. 192.168.1.1 or server.local"
                                            value={localTarget}
                                            onChange={(e) => setLocalTarget(e.target.value)}
                                        />
                                    </div>
                                    <button type="submit" className="btn btn-primary">
                                        Add Local DNS Record
                                    </button>
                                </form>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {activeTab === 'cli' && (
                <div className="row row-cards">
                    <div className="col-lg-7">
                        <div className="card">
                            <div className="card-header">
                                <h3 className="card-title">Pi-hole Interactive Web CLI</h3>
                            </div>
                            <div className="card-body">
                                <pre
                                    className="p-3 rounded"
                                    style={{
                                        backgroundColor: '#070b16',
                                        color: '#7ee787',
                                        minHeight: '260px',
                                        maxHeight: '360px',
                                        overflowY: 'auto',
                                        fontSize: '0.82rem',
                                        border: '1px solid rgba(34, 184, 207, 0.35)',
                                    }}>
                                    {cliHistory.join('\n')}
                                </pre>
                                <form
                                    onSubmit={(e) => {
                                        e.preventDefault();
                                        const val = cliInput;
                                        setCliInput('');
                                        runCliCommand(val);
                                    }}
                                    className="d-flex mt-2"
                                    style={{ gap: '8px' }}>
                                    <input
                                        type="text"
                                        className="form-control"
                                        placeholder="Type: pihole status | pihole -q doubleclick.net | pihole bench | help"
                                        value={cliInput}
                                        onChange={(e) => setCliInput(e.target.value)}
                                    />
                                    <button type="submit" className="btn btn-info">
                                        Run
                                    </button>
                                </form>
                            </div>
                        </div>
                    </div>

                    <div className="col-lg-5">
                        <div className="card">
                            <div className="card-header d-flex justify-content-between align-items-center">
                                <h3 className="card-title">Debug Diagnostics (pihole -d)</h3>
                                <button type="button" className="btn btn-sm btn-primary" onClick={handleFetchDebugReport}>
                                    Generate Report
                                </button>
                            </div>
                            <div className="card-body">
                                {debugReport ? (
                                    <pre
                                        className="p-3 rounded"
                                        style={{
                                            backgroundColor: '#070b16',
                                            color: '#d2e2ff',
                                            fontSize: '0.78rem',
                                            whiteSpace: 'pre-wrap',
                                        }}>
                                        {debugReport.report}
                                    </pre>
                                ) : (
                                    <p className="text-muted">
                                        Click &quot;Generate Report&quot; to run a full Pi-hole style system, DNS, and filter health check.
                                    </p>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {activeTab === 'gravity' && (
                <div className="row row-cards">
                    <div className="col-lg-12">
                        <div className="card">
                            <div className="card-header">
                                <h3 className="card-title">Gravity Hub — Popular Pi-hole &amp; AdGuard Blocklists</h3>
                            </div>
                            <div className="card-body">
                                <div className="row">
                                    {GRAVITY_PRESETS.map((preset) => (
                                        <div className="col-md-6 mb-3" key={preset.url}>
                                            <div className="p-3 border rounded d-flex justify-content-between align-items-center" style={{ gap: '12px' }}>
                                                <div>
                                                    <div style={{ fontWeight: 600 }}>{preset.name}</div>
                                                    <div className="text-muted" style={{ fontSize: '0.82rem' }}>{preset.desc}</div>
                                                </div>
                                                <button type="button" className="btn btn-sm btn-outline-success" style={{ flexShrink: 0 }} onClick={() => handleAddPresetList(preset)}>
                                                    + Add List
                                                </button>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="col-lg-12">
                        <div className="card">
                            <div className="card-header d-flex justify-content-between align-items-center">
                                <h3 className="card-title">Live DNS Tail (pihole -t)</h3>
                                <div className="d-flex align-items-center" style={{ gap: '8px' }}>
                                    <button type="button" className={`btn btn-sm ${tailEnabled ? 'btn-success' : 'btn-outline-secondary'}`} onClick={() => setTailEnabled((v) => !v)}>
                                        {tailEnabled ? 'Live: ON' : 'Live: PAUSED'}
                                    </button>
                                    <button type="button" className="btn btn-sm btn-outline-primary" onClick={loadTailLogs}>
                                        Refresh Now
                                    </button>
                                </div>
                            </div>
                            <div className="table-responsive">
                                <table className="table card-table table-vcenter text-nowrap">
                                    <thead>
                                        <tr>
                                            <th>Time</th>
                                            <th>Client</th>
                                            <th>Type</th>
                                            <th>Domain</th>
                                            <th>Status</th>
                                            <th>Quick Action</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {tailLogs.length === 0 ? (
                                            <tr>
                                                <td colSpan={6} className="text-center text-muted">
                                                    No recent DNS queries yet.
                                                </td>
                                            </tr>
                                        ) : (
                                            tailLogs.map((entry, idx) => {
                                                const domain = entry.question?.name || '-';
                                                const blocked = isBlockedReason(entry.reason);
                                                return (
                                                    <tr key={`${entry.time}-${domain}-${idx}`}>
                                                        <td>{new Date(entry.time).toLocaleTimeString()}</td>
                                                        <td><code>{entry.client || '-'}</code></td>
                                                        <td>{entry.question?.type || '-'}</td>
                                                        <td><strong>{domain}</strong></td>
                                                        <td>
                                                            <span className={`badge ${blocked ? 'badge-danger' : entry.cached ? 'badge-info' : 'badge-success'}`}>
                                                                {entry.reason || (entry.cached ? 'Cached' : 'Allowed')}
                                                            </span>
                                                        </td>
                                                        <td>
                                                            {domain !== '-' && (
                                                                <div className="d-flex" style={{ gap: '4px' }}>
                                                                    <button type="button" className="btn btn-xs btn-outline-danger" onClick={() => handleQuickRule('block', domain)}>
                                                                        Block
                                                                    </button>
                                                                    <button type="button" className="btn btn-xs btn-outline-success" onClick={() => handleQuickRule('allow', domain)}>
                                                                        Allow
                                                                    </button>
                                                                </div>
                                                            )}
                                                        </td>
                                                    </tr>
                                                );
                                            })
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </>
    );
};

export default PiholeTools;
