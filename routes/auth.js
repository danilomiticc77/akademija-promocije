const express = require('express');
const { rateLimit } = require('express-rate-limit');

const NOTICE_MESSAGES = {
    login_required: 'Morate se prijaviti da biste pristupili traženoj stranici.',
    unavailable: 'Vaš nalog je u međuvremenu blokiran, deaktiviran ili obrisan.'
};

/**
 * Kreira Express ruter za autentifikaciju (prijava, odjava, promena i reset lozinke).
 * Rute samo primaju HTTP zahtev i pozivaju AuthService — bez SQL upita u rutama.
 */
function createAuthRouter(authService, options = {}) {
    const router = express.Router();

    // Ograničenje broja pokušaja prijave (zaštita od brute-force napada pogađanjem lozinke)
    const loginLimiter = rateLimit({
        windowMs: options.loginWindowMs || 15 * 60 * 1000, // 15 minuta
        max: options.loginRateLimitMax || 10,              // Najviše 10 pokušaja po IP adresi
        standardHeaders: true,
        legacyHeaders: false,
        handler: (req, res) => {
            res.status(429).render('login', {
                title: 'Prijava — Akademija',
                error: 'Previše pokušaja prijave. Pokušajte ponovo za 15 minuta.',
                identifier: req.body && req.body.identifier ? String(req.body.identifier) : ''
            });
        }
    });

    // Početna stranica sa brendingom Akademije i formom za prijavu
    router.get('/', (req, res) => {
        if (req.currentUser) {
            return res.redirect(authService.getPanelPathByRole(req.currentUser.role));
        }

        const noticeKey = req.query && req.query.notice ? String(req.query.notice) : '';
        return res.render('login', {
            title: 'Prijava — Akademija',
            error: NOTICE_MESSAGES[noticeKey] || null,
            identifier: ''
        });
    });

    // Obrada prijave korisnika
    router.post('/login', loginLimiter, async (req, res, next) => {
        try {
            const identifier = req.body && req.body.identifier ? String(req.body.identifier) : '';
            const password = req.body && req.body.password ? String(req.body.password) : '';

            const result = await authService.login(identifier, password);
            if (!result.ok) {
                return res.status(result.statusCode).render('login', {
                    title: 'Prijava — Akademija',
                    error: result.error,
                    identifier: identifier.trim()
                });
            }

            // Obnavljanje sesije posle uspešne prijave štiti od session fixation napada
            req.session.regenerate((regenErr) => {
                if (regenErr) {
                    return next(regenErr);
                }

                // U sesiju upisujemo isključivo userId i role (nikad lozinku ili heš)
                req.session.userId = result.user.id;
                req.session.role = result.user.role;

                req.session.save((saveErr) => {
                    if (saveErr) {
                        return next(saveErr);
                    }
                    return res.redirect(authService.getPanelPathByRole(result.user.role));
                });
            });
        } catch (err) {
            return next(err);
        }
    });

    // Odjava korisnika: uništava sesiju u bazi, briše cookie i vraća na početnu stranicu
    router.post('/logout', (req, res, next) => {
        const cookieName = options.sessionCookieName || 'akademija.sid';

        if (!req.session) {
            res.clearCookie(cookieName);
            return res.redirect('/');
        }

        return req.session.destroy((err) => {
            if (err) {
                return next(err);
            }
            res.clearCookie(cookieName);
            return res.redirect('/');
        });
    });

    return router;
}

module.exports = createAuthRouter;
