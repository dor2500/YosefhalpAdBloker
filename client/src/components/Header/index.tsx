import React, { useState } from 'react';
import { NavLink, Link, useLocation } from 'react-router-dom';
import { shallowEqual, useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';
import classnames from 'classnames';

import { SETTINGS_URLS, FILTERS_URLS, MENU_URLS } from '../../helpers/constants';
import { RootState } from '../../initialState';
import './Header.css';

const Header = () => {
    const [isMenuOpen, setIsMenuOpen] = useState(false);
    const { t, i18n } = useTranslation();
    const isHe = i18n.language === 'he';

    const { protectionEnabled, processing, isCoreRunning, processingProfile, name } = useSelector(
        (state: RootState) => state.dashboard,
        shallowEqual,
    );

    const { pathname, search } = useLocation();
    const closeMenu = () => setIsMenuOpen(false);

    const navItem = (to: string, label: string, icon: string, isActiveCheck?: boolean) => {
        const active =
            typeof isActiveCheck === 'boolean'
                ? isActiveCheck
                : pathname === to || (to !== '/' && pathname.startsWith(to));
        return (
            <NavLink
                to={to}
                key={to}
                onClick={closeMenu}
                className={classnames('yosef-nav-item', { 'yosef-nav-item--active': active })}>
                <svg className="yosef-nav-icon">
                    <use xlinkHref={`#${icon}`} />
                </svg>
                <span>{label}</span>
            </NavLink>
        );
    };

    return (
        <>
            {/* Mobile top bar */}
            <div className="yosef-mobile-bar d-lg-none">
                <button
                    type="button"
                    className="btn btn-sm btn-outline-info"
                    onClick={() => setIsMenuOpen((v) => !v)}
                    aria-label="Menu">
                    ☰
                </button>
                <Link to="/" className="yosef-mobile-brand">
                    <img src="assets/yosefhalp-logo.jpg" alt="YosefhalpAdBloker" />
                    <span>YosefhalpAdBloker</span>
                </Link>
                {!processing && isCoreRunning && (
                    <span className={classnames('yosef-status-pill', protectionEnabled ? 'is-on' : 'is-off')}>
                        {t(protectionEnabled ? 'on' : 'off')}
                    </span>
                )}
            </div>

            {isMenuOpen && <div className="yosef-backdrop d-lg-none" onClick={closeMenu} />}

            <aside className={classnames('yosef-sidebar', { 'yosef-sidebar--open': isMenuOpen })}>
                <div className="yosef-sidebar__brand">
                    <Link to="/" onClick={closeMenu} className="yosef-brand-link">
                        <div className="yosef-brand-avatar-wrap">
                            <img
                                src="assets/yosefhalp-logo.jpg"
                                alt="YosefhalpAdBloker"
                                className="yosef-brand-avatar"
                            />
                            <span className={classnames('yosef-pulse-dot', protectionEnabled ? 'is-on' : 'is-off')} />
                        </div>
                        <div className="yosef-brand-meta">
                            <div className="yosef-brand-title">YosefhalpAdBloker</div>
                            <div className="yosef-brand-sub">
                                {!processing && isCoreRunning
                                    ? protectionEnabled
                                        ? isHe
                                            ? 'מגן DNS פעיל'
                                            : 'SHIELD ONLINE'
                                        : isHe
                                          ? 'הגנה מושהית'
                                          : 'SHIELD PAUSED'
                                    : 'CORE'}
                            </div>
                        </div>
                    </Link>
                </div>

                <div className="yosef-sidebar__scroll">
                    <div className="yosef-nav-group">
                        <div className="yosef-nav-label">{isHe ? 'מרכז שליטה' : 'COMMAND CENTER'}</div>
                        {navItem(MENU_URLS.root, t('dashboard'), 'dashboard', pathname === '/')}
                        {navItem(
                            `${MENU_URLS.piholeTools}?tab=home`,
                            isHe ? 'ניהול הבית ו-WoL' : 'Home Control & WoL',
                            'setup',
                            pathname === MENU_URLS.piholeTools && search.includes('tab=home'),
                        )}
                        {navItem(
                            `${MENU_URLS.piholeTools}?tab=shields`,
                            isHe ? 'מגיני קטגוריות' : 'Category Shields',
                            'filters',
                            pathname === MENU_URLS.piholeTools && search.includes('tab=shields'),
                        )}
                        {navItem(
                            `${MENU_URLS.piholeTools}?tab=network`,
                            isHe ? 'בדיקת מהירות DNS' : 'DNS Speed Test',
                            'dashboard',
                            pathname === MENU_URLS.piholeTools && search.includes('tab=network'),
                        )}
                        {navItem(
                            `${MENU_URLS.piholeTools}?tab=cli`,
                            isHe ? 'טרמינל CLI ודיאגנוסטיקה' : 'Web CLI & Diagnostics',
                            'log',
                            pathname === MENU_URLS.piholeTools && search.includes('tab=cli'),
                        )}
                        {navItem(
                            MENU_URLS.piholeTools,
                            isHe ? 'בודק דומיינים ו-Teleporter' : 'Inspector & Teleporter',
                            'filters',
                            pathname === MENU_URLS.piholeTools &&
                                !search.includes('tab=home') &&
                                !search.includes('tab=shields') &&
                                !search.includes('tab=network') &&
                                !search.includes('tab=cli'),
                        )}
                    </div>

                    <div className="yosef-nav-group">
                        <div className="yosef-nav-label">{isHe ? 'סינון ויומנים' : 'FILTERING & LOGS'}</div>
                        {navItem(MENU_URLS.logs, t('query_log'), 'log')}
                        {navItem(FILTERS_URLS.dns_blocklists, t('dns_blocklists'), 'filters')}
                        {navItem(FILTERS_URLS.dns_allowlists, t('dns_allowlists'), 'filters')}
                        {navItem(FILTERS_URLS.dns_rewrites, t('dns_rewrites'), 'filters')}
                        {navItem(FILTERS_URLS.blocked_services, t('blocked_services'), 'filters')}
                        {navItem(FILTERS_URLS.custom_rules, t('custom_filtering_rules'), 'filters')}
                    </div>

                    <div className="yosef-nav-group">
                        <div className="yosef-nav-label">{isHe ? 'הגדרות מערכת' : 'SYSTEM'}</div>
                        {navItem(SETTINGS_URLS.settings, t('general_settings'), 'settings')}
                        {navItem(SETTINGS_URLS.dns, t('dns_settings'), 'settings')}
                        {navItem(SETTINGS_URLS.encryption, t('encryption_settings'), 'settings')}
                        {navItem(SETTINGS_URLS.clients, t('client_settings'), 'settings')}
                        {navItem(SETTINGS_URLS.dhcp, t('dhcp_settings'), 'settings')}
                        {navItem(MENU_URLS.guide, t('setup_guide'), 'setup')}
                    </div>
                </div>

                {!processingProfile && name && (
                    <div className="yosef-sidebar__footer">
                        <a
                            href="control/logout"
                            className="btn btn-sm btn-outline-danger btn-block"
                            data-testid="sign_out">
                            {t('sign_out')}
                        </a>
                    </div>
                )}
            </aside>
        </>
    );
};

export default Header;
