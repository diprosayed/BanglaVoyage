import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

test('traveler dashboard mounts the private journal in both languages and never on the sign-in screen', async () => {
    const dir = mkdtempSync(path.join(process.cwd(), '.bv-journal-render-'));
    try {
        const outfile = path.join(dir, 'profile.mjs');
        await build({ entryPoints: ['src/pages/ProfilePage.jsx'], bundle: true, platform: 'node',
            format: 'esm', packages: 'external', outfile });
        const { ProfilePage } = await import(pathToFileURL(outfile).href);
        const { districts, divisions } = JSON.parse(readFileSync('server/data/initial.json', 'utf8'));
        const traveler = { id: 'tester', name: 'Test Traveler', email: 'traveler@example.com',
            role: 'USER', visitedDistrictIds: [], passportStamps: [], savedDestinationIds: [],
            savedFoodIds: [], districtQuestProgress: {} };
        for (const lang of ['en', 'bn']) {
            const props = { districts, divisions, destinations: [], foods: [], lang, onNavigate() {},
                onAuthSuccess() {}, onLogout() {} };
            for (const user of [traveler, { ...traveler, role: 'ADMIN' }]) {
                const html = renderToStaticMarkup(React.createElement(ProfilePage, {
                    ...props, user, adminTravelerView: user.role === 'ADMIN',
                }));
                assert.ok(html.includes('id="travel-journal"'));
                assert.ok(html.includes(lang === 'bn' ? 'আমার ভ্রমণ দিনলিপি' : 'My travel journal'));
                assert.ok(html.includes(lang === 'bn' ? 'দিনলিপি লোড হচ্ছে' : 'Loading journal'));
                assert.ok(html.includes('id="district-stickers"'));
            }
            const guest = renderToStaticMarkup(React.createElement(ProfilePage, { ...props, user: null }));
            assert.ok(!guest.includes('id="travel-journal"'));
        }
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
