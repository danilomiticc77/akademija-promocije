const express = require('express');
const { rateLimit } = require('express-rate-limit');
const { noCache, requireLogin } = require('../middleware/auth');
const { ensureCsrfToken } = require('../middleware/csrf');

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
                // Generišemo novi CSRF token za novu sesiju
                ensureCsrfToken(req);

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

    // Promena lozinke za prijavljenog korisnika
    router.get('/change-password', noCache, requireLogin, (req, res) => {
        return res.render('auth/change-password', {
            title: 'Promena lozinke',
            activePage: 'change-password',
            error: null,
            success: null
        });
    });

    router.post('/change-password', noCache, requireLogin, async (req, res, next) => {
        try {
            const { currentPassword, newPassword, confirmPassword } = req.body || {};
            const result = await authService.changePassword(
                req.currentUser.id,
                currentPassword,
                newPassword,
                confirmPassword
            );

            if (!result.ok) {
                return res.status(result.statusCode).render('auth/change-password', {
                    title: 'Promena lozinke',
                    activePage: 'change-password',
                    error: result.error,
                    success: null
                });
            }

            return res.render('auth/change-password', {
                title: 'Promena lozinke',
                activePage: 'change-password',
                error: null,
                success: 'Lozinka je uspešno promenjena.'
            });
        } catch (err) {
            return next(err);
        }
    });

    // Zaboravljena lozinka (zahtev za reset)
    router.get('/forgot-password', (req, res) => {
        return res.render('auth/forgot-password', {
            title: 'Zaboravljena lozinka — Akademija',
            error: null,
            message: null
        });
    });

    router.post('/forgot-password', (req, res) => {
        const email = req.body && req.body.email ? String(req.body.email) : '';
        const baseUrl = `${req.protocol}://${req.get('host')}`;
        const result = authService.requestPasswordReset(email, baseUrl);

        if (!result.ok) {
            return res.status(result.statusCode).render('auth/forgot-password', {
                title: 'Zaboravljena lozinka — Akademija',
                error: result.error,
                message: null
            });
        }

        return res.render('auth/forgot-password', {
            title: 'Zaboravljena lozinka — Akademija',
            error: null,
            message: result.message
        });
    });

    // Reset lozinke pomoću jednokratnog tokena iz linka
    router.get('/reset-password/:token', (req, res) => {
        const token = req.params.token;
        const check = authService.validateResetToken(token);

        return res.status(check.valid ? 200 : 400).render('auth/reset-password', {
            title: 'Postavljanje nove lozinke — Akademija',
            tokenValid: check.valid,
            token,
            error: check.valid ? null : check.error,
            success: null
        });
    });

    router.post('/reset-password/:token', async (req, res, next) => {
        try {
            const token = req.params.token;
            const { newPassword, confirmPassword } = req.body || {};
            const result = await authService.resetPassword(token, newPassword, confirmPassword);

            if (!result.ok) {
                const check = authService.validateResetToken(token);
                return res.status(result.statusCode).render('auth/reset-password', {
                    title: 'Postavljanje nove lozinke — Akademija',
                    tokenValid: check.valid,
                    token,
                    error: result.error,
                    success: null
                });
            }

            return res.render('auth/reset-password', {
                title: 'Postavljanje nove lozinke — Akademija',
                tokenValid: false,
                token,
                error: null,
                success: 'Lozinka je uspešno promenjena. Sada možete da se prijavite.'
            });
        } catch (err) {
            return next(err);
        }
    });

    return router;
}

module.exports = createAuthRouter;
