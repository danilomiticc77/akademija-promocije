const express = require('express');
const { noCache, requireLogin, requireRole } = require('../middleware/auth');
const { cleanText, isPositiveInt } = require('../utils/validation');

/**
 * Kreira Express ruter za administratorski panel (/admin/*).
 * Sve rute automatski prolaze kroz noCache, requireLogin i requireRole('admin').
 */
function createAdminRouter({ adminDashboardService, userService }) {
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

    // Lista svih korisnika sa pretragom, filterima i paginacijom
    router.get('/users', (req, res) => {
        const filters = {
            search: cleanText(req.query.search),
            role: cleanText(req.query.role),
            status: cleanText(req.query.status)
        };
        const page = isPositiveInt(req.query.page) ? Number(req.query.page) : 1;
        const result = userService.listUsersPaginated(filters, page, 15);

        return res.render('admin/users/index', {
            title: 'Korisnici sistema',
            activePage: 'users',
            filters,
            users: result.items,
            pagination: {
                currentPage: result.currentPage,
                totalPages: result.totalPages,
                totalItems: result.totalItems,
                pageSize: result.pageSize
            }
        });
    });

    // Forma za dodavanje novog korisnika
    router.get('/users/new', (req, res) => {
        return res.render('admin/users/new', {
            title: 'Dodaj novog korisnika',
            activePage: 'users',
            error: null,
            formData: {
                firstName: '',
                lastName: '',
                username: '',
                email: '',
                phone: '',
                role: 'student',
                status: 'active',
                studyProgram: '',
                department: ''
            }
        });
    });

    // Obrada dodavanja novog korisnika (POST -> Redirect -> GET)
    router.post('/users', (req, res) => {
        const body = req.body || {};
        const formData = {
            firstName: cleanText(body.firstName),
            lastName: cleanText(body.lastName),
            username: cleanText(body.username),
            email: cleanText(body.email),
            phone: cleanText(body.phone),
            role: cleanText(body.role) || 'student',
            status: cleanText(body.status) || 'active',
            studyProgram: cleanText(body.studyProgram),
            department: cleanText(body.department)
        };

        try {
            const created = userService.createUser(
                { ...formData, password: body.password || '' },
                { requireRoleDetails: true }
            );
            req.setFlash('success', `Korisnik "${created.username}" je uspešno kreiran.`);
            return res.redirect('/admin/users');
        } catch (err) {
            return res.status(400).render('admin/users/new', {
                title: 'Dodaj novog korisnika',
                activePage: 'users',
                error: err.message,
                formData
            });
        }
    });

    return router;
}

module.exports = createAdminRouter;
