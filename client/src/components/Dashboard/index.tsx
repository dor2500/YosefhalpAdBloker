import React, { useEffect } from 'react';

import { HashLink as Link } from 'react-router-hash-link';
import { Link as RouterLink } from 'react-router-dom';
import { Trans, useTranslation } from 'react-i18next';
import classNames from 'classnames';

import Statistics from './Statistics';
import Counters from './Counters';
import Clients from './Clients';
import QueriedDomains from './QueriedDomains';
import BlockedDomains from './BlockedDomains';
import { DISABLE_PROTECTION_TIMINGS, ONE_SECOND_IN_MS, SETTINGS_URLS, TIME_UNITS } from '../../helpers/constants';
import { msToSeconds, msToMinutes, msToHours, msToDays } from '../../helpers/helpers';

import PageTitle from '../ui/PageTitle';

import Loading from '../ui/Loading';
import './Dashboard.css';

import Dropdown from '../ui/Dropdown';
import UpstreamResponses from './UpstreamResponses';

import UpstreamAvgTime from './UpstreamAvgTime';
import { AccessData, DashboardData, StatsData } from '../../initialState';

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

    const getAllStats = () => {
        getAccessList();
        getStats();
        getStatsConfig();
    };

    useEffect(() => {
        getAllStats();
    }, []);
    const getSubtitle = () => {
        if (!stats.enabled) {
            return t('stats_disabled_short');
        }

        const msIn7Days = 604800000;

        if (stats.timeUnits === TIME_UNITS.HOURS && stats.interval === msIn7Days) {
            return t('for_last_days', { count: msToDays(stats.interval) });
        }

        return stats.timeUnits === TIME_UNITS.HOURS
            ? t('for_last_hours', { count: msToHours(stats.interval) })
            : t('for_last_days', { count: msToDays(stats.interval) });
    };

    const buttonClass = classNames('btn btn-sm dashboard-protection-button', {
        'btn-gray': protectionEnabled,
        'btn-success': !protectionEnabled,
    });

    const refreshButton = (
        <button
            type="button"
            className="btn btn-icon btn-outline-primary btn-sm"
            title={t('refresh_btn')}
            onClick={() => getAllStats()}>
            <svg className="icons icon12">
                <use xlinkHref="#refresh" />
            </svg>
        </button>
    );

    const statsProcessing = stats.processingStats || stats.processingGetConfig || access.processing;

    const subtitle = getSubtitle();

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

    const getDisableProtectionItems = () =>
        Object.values(DISABLE_PROTECTION_ITEMS).map((item: any, index: any) => (
            <div
                key={`disable_timings_${index}`}
                className="dropdown-item"
                onClick={() => {
                    toggleProtection(protectionEnabled, item.disableTime - ONE_SECOND_IN_MS);
                }}>
                {item.text}
            </div>
        ));

    const getRemaningTimeText = (milliseconds: any) => {
        if (!milliseconds) {
            return '';
        }

        const date = new Date(milliseconds);
        const hh = date.getUTCHours();
        const mm = `0${date.getUTCMinutes()}`.slice(-2);
        const ss = `0${date.getUTCSeconds()}`.slice(-2);
        const formattedHH = `0${hh}`.slice(-2);

        return hh ? `${formattedHH}:${mm}:${ss}` : `${mm}:${ss}`;
    };

    const getProtectionBtnText = (status: any) => (status ? t('disable_protection') : t('enable_protection'));

    return (
        <>
            <PageTitle title={t('dashboard')} containerClass="page-title--dashboard">
                <div className="page-title__protection">
                    <button
                        type="button"
                        className={buttonClass}
                        onClick={() => {
                            toggleProtection(protectionEnabled);
                        }}
                        disabled={processingProtection}>
                        {protectionDisabledDuration
                            ? `${t('enable_protection_timer', { time: getRemaningTimeText(protectionDisabledDuration) })}`
                            : getProtectionBtnText(protectionEnabled)}
                    </button>

                    {protectionEnabled && (
                        <Dropdown
                            label=""
                            baseClassName="dropdown-protection"
                            icon="arrow-down"
                            controlClassName="dropdown-protection__toggle"
                            menuClassName="dropdown-menu dropdown-menu-arrow dropdown-menu--protection">
                            {getDisableProtectionItems()}
                        </Dropdown>
                    )}
                </div>

                <button type="button" className="btn btn-outline-primary btn-sm" onClick={getAllStats}>
                    <Trans>refresh_statics</Trans>
                </button>
            </PageTitle>

            {statsProcessing && <Loading />}

            {!statsProcessing && (
                <div className="row row-cards dashboard">
                    {/* Bento Hero Row */}
                    <div className="col-lg-7 mb-4">
                        <div
                            className="card h-100"
                            style={{
                                background:
                                    'linear-gradient(135deg, rgba(16, 24, 48, 0.92) 0%, rgba(30, 27, 75, 0.88) 100%)',
                                border: '1px solid rgba(56, 189, 248, 0.35)',
                                position: 'relative',
                                overflow: 'hidden',
                            }}>
                            <img
                                src="assets/yosefhalp-logo.jpg"
                                alt=""
                                aria-hidden="true"
                                style={{
                                    position: 'absolute',
                                    right: isHe ? 'auto' : '-25px',
                                    left: isHe ? '-25px' : 'auto',
                                    top: '50%',
                                    transform: 'translateY(-50%)',
                                    width: '210px',
                                    height: '210px',
                                    borderRadius: '50%',
                                    opacity: 0.12,
                                    pointerEvents: 'none',
                                    objectFit: 'cover',
                                }}
                            />
                            <div className="card-body d-flex flex-column justify-content-between" style={{ position: 'relative', zIndex: 1, gap: '16px' }}>
                                <div className="d-flex align-items-center" style={{ gap: '18px' }}>
                                    <img
                                        src="assets/yosefhalp-logo.jpg"
                                        alt="YosefhalpAdBloker"
                                        style={{
                                            width: '78px',
                                            height: '78px',
                                            borderRadius: '50%',
                                            objectFit: 'cover',
                                            border: '3px solid #22d3ee',
                                            boxShadow: '0 0 22px rgba(34, 211, 238, 0.55)',
                                            flexShrink: 0,
                                        }}
                                    />
                                    <div>
                                        <div className="d-flex align-items-center flex-wrap" style={{ gap: '8px' }}>
                                            <h2 className="m-0" style={{ color: '#fff', fontWeight: 800, letterSpacing: '-0.02em' }}>
                                                YosefhalpAdBloker
                                            </h2>
                                            <span
                                                className="badge"
                                                style={{
                                                    background: protectionEnabled ? 'rgba(16, 185, 129, 0.22)' : 'rgba(239, 68, 68, 0.22)',
                                                    color: protectionEnabled ? '#34d399' : '#f87171',
                                                    border: `1px solid ${protectionEnabled ? '#10b981' : '#ef4444'}`,
                                                }}>
                                                {isHe
                                                    ? protectionEnabled
                                                        ? 'הגנת DNS פעילה'
                                                        : 'הגנה מושהית'
                                                    : protectionEnabled
                                                      ? 'SHIELD ONLINE'
                                                      : 'SHIELD PAUSED'}
                                            </span>
                                        </div>
                                        <p className="m-0 mt-2" style={{ color: '#cbd5e1', fontSize: '0.88rem' }}>
                                            {isHe
                                                ? 'מרכז שליטה רשתי: חסימת פרסומות, ניהול הבית (WoL + שעת שינה), מגיני קטגוריות, בדיקת מהירות DNS ו-Web CLI.'
                                                : 'Next-gen Home DNS Command OS: AdBlocking, Home Control (WoL + Bedtime), Category Shields, DNS Speed Benchmark & Web CLI.'}
                                        </p>
                                    </div>
                                </div>

                                <div className="d-flex flex-wrap" style={{ gap: '10px' }}>
                                    <div className="px-3 py-2 rounded" style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.08)' }}>
                                        <div style={{ fontSize: '0.72rem', color: '#94a3b8' }}>{isHe ? 'שאילתות DNS' : 'DNS QUERIES'}</div>
                                        <div style={{ fontSize: '1.15rem', fontWeight: 800, color: '#38bdf8' }}>{stats.numDnsQueries}</div>
                                    </div>
                                    <div className="px-3 py-2 rounded" style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.08)' }}>
                                        <div style={{ fontSize: '0.72rem', color: '#94a3b8' }}>{isHe ? 'נחסמו' : 'BLOCKED'}</div>
                                        <div style={{ fontSize: '1.15rem', fontWeight: 800, color: '#f43f5e' }}>{stats.numBlockedFiltering}</div>
                                    </div>
                                    <div className="px-3 py-2 rounded" style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.08)' }}>
                                        <div style={{ fontSize: '0.72rem', color: '#94a3b8' }}>{isHe ? 'מצב מערכת' : 'ENGINE'}</div>
                                        <div style={{ fontSize: '1.15rem', fontWeight: 800, color: '#a78bfa' }}>Cyber-Glass OS</div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Bento Quick Action Tiles */}
                    <div className="col-lg-5 mb-4">
                        <div className="row h-100">
                            <div className="col-6 mb-3">
                                <RouterLink
                                    to="/pihole-tools?tab=home"
                                    className="card h-100 text-decoration-none"
                                    style={{ border: '1px solid rgba(251, 191, 36, 0.35)' }}>
                                    <div className="card-body d-flex flex-column justify-content-center p-3">
                                        <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#fbbf24' }}>HOME OS</div>
                                        <div style={{ fontSize: '1rem', fontWeight: 700, color: '#fff', marginTop: '4px' }}>
                                            {isHe ? 'ניהול הבית ו-WoL' : 'Home Control'}
                                        </div>
                                        <div style={{ fontSize: '0.76rem', color: '#94a3b8', marginTop: '4px' }}>
                                            {isHe ? 'שעת שינה, LAN & WoL' : 'Bedtime, LAN & WoL'}
                                        </div>
                                    </div>
                                </RouterLink>
                            </div>
                            <div className="col-6 mb-3">
                                <RouterLink
                                    to="/pihole-tools?tab=shields"
                                    className="card h-100 text-decoration-none"
                                    style={{ border: '1px solid rgba(244, 63, 94, 0.35)' }}>
                                    <div className="card-body d-flex flex-column justify-content-center p-3">
                                        <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#fb7185' }}>FOCUS SHIELDS</div>
                                        <div style={{ fontSize: '1rem', fontWeight: 700, color: '#fff', marginTop: '4px' }}>
                                            {isHe ? 'מגיני קטגוריות' : 'Category Shields'}
                                        </div>
                                        <div style={{ fontSize: '0.76rem', color: '#94a3b8', marginTop: '4px' }}>
                                            {isHe ? 'רשתות, גיימינג ו-AI' : 'Social, Gaming & AI'}
                                        </div>
                                    </div>
                                </RouterLink>
                            </div>
                            <div className="col-6">
                                <RouterLink
                                    to="/pihole-tools?tab=network"
                                    className="card h-100 text-decoration-none"
                                    style={{ border: '1px solid rgba(34, 211, 238, 0.35)' }}>
                                    <div className="card-body d-flex flex-column justify-content-center p-3">
                                        <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#22d3ee' }}>SPEED &amp; LAN</div>
                                        <div style={{ fontSize: '1rem', fontWeight: 700, color: '#fff', marginTop: '4px' }}>
                                            {isHe ? 'בדיקת מהירות DNS' : 'DNS Benchmark'}
                                        </div>
                                        <div style={{ fontSize: '0.76rem', color: '#94a3b8', marginTop: '4px' }}>
                                            {isHe ? 'מדידת Ping ו-Local DNS' : 'Live Ping & Local DNS'}
                                        </div>
                                    </div>
                                </RouterLink>
                            </div>
                            <div className="col-6">
                                <RouterLink
                                    to="/pihole-tools?tab=cli"
                                    className="card h-100 text-decoration-none"
                                    style={{ border: '1px solid rgba(167, 139, 250, 0.35)' }}>
                                    <div className="card-body d-flex flex-column justify-content-center p-3">
                                        <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#a78bfa' }}>TERMINAL</div>
                                        <div style={{ fontSize: '1rem', fontWeight: 700, color: '#fff', marginTop: '4px' }}>
                                            {isHe ? 'טרמינל Web CLI' : 'Web CLI & Debug'}
                                        </div>
                                        <div style={{ fontSize: '0.76rem', color: '#94a3b8', marginTop: '4px' }}>
                                            {isHe ? 'פקודות ואבחון מערכת' : 'Commands & Diagnostics'}
                                        </div>
                                    </div>
                                </RouterLink>
                            </div>
                        </div>
                    </div>
                    <div className="col-lg-12">
                        {stats.interval === 0 && (
                            <div className="alert alert-warning" role="alert">
                                <Trans
                                    components={[
                                        <Link to={`${SETTINGS_URLS.settings}#stats-config`} key="0">
                                            link
                                        </Link>,
                                    ]}>
                                    stats_disabled
                                </Trans>
                            </div>
                        )}

                        <Statistics
                            dnsQueries={stats.dnsQueries}
                            blockedFiltering={stats.blockedFiltering}
                            replacedSafebrowsing={stats.replacedSafebrowsing}
                            replacedParental={stats.replacedParental}
                            numDnsQueries={stats.numDnsQueries}
                            numBlockedFiltering={stats.numBlockedFiltering}
                            numReplacedSafebrowsing={stats.numReplacedSafebrowsing}
                            numReplacedParental={stats.numReplacedParental}
                        />
                    </div>

                    <div className="col-lg-6">
                        <Counters subtitle={subtitle} refreshButton={refreshButton} />
                    </div>

                    <div className="col-lg-6">
                        <Clients subtitle={subtitle} refreshButton={refreshButton} />
                    </div>

                    <div className="col-lg-6">
                        <QueriedDomains
                            subtitle={subtitle}
                            dnsQueries={stats.numDnsQueries}
                            topQueriedDomains={stats.topQueriedDomains}
                            refreshButton={refreshButton}
                        />
                    </div>

                    <div className="col-lg-6">
                        <BlockedDomains
                            subtitle={subtitle}
                            topBlockedDomains={stats.topBlockedDomains}
                            blockedFiltering={stats.numBlockedFiltering}
                            replacedSafebrowsing={stats.numReplacedSafebrowsing}
                            replacedSafesearch={stats.numReplacedSafesearch}
                            replacedParental={stats.numReplacedParental}
                            refreshButton={refreshButton}
                        />
                    </div>

                    <div className="col-lg-6">
                        <UpstreamResponses
                            subtitle={subtitle}
                            topUpstreamsResponses={stats.topUpstreamsResponses}
                            refreshButton={refreshButton}
                        />
                    </div>

                    <div className="col-lg-6">
                        <UpstreamAvgTime
                            subtitle={subtitle}
                            topUpstreamsAvgTime={stats.topUpstreamsAvgTime}
                            refreshButton={refreshButton}
                        />
                    </div>
                </div>
            )}
        </>
    );
};

export default Dashboard;
