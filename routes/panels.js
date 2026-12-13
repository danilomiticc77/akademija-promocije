const express = require('express');
const { noCache } = require('../middleware/auth');

/**
 * Privremeni ruter za panele po ulogama (/admin, /professor, /student).
 * U Koraku 2.4 dodati su noCache i dugme za odjavu; potpuna zaštita uloga stiže u Koraku 2.5.
 */
function createPanelsRouter() {
    const router = express.Router();

    // Sve stranice panela imaju Cache-Control: no-store
    router.use(noCache);

    router.get('/admin', (req, res) => {
        if (!req.session || !req.session.userId) {
            return res.redirect('/');
        }
        return res.render('panel', {
            title: 'Administratorski panel',
            roleLabel: 'Administrator',
            userId: req.session.userId,
            role: req.session.role
        });
    });

    router.get('/professor', (req, res) => {
        if (!req.session || !req.session.userId) {
            return res.redirect('/');
        }
        return res.render('panel', {
            title: 'Profesorski panel',
            roleLabel: 'Profesor',
            userId: req.session.userId,
            role: req.session.role
        });
    });

    router.get('/student', (req, res) => {
        if (!req.session || !req.session.userId) {
            return res.redirect('/');
        }
        return res.render('panel', {
            title: 'Studentski panel',
            roleLabel: 'Student',
            userId: req.session.userId,
            role: req.session.role
        });
    });

    return router;
}

module.exports = createPanelsRouter;
