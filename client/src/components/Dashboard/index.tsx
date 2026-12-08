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
                    <div className="col-lg-12">
                        <div
                            className="card mb-4"
                            style={{
                                background: 'linear-gradient(135deg, #161b2e 0%, #1f2a48 55%, #2b1e4a 100%)',
                                color: '#ffffff',
                                border: '1px solid rgba(92, 124, 250, 0.45)',
                                boxShadow: '0 8px 24px rgba(28, 35, 64, 0.25)',
                                overflow: 'hidden',
                                position: 'relative',
                            }}>
                            <img
                                src="assets/yosefhalp-logo.jpg"
                                alt=""
                                aria-hidden="true"
                                style={{
                                    position: 'absolute',
                                    right: '-20px',
                                    top: '50%',
                                    transform: 'translateY(-50%)',
                                    width: '210px',
                                    height: '210px',
                                    borderRadius: '50%',
                                    opacity: 0.14,
                                    pointerEvents: 'none',
                                    objectFit: 'cover',
                                }}
                            />
                            <div className="card-body d-flex flex-wrap align-items-center justify-content-between" style={{ gap: '16px', position: 'relative', zIndex: 1 }}>
                                <div className="d-flex align-items-center" style={{ gap: '18px' }}>
                                    <img
                                        src="assets/yosefhalp-logo.jpg"
                                        alt="YosefhalpAdBloker"
                                        style={{
                                            width: '74px',
                                            height: '74px',
                                            borderRadius: '50%',
                                            objectFit: 'cover',
                                            border: '3px solid #22b8cf',
                                            boxShadow: '0 0 18px rgba(34, 184, 207, 0.55)',
                                            flexShrink: 0,
                                        }}
                                    />
                                    <div>
                                        <div className="d-flex align-items-center flex-wrap" style={{ gap: '10px' }}>
                                            <h3 className="m-0" style={{ color: '#ffffff', fontWeight: 800, letterSpacing: '-0.02em' }}>
                                                YosefhalpAdBloker
                                            </h3>
                                            <span
                                                className="badge"
                                                style={{
                                                    backgroundColor: protectionEnabled ? '#2fb344' : '#d63939',
                                                    color: '#fff',
                                                    fontSize: '0.72rem',
                                                }}>
                                                {isHe
                                                    ? protectionEnabled
                                                        ? 'הגנת DNS פעילה'
                                                        : 'הגנה מושהית'
                                                    : protectionEnabled
                                                      ? 'DNS SHIELD ACTIVE'
                                                      : 'SHIELD PAUSED'}
                                            </span>
                                            <span
                                                className="badge"
                                                style={{
                                                    backgroundColor: 'rgba(121, 80, 242, 0.35)',
                                                    border: '1px solid rgba(177, 151, 252, 0.5)',
                                                    color: '#e5dbff',
                                                    fontSize: '0.72rem',
                                                }}>
                                                {isHe ? 'מהדורת AdGuard + Pi-hole' : 'AdGuard + Pi-hole Edition'}
                                            </span>
                                        </div>
                                        <p className="m-0 mt-1" style={{ color: 'rgba(255, 255, 255, 0.8)', fontSize: '0.9rem' }}>
                                            {isHe
                                                ? 'חסימת פרסומות רשתית ב-DNS, מגיני קטגוריות, בדיקת מהירות DNS חיה, Web CLI, גיבוי Teleporter ו-Gravity.'
                                                : 'Network-wide DNS AdBlocking, Category Shields, Live DNS Speed Benchmark, Web CLI (pihole), Teleporter & Gravity Hub.'}
                                        </p>
                                    </div>
                                </div>
                                <div className="d-flex align-items-center flex-wrap" style={{ gap: '8px' }}>
                                    <RouterLink
                                        to="/pihole-tools"
                                        className="btn btn-sm"
                                        style={{
                                            background: 'linear-gradient(90deg, #22b8cf, #5c7cfa)',
                                            color: '#fff',
                                            border: 'none',
                                            fontWeight: 600,
                                            whiteSpace: 'nowrap',
                                        }}>
                                        {isHe ? 'חבילת Pi-hole' : 'Pi-hole Suite'}
                                    </RouterLink>
                                    <RouterLink
                                        to="/pihole-tools?tab=shields"
                                        className="btn btn-sm btn-outline-info"
                                        style={{ whiteSpace: 'nowrap' }}>
                                        {isHe ? 'מגיני קטגוריות' : 'Category Shields'}
                                    </RouterLink>
                                    <RouterLink
                                        to="/pihole-tools?tab=network"
                                        className="btn btn-sm btn-outline-light"
                                        style={{ whiteSpace: 'nowrap' }}>
                                        {isHe ? 'בדיקת מהירות DNS' : 'DNS Benchmark'}
                                    </RouterLink>
                                    <RouterLink
                                        to="/pihole-tools?tab=cli"
                                        className="btn btn-sm btn-outline-light"
                                        style={{ whiteSpace: 'nowrap' }}>
                                        {isHe ? 'טרמינל Web CLI' : 'Web CLI'}
                                    </RouterLink>
                                    <RouterLink
                                        to="/pihole-tools?tab=home"
                                        className="btn btn-sm btn-outline-warning"
                                        style={{ whiteSpace: 'nowrap' }}>
                                        {isHe ? 'ניהול הבית' : 'Home Control'}
                                    </RouterLink>
                                </div>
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
