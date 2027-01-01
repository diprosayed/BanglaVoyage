// Structured travel-cost estimation for the GhurAi assistant.
//
// The arithmetic is done here, not by the model, so per-person and group
// totals stay internally consistent. Distances, speeds and fares are the
// same planning assumptions the trip planner already uses — they are
// estimates, not live timetables or confirmed quotations.

import { calculateDistanceKm, bangladeshDate, generateItinerary, legModel } from '../src/utils/tripOptimizer.js';
import { getVerifiedFares, isDate } from './tripPlanner.js';
import { normalizeBengali } from './bengaliText.js';

const nfkc = normalizeBengali;
export const STYLES = ['Budget', 'Standard', 'Comfortable'];
const MODES = { bus: 'Bus', train: 'Train', car: 'Car' };
function validCoords(point) {
    return Number.isFinite(point?.lat) && Number.isFinite(point?.lng) &&
        Math.abs(point.lat) <= 90 && Math.abs(point.lng) <= 180;
}

/**
 * Resolve a user-supplied place name against the real catalogue.
 * Matching is deliberately forgiving so Banglish spellings still resolve.
 */
export function resolveDistrict(query, districts) {
    if (!query || !Array.isArray(districts)) return null;
    const raw = nfkc(String(query).trim());
    if (!raw) return null;
    const lower = nfkc(raw.toLowerCase());
    const squash = value => value.toLowerCase().replace(/[^a-z0-9]/g, '');
    const squashed = squash(raw);
    const findMatch = candidate => {
        if (!candidate) return null;
        const cLower = nfkc(candidate.toLowerCase());
        const cSquashed = squash(candidate);
        let found = districts.find(d => d.id.toLowerCase() === cLower || d.id.toLowerCase() === `dist-${cLower}`);
        if (!found)
            found = districts.find(d => d.name.toLowerCase() === cLower || nfkc(d.nameBn || '') === cLower);
        // Bengali names are compared on their nukta-stripped form, because
        // "ঢ" + "ড়" and "ড়" are visually identical but not canonically equal.
        if (!found && candidate !== cLower)
            found = districts.find(d => nfkc(d.nameBn || '') === cLower);
        if (!found && cSquashed)
            found = districts.find(d => squash(d.name) === cSquashed || squash(nfkc(d.nameBn || '')) === cSquashed);
        if (!found && cSquashed)
            found = districts.find(d => squash(d.id.replace(/^dist-/, '')) === cSquashed);
        // Last resort: a district whose name contains the query (or vice versa).
        if (!found && cSquashed.length >= 3)
            found = districts.find(d => squash(d.name).includes(cSquashed)
                || (d.nameBn && nfkc(d.nameBn).includes(cLower))
                // The reverse direction: the query carries extra words around
                // the district name ("kothay sylhet e").
                || cSquashed.includes(squash(d.name))
                || cSquashed.includes(squash(d.id.replace(/^dist-/, ''))));
        return found && validCoords(found) ? found : null;
    };

    let match = findMatch(raw);
    if (!match) {
        // Banglish attaches a locative particle to the place name
        // ("Sylhet e", "Cox e Bazar"). The particle is not part of the
        // district name, so it is trimmed and the match is retried.
        const withoutParticle = raw.replace(/\s+(?:e|te|er|tai|ay|o|oi|to)$/i, '').trim();
        if (withoutParticle && withoutParticle !== raw)
            match = findMatch(withoutParticle);
    }
    if (!match) {
        // The particle can also be written without a space ("Sylhete") or
        // sit inside the name ("Cox e Bazar"). Both are retried by
        // removing the particle and rejoining the remaining words.
        const rejoined = raw.replace(/\s+(?:e|te|er|tai|ay|oi|to)\s+/gi, ' ').replace(/\s*(?:e|te|er|tai|ay|oi|to)$/i, '').trim();
        if (rejoined && rejoined !== raw)
            match = findMatch(rejoined);
        if (!match) {
            const squashedNoParticle = raw.replace(/\s+/g, '').replace(/(?:e|te|er|tai|ay|oi|to)$/i, '');
            if (squashedNoParticle && squashedNoParticle !== raw)
                match = findMatch(squashedNoParticle);
        }
    }
    if (!match) {
        // Common alternate spellings used in everyday Banglish and English.
        // These are explicit pairs rather than fuzzy edits, so a wrong
        // district is never matched by accident.
        const variants = [
            ['cox sbazar', 'coxsbazar'],
            ['coxbazar', 'coxsbazar'],
            ['comilla', 'cumilla'],
            ['bogra', 'bogura'],
            ['jossore', 'jashore'],
            ['barisal', 'barishal'],
            ['chattogong', 'chattogram'],
        ];
        // Each variant is tried against the raw query and against the forms
        // left after the locative particle is removed, because the particle
        // is usually written after the place name ("Bogra e").
        const candidates = [raw];
        const trimmed = raw.replace(/\s+(?:e|te|er|tai|ay|oi|to)$/i, '').trim();
        if (trimmed && trimmed !== raw) candidates.push(trimmed);
        // A particle can also sit inside the name ("Cox e Bazar").
        const rejoined = raw.replace(/\s+(?:e|te|er|tai|ay|oi|to)\s+/gi, ' ').trim();
        if (rejoined && rejoined !== raw) candidates.push(rejoined);
        for (const candidate of candidates) {
            const cSquashed = squash(candidate);
            for (const [from, to] of variants) {
                if (cSquashed === from) {
                    match = districts.find(d => squash(d.id.replace(/^dist-/, '')) === to);
                    if (match) break;
                }
            }
            if (match) break;
        }
    }
    return match && validCoords(match) ? match : null;
}

/**
 * Estimate the one-way cost of a single transport mode between two districts.
 */
export function estimateLeg(from, to, mode, { catalogue = {}, travelDate = bangladeshDate(), people = 1 } = {}) {
    const districts = catalogue.districts || [from, to];
    const config = { transportMode: MODES[mode] || 'Bus', districts, trains: catalogue.trains || [],
        verifiedFares: getVerifiedFares(districts) };
    const leg = legModel({ ...from, districtId: from.id }, { ...to, districtId: to.id }, config, travelDate);
    const group = leg.fareUnitBdt * (leg.fareUnit === 'vehicle' ? Math.ceil(people / 4) : people);
    return { ...leg, requestedMode: mode, mode: leg.mode.toLowerCase(),
        available: !leg.fallback, groupBdt: Math.round(group),
        perPersonBdt: Math.round(group / people),
        perVehicleBdt: leg.fareUnit === 'vehicle' ? Math.round(leg.fareUnitBdt) : null };
}

/**
 * District-centre quote using the same itinerary, seasonal and transport
 * engine as the planner. No attractions have been chosen, so entry fees are
 * deliberately excluded (the centre is not a ticketed attraction).
 */
export function estimateTripBudget({
    from, to, people = 2, days = 2, roundTrip = true,
    mode = 'mixed', style = 'Standard', travelDate = bangladeshDate(), catalogue = {},
}) {
    const travellers = Math.max(1, Math.min(20, Math.floor(people) || 1));
    const tripDays = Math.max(1, Math.min(15, Math.floor(days) || 1));
    if (!isDate(travelDate)) throw new TypeError('Invalid travel date');
    const districts = catalogue.districts || [from, to];
    const config = { startLocation: from.name, startDistrictId: from.id, startLat: from.lat, startLng: from.lng,
        destinations: [{ ...to, districtId: to.id, entryFeeBdt: 0 }], districts, trains: catalogue.trains || [],
        verifiedFares: getVerifiedFares(districts), people: travellers, days: tripDays,
        travelStyle: style, travelDate, budgetBdt: Number.MAX_SAFE_INTEGER, optimize: false, roundTrip };
    const comparisons = Object.fromEntries(Object.keys(MODES).map(m =>
        [m, estimateLeg(from, to, m, { catalogue, travelDate, people: travellers })]));
    const available = Object.values(comparisons).filter(l => l.available);
    const cheapest = [...available].sort((a,b) => a.groupBdt - b.groupBdt)[0].requestedMode;
    const fastest = [...available].sort((a,b) => a.travelTimeHours - b.travelTimeHours)[0].requestedMode;
    const itinerary = generateItinerary({ ...config, transportMode: MODES[mode] || 'Mixed' });
    const { costs } = itinerary;
    const legs = itinerary.dayPlans.flatMap(day => day.legs);
    const first = legs[0], last = roundTrip ? legs.at(-1) : null;
    const oneWayBdt = Math.round(first.fareUnitBdt * (first.fareUnit === 'vehicle' ? costs.assumptions.vehicles : travellers));
    const returnBdt = roundTrip ? costs.transportBdt - oneWayBdt : 0;
    return {
        from: { id: from.id, name: from.name, nameBn: from.nameBn },
        to: { id: to.id, name: to.name, nameBn: to.nameBn },
        people: travellers, days: tripDays, nights: costs.assumptions.nights, rooms: costs.assumptions.rooms,
        vehicles: costs.assumptions.vehicles, roundTrip, style, mode: first.mode.toLowerCase(),
        oneWayBdt, returnBdt, perPersonBdt: costs.perPersonBdt, totalBdt: costs.totalBdt,
        breakdown: { transportBdt: costs.transportBdt, localTransportBdt: costs.localTransportBdt,
            foodBdt: costs.foodBdt, accommodationBdt: costs.hotelBdt, entryFeesBdt: costs.entryFeesBdt,
            contingencyBdt: costs.contingencyBdt },
        legs: { oneWay: first, return: last }, comparisons: { ...comparisons, cheapest, fastest },
        travelDate, warnings: itinerary.warnings, seasons: costs.assumptions.seasons,
        provenance: { outbound: first.fareSource, return: last?.fareSource || null },
        note: 'District-centre estimate using the trip planner; attraction fees excluded. Actual costs and schedules may vary.',
    };
}

/**
 * Find nearby districts worth visiting, ordered by distance from a district.
 */
export function nearbyDistricts(district, districts, limit = 5) {
    if (!district || !Array.isArray(districts)) return [];
    return districts
        .filter(d => d.id !== district.id && validCoords(d))
        .map(d => ({
            id: d.id,
            name: d.name,
            nameBn: d.nameBn,
            mainAttraction: d.mainAttraction,
            distanceKm: calculateDistanceKm(district.lat, district.lng, d.lat, d.lng),
        }))
        .sort((a, b) => a.distanceKm - b.distanceKm)
        .slice(0, limit);
}
