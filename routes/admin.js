const express = require('express');
const { noCache, requireLogin, requireRole } = require('../middleware/auth');
const { cleanText, isPositiveInt } = require('../utils/validation');

/**
 * Kreira Express ruter za administratorski panel (/admin/*).
 * Sve rute automatski prolaze kroz noCache, requireLogin i requireRole('admin').
 */
function createAdminRouter({ adminDashboardService, userService, locationService, activityService, feedbackService, statsService, notificationService }) {
    const router = express.Router();

    // Zaštita na serveru za svaku rutu pod /admin/*
    router.use(noCache, requireLogin, requireRole('admin'));

    // Početna stranica admin panela sa zbirnim brojevima iz baze
    router.get('/', (req, res) => {
        const stats = adminDashboardService.getDashboardStats();
        const unreadCount = notificationService ? notificationService.countUnreadForUser(req.currentUser.id) : 0;
        return res.render('panels/admin', {
            title: 'Administratorski panel',
            activePage: 'home',
            stats,
            unreadCount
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

    // Forma za izmenu postojećeg korisnika
    router.get('/users/:id/edit', (req, res) => {
        if (!isPositiveInt(req.params.id)) {
            return res.status(404).render('errors/404', { title: '404 — Stranica nije pronađena' });
        }

        const user = userService.findById(req.params.id);
        if (!user) {
            return res.status(404).render('errors/404', { title: '404 — Korisnik nije pronađen' });
        }

        return res.render('admin/users/edit', {
            title: 'Izmena korisnika',
            activePage: 'users',
            error: null,
            targetUser: user,
            formData: {
                firstName: user.first_name,
                lastName: user.last_name,
                email: user.email,
                phone: user.phone || '',
                role: user.role,
                status: user.status,
                studyProgram: user.study_program || '',
                department: user.department || ''
            }
        });
    });

    // Obrada izmene korisnika (POST -> Redirect -> GET)
    router.post('/users/:id', (req, res) => {
        if (!isPositiveInt(req.params.id)) {
            return res.status(404).render('errors/404', { title: '404 — Stranica nije pronađena' });
        }

        const user = userService.findById(req.params.id);
        if (!user) {
            return res.status(404).render('errors/404', { title: '404 — Korisnik nije pronađen' });
        }

        const body = req.body || {};
        const formData = {
            firstName: cleanText(body.firstName),
            lastName: cleanText(body.lastName),
            email: cleanText(body.email),
            phone: cleanText(body.phone),
            role: cleanText(body.role) || user.role,
            status: cleanText(body.status) || user.status,
            studyProgram: cleanText(body.studyProgram),
            department: cleanText(body.department)
        };

        try {
            const updated = userService.updateUser(
                user.id,
                { ...formData, password: body.password || '' },
                { currentAdminId: req.currentUser.id, requireRoleDetails: true }
            );
            req.setFlash('success', `Podaci za korisnika "${updated.username}" su uspešno ažurirani.`);
            return res.redirect('/admin/users');
        } catch (err) {
            return res.status(400).render('admin/users/edit', {
                title: 'Izmena korisnika',
                activePage: 'users',
                error: err.message,
                targetUser: user,
                formData
            });
        }
    });

    // Stranica potvrde promene statusa (active / inactive / blocked)
    router.get('/users/:id/status', (req, res) => {
        if (!isPositiveInt(req.params.id)) {
            return res.status(404).render('errors/404', { title: '404 — Stranica nije pronađena' });
        }

        const user = userService.findById(req.params.id);
        if (!user) {
            return res.status(404).render('errors/404', { title: '404 — Korisnik nije pronađen' });
        }

        return res.render('admin/users/status', {
            title: 'Promena statusa naloga',
            activePage: 'users',
            error: null,
            targetUser: user,
            selectedStatus: user.status === 'blocked' ? 'active' : 'blocked'
        });
    });

    // Obrada promene statusa korisnika (POST -> Redirect -> GET)
    router.post('/users/:id/status', (req, res) => {
        if (!isPositiveInt(req.params.id)) {
            return res.status(404).render('errors/404', { title: '404 — Stranica nije pronađena' });
        }

        const user = userService.findById(req.params.id);
        if (!user) {
            return res.status(404).render('errors/404', { title: '404 — Korisnik nije pronađen' });
        }

        const newStatus = cleanText(req.body && req.body.status);
        const statusLabels = { active: 'aktivan', inactive: 'neaktivan', blocked: 'blokiran' };

        try {
            const updated = userService.changeStatus(user.id, newStatus, req.currentUser.id);
            req.setFlash('success', `Status korisnika "${updated.username}" je promenjen u: ${statusLabels[updated.status]}.`);
            return res.redirect('/admin/users');
        } catch (err) {
            return res.status(400).render('admin/users/status', {
                title: 'Promena statusa naloga',
                activePage: 'users',
                error: err.message,
                targetUser: user,
                selectedStatus: newStatus || user.status
            });
        }
    });

    // Stranica potvrde trajnog brisanja korisnika
    router.get('/users/:id/delete', (req, res) => {
        if (!isPositiveInt(req.params.id)) {
            return res.status(404).render('errors/404', { title: '404 — Stranica nije pronađena' });
        }

        const user = userService.findById(req.params.id);
        if (!user) {
            return res.status(404).render('errors/404', { title: '404 — Korisnik nije pronađen' });
        }

        const summary = userService.getDeleteSummary(user.id);
        return res.render('admin/users/delete', {
            title: 'Potvrda brisanja korisnika',
            activePage: 'users',
            error: null,
            targetUser: user,
            summary
        });
    });

    // Obrada trajnog brisanja korisnika (POST -> Redirect -> GET)
    router.post('/users/:id/delete', (req, res) => {
        if (!isPositiveInt(req.params.id)) {
            return res.status(404).render('errors/404', { title: '404 — Stranica nije pronađena' });
        }

        const user = userService.findById(req.params.id);
        if (!user) {
            return res.status(404).render('errors/404', { title: '404 — Korisnik nije pronađen' });
        }

        try {
            userService.deleteUser(user.id, req.currentUser.id);
            req.setFlash('success', `Korisnik "${user.username}" je trajno obrisan.`);
            return res.redirect('/admin/users');
        } catch (err) {
            const summary = userService.getDeleteSummary(user.id);
            return res.status(400).render('admin/users/delete', {
                title: 'Potvrda brisanja korisnika',
                activePage: 'users',
                error: err.message,
                targetUser: user,
                summary
            });
        }
    });

    // Detalj profila korisnika i evidencija prijava / aktivnosti (bez password_hash)
    router.get('/users/:id', (req, res) => {
        if (!isPositiveInt(req.params.id)) {
            return res.status(404).render('errors/404', { title: '404 — Stranica nije pronađena' });
        }

        const profile = userService.getUserProfile(req.params.id);
        if (!profile) {
            return res.status(404).render('errors/404', { title: '404 — Korisnik nije pronađen' });
        }

        return res.render('admin/users/show', {
            title: `${profile.user.first_name} ${profile.user.last_name}`,
            activePage: profile.user.role === 'professor' ? 'professors' : (profile.user.role === 'student' ? 'students' : 'users'),
            targetUser: profile.user,
            registrations: profile.registrations,
            activities: profile.activities
        });
    });

    // Lista svih profesora
    router.get('/professors', (req, res) => {
        const professors = userService.listProfessors();
        return res.render('admin/professors', {
            title: 'Profesori',
            activePage: 'professors',
            professors
        });
    });

    // Lista svih studenata
    router.get('/students', (req, res) => {
        const students = userService.listStudents();
        return res.render('admin/students', {
            title: 'Studenti',
            activePage: 'students',
            students
        });
    });

    // --- LOKACIJE (CRUD) ---

    router.get('/locations', (req, res) => {
        const locations = locationService.listLocations();
        return res.render('admin/locations/index', {
            title: 'Lokacije',
            activePage: 'locations',
            locations
        });
    });

    router.get('/locations/new', (req, res) => {
        return res.render('admin/locations/form', {
            title: 'Dodaj lokaciju',
            activePage: 'locations',
            isEdit: false,
            formAction: '/admin/locations',
            error: null,
            formData: { name: '', address: '', city: '' }
        });
    });

    router.post('/locations', (req, res) => {
        const body = req.body || {};
        const formData = {
            name: cleanText(body.name),
            address: cleanText(body.address),
            city: cleanText(body.city)
        };

        try {
            const created = locationService.createLocation(formData);
            req.setFlash('success', `Lokacija "${created.name}" je uspešno dodata.`);
            return res.redirect('/admin/locations');
        } catch (err) {
            return res.status(400).render('admin/locations/form', {
                title: 'Dodaj lokaciju',
                activePage: 'locations',
                isEdit: false,
                formAction: '/admin/locations',
                error: err.message,
                formData
            });
        }
    });

    router.get('/locations/:id/edit', (req, res) => {
        if (!isPositiveInt(req.params.id)) {
            return res.status(404).render('errors/404', { title: '404 — Stranica nije pronađena' });
        }

        const location = locationService.findById(req.params.id);
        if (!location) {
            return res.status(404).render('errors/404', { title: '404 — Lokacija nije pronađena' });
        }

        return res.render('admin/locations/form', {
            title: 'Izmena lokacije',
            activePage: 'locations',
            isEdit: true,
            formAction: `/admin/locations/${location.id}`,
            error: null,
            formData: {
                name: location.name,
                address: location.address,
                city: location.city
            }
        });
    });

    router.post('/locations/:id', (req, res) => {
        if (!isPositiveInt(req.params.id)) {
            return res.status(404).render('errors/404', { title: '404 — Stranica nije pronađena' });
        }

        const location = locationService.findById(req.params.id);
        if (!location) {
            return res.status(404).render('errors/404', { title: '404 — Lokacija nije pronađena' });
        }

        const body = req.body || {};
        const formData = {
            name: cleanText(body.name),
            address: cleanText(body.address),
            city: cleanText(body.city)
        };

        try {
            const updated = locationService.updateLocation(location.id, formData);
            req.setFlash('success', `Lokacija "${updated.name}" je uspešno izmenjena.`);
            return res.redirect('/admin/locations');
        } catch (err) {
            return res.status(400).render('admin/locations/form', {
                title: 'Izmena lokacije',
                activePage: 'locations',
                isEdit: true,
                formAction: `/admin/locations/${location.id}`,
                error: err.message,
                formData
            });
        }
    });

    router.get('/locations/:id/delete', (req, res) => {
        if (!isPositiveInt(req.params.id)) {
            return res.status(404).render('errors/404', { title: '404 — Stranica nije pronađena' });
        }

        const location = locationService.findById(req.params.id);
        if (!location) {
            return res.status(404).render('errors/404', { title: '404 — Lokacija nije pronađena' });
        }

        const usedCount = locationService.countActivitiesForLocation(location.id);
        return res.render('admin/locations/delete', {
            title: 'Potvrda brisanja lokacije',
            activePage: 'locations',
            error: null,
            location,
            usedCount
        });
    });

    router.post('/locations/:id/delete', (req, res) => {
        if (!isPositiveInt(req.params.id)) {
            return res.status(404).render('errors/404', { title: '404 — Stranica nije pronađena' });
        }

        const location = locationService.findById(req.params.id);
        if (!location) {
            return res.status(404).render('errors/404', { title: '404 — Lokacija nije pronađena' });
        }

        try {
            locationService.deleteLocation(location.id);
            req.setFlash('success', `Lokacija "${location.name}" je obrisana.`);
            return res.redirect('/admin/locations');
        } catch (err) {
            const usedCount = locationService.countActivitiesForLocation(location.id);
            return res.status(400).render('admin/locations/delete', {
                title: 'Potvrda brisanja lokacije',
                activePage: 'locations',
                error: err.message,
                location,
                usedCount
            });
        }
    });

    // --- AKTIVNOSTI (lista, kreiranje, izmena, otkazivanje, brisanje) ---

    router.get('/activities', (req, res) => {
        const filters = {
            search: cleanText(req.query.search),
            status: cleanText(req.query.status)
        };
        const activities = activityService.listActivities(filters);
        return res.render('admin/activities/index', {
            title: 'Promotivne aktivnosti',
            activePage: 'activities',
            filters,
            activities
        });
    });

    router.get('/activities/new', (req, res) => {
        return res.render('admin/activities/form', {
            title: 'Nova promotivna aktivnost',
            activePage: 'activities',
            isEdit: false,
            formAction: '/admin/activities',
            error: null,
            locations: locationService.listLocations(),
            professors: activityService.listActiveProfessors(),
            formData: {
                title: '',
                description: '',
                activityDate: '',
                durationMinutes: '90',
                locationId: '',
                professorId: '',
                plannedCost: '0'
            }
        });
    });

    router.post('/activities', (req, res) => {
        const body = req.body || {};
        const formData = {
            title: cleanText(body.title),
            description: cleanText(body.description),
            activityDate: cleanText(body.activityDate),
            durationMinutes: cleanText(body.durationMinutes),
            locationId: cleanText(body.locationId),
            professorId: cleanText(body.professorId),
            plannedCost: cleanText(body.plannedCost)
        };

        try {
            const created = activityService.createActivity(formData, req.currentUser.id);
            req.setFlash('success', `Aktivnost "${created.title}" je uspešno kreirana.`);
            return res.redirect('/admin/activities');
        } catch (err) {
            return res.status(400).render('admin/activities/form', {
                title: 'Nova promotivna aktivnost',
                activePage: 'activities',
                isEdit: false,
                formAction: '/admin/activities',
                error: err.message,
                locations: locationService.listLocations(),
                professors: activityService.listActiveProfessors(),
                formData
            });
        }
    });

    router.get('/activities/:id/edit', (req, res) => {
        if (!isPositiveInt(req.params.id)) {
            return res.status(404).render('errors/404', { title: '404 — Stranica nije pronađena' });
        }

        const activity = activityService.findById(req.params.id);
        if (!activity) {
            return res.status(404).render('errors/404', { title: '404 — Aktivnost nije pronađena' });
        }

        return res.render('admin/activities/form', {
            title: 'Izmena aktivnosti',
            activePage: 'activities',
            isEdit: true,
            formAction: `/admin/activities/${activity.id}`,
            error: null,
            locations: locationService.listLocations(),
            professors: activityService.listActiveProfessors(),
            formData: {
                title: activity.title,
                description: activity.description || '',
                activityDate: activity.activity_date,
                durationMinutes: String(activity.duration_minutes),
                locationId: activity.location_id ? String(activity.location_id) : '',
                professorId: activity.professor_id ? String(activity.professor_id) : '',
                plannedCost: String(activity.planned_cost)
            }
        });
    });

    router.post('/activities/:id', (req, res) => {
        if (!isPositiveInt(req.params.id)) {
            return res.status(404).render('errors/404', { title: '404 — Stranica nije pronađena' });
        }

        const activity = activityService.findById(req.params.id);
        if (!activity) {
            return res.status(404).render('errors/404', { title: '404 — Aktivnost nije pronađena' });
        }

        const body = req.body || {};
        const formData = {
            title: cleanText(body.title),
            description: cleanText(body.description),
            activityDate: cleanText(body.activityDate),
            durationMinutes: cleanText(body.durationMinutes),
            locationId: cleanText(body.locationId),
            professorId: cleanText(body.professorId),
            plannedCost: cleanText(body.plannedCost)
        };

        try {
            const updated = activityService.updateActivity(activity.id, formData);
            req.setFlash('success', `Aktivnost "${updated.title}" je uspešno izmenjena.`);
            return res.redirect('/admin/activities');
        } catch (err) {
            return res.status(400).render('admin/activities/form', {
                title: 'Izmena aktivnosti',
                activePage: 'activities',
                isEdit: true,
                formAction: `/admin/activities/${activity.id}`,
                error: err.message,
                locations: locationService.listLocations(),
                professors: activityService.listActiveProfessors(),
                formData
            });
        }
    });

    router.get('/activities/:id/cancel', (req, res) => {
        if (!isPositiveInt(req.params.id)) {
            return res.status(404).render('errors/404', { title: '404 — Stranica nije pronađena' });
        }

        const activity = activityService.findById(req.params.id);
        if (!activity) {
            return res.status(404).render('errors/404', { title: '404 — Aktivnost nije pronađena' });
        }

        const summary = activityService.getDeleteSummary(activity.id);
        return res.render('admin/activities/cancel', {
            title: 'Otkazivanje aktivnosti',
            activePage: 'activities',
            error: null,
            activity,
            summary,
            reason: ''
        });
    });

    router.post('/activities/:id/cancel', (req, res) => {
        if (!isPositiveInt(req.params.id)) {
            return res.status(404).render('errors/404', { title: '404 — Stranica nije pronađena' });
        }

        const activity = activityService.findById(req.params.id);
        if (!activity) {
            return res.status(404).render('errors/404', { title: '404 — Aktivnost nije pronađena' });
        }

        const reason = cleanText(req.body && req.body.reason);
        try {
            const result = activityService.cancelActivity(activity.id, reason, req.currentUser.id);
            req.setFlash(
                'success',
                `Aktivnost "${result.activity.title}" je otkazana (poslato obaveštenja: ${result.notifiedCount}).`
            );
            return res.redirect('/admin/activities');
        } catch (err) {
            const summary = activityService.getDeleteSummary(activity.id);
            return res.status(400).render('admin/activities/cancel', {
                title: 'Otkazivanje aktivnosti',
                activePage: 'activities',
                error: err.message,
                activity,
                summary,
                reason
            });
        }
    });

    router.get('/activities/:id/delete', (req, res) => {
        if (!isPositiveInt(req.params.id)) {
            return res.status(404).render('errors/404', { title: '404 — Stranica nije pronađena' });
        }

        const activity = activityService.findById(req.params.id);
        if (!activity) {
            return res.status(404).render('errors/404', { title: '404 — Aktivnost nije pronađena' });
        }

        const summary = activityService.getDeleteSummary(activity.id);
        return res.render('admin/activities/delete', {
            title: 'Potvrda brisanja aktivnosti',
            activePage: 'activities',
            error: null,
            activity,
            summary
        });
    });

    router.post('/activities/:id/delete', (req, res) => {
        if (!isPositiveInt(req.params.id)) {
            return res.status(404).render('errors/404', { title: '404 — Stranica nije pronađena' });
        }

        const activity = activityService.findById(req.params.id);
        if (!activity) {
            return res.status(404).render('errors/404', { title: '404 — Aktivnost nije pronađena' });
        }

        try {
            activityService.deleteActivity(activity.id);
            req.setFlash('success', `Aktivnost "${activity.title}" je obrisana.`);
            return res.redirect('/admin/activities');
        } catch (err) {
            const summary = activityService.getDeleteSummary(activity.id);
            return res.status(400).render('admin/activities/delete', {
                title: 'Potvrda brisanja aktivnosti',
                activePage: 'activities',
                error: err.message,
                activity,
                summary
            });
        }
    });

    // --- ZAVRŠENE AKTIVNOSTI ---

    router.get('/completed', (req, res) => {
        const activities = activityService.listActivities({ status: 'completed' });
        return res.render('admin/completed', {
            title: 'Završene aktivnosti',
            activePage: 'completed',
            activities
        });
    });

    // --- DETALJ AKTIVNOSTI, TERMINI, UČESNICI, ZAVRŠETAK I TROŠKOVI ---

    function renderActivityDetail(res, activity, extras = {}, statusCode = 200) {
        const slots = activityService.listSlotsForActivity(activity.id);
        const participants = activityService.listParticipantsWithFeedback(activity.id);
        const { items: expenses, totalActualCost } = activityService.listExpensesForActivity(activity.id);
        const costDifference = totalActualCost - Number(activity.planned_cost || 0);

        return res.status(statusCode).render('admin/activities/show', {
            title: activity.title,
            activePage: activity.status === 'completed' ? 'completed' : 'activities',
            activity,
            slots,
            participants,
            expenses,
            totalActualCost,
            costDifference,
            slotError: extras.slotError || null,
            slotForm: extras.slotForm || { startTime: '10:00', endTime: '12:00', capacity: '10' },
            completeError: extras.completeError || null,
            resultNotesInput: extras.resultNotesInput !== undefined ? extras.resultNotesInput : (activity.result_notes || ''),
            expenseError: extras.expenseError || null,
            expenseForm: extras.expenseForm || { description: '', amount: '' }
        });
    }

    router.get('/activities/:id', (req, res) => {
        if (!isPositiveInt(req.params.id)) {
            return res.status(404).render('errors/404', { title: '404 — Stranica nije pronađena' });
        }

        const activity = activityService.findById(req.params.id);
        if (!activity) {
            return res.status(404).render('errors/404', { title: '404 — Aktivnost nije pronađena' });
        }

        return renderActivityDetail(res, activity);
    });

    router.post('/activities/:id/complete', (req, res) => {
        if (!isPositiveInt(req.params.id)) {
            return res.status(404).render('errors/404', { title: '404 — Stranica nije pronađena' });
        }

        const activity = activityService.findById(req.params.id);
        if (!activity) {
            return res.status(404).render('errors/404', { title: '404 — Aktivnost nije pronađena' });
        }

        const resultNotes = cleanText(req.body && req.body.resultNotes);
        try {
            activityService.completeActivity(activity.id, resultNotes);
            req.setFlash('success', `Aktivnost "${activity.title}" je označena kao završena.`);
            return res.redirect(`/admin/activities/${activity.id}`);
        } catch (err) {
            return renderActivityDetail(res, activity, {
                completeError: err.message,
                resultNotesInput: resultNotes
            }, 400);
        }
    });

    router.post('/activities/:id/expenses', (req, res) => {
        if (!isPositiveInt(req.params.id)) {
            return res.status(404).render('errors/404', { title: '404 — Stranica nije pronađena' });
        }

        const activity = activityService.findById(req.params.id);
        if (!activity) {
            return res.status(404).render('errors/404', { title: '404 — Aktivnost nije pronađena' });
        }

        const expenseForm = {
            description: cleanText(req.body && req.body.description),
            amount: cleanText(req.body && req.body.amount)
        };

        try {
            activityService.addExpense(activity.id, expenseForm);
            req.setFlash('success', 'Stavka troška je uspešno dodata.');
            return res.redirect(`/admin/activities/${activity.id}`);
        } catch (err) {
            return renderActivityDetail(res, activity, {
                expenseError: err.message,
                expenseForm
            }, 400);
        }
    });

    router.post('/activities/:id/expenses/:expenseId/delete', (req, res) => {
        if (!isPositiveInt(req.params.id) || !isPositiveInt(req.params.expenseId)) {
            return res.status(404).render('errors/404', { title: '404 — Stranica nije pronađena' });
        }

        const activity = activityService.findById(req.params.id);
        if (!activity) {
            return res.status(404).render('errors/404', { title: '404 — Aktivnost nije pronađena' });
        }

        try {
            activityService.deleteExpense(activity.id, req.params.expenseId);
            req.setFlash('success', 'Stavka troška je obrisana.');
            return res.redirect(`/admin/activities/${activity.id}`);
        } catch (err) {
            return renderActivityDetail(res, activity, { expenseError: err.message }, 400);
        }
    });

    router.post('/activities/:id/slots', (req, res) => {
        if (!isPositiveInt(req.params.id)) {
            return res.status(404).render('errors/404', { title: '404 — Stranica nije pronađena' });
        }

        const activity = activityService.findById(req.params.id);
        if (!activity) {
            return res.status(404).render('errors/404', { title: '404 — Aktivnost nije pronađena' });
        }

        const slotForm = {
            startTime: cleanText(req.body && req.body.startTime),
            endTime: cleanText(req.body && req.body.endTime),
            capacity: cleanText(req.body && req.body.capacity)
        };

        try {
            activityService.createSlot(activity.id, slotForm);
            req.setFlash('success', 'Novi termin je uspešno dodat.');
            return res.redirect(`/admin/activities/${activity.id}`);
        } catch (err) {
            return renderActivityDetail(res, activity, {
                slotError: err.message,
                slotForm
            }, 400);
        }
    });

    router.get('/activities/:id/slots/:slotId/edit', (req, res) => {
        if (!isPositiveInt(req.params.id) || !isPositiveInt(req.params.slotId)) {
            return res.status(404).render('errors/404', { title: '404 — Stranica nije pronađena' });
        }

        const activity = activityService.findById(req.params.id);
        const slot = activity ? activityService.findSlotById(req.params.slotId, activity.id) : null;
        if (!activity || !slot) {
            return res.status(404).render('errors/404', { title: '404 — Termin nije pronađen' });
        }

        return res.render('admin/activities/slot-edit', {
            title: 'Izmena termina',
            activePage: 'activities',
            activity,
            slot,
            error: null,
            formData: {
                startTime: slot.start_time,
                endTime: slot.end_time,
                capacity: String(slot.capacity)
            }
        });
    });

    router.post('/activities/:id/slots/:slotId', (req, res) => {
        if (!isPositiveInt(req.params.id) || !isPositiveInt(req.params.slotId)) {
            return res.status(404).render('errors/404', { title: '404 — Stranica nije pronađena' });
        }

        const activity = activityService.findById(req.params.id);
        const slot = activity ? activityService.findSlotById(req.params.slotId, activity.id) : null;
        if (!activity || !slot) {
            return res.status(404).render('errors/404', { title: '404 — Termin nije pronađen' });
        }

        const formData = {
            startTime: cleanText(req.body && req.body.startTime),
            endTime: cleanText(req.body && req.body.endTime),
            capacity: cleanText(req.body && req.body.capacity)
        };

        try {
            activityService.updateSlot(activity.id, slot.id, formData);
            req.setFlash('success', 'Termin je uspešno izmenjen.');
            return res.redirect(`/admin/activities/${activity.id}`);
        } catch (err) {
            return res.status(400).render('admin/activities/slot-edit', {
                title: 'Izmena termina',
                activePage: 'activities',
                activity,
                slot,
                error: err.message,
                formData
            });
        }
    });

    router.get('/activities/:id/slots/:slotId/delete', (req, res) => {
        if (!isPositiveInt(req.params.id) || !isPositiveInt(req.params.slotId)) {
            return res.status(404).render('errors/404', { title: '404 — Stranica nije pronađena' });
        }

        const activity = activityService.findById(req.params.id);
        const slot = activity ? activityService.findSlotById(req.params.slotId, activity.id) : null;
        if (!activity || !slot) {
            return res.status(404).render('errors/404', { title: '404 — Termin nije pronađen' });
        }

        return res.render('admin/activities/slot-delete', {
            title: 'Potvrda brisanja termina',
            activePage: 'activities',
            activity,
            slot
        });
    });

    router.post('/activities/:id/slots/:slotId/delete', (req, res) => {
        if (!isPositiveInt(req.params.id) || !isPositiveInt(req.params.slotId)) {
            return res.status(404).render('errors/404', { title: '404 — Stranica nije pronađena' });
        }

        const activity = activityService.findById(req.params.id);
        const slot = activity ? activityService.findSlotById(req.params.slotId, activity.id) : null;
        if (!activity || !slot) {
            return res.status(404).render('errors/404', { title: '404 — Termin nije pronađen' });
        }

        activityService.deleteSlot(activity.id, slot.id);
        req.setFlash('success', 'Termin je uspešno obrisan.');
        return res.redirect(`/admin/activities/${activity.id}`);
    });

    // Provera povratne informacije / potvrde učešća studenta od strane administratora
    router.post('/feedback/:feedbackId/verify', (req, res) => {
        if (!isPositiveInt(req.params.feedbackId)) {
            return res.status(404).render('errors/404', { title: '404 — Povratna informacija nije pronađena' });
        }

        try {
            feedbackService.verifyFeedback(req.params.feedbackId, req.currentUser);
            req.setFlash('success', 'Učešće studenta je označeno kao provereno.');
        } catch (err) {
            req.setFlash('error', err.message);
        }

        const backTo = req.body && isPositiveInt(req.body.activityId)
            ? `/admin/activities/${Number(req.body.activityId)}`
            : '/admin/completed';
        return res.redirect(backTo);
    });

    // Statistika: stranica sa filterom perioda, karticama, grafikonima i tabelom po aktivnostima
    router.get('/statistics', (req, res) => {
        const validation = statsService.validateFilter(req.query);
        const filter = validation.filter;

        const overview = statsService.getOverview(filter);
        const perActivity = statsService.getPerActivity(filter);

        return res.render('admin/statistics', {
            title: 'Statistika i izveštaji',
            activePage: 'statistics',
            filter,
            filterErrors: validation.errors,
            overview,
            perActivity,
            statsHelpers: {
                round2: require('../services/statsService').round2,
                formatPercent: require('../services/statsService').formatPercent,
                formatCurrency: require('../services/statsService').formatCurrency
            }
        });
    });

    // JSON ruta za učitavanje podataka u Chart.js (Cache-Control: no-store)
    router.get('/statistics/data', (req, res) => {
        res.set('Cache-Control', 'no-store');
        const validation = statsService.validateFilter(req.query);
        if (!validation.valid) {
            return res.status(400).json({
                ok: false,
                errors: validation.errors
            });
        }

        const filter = validation.filter;
        return res.json({
            ok: true,
            filter,
            overview: statsService.getOverview(filter),
            activitiesByMonth: statsService.getActivitiesByMonth(filter),
            registrationsByMonth: statsService.getRegistrationsByMonth(filter),
            perActivity: statsService.getPerActivity(filter)
        });
    });

    return router;
}

module.exports = createAdminRouter;
