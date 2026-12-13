const express = require('express');
const { noCache, requireLogin, requireRole } = require('../middleware/auth');

/**
 * Ruter za zaštićene panele po ulogama (/admin, /professor, /student).
 * Svaki prefiks zaštićen je sa requireLogin i odgovarajućim requireRole middleware-om.
 */
function createPanelsRouter() {
    const router = express.Router();

    // Sve zaštićene stranice imaju Cache-Control: no-store
    router.use(noCache);

    // Zaštita celih grana ruta: /admin/*, /professor/*, /student/*
    router.use('/admin', requireLogin, requireRole('admin'));
    router.use('/professor', requireLogin, requireRole('professor'));
    router.use('/student', requireLogin, requireRole('student'));

    router.get('/admin', (req, res) => {
        return res.render('panels/admin', {
            title: 'Administratorski panel',
            roleLabel: 'Administrator',
            activePage: 'home'
        });
    });

    router.get('/professor', (req, res) => {
        return res.render('panels/professor', {
            title: 'Profesorski panel',
            roleLabel: 'Profesor',
            activePage: 'home'
        });
    });

    router.get('/student', (req, res) => {
        return res.render('panels/student', {
            title: 'Studentski panel',
            roleLabel: 'Student',
            activePage: 'home'
        });
    });

    return router;
}

module.exports = createPanelsRouter;
