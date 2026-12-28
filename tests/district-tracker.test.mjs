import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

test('district tracker groups all 64 districts, filters without changing progress, and renders compact or expanded groups in both languages', async () => {
    const dir = mkdtempSync(path.join(process.cwd(), '.bv-tracker-render-'));
    try {
        const outfile = path.join(dir, 'tracker.mjs');
        await build({ entryPoints: ['src/components/DistrictTracker.jsx'], bundle: true, platform: 'node', format: 'esm', packages: 'external', outfile });
        const { groupTrackerDistricts, DivisionTrackerGroups, DistrictTracker } = await import(pathToFileURL(outfile).href);
        const { districts, divisions } = JSON.parse(readFileSync('server/data/initial.json', 'utf8'));
        const visited = new Set(['dist-dhaka', 'dist-sylhet']);
        const args = { districts, divisions, visited };
        const all = groupTrackerDistricts(args);
        assert.equal(all.length, 8);
        assert.equal(all.reduce((sum, g) => sum + g.total, 0), 64);
        assert.equal(new Set(all.flatMap(g => g.matching.map(d => d.id))).size, 64);
        assert.deepEqual(all.map(g => g.total), [13, 11, 4, 6, 10, 8, 8, 4]);
        assert.equal(all[0].visitedCount, 1);
        const filtered = groupTrackerDistricts({ ...args, divisionFilter: 'div-dhaka', visitFilter: 'visited' });
        assert.equal(filtered.length, 1);
        assert.equal(filtered[0].total, 13);
        assert.equal(filtered[0].visitedCount, 1);
        assert.deepEqual(filtered[0].matching.map(d => d.id), ['dist-dhaka']);
        const remaining = groupTrackerDistricts({ ...args, visitFilter: 'remaining' });
        assert.equal(remaining.reduce((n, g) => n + g.matching.length, 0), 62);
        assert.equal(remaining[0].visitedCount, 1);
        for (const query of ['DHAKA', districts.find(d => d.id === 'dist-dhaka').nameBn]) {
            const search = groupTrackerDistricts({ ...args, query });
            assert.ok(search.some(g => g.matching.some(d => d.id === 'dist-dhaka')));
        }
        assert.deepEqual(groupTrackerDistricts({ ...args, query: 'not-a-district' }), []);
        for (const lang of ['en', 'bn']) {
            const props = { groups: all, visited, lang, onNavigate() {} };
            const compact = renderToStaticMarkup(React.createElement(DivisionTrackerGroups, props));
            assert.equal((compact.match(/aria-expanded="false"/g) || []).length, 8);
            assert.equal((compact.match(/id="tracker-division-/g) || []).length, 8);
            assert.ok(compact.includes(lang === 'bn' ? 'সব প্রসারিত করুন' : 'Expand all'));
            const expanded = renderToStaticMarkup(React.createElement(DivisionTrackerGroups, { ...props, initiallyExpanded: true }));
            assert.equal((expanded.match(/aria-expanded="true"/g) || []).length, 8);
            assert.equal((expanded.match(lang === 'bn' ? /aria-label="চ্যালেঞ্জ খুলুন: /g : /aria-label="Open quest: /g) || []).length, 64);
            assert.ok(expanded.includes(lang === 'bn' ? 'সব সংকুচিত করুন' : 'Collapse all'));
            const filteredTracker = renderToStaticMarkup(React.createElement(DistrictTracker, {
                ...args, lang, showTracker: true, districtQuery: '', divisionFilter: 'div-dhaka', visitFilter: 'visited',
                onNavigate() {}, setShowTracker() {}, setDistrictQuery() {}, setDivisionFilter() {}, setVisitFilter() {},
            }));
            assert.ok(filteredTracker.includes('aria-controls="tracker-division-div-dhaka"'));
            assert.ok(!filteredTracker.includes('aria-controls="tracker-division-div-sylhet"'));
            assert.equal((filteredTracker.match(lang === 'bn' ? /aria-label="চ্যালেঞ্জ খুলুন: /g : /aria-label="Open quest: /g) || []).length, 1);
        }
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
