const express = require('express');
const { noCache, requireLogin, requireRole } = require('../middleware/auth');
const { isPositiveInt } = require('../utils/validation');

/**
 * Ruter za profesorski i studentski panel i zajednička obaveštenja.
 */
function createPanelsRouter({ registrationService, notificationService }) {
    const router = express.Router();

    // Sve zaštićene stranice imaju Cache-Control: no-store
    router.use(noCache);

    router.use('/professor', requireLogin, requireRole('professor'));
    router.use('/student', requireLogin, requireRole('student'));

    router.get('/professor', (req, res) => {
        const stats = registrationService.getProfessorDashboardStats(req.currentUser.id);
        const unreadCount = notificationService.countUnreadForUser(req.currentUser.id);
        return res.render('panels/professor', {
            title: 'Profesorski panel',
            activePage: 'home',
            stats,
            unreadCount
        });
    });

    router.get('/student', (req, res) => {
        const stats = registrationService.getStudentDashboardStats(req.currentUser.id);
        const unreadCount = notificationService.countUnreadForUser(req.currentUser.id);
        return res.render('panels/student', {
            title: 'Studentski panel',
            activePage: 'home',
            stats,
            unreadCount
        });
    });

    // Zajednička stranica obaveštenja za sve prijavljene uloge (svako vidi samo svoja)
    router.get('/notifications', requireLogin, (req, res) => {
        const notifications = notificationService.listForUser(req.currentUser.id);
        const unreadCount = notifications.filter((n) => !n.is_read).length;
        return res.render('notifications/index', {
            title: 'Obaveštenja',
            activePage: 'notifications',
            notifications,
            unreadCount
        });
    });

    router.post('/notifications/:id/read', requireLogin, (req, res) => {
        if (!isPositiveInt(req.params.id)) {
            return res.status(404).render('errors/404', { title: '404 — Obaveštenje nije pronađeno' });
        }

        const updated = notificationService.markAsRead(req.params.id, req.currentUser.id);
        if (!updated) {
            return res.status(403).render('errors/403', {
                title: '403 — Nemate pristup',
                message: 'Ovo obaveštenje ne postoji ili pripada drugom korisniku.'
            });
        }

        req.setFlash('success', 'Obaveštenje je označeno kao pročitano.');
        return res.redirect('/notifications');
    });

    router.post('/notifications/read-all', requireLogin, (req, res) => {
        notificationService.markAllAsRead(req.currentUser.id);
        req.setFlash('success', 'Sva obaveštenja su označena kao pročitana.');
        return res.redirect('/notifications');
    });

    return router;
}

module.exports = createPanelsRouter;
