const express = require('express');

/**
 * Privremeni ruter za panele po ulogama (/admin, /professor, /student).
 * Potpuna zaštita ruta (middleware/auth.js) i EJS šabloni panela stižu u koracima 2.5 i 2.6.
 */
function createPanelsRouter() {
    const router = express.Router();

    router.get('/admin', (req, res) => {
        if (!req.session || !req.session.userId) {
            return res.redirect('/');
        }
        return res.status(200).send(`Admin panel (privremeni prikaz — prijavljen userId=${req.session.userId}, uloga=${req.session.role}).`);
    });

    router.get('/professor', (req, res) => {
        if (!req.session || !req.session.userId) {
            return res.redirect('/');
        }
        return res.status(200).send(`Profesorski panel (privremeni prikaz — prijavljen userId=${req.session.userId}, uloga=${req.session.role}).`);
    });

    router.get('/student', (req, res) => {
        if (!req.session || !req.session.userId) {
            return res.redirect('/');
        }
        return res.status(200).send(`Studentski panel (privremeni prikaz — prijavljen userId=${req.session.userId}, uloga=${req.session.role}).`);
    });

    return router;
}

module.exports = createPanelsRouter;
