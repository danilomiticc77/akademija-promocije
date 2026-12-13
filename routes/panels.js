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
        return res.render('panel', {
            title: 'Administratorski panel',
            roleLabel: 'Administrator',
            user: req.currentUser
        });
    });

    router.get('/professor', (req, res) => {
        return res.render('panel', {
            title: 'Profesorski panel',
            roleLabel: 'Profesor',
            user: req.currentUser
        });
    });

    router.get('/student', (req, res) => {
        return res.render('panel', {
            title: 'Studentski panel',
            roleLabel: 'Student',
            user: req.currentUser
        });
    });

    return router;
}

module.exports = createPanelsRouter;
