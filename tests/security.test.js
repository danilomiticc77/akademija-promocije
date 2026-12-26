const { describe, it, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const request = require('supertest');
const session = require('express-session');

const { createDatabase } = require('../db/database');
const { createApp } = require('../app');

describe('Bezbednosni pregled, zaglavlja i obrada grešaka (Korak 7.2)', () => {
    let db;
    let app;

    beforeEach(() => {
        db = createDatabase(':memory:');
        app = createApp({ db, sessionStore: new session.MemoryStore(), eventLogPath: null });
    });

    afterEach(() => {
        db.close();
    });

    it('1. nepostojeća stranica daje 404 bez stack trace-a i SQL detalja', async () => {
        const res = await request(app).get('/nepostojeca-stranica-xyz');
        assert.equal(res.status, 404);
        assert.ok(res.text.includes('404'));
        assert.equal(res.text.includes('SQLITE_'), false);
        assert.equal(res.text.includes('at Object.'), false);
    });

    it('2. JSON zahtev ka nepostojećoj ruti vraća JSON grešku (ne HTML)', async () => {
        const res = await request(app)
            .get('/api/nepostoji')
            .set('Accept', 'application/json');

        assert.equal(res.status, 404);
        assert.equal(res.body.ok, false);
        assert.equal(typeof res.body.message, 'string');
    });

    it('3. sigurnosna HTTP zaglavlja (helmet) su prisutna i dozvoljavaju lokalni Chart.js', async () => {
        const res = await request(app).get('/');
        assert.equal(res.status, 200);
        assert.equal(res.headers['x-content-type-options'], 'nosniff');
        assert.ok(res.headers['content-security-policy']);
        assert.ok(res.headers['content-security-policy'].includes("script-src 'self'"));
        assert.ok(res.headers['content-security-policy'].includes("frame-ancestors 'none'"));
        assert.equal(res.headers['x-powered-by'], undefined);
    });

    it('4. pregled ruta i zaštita: admin/professor/student ruteri imaju requireRole, a POST globalni CSRF', () => {
        const adminRoute = fs.readFileSync(path.join(__dirname, '..', 'routes', 'admin.js'), 'utf8');
        const professorRoute = fs.readFileSync(path.join(__dirname, '..', 'routes', 'professor.js'), 'utf8');
        const studentRoute = fs.readFileSync(path.join(__dirname, '..', 'routes', 'student.js'), 'utf8');
        const appCode = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');

        assert.ok(adminRoute.includes("router.use(noCache, requireLogin, requireRole('admin'))"));
        assert.ok(professorRoute.includes("router.use(noCache, requireLogin, requireRole('professor'))"));
        assert.ok(studentRoute.includes("router.use(noCache, requireLogin, requireRole('student'))"));
        assert.ok(appCode.includes('app.use(csrfProtection);'));
    });

    it('5. pokretanje u produkciji bez SESSION_SECRET ne uspeva', () => {
        const prevEnv = process.env.NODE_ENV;
        const prevSecret = process.env.SESSION_SECRET;

        try {
            process.env.NODE_ENV = 'production';
            delete process.env.SESSION_SECRET;

            assert.throws(
                () => createApp({ db, sessionStore: new session.MemoryStore(), eventLogPath: null }),
                /SESSION_SECRET/
            );
        } finally {
            process.env.NODE_ENV = prevEnv;
            if (prevSecret !== undefined) {
                process.env.SESSION_SECRET = prevSecret;
            }
        }
    });
});
