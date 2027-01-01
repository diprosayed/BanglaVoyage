import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { activateMapMarker, buildMapMarkers, groupMapMarkers } from '../../utils/mapMarkers.js';

// Shared boundary map: the original home-page palette and genuine district
// geometry are used on the landing page, detail pages and all Maps tabs.
const COLORS = {
    land: '#A9CDBA', hover: '#7FB39C', selected: '#E8C46A',
    visited: '#16845E', border: '#3F7A65', coast: '#0C332A', water: '#CFE3DB',
};
const EMPTY = [];
const nameOf = (record, lang) => (lang === 'bn' ? record?.nameBn || record?.name : record?.name) || '';
function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
}
function districtStyle(id, selectedId, visitedIds, hovered) {
    const selected = id === selectedId;
    const visited = visitedIds.includes(id);
    return {
        fillColor: selected ? COLORS.selected : visited ? COLORS.visited : hovered ? COLORS.hover : COLORS.land,
        fillOpacity: 1, color: selected ? COLORS.coast : COLORS.border,
        weight: selected ? 2.2 : hovered ? 1.6 : 0.9, opacity: 1,
    };
}

export const BdDistrictMap = ({
    districts = EMPTY, destinations = EMPTY, foods = EMPTY, emergencyDistricts = EMPTY,
    visitedIds = EMPTY, lang = 'en', t, selectedId, onSelect, onOpen, onDestination,
    focusSelected = true, showLabels = true,
}) => {
    const containerRef = useRef(null);
    const mapRef = useRef(null);
    const boundaryRef = useRef(null);
    const labelRef = useRef([]);
    const boundsRef = useRef(null);
    const fitZoomRef = useRef(null);
    const [features, setFeatures] = useState(null);
    const [failed, setFailed] = useState(false);
    const [zoomed, setZoomed] = useState(false);
    const [activeFood, setActiveFood] = useState(null);
    const bn = lang === 'bn';
    const props = useRef({});
    // Event handlers installed once read the latest selection and callbacks.
    props.current = { lang, selectedId, visitedIds, onSelect, onDestination, showLabels };
    const byId = useMemo(() => new Map(districts.map(d => [d.id, d])), [districts]);
    const markers = useMemo(() => buildMapMarkers({
        destinations, foods, emergencyDistricts, features: features || EMPTY, districtId: selectedId, lang,
    }), [destinations, foods, emergencyDistricts, features, selectedId, lang]);
    const selected = selectedId ? byId.get(selectedId) : null;

    function resetCountry(animate = false) {
        const map = mapRef.current;
        if (!map || !boundsRef.current || !map.getSize().x || !map.getSize().y) return;
        const bounds = boundsRef.current;
        const zoom = map.getBoundsZoom(bounds, false, [28, 28]);
        fitZoomRef.current = zoom;
        map.setView(bounds.getCenter(), zoom, { animate });
        setZoomed(false);
    }

    // Labels are real Leaflet overlays anchored to coordinates, not an
    // absolute SVG whose origin can drift after panning or zooming.
    function syncLabels() {
        const map = mapRef.current;
        if (!map) return;
        const { lang: language, selectedId: current, showLabels: enabled } = props.current;
        const occupied = [];
        const size = map.getSize();
        const labels = [...labelRef.current].sort((a,b) =>
            Number(b.id === current) - Number(a.id === current) || b.area - a.area);
        for (const item of labels) {
            const node = item.tooltip.getElement();
            if (!node) continue;
            const name = nameOf(item.feature.properties, language);
            if (item.text.textContent !== name) {
                item.text.textContent = name;
                item.tooltip.update();
            }
            const point = map.latLngToContainerPoint(item.tooltip.getLatLng());
            const halfWidth = (node.offsetWidth || name.length * 6) / 2 + 2;
            const halfHeight = (node.offsetHeight || 12) / 2 + 2;
            const box = { left: point.x-halfWidth, right: point.x+halfWidth, top: point.y-halfHeight, bottom: point.y+halfHeight };
            const outside = box.right < 0 || box.left > size.x || box.bottom < 0 || box.top > size.y;
            const collision = occupied.some(b => box.left < b.right && box.right > b.left && box.top < b.bottom && box.bottom > b.top);
            const visible = enabled && !outside && (!collision || item.id === current);
            node.style.visibility = visible ? 'visible' : 'hidden';
            if (visible) occupied.push(box);
        }
    }

    useEffect(() => {
        if (!containerRef.current) return;
        let cancelled = false;
        let observer;
        let resizeFrame;
        const map = L.map(containerRef.current, {
            center: [23.7, 90.35], zoom: 7, minZoom: 3, maxZoom: 12,
            zoomSnap: 0.05, zoomDelta: 0.75, zoomControl: false,
            attributionControl: false, scrollWheelZoom: false,
        });
        mapRef.current = map;
        for (const [pane, z] of [['bd-land',250],['bd-border',420],['bd-label',440],['bd-pins',650]]) {
            map.createPane(pane).style.zIndex = String(z);
        }
        L.control.zoom({ position: 'topright' }).addTo(map);
        L.control.attribution({ position: 'bottomright', prefix: false })
            .addAttribution('Districts: geoBoundaries / BBS / OCHA ROAP (CC BY-IGO 3.0)').addTo(map);
        const updateCamera = () => {
            const bounds = boundsRef.current;
            if (bounds && fitZoomRef.current !== null) {
                const centre = map.latLngToContainerPoint(bounds.getCenter());
                const size = map.getSize();
                setZoomed(map.getZoom() > fitZoomRef.current + 0.1 || Math.abs(centre.x-size.x/2) > 12 || Math.abs(centre.y-size.y/2) > 12);
            }
            syncLabels();
        };
        map.on('moveend zoomend', updateCamera);
        async function load() {
            try {
                const { BD_DISTRICTS } = await import('../../data/bdDistricts.js');
                if (cancelled) return;
                const boundaryLayers = new Map();
                const group = L.geoJSON(BD_DISTRICTS, {
                    pane: 'bd-land',
                    style: feature => districtStyle(feature.properties.id, props.current.selectedId, props.current.visitedIds, false),
                    onEachFeature(feature, layer) {
                        const id = feature.properties.id;
                        boundaryLayers.set(id, layer);
                        const label = element('span', 'bd-tip-name', nameOf(feature.properties, props.current.lang));
                        layer.bindTooltip(label, { sticky: true, className: 'bd-tooltip', direction: 'top', offset: [0,-6] });
                        const select = () => props.current.onSelect?.(id);
                        layer.on({
                            mouseover: () => layer.setStyle(districtStyle(id, props.current.selectedId, props.current.visitedIds, true)),
                            mouseout: () => layer.setStyle(districtStyle(id, props.current.selectedId, props.current.visitedIds, false)),
                            click: select,
                        });
                        layer.on('add', () => {
                            const path = layer.getElement();
                            if (!path) return;
                            path.setAttribute('tabindex', '0');
                            path.setAttribute('role', 'button');
                            path.setAttribute('aria-label', nameOf(feature.properties, props.current.lang));
                            path.addEventListener('keydown', event => {
                                if (event.key === 'Enter' || event.key === ' ') {
                                    event.preventDefault();
                                    select();
                                }
                            });
                        });
                    },
                }).addTo(map);
                boundaryRef.current = boundaryLayers;
                L.geoJSON(BD_DISTRICTS, {
                    pane: 'bd-border', interactive: false,
                    style: { fill: false, color: COLORS.coast, weight: 2, opacity: 0.9, lineJoin: 'round' },
                }).addTo(map);
                boundsRef.current = group.getBounds();
                resetCountry();
                for (const feature of BD_DISTRICTS.features) {
                    const [lng, lat] = feature.properties.label;
                    const text = element('span', '', nameOf(feature.properties, props.current.lang));
                    const tooltip = L.tooltip({
                        pane: 'bd-label', permanent: true, direction: 'center',
                        className: 'bd-map-label', interactive: false, opacity: 1,
                    }).setLatLng([lat, lng]).setContent(text).addTo(map);
                    labelRef.current.push({ id: feature.properties.id, area: feature.properties.area || 0, feature, tooltip, text });
                }
                syncLabels();
                setFeatures(BD_DISTRICTS.features);
                observer = new ResizeObserver(() => {
                    cancelAnimationFrame(resizeFrame);
                    resizeFrame = requestAnimationFrame(() => {
                        if (cancelled) return;
                        const wasFit = map.getZoom() <= (fitZoomRef.current ?? map.getZoom()) + 0.1;
                        map.invalidateSize({ pan: false, animate: false });
                        if (wasFit) resetCountry();
                        syncLabels();
                    });
                });
                observer.observe(containerRef.current);
            } catch {
                if (!cancelled) setFailed(true);
            }
        }
        load();
        return () => {
            cancelled = true;
            observer?.disconnect();
            cancelAnimationFrame(resizeFrame);
            map.remove();
            mapRef.current = null;
            boundsRef.current = null;
            fitZoomRef.current = null;
            boundaryRef.current = null;
            labelRef.current = [];
        };
    }, []);

    // Updating language or district selection changes existing layers, never
    // reloads the geometry or adds another copy of the same district.
    useEffect(() => {
        if (!features || !boundaryRef.current) return;
        for (const [id, layer] of boundaryRef.current) {
            layer.setStyle(districtStyle(id, selectedId, visitedIds, false));
            const name = nameOf(layer.feature.properties, lang);
            layer.setTooltipContent(element('span', 'bd-tip-name', name));
            const path = layer.getElement();
            path?.classList.toggle('bd-district--selected', id === selectedId);
            path?.setAttribute('aria-label', name);
        }
        syncLabels();
    }, [features, selectedId, visitedIds, lang, showLabels]);

    useEffect(() => {
        if (!features || !mapRef.current || !focusSelected) return;
        if (!selectedId) {
            resetCountry();
            return;
        }
        const selectedLayer = boundaryRef.current?.get(selectedId);
        const map = mapRef.current;
        if (!selectedLayer) return;
        const size = map.getSize();
        const padding = Math.max(14, Math.min(120, size.x * 0.2, size.y * 0.2));
        map.fitBounds(selectedLayer.getBounds(), { padding: [padding, padding], maxZoom: 9, animate: false });
    }, [features, selectedId, focusSelected]);

    useEffect(() => {
        const map = mapRef.current;
        if (!map || !features) return;
        const layer = L.layerGroup().addTo(map);
        const action = marker => activateMapMarker(marker, {
            onDestination: props.current.onDestination,
            onDistrict: props.current.onSelect,
            onFood: setActiveFood,
        });
        for (const group of groupMapMarkers(markers)) {
            const first = group[0];
            const multiple = group.length > 1;
            const title = multiple ? group.map(m => m.name).join(' · ') : first.name;
            const kind = multiple ? 'group' : first.type;
            const marker = L.marker([first.lat, first.lng], {
                pane: 'bd-pins', keyboard: true, title, alt: title, bubblingMouseEvents: false,
                icon: L.divIcon({
                    className: 'bd-shared-pin',
                    html: '<span class="bd-shared-pin__dot bd-shared-pin__dot--' + kind + '">' + (multiple ? group.length : first.type === 'emergency' ? '+' : '') + '</span>',
                    iconSize: multiple ? [23,23] : [17,17],
                    iconAnchor: multiple ? [11.5,11.5] : [8.5,8.5],
                }),
            }).addTo(layer);
            marker.bindTooltip(element('span', '', title), { className: 'bd-tooltip', direction: 'top', offset: [0,-8] });
            if (multiple) {
                const menu = element('div', 'bd-marker-menu');
                menu.append(element('p', 'bd-marker-menu__heading', bn ? 'একই অবস্থানের স্থান' : 'Places at this location'));
                for (const place of group) {
                    const button = element('button', 'bd-marker-menu__button', place.name);
                    button.type = 'button';
                    button.addEventListener('click', () => { marker.closePopup(); action(place); });
                    menu.append(button);
                }
                marker.bindPopup(menu, { maxWidth: 270 });
            } else {
                marker.on('click', () => action(first));
            }
        }
        return () => layer.remove();
    }, [markers, features, bn]);

    useEffect(() => setActiveFood(null), [selectedId, lang]);

    return <div className="relative h-full w-full">
        <div ref={containerRef} data-testid="bd-district-map" className="bd-district-map h-full w-full outline-none"
            role="region" aria-label={bn ? 'বাংলাদেশের ৬৪ জেলার মানচিত্র' : 'Map of the 64 districts of Bangladesh'}/>
        {failed && <div className="absolute inset-0 z-[800] flex items-center justify-center bg-cream-50/90 p-6 text-center">
            <p className="text-sm text-charcoal-600">{bn ? 'মানচিত্রটি লোড করা যায়নি।' : 'The map could not be loaded.'}</p>
        </div>}
        {zoomed && <button type="button" onClick={() => resetCountry(false)}
            className="absolute top-3 left-3 z-[800] rounded-sm border border-[#3F7A65]/30 bg-cream-50/95 px-3 py-2 text-xs font-semibold text-[#0C332A] shadow-sm hover:bg-white">
            {t?.mapWholeCountry || (bn ? 'পুরো বাংলাদেশ' : 'Whole country')}
        </button>}
        {activeFood && <div className="absolute inset-x-3 bottom-8 z-[800] flex items-start gap-3 rounded bg-[#0C332A] p-3 text-white shadow-xl">
            {activeFood.imageUrl && <img src={activeFood.imageUrl} alt="" className="h-12 w-12 shrink-0 rounded object-cover"/>}
            <div className="min-w-0"><p className="font-semibold">{activeFood.name}</p><p className="text-xs text-white/80">{activeFood.category}</p>
                {activeFood.approximate && <p className="text-xs text-white/70">{bn ? 'আনুমানিক জেলা অবস্থান' : 'Approximate district location'}</p>}
            </div>
            <button type="button" onClick={() => setActiveFood(null)} aria-label={bn ? 'বন্ধ করুন' : 'Close'} className="ml-auto text-lg">×</button>
        </div>}
        {selected && onOpen && !activeFood && <div className="absolute inset-x-3 bottom-8 z-[800] flex flex-wrap items-center justify-between gap-2 border-l-2 border-gold-500 bg-forest-950/95 p-3 text-cream-100 shadow-xl">
            <div className="min-w-0"><p className="display-heading truncate text-lg">{nameOf(selected, lang)}</p><p className="truncate text-xs text-cream-200/70">{bn ? selected.mainAttractionBn : selected.mainAttraction}</p></div>
            <button type="button" onClick={() => onOpen(selected)} className="btn-editorial btn-editorial--gold shrink-0">{bn ? 'গাইড দেখুন' : 'View guide'}</button>
        </div>}
    </div>;
};

export default BdDistrictMap;
