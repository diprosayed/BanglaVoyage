// Forecasts are model estimates, never official disaster or navigation warnings.
const WEATHER_URL = 'https://api.open-meteo.com/v1/forecast';
const MARINE_URL = 'https://marine-api.open-meteo.com/v1/marine';
const TIMEZONE = 'Asia/Dhaka';
const FRESH_MS = 15 * 60_000;
const RETRY_MS = 60_000;
const MAX_CACHE = 256;
const MAX_PENDING = 16;

export const warningSources = [
    { kind: 'weather', name: 'Bangladesh Meteorological Department', url: 'https://www.bmd.gov.bd/' },
    { kind: 'flood', name: 'Flood Forecasting and Warning Centre', url: 'https://www.ffwc.gov.bd/' },
    { kind: 'marine', name: 'Bangladesh Inland Water Transport Authority', url: 'https://biwta.gov.bd/' },
];

const coastalDistricts = new Set(['dist-chattogram', 'dist-cox-s-bazar', 'dist-noakhali', 'dist-lakshmipur', 'dist-feni', 'dist-bhola', 'dist-patuakhali', 'dist-barguna', 'dist-bagerhat', 'dist-satkhira', 'dist-khulna', 'dist-pirojpur', 'dist-barishal', 'dist-jhalokati']);
const finite = value => typeof value === 'number' && Number.isFinite(value) ? value : null;
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const timePattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

export function validCoordinates(lat, lng) {
    return Number.isFinite(lat) && Number.isFinite(lng) && lat >= 20 && lat <= 27 && lng >= 87 && lng <= 93;
}

export function normaliseWeather(raw) {
    const c = raw?.current;
    const d = raw?.daily;
    if (!c || finite(c.temperature_2m) === null || !timePattern.test(c.time) || !Array.isArray(d?.time)) throw new Error('Invalid weather response');
    const days = d.time.slice(0, 5).flatMap((date, i) => {
        if (!datePattern.test(date)) return [];
        return [{
            date, code: finite(d.weather_code?.[i]), high: finite(d.temperature_2m_max?.[i]),
            low: finite(d.temperature_2m_min?.[i]), rainChance: finite(d.precipitation_probability_max?.[i]),
            rainMm: finite(d.precipitation_sum?.[i]), gustKmh: finite(d.wind_gusts_10m_max?.[i]),
        }];
    });
    if (!days.length || !days.some(day => day.high !== null && day.low !== null)) throw new Error('Missing forecast');
    return {
        current: { time: c.time, temp: c.temperature_2m, feelsLike: finite(c.apparent_temperature), humidity: finite(c.relative_humidity_2m), code: finite(c.weather_code), windKmh: finite(c.wind_speed_10m) },
        days,
    };
}

export function normaliseMarine(raw) {
    const h = raw?.hourly;
    if (!Array.isArray(h?.time)) throw new Error('Invalid marine response');
    const days = new Map();
    for (const [i, time] of h.time.slice(0, 72).entries()) {
        if (!timePattern.test(time)) continue;
        const date = time.slice(0, 10);
        const sea = finite(h.sea_level_height_msl?.[i]);
        const wave = finite(h.wave_height?.[i]);
        if (sea === null && wave === null) continue;
        const row = days.get(date) || { date, minSeaM: null, maxSeaM: null, maxWaveM: null };
        if (sea !== null) {
            row.minSeaM = row.minSeaM === null ? sea : Math.min(row.minSeaM, sea);
            row.maxSeaM = row.maxSeaM === null ? sea : Math.max(row.maxSeaM, sea);
        }
        if (wave !== null) row.maxWaveM = row.maxWaveM === null ? wave : Math.max(row.maxWaveM, wave);
        days.set(date, row);
    }
    if (!days.size) throw new Error('No marine observations');
    return [...days.values()];
}

// Conservative planning cues, not official alert criteria or predictions of flooding/cyclones.
export function forecastCautions(weather, marine) {
    const cautions = [];
    for (const day of weather?.days || []) {
        if (day.rainMm !== null && day.rainMm >= 40) cautions.push({ kind: 'rain', date: day.date });
        if (day.gustKmh !== null && day.gustKmh >= 50) cautions.push({ kind: 'wind', date: day.date });
        if ([95, 96, 99].includes(day.code)) cautions.push({ kind: 'thunder', date: day.date });
    }
    for (const day of marine || []) {
        if (day.maxWaveM !== null && day.maxWaveM >= 2) cautions.push({ kind: 'waves', date: day.date });
    }
    return cautions;
}

export function createConditionsService({ fetchImpl = globalThis.fetch, now = Date.now } = {}) {
    const cache = new Map();
    const pending = new Map();
    async function request(url, params, parse) {
        const endpoint = new URL(url);
        endpoint.search = new URLSearchParams(params).toString();
        const response = await fetchImpl(endpoint, { signal: AbortSignal.timeout(6000), redirect: 'error' });
        if (!response.ok) throw new Error('Forecast provider unavailable');
        return parse(await response.json());
    }
    async function fields(record, marineApplicable) {
        const coordinates = { latitude: record.lat.toFixed(3), longitude: record.lng.toFixed(3), timezone: TIMEZONE };
        const [weather, marine] = await Promise.allSettled([
            request(WEATHER_URL, { ...coordinates, forecast_days: '5',
                temperature_unit: 'celsius', wind_speed_unit: 'kmh', precipitation_unit: 'mm',
                current: 'temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m',
                daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,wind_gusts_10m_max' }, normaliseWeather),
            marineApplicable ? request(MARINE_URL, { ...coordinates, forecast_days: '3', length_unit: 'metric',
                hourly: 'sea_level_height_msl,wave_height' }, normaliseMarine) : Promise.resolve(null),
        ]);
        return {
            weather: weather.status === 'fulfilled' ? weather.value : null,
            marine: marine.status === 'fulfilled' ? marine.value : null,
            fetchedAt: new Date(now()).toISOString(),
        };
    }
    async function get(record, district, isDestination) {
        const coastal = coastalDistricts.has(district?.id);
        // Marine grid is useful only for known coastal beach destinations, not inland district centres.
        const marineApplicable = Boolean(isDestination && coastal && record.category === 'Beach');
        const base = {
            id: record.id, districtId: district?.id || null, bestTime: record.bestTime || district?.bestTime || '',
            coastal, marineApplicable, officialAlertStatus: 'not_verified', warningSources,
            timezone: TIMEZONE,
        };
        if (!validCoordinates(record.lat, record.lng)) return { ...base, weather: null, marine: null, fetchedAt: null, cautions: [] };
        const key = [record.lat.toFixed(3), record.lng.toFixed(3), marineApplicable].join(':');
        let data = cache.get(key);
        if (!data || data.expiresAt <= now()) {
            let work = pending.get(key);
            if (!work && pending.size < MAX_PENDING) {
                work = fields(record, marineApplicable).then(value => {
                    if (cache.size >= MAX_CACHE) cache.delete(cache.keys().next().value);
                    cache.set(key, { value, expiresAt: now() + (value.weather && (!marineApplicable || value.marine) ? FRESH_MS : RETRY_MS) });
                    return value;
                }).finally(() => pending.delete(key));
                pending.set(key, work);
            }
            data = work ? { value: await work } : null;
        }
        const value = data?.value || { weather: null, marine: null, fetchedAt: null };
        return { ...base, ...value, cautions: forecastCautions(value.weather, value.marine) };
    }
    return { get };
}
