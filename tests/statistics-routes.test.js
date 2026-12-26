const { describe, it, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const session = require('express-session');

const { createDatabase } = require('../db/database');
const UserService = require('../services/userService');
const ActivityService = require('../services/activityService');
const StatsService = require('../services/statsService');
const { createApp } = require('../app');

function extractCsrfToken(html) {
    const match = html.match(/name="_csrf"\s+value="([^"]+)"/);
    return match ? match[1] : '';
}

async function loginAs(agent, identifier, password) {
    const home = await agent.get('/');
    const _csrf = extractCsrfToken(home.text);
    return agent.post('/login').type('form').send({ _csrf, identifier, password });
}

describe('Stranica Statistika i JSON ruta (Korak 6.2)', () => {
    let db;
    let app;
    let userService;
    let activityService;
    let statsService;
    let admin;
    let prof;
    let stud;

    beforeEach(() => {
        db = createDatabase(':memory:');
        userService = new UserService(db);
        activityService = new ActivityService(db);
        statsService = new StatsService(db);

        admin = userService.createUser({
            firstName: 'Admin', lastName: 'Jedan', username: 'st_admin',
            email: 'st_admin@akademija.test', password: 'AdminPassword1', role: 'admin'
        });
        prof = userService.createUser({
            firstName: 'Prof', lastName: 'Jedan', username: 'st_prof',
            email: 'st_prof@akademija.test', password: 'ProfPassword1', role: 'professor', department: 'IT'
        });
        stud = userService.createUser({
            firstName: 'Stud', lastName: 'Jedan', username: 'st_stud',
            email: 'st_stud@akademija.test', password: 'StudPassword1', role: 'student', studyProgram: 'SI'
        });

        const act = activityService.createActivity({
            title: 'Promocija <script>alert(1)</script>',
            activityDate: '2028-06-15',
            durationMinutes: 120,
            professorId: prof.id,
            plannedCost: 5000
        });
        const slot = activityService.createSlot(act.id, { startTime: '10:00', endTime: '12:00', capacity: 10 });
        db.prepare(`INSERT INTO registrations (student_id, slot_id, status) VALUES (?, ?, 'registered')`).run(stud.id, slot.id);

        app = createApp({ db, sessionStore: new session.MemoryStore(), eventLogPath: null });
    });

    afterEach(() => {
        db.close();
    });

    it('1. student i profesor dobijaju 403 na stranici i JSON ruti, neprijavljen se preusmerava', async () => {
        const anonPage = await request(app).get('/admin/statistics');
        assert.equal(anonPage.status, 302);
        const anonJson = await request(app).get('/admin/statistics/data');
        assert.equal(anonJson.status, 302);

        const studAgent = request.agent(app);
        await loginAs(studAgent, 'st_stud', 'StudPassword1');
        assert.equal((await studAgent.get('/admin/statistics')).status, 403);
        assert.equal((await studAgent.get('/admin/statistics/data')).status, 403);

        const profAgent = request.agent(app);
        await loginAs(profAgent, 'st_prof', 'ProfPassword1');
        assert.equal((await profAgent.get('/admin/statistics')).status, 403);
        assert.equal((await profAgent.get('/admin/statistics/data')).status, 403);
    });

    it('2. stranica se prikazuje za admina, a JSON ima očekivanu strukturu, no-store i iste brojeve kao servis', async () => {
        const agent = request.agent(app);
        await loginAs(agent, 'st_admin', 'AdminPassword1');

        const page = await agent.get('/admin/statistics');
        assert.equal(page.status, 200);
        assert.ok(page.text.includes('Statistika i izveštaji'));

        const jsonRes = await agent.get('/admin/statistics/data');
        assert.equal(jsonRes.status, 200);
        assert.ok((jsonRes.headers['cache-control'] || '').includes('no-store'));

        const expected = statsService.getOverview();
        assert.equal(jsonRes.body.ok, true);
        assert.equal(jsonRes.body.overview.totalActivities, expected.totalActivities);
        assert.equal(jsonRes.body.overview.activeRegistrations, expected.activeRegistrations);
        assert.equal(Array.isArray(jsonRes.body.activitiesByMonth), true);
        assert.equal(Array.isArray(jsonRes.body.registrationsByMonth), true);
        assert.equal(Array.isArray(jsonRes.body.perActivity), true);
    });

    it('3. validan i nevalidan filter rade ispravno (greška se prikazuje, stranica ne pada)', async () => {
        const agent = request.agent(app);
        await loginAs(agent, 'st_admin', 'AdminPassword1');

        const okRes = await agent.get('/admin/statistics/data?from=2028-06-01&to=2028-06-30');
        assert.equal(okRes.status, 200);
        assert.equal(okRes.body.overview.totalActivities, 1);

        const badPage = await agent.get('/admin/statistics?from=2028-09-01&to=2028-01-01');
        assert.equal(badPage.status, 200);
        assert.ok(badPage.text.includes('ne može biti posle datuma'));

        const badJson = await agent.get('/admin/statistics/data?from=2028-99-99');
        assert.equal(badJson.status, 400);
        assert.equal(badJson.body.ok, false);
    });

    it('4. prazan period se prikazuje bez grešaka', async () => {
        const agent = request.agent(app);
        await loginAs(agent, 'st_admin', 'AdminPassword1');

        const emptyPage = await agent.get('/admin/statistics?from=2035-01-01&to=2035-12-31');
        assert.equal(emptyPage.status, 200);
        assert.ok(emptyPage.text.includes('Nema aktivnosti za izabrani period'));

        const emptyJson = await agent.get('/admin/statistics/data?from=2035-01-01&to=2035-12-31');
        assert.equal(emptyJson.status, 200);
        assert.equal(emptyJson.body.perActivity.length, 0);
        assert.equal(emptyJson.body.overview.occupancyPercent, null);
    });

    it('5. naziv aktivnosti sa <script> je escape-ovan u tabeli, a u JSON-u je običan tekst', async () => {
        const agent = request.agent(app);
        await loginAs(agent, 'st_admin', 'AdminPassword1');

        const page = await agent.get('/admin/statistics');
        assert.equal(page.text.includes('<script>alert(1)</script>'), false);
        assert.ok(page.text.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));

        const jsonRes = await agent.get('/admin/statistics/data');
        assert.equal(jsonRes.body.perActivity[0].title, 'Promocija <script>alert(1)</script>');
    });

    it('6. stranica učitava lokalni Chart.js bez CDN-a', async () => {
        const agent = request.agent(app);
        await loginAs(agent, 'st_admin', 'AdminPassword1');

        const page = await agent.get('/admin/statistics');
        assert.ok(page.text.includes('src="/vendor/chart.umd.min.js"'));
        assert.equal(page.text.includes('cdn.jsdelivr.net'), false);
        assert.equal(page.text.includes('cdnjs.cloudflare.com'), false);
        assert.equal(page.text.includes('unpkg.com'), false);

        const vendorRes = await agent.get('/vendor/chart.umd.min.js');
        assert.equal(vendorRes.status, 200);
    });
});
