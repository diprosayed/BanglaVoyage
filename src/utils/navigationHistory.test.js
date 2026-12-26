import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createBrowserNavigation, routeFromLocation, routeToUrl, accountPage, routeForRole } from './navigationHistory.js';

// Simulate the browser history API, including the popstate event and forward entries.
function fakeBrowser(path = '/') {
    const location = new URL(path, 'http://localhost:3000');
    const entries = [{ path, state: null }];
    let index = 0;
    const listeners = new Set();
    const change = next => { location.href = new URL(next, location).href; };
    const pop = () => {
        change(entries[index].path);
        for (const callback of listeners) callback({ state: entries[index].state });
    };
    return {
        location,
        history: {
            get state() { return entries[index].state; },
            get length() { return entries.length; },
            pushState(state, _unused, next) {
                entries.splice(index + 1);
                entries.push({ path: next, state });
                index += 1;
                change(next);
            },
            replaceState(state, _unused, next = location.href) {
                entries[index] = { path: next, state };
                change(next);
            },
            back() { if (index > 0) { index--; pop(); } },
            forward() { if (index + 1 < entries.length) { index++; pop(); } },
        },
        addEventListener(type, listener) { if (type === 'popstate') listeners.add(listener); },
        removeEventListener(type, listener) { if (type === 'popstate') listeners.delete(listener); },
    };
}

test('every main page has a URL and loads from that URL directly', () => {
    for (const page of ['home', 'explore', 'planner', 'maps', 'food', 'profile', 'admin']) {
        const path = page === 'home' ? '/' : '/' + page;
        assert.equal(routeToUrl(page), path);
        assert.equal(createBrowserNavigation(fakeBrowser(path)).snapshot().page, page);
    }
});

test('Back restores nested detail pages and the previous search; Forward works', () => {
    const browser = fakeBrowser();
    const navigation = createBrowserNavigation(browser);
    navigation.initialize();
    let current;
    const unsubscribe = navigation.subscribe(route => { current = route; });
    navigation.navigate('explore', '', 'Sylhet');
    navigation.navigate('district', 'dist-sylhet');
    navigation.navigate('destination', 'dest-4');
    assert.equal(browser.location.pathname, '/destination/dest-4');
    navigation.back();
    assert.equal(current.paramId, 'dist-sylhet');
    navigation.back();
    assert.equal(current.page, 'explore');
    assert.equal(current.exploreQuery, 'Sylhet');
    assert.equal(browser.location.search, '?q=Sylhet');
    browser.history.forward();
    assert.equal(current.paramId, 'dist-sylhet');
    unsubscribe();
});

test('direct district links and direct destination links survive reload', () => {
    for (const [page, id] of [['district', 'dist-dhaka'], ['destination', 'dest-1']]) {
        const browser = fakeBrowser(routeToUrl(page, id));
        const route = createBrowserNavigation(browser).initialize();
        assert.equal(route.page, page);
        assert.equal(route.paramId, id);
        assert.equal(route.canGoBack, false);
    }
});

test('Back restores the correct ID between two destinations', () => {
    const browser = fakeBrowser();
    const navigation = createBrowserNavigation(browser);
    navigation.initialize();
    navigation.navigate('destination', 'dest-1');
    navigation.navigate('destination', 'dest-2');
    navigation.back();
    assert.equal(navigation.snapshot().paramId, 'dest-1');
});

test('Repeated navigation does not add duplicate history entries', () => {
    const browser = fakeBrowser();
    const navigation = createBrowserNavigation(browser);
    navigation.initialize();
    navigation.navigate('food');
    const length = browser.history.length;
    navigation.navigate('food');
    assert.equal(browser.history.length, length);
});

test('Search query is shareable and Back restores earlier search, including Bangla', () => {
    const browser = fakeBrowser();
    const navigation = createBrowserNavigation(browser);
    navigation.initialize();
    navigation.navigate('explore', '', 'ঢাকা & খাবার');
    navigation.navigate('explore', '', 'Sylhet');
    navigation.back();
    assert.equal(navigation.snapshot().exploreQuery, 'ঢাকা & খাবার');
    assert.equal(routeFromLocation(browser.location.pathname, browser.location.search).exploreQuery, 'ঢাকা & খাবার');
});

test('Back works between regular pages and admin, and starts disabled on entry', () => {
    const browser = fakeBrowser();
    const navigation = createBrowserNavigation(browser);
    assert.equal(navigation.initialize().canGoBack, false);
    navigation.back();
    for (const page of ['planner', 'maps', 'food', 'profile', 'admin']) {
        navigation.navigate(page);
    }
    for (const page of ['profile', 'food', 'maps', 'planner', 'home']) {
        navigation.back();
        assert.equal(navigation.snapshot().page, page);
    }
    assert.equal(navigation.snapshot().canGoBack, false);
});

test('Reload preserves current route and browser history depth', () => {
    const browser = fakeBrowser();
    const navigation = createBrowserNavigation(browser);
    navigation.initialize();
    navigation.navigate('explore');
    navigation.navigate('admin');
    const afterReload = createBrowserNavigation(browser);
    assert.equal(afterReload.initialize().page, 'admin');
    assert.equal(afterReload.snapshot().canGoBack, true);
    afterReload.back();
    assert.equal(afterReload.snapshot().page, 'explore');
});

test('Trailing slashes work and unknown or malformed paths show not found', () => {
    assert.equal(routeFromLocation('/admin/').page, 'admin');
    for (const path of ['/not-a-page', '/district', '/destination/%', '/destination/a%2Fb', '/admin/other']) {
        assert.equal(routeFromLocation(path).page, 'notFound');
    }
});

test('admin account navigation defaults to the admin dashboard; guests retain login', () => {
    assert.equal(accountPage('ADMIN'), 'admin');
    assert.equal(accountPage('USER'), 'profile');
    assert.equal(accountPage(undefined), 'profile');
    assert.equal(routeForRole('profile', 'ADMIN'), 'admin');
    assert.equal(routeForRole('profile', 'USER'), 'profile');
    assert.equal(routeForRole('profile', undefined), 'profile');
    assert.equal(routeForRole('district', 'ADMIN'), 'district');
});

test('admin profile redirect replaces direct link without adding history or changing depth', () => {
    const browser = fakeBrowser('/profile');
    const navigation = createBrowserNavigation(browser);
    const current = navigation.initialize();
    const target = routeForRole(current.page, 'ADMIN');
    assert.equal(navigation.replace(target).page, 'admin');
    assert.equal(browser.location.pathname, '/admin');
    assert.equal(browser.history.length, 1);
    assert.equal(navigation.snapshot().canGoBack, false);
});

test('replace prevents Back from returning to a redirected profile', () => {
    const browser = fakeBrowser('/');
    const navigation = createBrowserNavigation(browser);
    navigation.initialize();
    navigation.navigate('profile');
    navigation.replace(routeForRole('profile', 'ADMIN'));
    assert.equal(browser.history.length, 2);
    navigation.back();
    assert.equal(navigation.snapshot().page, 'home');
    browser.history.forward();
    assert.equal(navigation.snapshot().page, 'admin');
    // Signing out from the admin dashboard returns to the guest sign-in form.
    navigation.replace(accountPage(undefined));
    assert.equal(browser.location.pathname, '/profile');
    assert.equal(browser.history.length, 2);
});

test('explicit dashboard switch is available only for an administrator session', () => {
    assert.equal(routeForRole('travelerDashboard', 'ADMIN'), 'travelerDashboard');
    assert.equal(routeForRole('travelerDashboard', 'USER'), 'profile');
    assert.equal(routeForRole('travelerDashboard', undefined), 'profile');
    assert.equal(routeToUrl('travelerDashboard'), '/admin/traveler');
    assert.equal(routeFromLocation('/admin/traveler').page, 'travelerDashboard');
    assert.equal(accountPage('ADMIN'), 'admin');
});

test('dashboard switching supports refresh, Back, and Forward without changing the role', () => {
    const role = 'ADMIN';
    const browser = fakeBrowser('/admin');
    const navigation = createBrowserNavigation(browser);
    navigation.initialize();
    navigation.navigate(routeForRole('travelerDashboard', role));
    assert.equal(browser.location.pathname, '/admin/traveler');
    assert.equal(createBrowserNavigation(browser).initialize().page, 'travelerDashboard');
    navigation.back();
    assert.equal(navigation.snapshot().page, 'admin');
    browser.history.forward();
    assert.equal(navigation.snapshot().page, 'travelerDashboard');
    navigation.navigate(routeForRole('admin', role));
    assert.equal(navigation.snapshot().page, 'admin');
    assert.equal(routeForRole('travelerDashboard', undefined), 'profile');
});

test('dashboard switch buttons render only in the intended admin views', async () => {
    const dir = mkdtempSync(path.join(process.cwd(), '.bv-dashboard-test-'));
    try {
        const outfile = path.join(dir, 'dashboard.mjs');
        await build({
            stdin: { contents: "export { AdminPage } from './src/pages/AdminPage.jsx'; export { ProfilePage } from './src/pages/ProfilePage.jsx';", resolveDir: process.cwd() },
            bundle: true, platform: 'node', format: 'esm', packages: 'external', outfile,
        });
        const { AdminPage, ProfilePage } = await import(pathToFileURL(outfile).href);
        const catalogue = JSON.parse(readFileSync('server/data/initial.json', 'utf8'));
        const admin = { id: 'admin-fixture', name: 'Admin Traveler', email: 'admin@example.test', role: 'ADMIN',
            visitedDistrictIds: [], savedDestinationIds: [], savedFoodIds: [], passportStamps: [], districtQuestProgress: {} };
        const user = { ...admin, role: 'USER' };
        const common = { lang: 'en', districts: catalogue.districts, divisions: catalogue.divisions, destinations: [], foods: [], onNavigate() {}, onLogout() {} };
        const adminHtml = renderToStaticMarkup(React.createElement(AdminPage, { ...common, user: admin, onRefreshData() {}, onSwitchDashboard() {} }));
        assert.ok(adminHtml.includes('Switch to Traveler Dashboard'));
        const denied = renderToStaticMarkup(React.createElement(AdminPage, { ...common, user, onRefreshData() {}, onSwitchDashboard() {} }));
        assert.ok(!denied.includes('Switch to Traveler Dashboard'));
        const previewHtml = renderToStaticMarkup(React.createElement(ProfilePage, { ...common, user: admin, adminTravelerView: true }));
        assert.ok(previewHtml.includes('Switch to Admin Dashboard'));
        assert.ok(previewHtml.includes('Admin · Traveler view'));
        const travelerHtml = renderToStaticMarkup(React.createElement(ProfilePage, { ...common, user, adminTravelerView: false }));
        assert.ok(!travelerHtml.includes('Switch to Admin Dashboard'));
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
