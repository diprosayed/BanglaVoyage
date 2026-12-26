import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync, mkdtempSync, rmSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createHash } from 'node:crypto';
import { getDistrictQuest, updateDistrictTask, completeDistrictQuest } from '../server/districtQuests.js';

const catalogue = JSON.parse(readFileSync('server/data/initial.json', 'utf8'));
test('every district has 3 unique bilingual activities and a unique transparent sticker', () => {
    const hashes = new Set();
    for (const district of catalogue.districts) {
        const quest = getDistrictQuest(district.id);
        assert.equal(quest.tasks.length,3);
        assert.equal(new Set(quest.tasks.map(task => task.id)).size,3);
        assert.ok(quest.tasks.every(task => task.en.length > 20 && task.bn.length > 20));
        assert.equal(quest.stickerUrl, '/public/images/district-stickers/' + district.id + '.webp');
        const path = quest.stickerUrl.slice(1);
        const bytes = readFileSync(path);
        assert.equal(bytes.toString('ascii',0,4),'RIFF');
        assert.equal(bytes.toString('ascii',8,12),'WEBP');
        assert.ok(statSync(path).size < 100000, path);
        hashes.add(createHash('sha256').update(bytes).digest('hex'));
    }
    assert.equal(hashes.size,64);
    assert.equal(getDistrictQuest('__proto__'),undefined);
});
test('incomplete tasks cannot mark a district visited; completion is idempotent', () => {
    const district = catalogue.districts[0];
    const quest = getDistrictQuest(district.id);
    const user = {visitedDistrictIds:[], passportStamps:[], districtQuestProgress:{}};
    assert.equal(completeDistrictQuest(user,district).status,409);
    assert.equal(updateDistrictTask(user,district.id,'unknown',true).status,400);
    assert.equal(updateDistrictTask(user,district.id,quest.tasks[0].id,1).status,400);
    for (const task of quest.tasks) updateDistrictTask(user,district.id,task.id,true);
    const result = completeDistrictQuest(user,district,new Date('2026-12-26T00:00:00Z'));
    assert.equal(result.newlyEarned,true);
    assert.equal(user.visitedDistrictIds.length,1);
    assert.equal(user.passportStamps.length,1);
    assert.equal(completeDistrictQuest(user,district,new Date('2026-12-27')).newlyEarned,false);
    assert.equal(user.passportStamps.length,1);
    assert.equal(user.districtQuestProgress[district.id].completedAt,result.completedAt);
    assert.equal(updateDistrictTask(user,district.id,quest.tasks[0].id,false).status,409);
});
test('legacy visits and stamps remain, but do not automatically earn quest stickers', () => {
    const district = catalogue.districts[0];
    const user = {visitedDistrictIds:[district.id], passportStamps:[{district:district.name,stampName:district.name,stampedAt:'2026-01-01'}]};
    assert.equal(completeDistrictQuest(user,district).status,409);
    for(const task of getDistrictQuest(district.id).tasks) updateDistrictTask(user,district.id,task.id,true);
    assert.equal(completeDistrictQuest(user,district).newlyEarned,true);
    assert.equal(user.visitedDistrictIds.length,1);
    assert.equal(user.passportStamps.length,1);
    assert.equal(user.passportStamps[0].stampedAt,'2026-01-01');
});

// Exercise the loaded district JSX, not just the server quest logic. Leaflet is
// browser-only; stub its library for SSR (its map effect does not run in SSR).
test('all 64 loaded district pages render attraction guide links and quest tasks in both languages', async () => {
    const dir = mkdtempSync(path.join(process.cwd(), '.bv-render-test-'));
    try {
        const outfile = path.join(dir, 'district.mjs');
        await build({
            entryPoints: ['src/pages/DistrictDetailPage.jsx'],
            bundle: true, platform: 'node', format: 'esm', packages: 'external', outfile,
            plugins: [{ name: 'leaflet-ssr-test', setup(builder) {
                builder.onResolve({ filter: /^leaflet$/ }, () => ({ path: 'leaflet', namespace: 'ssr-stub' }));
                builder.onLoad({ filter: /.*/, namespace: 'ssr-stub' }, () => ({ contents: 'export default {};' }));
            }}],
        });
        const { DistrictDetailContent } = await import(pathToFileURL(outfile).href);
        for (const district of catalogue.districts) {
            const data = {
                ...district,
                division: catalogue.divisions.find(d => d.id === district.divisionId),
                destinations: catalogue.destinations.filter(d => d.districtId === district.id),
                foods: catalogue.foods.filter(d => d.districtId === district.id),
                nearby: catalogue.districts.filter(d => d.divisionId === district.divisionId && d.id !== district.id).slice(0, 4),
                quest: getDistrictQuest(district.id),
            };
            for (const lang of ['en', 'bn']) {
                for (const user of [null, { id: 'traveler', visitedDistrictIds: [], districtQuestProgress: {} }]) {
                    const html = renderToStaticMarkup(React.createElement(DistrictDetailContent, {
                        data, lang, user, onUpdateTask() {}, onCompleteQuest() {}, onNavigate() {},
                    }));
                    assert.ok(html.includes('id="district-quest"'), district.id);
                    assert.equal((html.match(/type="checkbox"/g) || []).length, data.quest.tasks.length, district.id);
                    if (data.destinations.length) assert.ok(html.includes(lang === 'bn' ? 'গাইড দেখুন' : 'View Guide'), district.id);
                    assert.ok(html.includes(user ? (lang === 'bn' ? 'জেলা ভ্রমণ সম্পন্ন করুন' : 'Mark district as visited') : (lang === 'bn' ? 'চ্যালেঞ্জ শুরু করতে সাইন ইন করুন' : 'Sign in to start quest')), district.id);
                }
            }
        }
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
