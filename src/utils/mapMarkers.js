import { pointInsideDistrict } from './bdGeometry.js';

const validPoint = (lat, lng) => Number.isFinite(lat) && Number.isFinite(lng)
    && lat >= 20 && lat <= 27 && lng >= 87 && lng <= 93;
const nameOf = (record, lang) => (lang === 'bn' ? record.nameBn || record.name : record.name) || record.id;

// All map views share the same marker model. Food/products without a known
// coordinate are illustrative district locations, never shop addresses.
export function buildMapMarkers({ destinations = [], foods = [], emergencyDistricts = [], features = [], districtId, lang = 'en' } = {}) {
    const markers = [];
    const seen = new Set();
    const add = (record, type, lat, lng, extra = {}) => {
        const key = type + ':' + record.id;
        if (!record.id || seen.has(key) || !validPoint(lat, lng)) return;
        seen.add(key);
        markers.push({ key, id: record.id, type, lat, lng, name: nameOf(record, lang), ...extra });
    };
    for (const record of destinations) {
        if (record.published === false) continue;
        add(record, 'destination', record.lat, record.lng, { category: record.category, imageUrl: record.imageUrl });
    }
    const byId = new Map(features.map(feature => [feature.properties.id, feature]));
    for (const record of foods) {
        const hasCoordinates = validPoint(record.lat, record.lng);
        const point = hasCoordinates ? [record.lat, record.lng] : pointInsideDistrict(byId.get(record.districtId || districtId), record.id);
        if (point) add(record, 'food', point[0], point[1], { category: record.type, approximate: !hasCoordinates, imageUrl: record.imageUrl });
    }
    for (const district of emergencyDistricts) add(district, 'emergency', district.lat, district.lng);
    return markers;
}

// Exact/coincident pins share a menu so that a tourist spot cannot be hidden
// behind a different attraction at the same catalogue coordinates.
export function groupMapMarkers(markers) {
    const groups = new Map();
    for (const marker of markers) {
        const key = marker.lat.toFixed(5) + ',' + marker.lng.toFixed(5);
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(marker);
    }
    return [...groups.values()];
}

export function activateMapMarker(marker, { onDestination, onDistrict, onFood } = {}) {
    if (marker.type === 'destination') onDestination?.(marker.id);
    else if (marker.type === 'emergency') onDistrict?.(marker.id);
    else if (marker.type === 'food') onFood?.(marker);
}
