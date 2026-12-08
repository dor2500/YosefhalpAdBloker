import React, { useCallback, useEffect, useRef, useState } from 'react';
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
    cname?: string;
    ip_addrs?: string[];
}

interface QueryLogEntry {
    time: string;
    question?: {
        name?: string;
        type?: string;
    };
    client?: string;
    reason?: string;
    status?: string;
    cached?: boolean;
    elapsedMs?: string;
}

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
    { label: 'Smart TV Telemetry (Samsung/LG/Vizio)', pattern: '/^(ads|telemetry|logging|metrics)\\..*(samsung|lge|vizio)\\./' },
    { label: 'TikTok / ByteDance Trackers', pattern: '/.*(tiktokv|byteoversea|ibytedtos)\\.com$/' },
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

    // Live Tail (pihole -t)
    const [tailEnabled, setTailEnabled] = useState(true);
    const [tailLogs, setTailLogs] = useState<QueryLogEntry[]>([]);
    const fileInputRef = useRef<HTMLInputElement | null>(null);

    const notify = (type: 'success' | 'danger' | 'info', text: string) => {
        setBannerMsg({ type, text });
    };

    const loadSystemInfo = useCallback(async () => {
        try {
            const res = await fetch('control/pihole/system_info');
            if (res.ok) {
                const data = await res.json();
                setSysInfo(data);
            }
        } catch {
            // ignore transient errors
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
            // ignore transient errors
        }
    }, []);

    useEffect(() => {
        loadSystemInfo();
        loadTailLogs();
    }, [loadSystemInfo, loadTailLogs]);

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
            if (!res.ok) {
                throw new Error(await res.text());
            }
            const data = await res.json();
            setInspectResult(data);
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
            if (!res.ok) {
                throw new Error(await res.text());
            }
            const data = await res.json();
            notify(
                'success',
                data.added
                    ? `Rule added: ${data.rule}`
                    : `Rule already active: ${data.rule}`,
            );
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
                body: JSON.stringify({
                    name: preset.name,
                    url: preset.url,
                    whitelist: false,
                }),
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
            notify(
                'success',
                `Teleporter restore complete: ${data.imported_rules} custom rules applied.`,
            );
            loadSystemInfo();
        } catch (err: any) {
            notify('danger', `Teleporter import failed: ${err?.message || 'Invalid backup file'}`);
        } finally {
            e.target.value = '';
        }
    };

    const isBlockedReason = (reason?: string) =>
        Boolean(reason && reason.toLowerCase().includes('filtered'));

    return (
        <>
            <PageTitle title="YosefhalpAdBloker — Pi-hole Tools" />

            {bannerMsg && (
                <div className={`alert alert-${bannerMsg.type} alert-dismissible`} role="alert">
                    {bannerMsg.text}
                    <button
                        type="button"
                        className="close"
                        aria-label="Close"
                        onClick={() => setBannerMsg(null)}>
                        <span aria-hidden="true">&times;</span>
                    </button>
                </div>
            )}

            {/* YosefhalpAdBloker System Telemetry Banner */}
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
                                    YosefhalpAdBloker Power Suite
                                </h3>
                                <div className="mt-1" style={{ color: 'rgba(255,255,255,0.8)', fontSize: '0.88rem' }}>
                                    {sysInfo
                                        ? `v${sysInfo.version} • ${sysInfo.os}/${sysInfo.arch} • ${sysInfo.go_version} • Uptime: ${formatUptime(sysInfo.uptime_seconds)}`
                                        : 'Loading system telemetry...'}
                                </div>
                            </div>
                        </div>

                        <div className="d-flex flex-wrap" style={{ gap: '8px' }}>
                            <button type="button" className="btn btn-sm btn-info" onClick={handleFlushCache}>
                                Flush DNS Cache
                            </button>
                            <button type="button" className="btn btn-sm btn-success" onClick={handleRefreshGravity}>
                                Update Gravity Lists
                            </button>
                        </div>
                    </div>

                    {sysInfo && (
                        <div className="row mt-4 text-center">
                            <div className="col-6 col-md-3 mb-2">
                                <div className="p-2 rounded" style={{ background: 'rgba(255,255,255,0.08)' }}>
                                    <div style={{ fontSize: '1.25rem', fontWeight: 700 }}>{sysInfo.filters_count}</div>
                                    <div style={{ fontSize: '0.78rem', opacity: 0.8 }}>Active Blocklists</div>
                                </div>
                            </div>
                            <div className="col-6 col-md-3 mb-2">
                                <div className="p-2 rounded" style={{ background: 'rgba(255,255,255,0.08)' }}>
                                    <div style={{ fontSize: '1.25rem', fontWeight: 700 }}>{sysInfo.user_rules_count}</div>
                                    <div style={{ fontSize: '0.78rem', opacity: 0.8 }}>Custom / Regex Rules</div>
                                </div>
                            </div>
                            <div className="col-6 col-md-3 mb-2">
                                <div className="p-2 rounded" style={{ background: 'rgba(255,255,255,0.08)' }}>
                                    <div style={{ fontSize: '1.25rem', fontWeight: 700 }}>{sysInfo.mem_alloc_mb} MB</div>
                                    <div style={{ fontSize: '0.78rem', opacity: 0.8 }}>Memory ({sysInfo.num_cpu} CPUs)</div>
                                </div>
                            </div>
                            <div className="col-6 col-md-3 mb-2">
                                <div className="p-2 rounded" style={{ background: 'rgba(255,255,255,0.08)' }}>
                                    <div style={{ fontSize: '1.25rem', fontWeight: 700 }}>{sysInfo.num_goroutine}</div>
                                    <div style={{ fontSize: '0.78rem', opacity: 0.8 }}>Active Goroutines</div>
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            </div>

            <div className="row row-cards">
                {/* 1. Domain Query Inspector (pihole -q) */}
                <div className="col-lg-6">
                    <div className="card">
                        <div className="card-header">
                            <h3 className="card-title">Domain Inspector (pihole -q)</h3>
                        </div>
                        <div className="card-body">
                            <p className="text-muted">
                                Check which blocklist, allowlist, or custom rule matches a domain without sending a real DNS request.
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
                                            <span
                                                className={`badge ${
                                                    isBlockedReason(inspectResult.reason)
                                                        ? 'badge-danger'
                                                        : 'badge-success'
                                                }`}>
                                                {inspectResult.reason || 'NotFilteredNotFound'}
                                            </span>
                                        </div>
                                        <div className="d-flex" style={{ gap: '6px' }}>
                                            <button
                                                type="button"
                                                className="btn btn-xs btn-outline-danger"
                                                onClick={() => handleQuickRule('block', inspectDomain)}>
                                                Block
                                            </button>
                                            <button
                                                type="button"
                                                className="btn btn-xs btn-outline-success"
                                                onClick={() => handleQuickRule('allow', inspectDomain)}>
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
                                    {inspectResult.rules && inspectResult.rules.length > 0 && (
                                        <div className="mt-2">
                                            <strong>All Matching Rules:</strong>
                                            <ul className="mb-0 mt-1 pl-4">
                                                {inspectResult.rules.map((r, idx) => (
                                                    <li key={idx}>
                                                        <code>{r.text}</code> (List #{r.filter_list_id})
                                                    </li>
                                                ))}
                                            </ul>
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                {/* 2. Teleporter (Backup & Restore) & Quick Regex */}
                <div className="col-lg-6">
                    <div className="card">
                        <div className="card-header">
                            <h3 className="card-title">Teleporter (Backup &amp; Restore)</h3>
                        </div>
                        <div className="card-body">
                            <p className="text-muted">
                                Export or restore your YosefhalpAdBloker custom rules, blocklists, rewrites, and DNS configuration as a portable JSON bundle.
                            </p>
                            <div className="d-flex flex-wrap mb-4" style={{ gap: '10px' }}>
                                <a
                                    href="control/pihole/teleporter/export"
                                    className="btn btn-outline-primary"
                                    download="yosefhalp-teleporter-backup.json">
                                    Export Teleporter Backup
                                </a>
                                <button
                                    type="button"
                                    className="btn btn-outline-secondary"
                                    onClick={() => fileInputRef.current?.click()}>
                                    Import Teleporter JSON
                                </button>
                                <input
                                    ref={fileInputRef}
                                    type="file"
                                    accept=".json,application/json"
                                    style={{ display: 'none' }}
                                    onChange={handleTeleporterImport}
                                />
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
                                    <button
                                        key={preset.label}
                                        type="button"
                                        className="btn btn-xs btn-outline-info"
                                        onClick={() => handleQuickRule('regex', preset.pattern)}>
                                        + {preset.label}
                                    </button>
                                ))}
                            </div>
                        </div>
                    </div>
                </div>

                {/* 3. Gravity Presets (One-Click Pi-hole Blocklists) */}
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
                                            <button
                                                type="button"
                                                className="btn btn-sm btn-outline-success"
                                                style={{ flexShrink: 0 }}
                                                onClick={() => handleAddPresetList(preset)}>
                                                + Add List
                                            </button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                </div>

                {/* 4. Live DNS Tail (pihole -t) */}
                <div className="col-lg-12">
                    <div className="card">
                        <div className="card-header d-flex justify-content-between align-items-center">
                            <h3 className="card-title">Live DNS Tail (pihole -t)</h3>
                            <div className="d-flex align-items-center" style={{ gap: '8px' }}>
                                <button
                                    type="button"
                                    className={`btn btn-sm ${tailEnabled ? 'btn-success' : 'btn-outline-secondary'}`}
                                    onClick={() => setTailEnabled((v) => !v)}>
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
                                                        <span
                                                            className={`badge ${
                                                                blocked
                                                                    ? 'badge-danger'
                                                                    : entry.cached
                                                                      ? 'badge-info'
                                                                      : 'badge-success'
                                                            }`}>
                                                            {entry.reason || (entry.cached ? 'Cached' : 'Allowed')}
                                                        </span>
                                                    </td>
                                                    <td>
                                                        {domain !== '-' && (
                                                            <div className="d-flex" style={{ gap: '4px' }}>
                                                                <button
                                                                    type="button"
                                                                    className="btn btn-xs btn-outline-danger"
                                                                    onClick={() => handleQuickRule('block', domain)}>
                                                                    Block
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    className="btn btn-xs btn-outline-success"
                                                                    onClick={() => handleQuickRule('allow', domain)}>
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
        </>
    );
};

export default PiholeTools;
