const express = require('express');
const { noCache, requireLogin, requireRole } = require('../middleware/auth');
const { cleanText, isPositiveInt } = require('../utils/validation');

/**
 * Ruter za studentski panel (/student/*).
 * Sve rute su zaštićene sa noCache, requireLogin i requireRole('student').
 */
function createStudentRouter({ registrationFacade, feedbackService, userService }) {
    const router = express.Router();

    router.use(noCache, requireLogin, requireRole('student'));

    // Pregled planiranih aktivnosti sa slobodnim mestima i statusom moje prijave
    router.get('/activities', (req, res) => {
        const filters = {
            search: cleanText(req.query.search),
            onlyAvailable: req.query.available === '1'
        };
        const activities = registrationFacade.listPlannedActivitiesForStudent(req.currentUser.id, filters);

        return res.render('student/activities/index', {
            title: 'Promotivne aktivnosti',
            activePage: 'activities',
            filters,
            activities
        });
    });

    // Detalj aktivnosti sa terminima i dugmetom "Prijavi se"
    router.get('/activities/:id', (req, res) => {
        if (!isPositiveInt(req.params.id)) {
            return res.status(404).render('errors/404', { title: '404 — Aktivnost nije pronađena' });
        }

        const activity = registrationFacade.getActivityDetailForStudent(req.params.id, req.currentUser.id);
        if (!activity) {
            return res.status(404).render('errors/404', { title: '404 — Aktivnost nije pronađena' });
        }

        return res.render('student/activities/show', {
            title: activity.title,
            activePage: 'activities',
            activity
        });
    });

    // Prijava studenta na termin
    router.post('/slots/:slotId/register', (req, res) => {
        if (!isPositiveInt(req.params.slotId)) {
            return res.status(404).render('errors/404', { title: '404 — Termin nije pronađen' });
        }

        const outcome = registrationFacade.registerStudent(
            req.currentUser.id,
            req.params.slotId,
            req.currentUser
        );
        if (outcome.ok) {
            req.setFlash('success', 'Uspešno ste se prijavili na termin.');
        } else {
            req.setFlash('error', outcome.message);
        }

        const backTo = req.body && isPositiveInt(req.body.activityId)
            ? `/student/activities/${Number(req.body.activityId)}`
            : '/student/activities';
        return res.redirect(backTo);
    });

    // Lista mojih prijava (aktivne, otkazane i završene/prošle)
    router.get('/registrations', (req, res) => {
        const registrations = registrationFacade.listStudentRegistrations(req.currentUser.id);
        return res.render('student/registrations', {
            title: 'Moje prijave',
            activePage: 'registrations',
            registrations
        });
    });

    // Otkazivanje sopstvene prijave
    router.post('/registrations/:id/cancel', (req, res) => {
        if (!isPositiveInt(req.params.id)) {
            return res.status(404).render('errors/404', { title: '404 — Prijava nije pronađena' });
        }

        const reason = cleanText(req.body && req.body.reason);
        const outcome = registrationFacade.cancelRegistration(req.params.id, req.currentUser, reason);
        if (outcome.ok) {
            req.setFlash('success', 'Prijava je uspešno otkazana.');
            return res.redirect('/student/registrations');
        }
        if (outcome.statusCode === 403) {
            return res.status(403).render('errors/403', {
                title: '403 — Nemate pristup',
                message: outcome.message
            });
        }
        req.setFlash('error', outcome.message);
        return res.redirect('/student/registrations');
    });

    // Unos ili izmena povratne informacije i potvrde učešća za završenu aktivnost
    router.post('/registrations/:id/feedback', (req, res) => {
        if (!isPositiveInt(req.params.id)) {
            return res.status(404).render('errors/404', { title: '404 — Prijava nije pronađena' });
        }

        try {
            feedbackService.submitStudentFeedback(req.params.id, req.currentUser.id, {
                comment: req.body && req.body.comment,
                confirmed: req.body && req.body.confirmed
            });
            req.setFlash('success', 'Povratna informacija je uspešno sačuvana.');
            return res.redirect('/student/registrations');
        } catch (err) {
            if (err.statusCode === 403) {
                return res.status(403).render('errors/403', {
                    title: '403 — Nemate pristup',
                    message: err.message
                });
            }
            req.setFlash('error', err.message);
            return res.redirect('/student/registrations');
        }
    });

    // Profil studenta (bez mogućnosti promene uloge ili statusa)
    router.get('/profile', (req, res) => {
        return res.render('student/profile', {
            title: 'Moj profil',
            activePage: 'profile',
            error: null,
            formData: {
                firstName: req.currentUser.first_name,
                lastName: req.currentUser.last_name,
                email: req.currentUser.email,
                phone: req.currentUser.phone || '',
                studyProgram: req.currentUser.study_program || ''
            }
        });
    });

    router.post('/profile', (req, res) => {
        const body = req.body || {};
        // Namerno NE čitamo role ni status iz zahteva
        const formData = {
            firstName: cleanText(body.firstName),
            lastName: cleanText(body.lastName),
            email: cleanText(body.email),
            phone: cleanText(body.phone),
            studyProgram: cleanText(body.studyProgram)
        };

        try {
            userService.updateOwnProfile(req.currentUser.id, formData);
            req.setFlash('success', 'Podaci profila su uspešno sačuvani.');
            return res.redirect('/student/profile');
        } catch (err) {
            return res.status(400).render('student/profile', {
                title: 'Moj profil',
                activePage: 'profile',
                error: err.message,
                formData
            });
        }
    });

    return router;
}

module.exports = createStudentRouter;
