import React, { useCallback, useEffect, useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import classNames from 'classnames';
import {
    Area,
    AreaChart,
    CartesianGrid,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from 'recharts';

import { DISABLE_PROTECTION_TIMINGS, ONE_SECOND_IN_MS } from '../../helpers/constants';
import { msToSeconds, msToMinutes, msToHours } from '../../helpers/helpers';
import Loading from '../ui/Loading';
import Dropdown from '../ui/Dropdown';
import { AccessData, DashboardData, StatsData } from '../../initialState';
import './Dashboard.css';

interface DashboardProps {
    dashboard: DashboardData;
    stats: StatsData;
    access: AccessData;
    getStats: (...args: unknown[]) => unknown;
    getStatsConfig: (...args: unknown[]) => unknown;
    toggleProtection: (...args: unknown[]) => unknown;
    getClients: (...args: unknown[]) => unknown;
    getAccessList: () => (dispatch: any) => void;
}

interface SystemInfo {
    version: string;
    os: string;
    arch: string;
    uptime_seconds: number;
    mem_alloc_mb: number;
    num_cpu: number;
    filters_count: number;
    user_rules_count: number;
}

interface ShieldState {
    id: string;
    name: string;
    enabled: boolean;
    domains: string[];
}

interface HomeDevice {
    ip: string;
    mac: string;
    type: string;
}

interface QueryLogEntry {
    time: string;
    question?: { name?: string; type?: string };
    client?: string;
    reason?: string;
    cached?: boolean;
}

const Dashboard = ({
    getAccessList,
    getStats,
    getStatsConfig,
    dashboard: { protectionEnabled, processingProtection, protectionDisabledDuration },
    toggleProtection,
    stats,
    access,
}: DashboardProps) => {
    const { t, i18n } = useTranslation();
    const isHe = i18n.language === 'he';

    const [sysInfo, setSysInfo] = useState<SystemInfo | null>(null);
    const [shields, setShields] = useState<ShieldState[]>([]);
    const [devices, setDevices] = useState<HomeDevice[]>([]);
    const [liveLogs, setLiveLogs] = useState<QueryLogEntry[]>([]);
    const [bedtimeActive, setBedtimeActive] = useState(false);

    const [inspectDomain, setInspectDomain] = useState('doubleclick.net');
    const [inspectResult, setInspectResult] = useState<{ reason?: string; rule?: string } | null>(null);
    const [toastMsg, setToastMsg] = useState<string | null>(null);

    const loadUnifiedData = useCallback(async () => {
        try {
            const [sysRes, shRes, devRes, logRes, bedRes] = await Promise.all([
                fetch('control/pihole/system_info'),
                fetch('control/pihole/shields'),
                fetch('control/pihole/home_devices'),
                fetch('control/querylog?limit=6'),
                fetch('control/pihole/bedtime'),
            ]);
            if (sysRes.ok) setSysInfo(await sysRes.json());
            if (shRes.ok) setShields(await shRes.json());
            if (devRes.ok) setDevices(await devRes.json());
            if (logRes.ok) {
                const lData = await logRes.json();
                setLiveLogs(Array.isArray(lData.data) ? lData.data : []);
            }
            if (bedRes.ok) {
                const bData = await bedRes.json();
                setBedtimeActive(Boolean(bData.active));
            }
        } catch {
            // ignore transient fetch errors
        }
    }, []);

    const getAllStats = useCallback(() => {
        getAccessList();
        getStats();
        getStatsConfig();
        loadUnifiedData();
    }, [getAccessList, getStats, getStatsConfig, loadUnifiedData]);

    useEffect(() => {
        getAllStats();
    }, []);

    const showToast = (msg: string) => {
        setToastMsg(msg);
        window.setTimeout(() => setToastMsg(null), 4000);
    };

    const handleInspect = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!inspectDomain.trim()) return;
        const res = await fetch(
            `control/filtering/check_host?name=${encodeURIComponent(inspectDomain.trim())}&qtype=A`,
        );
        if (res.ok) setInspectResult(await res.json());
    };

    const handleQuickRule = async (action: 'block' | 'allow', domain: string) => {
        const res = await fetch('control/pihole/quick_rule', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action, domain }),
        });
        if (res.ok) {
            const d = await res.json();
            showToast(`${d.added ? (isHe ? 'נוסף:' : 'Added:') : isHe ? 'כבר קיים:' : 'Active:'} ${d.rule}`);
            loadUnifiedData();
        }
    };

    const handleToggleShield = async (id: string, enabled: boolean) => {
        const res = await fetch('control/pihole/shields/toggle', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id, enabled }),
        });
        if (res.ok) {
            loadUnifiedData();
            showToast(isHe ? `מגן "${id}" עודכן` : `Shield "${id}" ${enabled ? 'enabled' : 'disabled'}`);
        }
    };

    const handleBedtime = async (enable: boolean, minutes = 30) => {
        const res = await fetch('control/pihole/bedtime/set', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ enable, minutes }),
        });
        if (res.ok) {
            const d = await res.json();
            setBedtimeActive(Boolean(d.active));
            showToast(
                enable
                    ? isHe
                        ? `מצב שעת שינה הופעל ל-${minutes} דקות`
                        : `Bedtime Mode active for ${minutes}m`
                    : isHe
                      ? 'מצב שעת שינה כובה'
                      : 'Bedtime Mode disabled',
            );
        }
    };

    const handleWOL = async (mac: string) => {
        const res = await fetch('control/pihole/wol', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ mac }),
        });
        if (res.ok) {
            showToast(isHe ? `חבילת WoL נשלחה אל ${mac}` : `WoL magic packet sent to ${mac}`);
        }
    };

    const handleFlushCache = async () => {
        const res = await fetch('control/cache_clear', { method: 'POST' });
        if (res.ok) showToast(isHe ? 'מטמון ה-DNS נוקה בהצלחה' : 'DNS cache flushed');
    };

    const DISABLE_PROTECTION_ITEMS = [
        {
            text: t('disable_for_seconds', { count: msToSeconds(DISABLE_PROTECTION_TIMINGS.HALF_MINUTE) }),
            disableTime: DISABLE_PROTECTION_TIMINGS.HALF_MINUTE,
        },
        {
            text: t('disable_for_minutes', { count: msToMinutes(DISABLE_PROTECTION_TIMINGS.MINUTE) }),
            disableTime: DISABLE_PROTECTION_TIMINGS.MINUTE,
        },
        {
            text: t('disable_for_minutes', { count: msToMinutes(DISABLE_PROTECTION_TIMINGS.TEN_MINUTES) }),
            disableTime: DISABLE_PROTECTION_TIMINGS.TEN_MINUTES,
        },
        {
            text: t('disable_for_hours', { count: msToHours(DISABLE_PROTECTION_TIMINGS.HOUR) }),
            disableTime: DISABLE_PROTECTION_TIMINGS.HOUR,
        },
        {
            text: t('disable_until_tomorrow'),
            disableTime: DISABLE_PROTECTION_TIMINGS.TOMORROW,
        },
    ];

    const statsProcessing = stats.processingStats || stats.processingGetConfig || access.processing;
    const totalBlocked =
        stats.numBlockedFiltering + stats.numReplacedSafebrowsing + stats.numReplacedParental;
    const blockPercent =
        stats.numDnsQueries > 0 ? Math.round((totalBlocked / stats.numDnsQueries) * 1000) / 10 : 0;

    // Build timeline chart data from stats arrays
    const chartLen = Math.max(stats.dnsQueries?.length || 0, 12);
    const chartData = Array.from({ length: chartLen }, (_, idx) => {
        const q = stats.dnsQueries?.[idx] ?? 0;
        const b =
            (stats.blockedFiltering?.[idx] ?? 0) +
            (stats.replacedSafebrowsing?.[idx] ?? 0) +
            (stats.replacedParental?.[idx] ?? 0);
        return {
            slot: `${idx + 1}`,
            queries: q,
            blocked: b,
        };
    });

    const maxBlockedCount = Math.max(...(stats.topBlockedDomains?.map((d) => d.count) || [1]), 1);

    const buttonClass = classNames('btn btn-sm dashboard-protection-button', {
        'btn-outline-danger': protectionEnabled,
        'btn-success': !protectionEnabled,
    });

    return (
        <>
            {/* Unified Command Top Bar */}
            <div className="d-flex flex-wrap align-items-center justify-content-between mb-4" style={{ gap: '12px' }}>
                <div className="d-flex align-items-center" style={{ gap: '14px' }}>
                    <img
                        src="assets/yosefhalp-logo.jpg"
                        alt="YosefhalpAdBloker"
                        style={{
                            width: '54px',
                            height: '54px',
                            borderRadius: '50%',
                            objectFit: 'cover',
                            border: '2.5px solid #22d3ee',
                            boxShadow: '0 0 18px rgba(34, 211, 238, 0.45)',
                        }}
                    />
                    <div>
                        <h2 className="m-0" style={{ fontWeight: 800, letterSpacing: '-0.02em', color: '#fff' }}>
                            {isHe ? 'מרכז שליטה מאוחד — YosefhalpAdBloker' : 'YosefhalpAdBloker Command OS'}
                        </h2>
                        <div style={{ fontSize: '0.82rem', color: '#94a3b8' }}>
                            {isHe
                                ? 'מנוע DNS מאוחד • מגיני קטגוריות • ניהול הבית • ניטור בזמן אמת'
                                : 'Unified DNS Engine • Category Shields • Home Control • Live Telemetry'}
                        </div>
                    </div>
                </div>

                <div className="d-flex flex-wrap align-items-center" style={{ gap: '8px' }}>
                    <div className="btn-group">
                        <button
                            type="button"
                            className={buttonClass}
                            onClick={() => toggleProtection(protectionEnabled)}
                            disabled={processingProtection}>
                            {protectionEnabled
                                ? isHe
                                    ? 'השהה הגנה'
                                    : 'Pause Shield'
                                : isHe
                                  ? 'הפעל הגנה'
                                  : 'Enable Shield'}
                        </button>
                        {protectionEnabled && (
                            <Dropdown
                                label=""
                                baseClassName="dropdown"
                                controlClassName="btn btn-sm btn-outline-danger dropdown-toggle"
                                disabled={processingProtection}>
                                {DISABLE_PROTECTION_ITEMS.map(({ text, disableTime }) => (
                                    <button
                                        key={disableTime}
                                        type="button"
                                        className="dropdown-item"
                                        onClick={() =>
                                            toggleProtection(protectionEnabled, disableTime + ONE_SECOND_IN_MS)
                                        }>
                                        {text}
                                    </button>
                                ))}
                            </Dropdown>
                        )}
                    </div>
                    {protectionDisabledDuration > 0 && (
                        <span className="badge badge-warning">
                            {Math.ceil(protectionDisabledDuration / 1000)}s
                        </span>
                    )}
                    <button type="button" className="btn btn-sm btn-info" onClick={handleFlushCache}>
                        {isHe ? 'נקה מטמון' : 'Flush Cache'}
                    </button>
                    <button type="button" className="btn btn-sm btn-outline-primary" onClick={getAllStats}>
                        {isHe ? 'רענן' : 'Refresh'}
                    </button>
                </div>
            </div>

            {toastMsg && (
                <div className="alert alert-info py-2 px-3 mb-3" role="alert">
                    {toastMsg}
                </div>
            )}

            {statsProcessing && <Loading />}

            {!statsProcessing && (
                <div className="row row-cards">
                    {/* Row 1: 4 Unified KPI Cards */}
                    <div className="col-sm-6 col-xl-3 mb-4">
                        <div className="card h-100" style={{ borderTop: '3px solid #38bdf8' }}>
                            <div className="card-body">
                                <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#38bdf8', letterSpacing: '0.06em' }}>
                                    {isHe ? 'שאילתות DNS (24ש׳)' : 'TOTAL DNS QUERIES'}
                                </div>
                                <div className="mt-2" style={{ fontSize: '2rem', fontWeight: 800, color: '#fff' }}>
                                    {stats.numDnsQueries.toLocaleString()}
                                </div>
                                <div className="mt-2" style={{ fontSize: '0.78rem', color: '#94a3b8' }}>
                                    {isHe ? `זמן עיבוד ממוצע: ${stats.avgProcessingTime} ms` : `Avg latency: ${stats.avgProcessingTime} ms`}
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="col-sm-6 col-xl-3 mb-4">
                        <div className="card h-100" style={{ borderTop: '3px solid #f43f5e' }}>
                            <div className="card-body">
                                <div className="d-flex justify-content-between align-items-center">
                                    <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#fb7185', letterSpacing: '0.06em' }}>
                                        {isHe ? 'איומים ופרסומות שנחסמו' : 'BLOCKED THREATS & ADS'}
                                    </span>
                                    <span className="badge badge-danger">{blockPercent}%</span>
                                </div>
                                <div className="mt-2" style={{ fontSize: '2rem', fontWeight: 800, color: '#fff' }}>
                                    {totalBlocked.toLocaleString()}
                                </div>
                                <div className="progress progress-sm mt-2" style={{ background: 'rgba(255,255,255,0.08)' }}>
                                    <div
                                        className="progress-bar bg-danger"
                                        style={{ width: `${Math.min(blockPercent, 100)}%` }}
                                    />
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="col-sm-6 col-xl-3 mb-4">
                        <div className="card h-100" style={{ borderTop: '3px solid #a78bfa' }}>
                            <div className="card-body">
                                <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#a78bfa', letterSpacing: '0.06em' }}>
                                    {isHe ? 'רשימות חסימה וחוקים' : 'GRAVITY & CUSTOM RULES'}
                                </div>
                                <div className="mt-2" style={{ fontSize: '2rem', fontWeight: 800, color: '#fff' }}>
                                    {sysInfo ? `${sysInfo.filters_count} / ${sysInfo.user_rules_count}` : '-'}
                                </div>
                                <div className="mt-2" style={{ fontSize: '0.78rem', color: '#94a3b8' }}>
                                    {isHe ? 'רשימות פעילות / חוקים ומגינים' : 'Active lists / Custom & Shield rules'}
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="col-sm-6 col-xl-3 mb-4">
                        <div className="card h-100" style={{ borderTop: '3px solid #10b981' }}>
                            <div className="card-body">
                                <div className="d-flex justify-content-between align-items-center">
                                    <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#34d399', letterSpacing: '0.06em' }}>
                                        {isHe ? 'בריאות מנוע ורשת' : 'ENGINE & SYSTEM'}
                                    </span>
                                    <span className={`badge ${protectionEnabled ? 'badge-success' : 'badge-danger'}`}>
                                        {protectionEnabled ? (isHe ? 'מוגן' : 'ONLINE') : isHe ? 'מושהה' : 'PAUSED'}
                                    </span>
                                </div>
                                <div className="mt-2" style={{ fontSize: '2rem', fontWeight: 800, color: '#fff' }}>
                                    {sysInfo ? `${sysInfo.mem_alloc_mb} MB` : '-'}
                                </div>
                                <div className="mt-2" style={{ fontSize: '0.78rem', color: '#94a3b8' }}>
                                    {sysInfo ? `${sysInfo.os}/${sysInfo.arch} • ${sysInfo.num_cpu} CPUs` : 'Loading...'}
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Row 2: Unified Traffic Chart + Quick Domain Inspector */}
                    <div className="col-lg-8 mb-4">
                        <div className="card h-100">
                            <div className="card-header d-flex justify-content-between align-items-center">
                                <h3 className="card-title">
                                    {isHe ? 'תעבורת DNS וחסימות בזמן אמת' : 'Live DNS Traffic & Threat Mitigation'}
                                </h3>
                                <span style={{ fontSize: '0.78rem', color: '#94a3b8' }}>
                                    {isHe ? 'שאילתות (כחול) מול חסימות (אדום)' : 'Queries (Cyan) vs Blocked (Rose)'}
                                </span>
                            </div>
                            <div className="card-body" style={{ height: '260px' }}>
                                <ResponsiveContainer width="100%" height="100%">
                                    <AreaChart data={chartData} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                                        <defs>
                                            <linearGradient id="qGrad" x1="0" y1="0" x2="0" y2="1">
                                                <stop offset="5%" stopColor="#38bdf8" stopOpacity={0.45} />
                                                <stop offset="95%" stopColor="#38bdf8" stopOpacity={0} />
                                            </linearGradient>
                                            <linearGradient id="bGrad" x1="0" y1="0" x2="0" y2="1">
                                                <stop offset="5%" stopColor="#f43f5e" stopOpacity={0.5} />
                                                <stop offset="95%" stopColor="#f43f5e" stopOpacity={0} />
                                            </linearGradient>
                                        </defs>
                                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                                        <XAxis dataKey="slot" stroke="#64748b" fontSize={11} />
                                        <YAxis stroke="#64748b" fontSize={11} allowDecimals={false} />
                                        <Tooltip
                                            contentStyle={{
                                                backgroundColor: '#0f172a',
                                                border: '1px solid rgba(56,189,248,0.35)',
                                                borderRadius: '10px',
                                                color: '#fff',
                                            }}
                                        />
                                        <Area type="monotone" dataKey="queries" stroke="#38bdf8" strokeWidth={2} fillOpacity={1} fill="url(#qGrad)" />
                                        <Area type="monotone" dataKey="blocked" stroke="#f43f5e" strokeWidth={2} fillOpacity={1} fill="url(#bGrad)" />
                                    </AreaChart>
                                </ResponsiveContainer>
                            </div>
                        </div>
                    </div>

                    <div className="col-lg-4 mb-4">
                        <div className="card h-100">
                            <div className="card-header d-flex justify-content-between align-items-center">
                                <h3 className="card-title">{isHe ? 'בודק דומיינים וחסימה מהירה' : 'Quick Domain Inspector'}</h3>
                                <RouterLink to="/pihole-tools" className="btn btn-xs btn-outline-info">
                                    {isHe ? 'מורחב' : 'Full Suite'}
                                </RouterLink>
                            </div>
                            <div className="card-body d-flex flex-column justify-content-between">
                                <form onSubmit={handleInspect} className="d-flex" style={{ gap: '6px' }}>
                                    <input
                                        type="text"
                                        className="form-control form-control-sm"
                                        value={inspectDomain}
                                        onChange={(e) => setInspectDomain(e.target.value)}
                                        placeholder="doubleclick.net"
                                    />
                                    <button type="submit" className="btn btn-sm btn-primary" style={{ whiteSpace: 'nowrap' }}>
                                        {isHe ? 'בדוק' : 'Inspect'}
                                    </button>
                                </form>

                                {inspectResult && (
                                    <div className="mt-2 p-2 rounded border">
                                        <span className="badge badge-info">{inspectResult.reason || 'Allowed'}</span>
                                        {inspectResult.rule && (
                                            <div className="mt-1" style={{ fontSize: '0.78rem' }}>
                                                <code>{inspectResult.rule}</code>
                                            </div>
                                        )}
                                    </div>
                                )}

                                <div className="d-flex mt-3" style={{ gap: '8px' }}>
                                    <button
                                        type="button"
                                        className="btn btn-sm btn-outline-danger flex-fill"
                                        onClick={() => handleQuickRule('block', inspectDomain)}>
                                        {isHe ? 'חסום דומיין' : 'Block Domain'}
                                    </button>
                                    <button
                                        type="button"
                                        className="btn btn-sm btn-outline-success flex-fill"
                                        onClick={() => handleQuickRule('allow', inspectDomain)}>
                                        {isHe ? 'התר דומיין' : 'Allow Domain'}
                                    </button>
                                </div>

                                <hr className="my-3" />

                                <div className="d-flex justify-content-between align-items-center">
                                    <div>
                                        <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>
                                            {isHe ? 'מצב שעת שינה / פוקוס' : 'Bedtime & Study Mode'}
                                        </div>
                                        <div style={{ fontSize: '0.75rem', color: '#94a3b8' }}>
                                            {bedtimeActive
                                                ? isHe
                                                    ? 'פעיל כרגע'
                                                    : 'Active right now'
                                                : isHe
                                                  ? 'חסימה זמנית לרשת'
                                                  : 'Timed network focus'}
                                        </div>
                                    </div>
                                    <div className="d-flex" style={{ gap: '4px' }}>
                                        <button type="button" className="btn btn-xs btn-outline-warning" onClick={() => handleBedtime(true, 30)}>
                                            30m
                                        </button>
                                        <button type="button" className="btn btn-xs btn-outline-warning" onClick={() => handleBedtime(true, 60)}>
                                            1h
                                        </button>
                                        {bedtimeActive && (
                                            <button type="button" className="btn btn-xs btn-success" onClick={() => handleBedtime(false, 0)}>
                                                {isHe ? 'כבה' : 'Off'}
                                            </button>
                                        )}
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Row 3: Category Shields + LAN Devices & WoL */}
                    <div className="col-lg-6 mb-4">
                        <div className="card h-100">
                            <div className="card-header d-flex justify-content-between align-items-center">
                                <h3 className="card-title">{isHe ? 'מגיני קטגוריות בלחיצה' : 'Category Shields'}</h3>
                                <RouterLink to="/pihole-tools?tab=shields" className="btn btn-xs btn-outline-primary">
                                    {isHe ? 'נהל הכל' : 'Manage'}
                                </RouterLink>
                            </div>
                            <div className="card-body">
                                <div className="d-flex flex-column" style={{ gap: '10px' }}>
                                    {shields.map((sh) => (
                                        <div
                                            key={sh.id}
                                            className="p-2 px-3 rounded border d-flex justify-content-between align-items-center">
                                            <div>
                                                <strong style={{ fontSize: '0.88rem' }}>{sh.name}</strong>
                                                <div style={{ fontSize: '0.74rem', color: '#94a3b8' }}>
                                                    {sh.domains.slice(0, 4).join(', ')}
                                                </div>
                                            </div>
                                            <button
                                                type="button"
                                                className={`btn btn-xs ${sh.enabled ? 'btn-danger' : 'btn-outline-info'}`}
                                                style={{ whiteSpace: 'nowrap' }}
                                                onClick={() => handleToggleShield(sh.id, !sh.enabled)}>
                                                {sh.enabled ? (isHe ? 'חוסם (כבה)' : 'BLOCKING') : isHe ? 'הפעל מגן' : 'Enable'}
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="col-lg-6 mb-4">
                        <div className="card h-100">
                            <div className="card-header d-flex justify-content-between align-items-center">
                                <h3 className="card-title">{isHe ? 'מכשירים בבית + Wake-on-LAN' : 'Home LAN Devices & Wake-on-LAN'}</h3>
                                <RouterLink to="/pihole-tools?tab=home" className="btn btn-xs btn-outline-warning">
                                    {isHe ? 'כל המכשירים' : 'All Devices'}
                                </RouterLink>
                            </div>
                            <div className="table-responsive">
                                <table className="table card-table table-vcenter text-nowrap">
                                    <thead>
                                        <tr>
                                            <th>IP</th>
                                            <th>MAC</th>
                                            <th>{isHe ? 'הדלקה' : 'Action'}</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {devices.length === 0 ? (
                                            <tr>
                                                <td colSpan={3} className="text-center text-muted">
                                                    {isHe ? 'לא זוהו מכשירים ב-ARP.' : 'No LAN devices detected.'}
                                                </td>
                                            </tr>
                                        ) : (
                                            devices.slice(0, 5).map((dev) => (
                                                <tr key={`${dev.ip}-${dev.mac}`}>
                                                    <td><strong>{dev.ip}</strong></td>
                                                    <td><code>{dev.mac}</code></td>
                                                    <td>
                                                        <button
                                                            type="button"
                                                            className="btn btn-xs btn-outline-warning"
                                                            onClick={() => handleWOL(dev.mac)}>
                                                            {isHe ? 'הדלק (WoL)' : 'Wake'}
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

                    {/* Row 4: Top Blocked + Live DNS Stream */}
                    <div className="col-lg-5 mb-4">
                        <div className="card h-100">
                            <div className="card-header">
                                <h3 className="card-title">{isHe ? 'הדומיינים החסומים ביותר' : 'Top Blocked Domains'}</h3>
                            </div>
                            <div className="card-body">
                                {!stats.topBlockedDomains || stats.topBlockedDomains.length === 0 ? (
                                    <div className="text-muted text-center py-4">
                                        {isHe ? 'אין נתוני חסימות עדיין' : 'No blocked domains recorded yet.'}
                                    </div>
                                ) : (
                                    stats.topBlockedDomains.slice(0, 6).map((item) => (
                                        <div key={item.name} className="mb-3">
                                            <div className="d-flex justify-content-between" style={{ fontSize: '0.84rem' }}>
                                                <span>{item.name}</span>
                                                <strong>{item.count}</strong>
                                            </div>
                                            <div className="progress progress-xs mt-1" style={{ background: 'rgba(255,255,255,0.08)' }}>
                                                <div
                                                    className="progress-bar bg-danger"
                                                    style={{ width: `${Math.round((item.count / maxBlockedCount) * 100)}%` }}
                                                />
                                            </div>
                                        </div>
                                    ))
                                )}
                            </div>
                        </div>
                    </div>

                    <div className="col-lg-7 mb-4">
                        <div className="card h-100">
                            <div className="card-header d-flex justify-content-between align-items-center">
                                <h3 className="card-title">{isHe ? 'זרם שאילתות DNS חי' : 'Live DNS Query Stream'}</h3>
                                <RouterLink to="/logs" className="btn btn-xs btn-outline-primary">
                                    {isHe ? 'יומן מלא' : 'Full Log'}
                                </RouterLink>
                            </div>
                            <div className="table-responsive">
                                <table className="table card-table table-vcenter text-nowrap">
                                    <thead>
                                        <tr>
                                            <th>{isHe ? 'שעה' : 'Time'}</th>
                                            <th>{isHe ? 'לקוח' : 'Client'}</th>
                                            <th>{isHe ? 'דומיין' : 'Domain'}</th>
                                            <th>{isHe ? 'סטטוס' : 'Status'}</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {liveLogs.length === 0 ? (
                                            <tr>
                                                <td colSpan={4} className="text-center text-muted">
                                                    {isHe ? 'ממתין לשאילתות DNS...' : 'Waiting for DNS queries...'}
                                                </td>
                                            </tr>
                                        ) : (
                                            liveLogs.map((entry, idx) => (
                                                <tr key={`${entry.time}-${idx}`}>
                                                    <td>{new Date(entry.time).toLocaleTimeString()}</td>
                                                    <td><code>{entry.client || '-'}</code></td>
                                                    <td><strong>{entry.question?.name || '-'}</strong></td>
                                                    <td>
                                                        <span
                                                            className={`badge ${
                                                                entry.reason?.toLowerCase().includes('filtered')
                                                                    ? 'badge-danger'
                                                                    : entry.cached
                                                                      ? 'badge-info'
                                                                      : 'badge-success'
                                                            }`}>
                                                            {entry.reason || (entry.cached ? 'Cached' : 'Allowed')}
                                                        </span>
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
        </>
    );
};

export default Dashboard;
