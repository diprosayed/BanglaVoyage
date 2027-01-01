import test from 'node:test';
import assert from 'node:assert/strict';
import { createConditionsService, normaliseWeather, normaliseMarine, forecastCautions } from '../server/liveConditions.js';
import { build } from 'esbuild';
import { mkdtemp, rm } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const day = '2027-01-02';
const district = { id: 'dist-cox-s-bazar', name: 'Cox’s Bazar', lat: 21.43, lng: 92.00, bestTime: 'November to March', emergency: 'National Emergency: 999' };
const beach = { ...district, id: 'dest-beach', category: 'Beach' };
const weather = {
    current: { time: day + 'T10:00', temperature_2m: 24, apparent_temperature: 25, relative_humidity_2m: 80, weather_code: 0, wind_speed_10m: 15 },
    daily: { time: [day], weather_code: [95], temperature_2m_max: [27], temperature_2m_min: [20], precipitation_probability_max: [90], precipitation_sum: [45], wind_gusts_10m_max: [55] },
};
const marine = { hourly: { time: [day + 'T00:00', day + 'T01:00', day + 'T02:00'], sea_level_height_msl: [-0.5, null, 1.2], wave_height: [1, 2.5, null] } };
const response = value => ({ ok: true, json: async () => value });

test('normalises model data, preserves missing numbers and produces labeled forecast cautions', () => {
    const w = normaliseWeather(weather), m = normaliseMarine(marine);
    assert.equal(w.current.temp, 24);
    assert.deepEqual(m, [{ date: day, minSeaM: -0.5, maxSeaM: 1.2, maxWaveM: 2.5 }]);
    assert.deepEqual(forecastCautions(w,m).map(c => c.kind), ['rain','wind','thunder','waves']);
    assert.throws(() => normaliseWeather({ current: { temperature_2m: null } }));
    assert.throws(() => normaliseMarine({ hourly: { time: [day + 'T00:00'], wave_height: [null] } }));
});

test('coastal destination loads both providers, coalesces requests, caches and refreshes after expiry', async () => {
    let clock = Date.parse('2027-01-02T04:00:00Z');
    const urls = [];
    const service = createConditionsService({ now: () => clock, fetchImpl: async url => {
        urls.push(url);
        return response(url.hostname.startsWith('marine') ? marine : weather);
    } });
    const [first, second] = await Promise.all([service.get(beach, district, true), service.get(beach, district, true)]);
    assert.equal(urls.length, 2);
    assert.deepEqual(first, second);
    assert.equal(first.officialAlertStatus, 'not_verified');
    assert.equal(first.marineApplicable, true);
    assert.equal(first.bestTime, district.bestTime);
    assert.equal(urls[0].searchParams.get('timezone'), 'Asia/Dhaka');
    assert.equal(urls[0].searchParams.get('forecast_days'), '5');
    await service.get(beach, district, true);
    assert.equal(urls.length, 2);
    clock += 16 * 60_000;
    await service.get(beach, district, true);
    assert.equal(urls.length, 4);
    await service.get(district, district, false);
    assert.equal(urls.length, 5);
});

test('provider failure keeps safety links, suppresses false warnings, and retries after short cooldown', async () => {
    let clock = 0, count = 0;
    const service = createConditionsService({ now: () => clock, fetchImpl: async () => { count++; throw Error('offline'); } });
    const first = await service.get(beach, district, true);
    assert.equal(first.weather, null);
    assert.equal(first.marine, null);
    assert.equal(first.officialAlertStatus, 'not_verified');
    assert.equal(first.warningSources.length, 3);
    assert.deepEqual(first.cautions, []);
    await service.get(beach, district, true);
    assert.equal(count, 2);
    clock += 61_000;
    await service.get(beach, district, true);
    assert.equal(count, 4);
    const invalid = await service.get({ ...beach, lat: '21' }, district, true);
    assert.equal(invalid.weather, null);
    assert.equal(count, 4);
});

test('partial marine failure cannot hide available weather', async () => {
    const service = createConditionsService({ fetchImpl: async url => url.hostname.startsWith('marine') ? { ok: false } : response(weather) });
    const result = await service.get(beach, district, true);
    assert.equal(result.weather.current.temp, 24);
    assert.equal(result.marine, null);
    assert.equal(result.marineApplicable, true);
    assert.ok(result.cautions.every(c => c.kind !== 'waves'));
});

test('rendered conditions provide weather, season, emergency contacts, explicit warning status, and offline fallback', async () => {
    const dir = await mkdtemp(path.join(process.cwd(), '.bv-conditions-'));
    try {
        const output = path.join(dir, 'view.mjs');
        await build({ entryPoints: ['src/components/LiveConditions.jsx'], outfile: output, bundle: true, platform: 'node', format: 'esm', external: ['react', 'react-dom', 'lucide-react'], jsx: 'automatic' });
        const { ConditionsPanel } = await import(pathToFileURL(output).href);
        const service = createConditionsService({ fetchImpl: async url => response(url.hostname.startsWith('marine') ? marine : weather) });
        const data = await service.get(beach,district,true);
        const render = props => renderToStaticMarkup(React.createElement(ConditionsPanel, { record: beach, district, ...props }));
        const html = render({ data });
        for (const value of ['5-day forecast', 'November to March', 'tel:999', 'Official alert status not automatically verified', 'Coastal marine forecast', 'Not a local tide table', 'Heavy rain forecast', 'Open-Meteo']) assert.ok(html.includes(value), value);
        const offline = render({ data: null });
        assert.ok(offline.includes('Weather forecast is unavailable'));
        assert.ok(offline.includes('tel:999'));
        assert.ok(offline.includes('ffwc.gov.bd'));
        assert.ok(render({ loading: true }).includes('Loading weather forecast'));
        assert.ok(render({ data, lang: 'bn' }).includes('আবহাওয়া ও নিরাপত্তা'));
    } finally { await rm(dir, { recursive: true, force: true }); }
});
