const express = require('express');
const { noCache, requireLogin, requireRole } = require('../middleware/auth');

/**
 * Kreira Express ruter za administratorski panel (/admin/*).
 * Sve rute automatski prolaze kroz noCache, requireLogin i requireRole('admin').
 */
function createAdminRouter({ adminDashboardService }) {
    const router = express.Router();

    // Zaštita na serveru za svaku rutu pod /admin/*
    router.use(noCache, requireLogin, requireRole('admin'));

    // Početna stranica admin panela sa zbirnim brojevima iz baze
    router.get('/', (req, res) => {
        const stats = adminDashboardService.getDashboardStats();
        return res.render('panels/admin', {
            title: 'Administratorski panel',
            activePage: 'home',
            stats
        });
    });

    return router;
}

module.exports = createAdminRouter;
