const express = require('express');
const { noCache, requireLogin, requireRole } = require('../middleware/auth');
const { cleanText, isPositiveInt } = require('../utils/validation');

/**
 * Ruter za profesorski panel (/professor/*).
 * Svaka operacija nad aktivnošću obavezno proverava da je profesor vlasnik (professor_id).
 */
function createProfessorRouter({ activityService, registrationService, feedbackService, userService }) {
    const router = express.Router();

    router.use(noCache, requireLogin, requireRole('professor'));

    // Pomoćna funkcija za proveru vlasništva nad aktivnošću (zaštita od IDOR-a)
    function ensureOwnActivity(req, res, activityId) {
        if (!isPositiveInt(activityId)) {
            res.status(404).render('errors/404', { title: '404 — Aktivnost nije pronađena' });
            return null;
        }
        const activity = activityService.findById(activityId);
        if (!activity) {
            res.status(404).render('errors/404', { title: '404 — Aktivnost nije pronađena' });
            return null;
        }
        if (Number(activity.professor_id) !== Number(req.currentUser.id)) {
            res.status(403).render('errors/403', {
                title: '403 — Nemate pristup',
                message: 'Možete upravljati samo aktivnostima za koje ste zaduženi.'
            });
            return null;
        }
        return activity;
    }

    // Pregled svih planiranih aktivnosti (dostupna / popunjena + istaknute moje)
    router.get('/activities', (req, res) => {
        const activities = activityService.listPlannedActivitiesForProfessor(req.currentUser.id);
        return res.render('professor/activities', {
            title: 'Planirane aktivnosti',
            activePage: 'activities',
            activities
        });
    });

    // Moje aktivnosti i osnovna statistika realizacije (tabele)
    router.get('/my-activities', (req, res) => {
        const { items: activities, totals } = activityService.listProfessorActivitiesWithStats(req.currentUser.id);
        return res.render('professor/my-activities', {
            title: 'Moje aktivnosti i statistika',
            activePage: 'my-activities',
            activities,
            totals
        });
    });

    // Detalj moje aktivnosti: termini, kapacitet, prijava/uklanjanje studenata i provera učešća
    router.get('/my-activities/:id', (req, res) => {
        const activity = ensureOwnActivity(req, res, req.params.id);
        if (!activity) {
            return;
        }

        const studentSearch = cleanText(req.query.search);
        const slots = activityService.listSlotsForActivity(activity.id);
        const participants = activityService.listParticipantsWithFeedback(activity.id);
        const students = activity.status === 'planned' ? activityService.searchActiveStudents(studentSearch) : [];

        return res.render('professor/show', {
            title: activity.title,
            activePage: 'my-activities',
            activity,
            slots,
            participants,
            students,
            studentSearch
        });
    });

    // Dodavanje novog termina samo za svoju i planiranu aktivnost (koristi ActivityService.createSlot)
    router.post('/activities/:id/slots', (req, res) => {
        const activity = ensureOwnActivity(req, res, req.params.id);
        if (!activity) {
            return;
        }
        if (activity.status !== 'planned') {
            req.setFlash('error', 'Termine je moguće dodavati samo na planirane aktivnosti.');
            return res.redirect(`/professor/my-activities/${activity.id}`);
        }

        try {
            activityService.createSlot(activity.id, {
                startTime: cleanText(req.body && req.body.startTime),
                endTime: cleanText(req.body && req.body.endTime),
                capacity: req.body && req.body.capacity
            });
            req.setFlash('success', 'Novi termin je uspešno dodat.');
        } catch (err) {
            req.setFlash('error', err.message);
        }

        return res.redirect(`/professor/my-activities/${activity.id}`);
    });

    // Izmena termina (početka, kraja i kapaciteta) samo za svoju i planiranu aktivnost
    router.post('/activities/:id/slots/:slotId', (req, res) => {
        const activity = ensureOwnActivity(req, res, req.params.id);
        if (!activity) {
            return;
        }
        if (activity.status !== 'planned') {
            req.setFlash('error', 'Termine je moguće menjati samo za planirane aktivnosti.');
            return res.redirect(`/professor/my-activities/${activity.id}`);
        }
        if (!isPositiveInt(req.params.slotId)) {
            return res.status(404).render('errors/404', { title: '404 — Termin nije pronađen' });
        }

        const slot = activityService.findSlotById(req.params.slotId, activity.id);
        if (!slot) {
            return res.status(404).render('errors/404', { title: '404 — Termin nije pronađen' });
        }

        try {
            activityService.updateSlot(activity.id, slot.id, {
                startTime: req.body && req.body.startTime ? cleanText(req.body.startTime) : slot.start_time,
                endTime: req.body && req.body.endTime ? cleanText(req.body.endTime) : slot.end_time,
                capacity: req.body && req.body.capacity,
                actorId: req.currentUser.id
            });
            req.setFlash('success', 'Termin je uspešno ažuriran.');
        } catch (err) {
            req.setFlash('error', err.message);
        }

        return res.redirect(`/professor/my-activities/${activity.id}`);
    });

    // Brisanje termina bez prijava samo za svoju i planiranu aktivnost
    router.post('/activities/:id/slots/:slotId/delete', (req, res) => {
        const activity = ensureOwnActivity(req, res, req.params.id);
        if (!activity) {
            return;
        }
        if (activity.status !== 'planned') {
            req.setFlash('error', 'Termine je moguće brisati samo na planiranim aktivnostima.');
            return res.redirect(`/professor/my-activities/${activity.id}`);
        }
        if (!isPositiveInt(req.params.slotId)) {
            return res.status(404).render('errors/404', { title: '404 — Termin nije pronađen' });
        }

        const slot = activityService.findSlotById(req.params.slotId, activity.id);
        if (!slot) {
            return res.status(404).render('errors/404', { title: '404 — Termin nije pronađen' });
        }

        if (slot.total_registrations_count > 0) {
            req.setFlash('error', 'Termin koji ima prijave može da obriše samo administrator.');
            return res.redirect(`/professor/my-activities/${activity.id}`);
        }

        activityService.deleteSlot(activity.id, slot.id);
        req.setFlash('success', 'Termin je uspešno obrisan.');
        return res.redirect(`/professor/my-activities/${activity.id}`);
    });

    // Prijavljivanje studenta na svoju aktivnost (koristi zajednički RegistrationService)
    router.post('/slots/:slotId/register', (req, res) => {
        if (!isPositiveInt(req.params.slotId)) {
            return res.status(404).render('errors/404', { title: '404 — Termin nije pronađen' });
        }

        const studentId = req.body && req.body.studentId;
        const slot = activityService.findSlotById(req.params.slotId);
        if (!slot) {
            return res.status(404).render('errors/404', { title: '404 — Termin nije pronađen' });
        }

        const activity = ensureOwnActivity(req, res, slot.activity_id);
        if (!activity) {
            return;
        }

        try {
            registrationService.register(studentId, slot.id, req.currentUser.id);
            req.setFlash('success', 'Student je uspešno prijavljen na termin.');
        } catch (err) {
            req.setFlash('error', err.message);
        }

        return res.redirect(`/professor/my-activities/${activity.id}`);
    });

    // Uklanjanje studenta sa svoje aktivnosti (razlog je obavezan)
    router.post('/registrations/:id/remove', (req, res) => {
        if (!isPositiveInt(req.params.id)) {
            return res.status(404).render('errors/404', { title: '404 — Prijava nije pronađena' });
        }

        const reason = cleanText(req.body && req.body.reason);
        const backTo = req.body && isPositiveInt(req.body.activityId)
            ? `/professor/my-activities/${Number(req.body.activityId)}`
            : '/professor/my-activities';

        try {
            registrationService.remove(req.params.id, req.currentUser.id, reason);
            req.setFlash('success', 'Student je uklonjen sa termina i obavešten.');
            return res.redirect(backTo);
        } catch (err) {
            if (err.statusCode === 403) {
                return res.status(403).render('errors/403', {
                    title: '403 — Nemate pristup',
                    message: err.message
                });
            }
            req.setFlash('error', err.message);
            return res.redirect(backTo);
        }
    });

    // Provera učešća studenta na sopstvenoj završenoj aktivnosti
    router.post('/feedback/:feedbackId/verify', (req, res) => {
        if (!isPositiveInt(req.params.feedbackId)) {
            return res.status(404).render('errors/404', { title: '404 — Povratna informacija nije pronađena' });
        }

        const backTo = req.body && isPositiveInt(req.body.activityId)
            ? `/professor/my-activities/${Number(req.body.activityId)}`
            : '/professor/my-activities';

        try {
            feedbackService.verifyFeedback(req.params.feedbackId, req.currentUser);
            req.setFlash('success', 'Učešće studenta je označeno kao provereno.');
            return res.redirect(backTo);
        } catch (err) {
            if (err.statusCode === 403) {
                return res.status(403).render('errors/403', {
                    title: '403 — Nemate pristup',
                    message: err.message
                });
            }
            req.setFlash('error', err.message);
            return res.redirect(backTo);
        }
    });

    // Profil profesora (bez izmene uloge ili statusa)
    router.get('/profile', (req, res) => {
        return res.render('professor/profile', {
            title: 'Moj profil',
            activePage: 'profile',
            error: null,
            formData: {
                firstName: req.currentUser.first_name,
                lastName: req.currentUser.last_name,
                email: req.currentUser.email,
                phone: req.currentUser.phone || '',
                department: req.currentUser.department || ''
            }
        });
    });

    router.post('/profile', (req, res) => {
        const body = req.body || {};
        const formData = {
            firstName: cleanText(body.firstName),
            lastName: cleanText(body.lastName),
            email: cleanText(body.email),
            phone: cleanText(body.phone),
            department: cleanText(body.department)
        };

        try {
            userService.updateOwnProfile(req.currentUser.id, formData);
            req.setFlash('success', 'Podaci profila su uspešno sačuvani.');
            return res.redirect('/professor/profile');
        } catch (err) {
            return res.status(400).render('professor/profile', {
                title: 'Moj profil',
                activePage: 'profile',
                error: err.message,
                formData
            });
        }
    });

    return router;
}

module.exports = createProfessorRouter;
