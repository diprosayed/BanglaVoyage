import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { spawn, execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createServer } from 'node:net';
import { once } from 'node:events';
import { setTimeout as wait } from 'node:timers/promises';

// No production data or fixed passwords: each run gets an isolated database,
// random test credentials, its own uploads folder and an available local port.
test('backend modules, authorization, validation, rate limiting and restart persistence', { timeout: 120000 }, async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'banglavoyage-backend-'));
    const database = path.join(dir, 'test.sqlite');
    writeFileSync(database, '');
    const probe = createServer();
    probe.listen(0, '127.0.0.1');
    await once(probe, 'listening');
    const port = probe.address().port;
    await new Promise(resolve => probe.close(resolve));
    const adminPassword = randomBytes(24).toString('hex');
    const password = randomBytes(24).toString('hex');
    const email = 'integration-' + randomBytes(8).toString('hex') + '@example.com';
    const env = { ...process.env, DATABASE_URL: 'file:' + database, PORT: String(port),
        JWT_SECRET: randomBytes(32).toString('hex'), BHROMON_UPLOAD_DIR: path.join(dir, 'uploads'),
        BHROMON_DEMO_ADMIN_PASSWORD: adminPassword, BHROMON_DEMO_TRAVELER_PASSWORD: '',
        COOKIE_SECURE: 'false', TRUST_PROXY_HOPS: '0' };
    const base = 'http://127.0.0.1:' + port;
    let child; let output = '';
    const stop = async () => {
        if (child && child.exitCode === null && child.signalCode === null) {
            const closed = once(child, 'exit');
            child.kill();
            await closed;
        }
    };
    const start = async () => {
        child = spawn(process.execPath, ['server.js', '--production'], { env, stdio: ['ignore', 'pipe', 'pipe'] });
        child.stdout.on('data', d => { output += d; });
        child.stderr.on('data', d => { output += d; });
        for (let i = 0; i < 200; i++) {
            if (child.exitCode !== null) throw Error(output);
            try { if ((await fetch(base + '/api/divisions')).ok) return; } catch {}
            await wait(100);
        }
        throw Error('Server did not become ready: ' + output);
    };
    const request = async (endpoint, method = 'GET', body, token, extraHeaders = {}) => {
        const response = await fetch(base + endpoint, { method,
            headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
                ...(token ? { Authorization: 'Bearer ' + token } : {}), ...extraHeaders },
            body: body === undefined ? undefined : JSON.stringify(body) });
        const data = await response.json();
        return { response, data };
    };
    try {
        execFileSync(process.execPath, ['node_modules/prisma/build/index.js', 'db', 'push', '--skip-generate'], { env, stdio: 'pipe' });
        await start();
        const catalogue = await request('/api/districts');
        assert.equal(catalogue.data.length, 64);
        assert.equal((await request('/api/divisions')).data.length, 8);
        assert.equal(catalogue.response.headers.get('cache-control'), 'no-store');
        assert.equal(catalogue.response.headers.get('x-content-type-options'), 'nosniff');
        assert.equal(catalogue.response.headers.get('x-frame-options'), 'SAMEORIGIN');
        assert.equal(catalogue.response.headers.get('x-powered-by'), null);
        const assistant = await request('/api/assistant', 'POST', { message: 'Dhaka to Sylhet bus travel budget', people: 3, days: 2, travelDate: '2027-01-15' });
        assert.equal(assistant.response.status, 200);
        assert.equal(assistant.data.source, 'calculator');
        assert.equal(assistant.data.budget.travelDate, '2027-01-15');
        assert.ok(assistant.data.budget.totalBdt > 0);
        assert.equal(assistant.data.budget.oneWayBdt + assistant.data.budget.returnBdt, assistant.data.budget.breakdown.transportBdt);
        assert.equal((await request('/api/assistant', 'POST', { message: 'Dhaka to Sylhet budget', travelDate: '2027-02-30' })).response.status, 400);
        assert.equal((await request('/api/assistant', 'POST', { message: 'write a python script' })).data.source, 'guard');
        const docs = (await request('/api/docs')).data;
        assert.equal(docs.openapi, '3.0.3');
        for (const file of ['auth', 'catalogue', 'journey', 'journal', 'admin', 'exports', 'assistant', 'conditions']) {
            const source = readFileSync('server/routes/' + file + '.js', 'utf8');
            for (const match of source.matchAll(/app\.(get|post|patch|delete)\('([^']+)'/g)) {
                const route = match[2].replace(/:([\w]+)/g, '{$1}');
                assert.ok(docs.paths[route]?.[match[1]], 'Missing docs for ' + match[1] + ' ' + route);
            }
        }
        assert.equal((await request('/api/does-not-exist')).response.status, 404);
        assert.equal((await request('/api/destinations/nonexistent/conditions')).response.status, 404);
        assert.equal((await request('/api/districts/nonexistent/conditions')).response.status, 404);
        assert.equal((await request('/api/user/trips')).response.status, 401);
        const destinations = (await request('/api/destinations')).data;
        assert.ok(destinations.length > 100);
        const foods = (await request('/api/foods')).data;
        assert.ok(foods.length > 0);
        assert.ok((await request('/api/search?q=Dhaka')).data.districts.length);
        const exportResponse = await fetch(base + '/api/export/catalog.xlsx');
        assert.equal(exportResponse.status, 200);
        assert.match(exportResponse.headers.get('content-type'), /spreadsheetml/);
        assert.ok((await exportResponse.arrayBuffer()).byteLength > 1000);

        const malformed = await fetch(base + '/api/auth/register', { method: 'POST',
            headers: { 'Content-Type': 'application/json' }, body: '{"name":' });
        assert.equal(malformed.status, 400);
        assert.equal((await request('/api/auth/register', 'POST', { email: 'bad', name: 'Tester', password })).response.status, 400);
        const registered = await request('/api/auth/register', 'POST', { email, name: 'Tester', password, role: 'ADMIN' });
        assert.equal(registered.response.status, 201);
        assert.equal(registered.data.user.role, 'USER');
        assert.equal(registered.data.user.passwordHash, undefined);
        assert.equal(registered.data.user.sessionVersion, undefined);
        const cookie = registered.response.headers.get('set-cookie');
        assert.match(cookie, /HttpOnly/i);
        assert.match(cookie, /SameSite=Lax/i);
        assert.doesNotMatch(cookie, /; Secure/i);
        const token = registered.data.token;
        const cookieMe = await request('/api/auth/me', 'GET', undefined, null, { Cookie: cookie.split(';')[0] });
        assert.equal(cookieMe.data.user.id, registered.data.user.id);
        assert.equal((await request('/api/admin/users', 'GET', undefined, token)).response.status, 403);
        assert.equal((await request('/api/auth/profile', 'PATCH', { preferredLang: 'xx' }, token)).response.status, 400);
        assert.equal((await request('/api/auth/profile', 'PATCH', { name: 'New Name', role: 'ADMIN', preferredLang: 'bn' }, token)).data.user.role, 'USER');
        assert.equal((await request('/api/user/saved-destinations/invalid', 'POST', {}, token)).response.status, 404);
        const bookmark = await request('/api/user/saved-destinations/' + destinations[0].id, 'POST', {}, token);
        assert.ok(bookmark.data.savedDestinationIds.includes(destinations[0].id));
        assert.equal((await request('/api/user/saved-foods/' + foods[0].id, 'POST', {}, token)).response.status, 200);
        // District quests, not destination quests: state is account-scoped,
        // known tasks only and no check-in before all tasks are persisted.
        const quest = (await request('/api/districts/dist-dhaka')).data.quest;
        assert.equal(quest.tasks.length, 3);
        assert.equal((await request('/api/districts?id=dist-dhaka')).data.quest.stickerUrl, quest.stickerUrl);
        assert.equal((await fetch(base + quest.stickerUrl)).status, 200);
        const patchPath = '/api/user/district-quests/dist-dhaka';
        const visitPath = '/api/user/visited-districts/dist-dhaka';
        assert.equal((await request(patchPath,'PATCH',{taskId:quest.tasks[0].id,checked:true})).response.status,401);
        assert.equal((await request(visitPath,'POST',{},token)).response.status,409);
        assert.equal((await request(patchPath,'PATCH',{taskId:'invented',checked:true},token)).response.status,400);
        assert.equal((await request(patchPath,'PATCH',{taskId:quest.tasks[0].id,checked:'true'},token)).response.status,400);
        for (const task of quest.tasks.slice(0,2))
            assert.equal((await request(patchPath,'PATCH',{taskId:task.id,checked:true},token)).response.status,200);
        assert.equal((await request(visitPath,'POST',{},token)).response.status,409);
        await request(patchPath,'PATCH',{taskId:quest.tasks[0].id,checked:false},token);
        const partial = (await request('/api/auth/me','GET',undefined,token)).data.user.districtQuestProgress['dist-dhaka'];
        assert.deepEqual(partial.completedTaskIds,[quest.tasks[1].id]);
        await request(patchPath,'PATCH',{taskId:quest.tasks[0].id,checked:true},token);
        await request(patchPath,'PATCH',{taskId:quest.tasks[2].id,checked:true},token);
        const awarded = await request(visitPath,'POST',{},token);
        assert.equal(awarded.response.status,200);
        assert.equal(awarded.data.newlyEarned,true);
        assert.deepEqual(awarded.data.visitedDistrictIds,['dist-dhaka']);
        const earnedAt = awarded.data.districtQuestProgress['dist-dhaka'].completedAt;
        assert.ok(earnedAt);
        const retry = await request(visitPath,'POST',{},token);
        assert.equal(retry.data.newlyEarned,false);
        assert.equal(retry.data.passportStamps.length,1);
        assert.equal(retry.data.districtQuestProgress['dist-dhaka'].completedAt,earnedAt);
        assert.equal((await request(patchPath,'PATCH',{taskId:quest.tasks[0].id,checked:false},token)).response.status,409);
        const sylhet = (await request('/api/districts/dist-sylhet')).data.quest;
        await request('/api/user/district-quests/dist-sylhet','PATCH',{taskId:sylhet.tasks[0].id,checked:true},token);
        const trip = { title: 'Weekend', startLocation: 'Dhaka', days: 2, people: 2, budgetBdt: 15000,
            travelStyle: 'Standard', transportMode: 'Train', travelDate: '2027-01-15', totalEstimatedBdt: 1, destinationIds: [destinations[0].id] };
        assert.equal((await request('/api/user/trips', 'POST', { ...trip, days: -1 }, token)).response.status, 400);
        assert.equal((await request('/api/user/trips', 'POST', { ...trip, destinationIds: ['invalid'] }, token)).response.status, 400);
        const estimate = await request('/api/trips/estimate', 'POST', trip);
        assert.equal(estimate.response.status, 200);
        assert.equal(estimate.data.calculatedBy, 'server');
        assert.ok(estimate.data.costs.totalBdt > 1);
        assert.equal(estimate.data.dayPlans.length, trip.days);
        assert.equal(estimate.data.dayPlans[0].date, trip.travelDate);
        assert.equal((await request('/api/trips/estimate', 'POST', { ...trip, travelDate: '2027-02-30' })).response.status, 400);
        assert.equal((await request('/api/trips/estimate', 'POST', { ...trip, startLocation: 'unknown' })).response.status, 400);
        const saved = await request('/api/user/trips', 'POST', trip, token);
        assert.equal(saved.response.status, 201);
        assert.equal(saved.data.title, trip.title);
        assert.equal(saved.data.totalEstimatedBdt, estimate.data.costs.totalBdt);
        assert.deepEqual(saved.data.destinationIds, estimate.data.orderedDestinations.map(d => d.id));
        assert.deepEqual(saved.data.warnings, estimate.data.warnings);
        const admin = await request('/api/auth/login', 'POST', { email: 'admin@banglavoyage.com', password: adminPassword });
        assert.equal(admin.response.status, 200);
        assert.equal((await request('/api/admin/overview', 'GET', undefined, admin.data.token)).response.status, 200);
        const invalidImage = await fetch(base + '/api/admin/images', { method: 'POST',
            headers: { Authorization: 'Bearer ' + admin.data.token, 'Content-Type': 'image/webp' }, body: 'not an image' });
        assert.equal(invalidImage.status, 400);
        const food = await request('/api/admin/foods', 'POST', { name: 'Test food', districtId: 'dist-dhaka', type: 'Famous Food' }, admin.data.token);
        assert.equal(food.response.status, 201);
        assert.equal((await request('/api/admin/foods/' + food.data.id, 'DELETE', undefined, admin.data.token)).response.status, 200);
        // A second traveler cannot read or delete someone else's trip.
        const other = await request('/api/auth/register', 'POST', { email: 'other-' + email, name: 'Other', password });
        assert.equal(other.response.status, 201);
        assert.deepEqual(other.data.user.districtQuestProgress,{});
        assert.equal((await request(visitPath,'POST',{},other.data.token)).response.status,409);
        assert.deepEqual((await request('/api/user/trips', 'GET', undefined, other.data.token)).data, []);
        assert.equal((await request('/api/user/trips/' + saved.data.id, 'DELETE', undefined, other.data.token)).response.status, 404);

        // Private journal: validated, owner-scoped, separate from trips and quests.
        const journal = '/api/user/journal';
        const memory = { title: 'River memories', districtId: 'dist-dhaka', visitDate: '2020-02-29',
            notes: 'নদীর পাশে একটি সুন্দর দিন', expenseBdt: 1200, rating: 5 };
        const otherToken = other.data.token;
        assert.equal((await request(journal)).response.status, 401);
        assert.equal((await request(journal, 'POST', memory)).response.status, 401);
        for (const invalid of [{ title: ' ' }, { districtId: 'unknown' }, { visitDate: '2020-02-30' },
            { visitDate: '9999-01-01' }, { expenseBdt: -1 }, { expenseBdt: '100' }, { rating: 6 }, { notes: 'x'.repeat(5001) }])
            assert.equal((await request(journal, 'POST', { ...memory, ...invalid }, token)).response.status, 400);
        const createdMemory = await request(journal, 'POST', { ...memory, userId: other.data.user.id }, token);
        assert.equal(createdMemory.response.status, 201);
        assert.equal(createdMemory.data.userId, undefined);
        assert.deepEqual(createdMemory.data.photos, []);
        const memoryPath = journal + '/' + createdMemory.data.id;
        assert.equal((await request(memoryPath, 'PATCH', { ...memory, rating: 0 }, token)).response.status, 400);
        const edited = await request(memoryPath, 'PATCH', { ...memory, notes: 'Updated memories', rating: 4, expenseBdt: 0 }, token);
        assert.equal(edited.response.status, 200);
        assert.equal(edited.data.rating, 4);
        assert.equal(edited.data.expenseBdt, 0);
        const newer = await request(journal, 'POST', { title: 'Newer memory', districtId: 'dist-sylhet', visitDate: '2020-03-01' }, token);
        assert.equal(newer.data.expenseBdt, null);
        assert.equal(newer.data.rating, null);
        assert.equal((await request(journal, 'GET', undefined, token)).data[0].id, newer.data.id);
        const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR0sAAAAASUVORK5CYII=', 'base64');
        const upload = (auth, body = png, type = 'image/png', endpoint = memoryPath + '/photos') => fetch(base + endpoint,
            { method: 'POST', headers: { ...(auth ? { Authorization: 'Bearer ' + auth } : {}), 'Content-Type': type }, body });
        assert.equal((await upload(null)).status, 401);
        assert.equal((await upload(otherToken)).status, 404);
        assert.equal((await upload(token, Buffer.from('not an image'))).status, 400);
        assert.equal((await upload(token, png, 'image/svg+xml')).status, 400);
        assert.equal((await upload(token, Buffer.alloc(2 * 1024 * 1024 + 1))).status, 413);
        const photos = [];
        for (let i = 0; i < 3; i++) {
            const uploaded = await upload(token);
            assert.equal(uploaded.status, 201);
            const photo = await uploaded.json();
            assert.equal(photo.data, undefined);
            assert.equal(photo.sizeBytes, png.length);
            photos.push(photo);
        }
        assert.equal((await upload(token)).status, 409);
        const photoPath = memoryPath + '/photos/' + photos[0].id;
        assert.equal((await fetch(base + photoPath)).status, 401);
        const retrievedPhoto = await fetch(base + photoPath, { headers: { Cookie: cookie.split(';')[0] } });
        assert.equal(retrievedPhoto.status, 200);
        assert.equal(retrievedPhoto.headers.get('content-type'), 'image/png');
        assert.equal(retrievedPhoto.headers.get('cache-control'), 'no-store');
        assert.deepEqual(Buffer.from(await retrievedPhoto.arrayBuffer()), png);
        for (const wrongToken of [otherToken, admin.data.token]) {
            assert.deepEqual((await request(journal, 'GET', undefined, wrongToken)).data, []);
            assert.equal((await request(memoryPath, 'PATCH', memory, wrongToken)).response.status, 404);
            assert.equal((await request(memoryPath, 'DELETE', undefined, wrongToken)).response.status, 404);
            assert.equal((await request(photoPath, 'DELETE', undefined, wrongToken)).response.status, 404);
            assert.equal((await fetch(base + photoPath, { headers: { Authorization: 'Bearer ' + wrongToken } })).status, 404);
        }
        const mismatchedPath = journal + '/' + newer.data.id + '/photos/' + photos[0].id;
        assert.equal((await fetch(base + mismatchedPath, { headers: { Authorization: 'Bearer ' + token } })).status, 404);
        assert.equal((await request(memoryPath + '/photos/' + photos[2].id, 'DELETE', undefined, token)).response.status, 200);

        await stop();
        await start();
        const savedMemories = (await request(journal, 'GET', undefined, token)).data;
        assert.equal(savedMemories.length, 2);
        const persistedMemory = savedMemories.find(e => e.id === createdMemory.data.id);
        assert.equal(persistedMemory.notes, 'Updated memories');
        assert.equal(persistedMemory.expenseBdt, 0);
        assert.equal(persistedMemory.photos.length, 2);
        assert.equal(persistedMemory.photos[0].data, undefined);
        const persistedPhoto = await fetch(base + photoPath, { headers: { Authorization: 'Bearer ' + token } });
        assert.deepEqual(Buffer.from(await persistedPhoto.arrayBuffer()), png);
        assert.equal((await request(memoryPath, 'DELETE', undefined, token)).response.status, 200);
        assert.equal((await fetch(base + photoPath, { headers: { Authorization: 'Bearer ' + token } })).status, 404);
        assert.equal((await request(journal, 'GET', undefined, token)).data.length, 1);

        const persistedTrips = (await request('/api/user/trips', 'GET', undefined, token)).data;
        assert.equal(persistedTrips[0].id, saved.data.id);
        assert.equal(persistedTrips[0].totalEstimatedBdt, estimate.data.costs.totalBdt);
        assert.ok((await request('/api/auth/me', 'GET', undefined, token)).data.user.savedDestinationIds.includes(destinations[0].id));
        const reloadedUser = (await request('/api/auth/me','GET',undefined,token)).data.user;
        assert.equal(reloadedUser.districtQuestProgress['dist-dhaka'].completedAt,earnedAt);
        assert.deepEqual(reloadedUser.districtQuestProgress['dist-sylhet'].completedTaskIds,[sylhet.tasks[0].id]);
        assert.equal(reloadedUser.districtQuestProgress['dist-sylhet'].completedAt,null);
        const loggedIn = await request('/api/auth/login', 'POST', { email, password });
        assert.equal(loggedIn.response.status, 200);
        const suspension = await request('/api/admin/users/' + registered.data.user.id, 'PATCH', { isSuspended: true }, admin.data.token);
        assert.equal(suspension.response.status, 200);
        assert.equal((await request('/api/user/trips', 'GET', undefined, loggedIn.data.token)).response.status, 401);
        assert.equal((await request(journal, 'GET', undefined, loggedIn.data.token)).response.status, 401);
        const logout = await request('/api/auth/logout', 'POST');
        assert.match(logout.response.headers.get('set-cookie'), /bv_token=;/);

        // Unknown email login attempts eventually receive 429 with Retry-After.
        const randomEmail = 'unknown-' + email;
        for (let i = 0; i < 10; i++)
            assert.equal((await request('/api/auth/login', 'POST', { email: randomEmail, password })).response.status, 401);
        const throttled = await request('/api/auth/login', 'POST', { email: randomEmail, password }, null, { 'X-Forwarded-For': '192.0.2.10' });
        assert.equal(throttled.response.status, 429);
        assert.ok(Number(throttled.response.headers.get('retry-after')) > 0);
    } finally {
        await stop();
        rmSync(dir, { recursive: true, force: true });
    }
});
