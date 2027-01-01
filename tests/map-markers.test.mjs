import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BD_DISTRICTS } from '../src/data/bdDistricts.js';
import { buildMapMarkers, groupMapMarkers, activateMapMarker } from '../src/utils/mapMarkers.js';
import { pointInGeometry } from '../src/utils/bdGeometry.js';

const catalogue = JSON.parse(readFileSync('server/data/initial.json', 'utf8'));

test('all published tourist spots produce separate navigable marker records, with bilingual names', () => {
    const published = catalogue.destinations.filter(d => d.published);
    const markers = buildMapMarkers({ destinations: catalogue.destinations, lang: 'bn' });
    assert.equal(markers.length, published.length);
    assert.equal(new Set(markers.map(m => m.id)).size, published.length);
    for (const marker of markers) {
        const record = published.find(d => d.id === marker.id);
        assert.equal(marker.type, 'destination');
        assert.equal(marker.name, record.nameBn || record.name);
        assert.equal(marker.lat, record.lat);
        assert.equal(marker.lng, record.lng);
        const routes = [];
        activateMapMarker(marker, { onDestination: id => routes.push('/destination/' + id), onDistrict: () => assert.fail('wrong route') });
        assert.deepEqual(routes, ['/destination/' + record.id]);
    }
});

test('two tourist spots sharing a coordinate remain individually selectable', () => {
    const a = { id:'a', name:'Place A', lat:23.7,lng:90.4 };
    const b = { ...a, id:'b', name:'Place B' };
    const markers = buildMapMarkers({ destinations:[a,b,a,{ ...a, id:'unpublished', published:false },{ ...a,id:'invalid',lat:0 }] });
    const groups = groupMapMarkers(markers);
    assert.equal(groups.length,1);
    assert.deepEqual(groups[0].map(m => m.id), ['a','b']);
    const selected = [];
    for (const item of groups[0]) activateMapMarker(item,{onDestination:id=>selected.push(id)});
    assert.deepEqual(selected,['a','b']);
});

test('emergency pins retain district selection rather than opening tourist pages', () => {
    const markers = buildMapMarkers({ emergencyDistricts: catalogue.districts });
    assert.equal(markers.length,64);
    const selected=[];
    for (const marker of markers) activateMapMarker(marker, {onDistrict:id=>selected.push(id),onDestination:()=>assert.fail('wrong route')});
    assert.deepEqual(selected,catalogue.districts.map(d=>d.id));
});

test('food and product placements are approximate when no coordinates are stored', () => {
    const record = catalogue.foods.find(f => !Number.isFinite(f.lat));
    const marker = buildMapMarkers({ foods:[record], features:BD_DISTRICTS.features })[0];
    assert.ok(marker);
    assert.equal(marker.approximate,true);
    const feature = BD_DISTRICTS.features.find(f=>f.properties.id===record.districtId);
    assert.ok(pointInGeometry([marker.lng,marker.lat],feature.geometry));
    let food;
    activateMapMarker(marker,{onFood:m=>food=m,onDestination:()=>assert.fail('wrong route')});
    assert.equal(food.id,record.id);
});
