const path = require('path');
const express = require('express');
const { getDatabase } = require('./db/database');
const AuthService = require('./services/authService');
const createAuthRouter = require('./routes/auth');
const createPanelsRouter = require('./routes/panels');

/**
 * Kreira i konfiguriše Express aplikaciju bez pokretanja porta.
 * Ovo omogućava da server.js pokrene aplikaciju na portu, a testovi da je
 * koriste direktno u memoriji preko supertest biblioteke.
 */
function createApp(options = {}) {
    const app = express();
    const db = options.db || getDatabase();

    // Podešavanje EJS šablona i foldera sa prikazima
    app.set('view engine', 'ejs');
    app.set('views', path.join(__dirname, 'views'));

    // Middleware za čitanje podataka iz HTML formi i JSON zahteva
    app.use(express.urlencoded({ extended: false }));
    app.use(express.json());

    // Statički fajlovi (CSS, JavaScript, slike)
    app.use(express.static(path.join(__dirname, 'public')));

    // Servisi i rute
    const authService = new AuthService(db);
    app.use('/', createAuthRouter(authService));
    app.use('/', createPanelsRouter());

    return app;
}

module.exports = { createApp };
