const express = require('express');
const { noCache, requireLogin, requireRole } = require('../middleware/auth');

/**
 * Ruter za profesorski i studentski panel (/professor, /student).
 * Administratorske rute su izdvojene u routes/admin.js.
 */
function createPanelsRouter() {
    const router = express.Router();

    // Sve zaštićene stranice imaju Cache-Control: no-store
    router.use(noCache);

    router.use('/professor', requireLogin, requireRole('professor'));
    router.use('/student', requireLogin, requireRole('student'));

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
