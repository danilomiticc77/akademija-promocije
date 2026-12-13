/**
 * Zabranjuje keširanje zaštićenih stranica u pregledaču.
 * Posle odjave, dugme "Nazad" u pregledaču neće prikazati stare podatke iz keša.
 */
function noCache(req, res, next) {
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.set('Pragma', 'no-cache');
    res.set('Expires', '0');
    next();
}

const ROLE_LABELS = {
    admin: 'Administrator',
    professor: 'Profesor',
    student: 'Student'
};

/**
 * Učitava i proverava status prijavljenog korisnika iz baze pri SVAKOM zahtevu.
 * Ako je korisnik u međuvremenu blokiran, deaktiviran ili obrisan, sesija se odmah poništava.
 */
function createLoadUser(authService, cookieName = 'akademija.sid') {
    return function loadUser(req, res, next) {
        req.currentUser = null;
        res.locals.currentUser = null;
        res.locals.roleLabel = '';

        if (!req.session || !req.session.userId) {
            return next();
        }

        const activeUser = authService.getActiveUserById(req.session.userId);
        if (!activeUser) {
            return req.session.destroy((err) => {
                if (err) {
                    return next(err);
                }
                res.clearCookie(cookieName);
                return res.redirect('/?notice=unavailable');
            });
        }

        req.currentUser = activeUser;
        req.session.role = activeUser.role;
        res.locals.currentUser = activeUser;
        res.locals.roleLabel = ROLE_LABELS[activeUser.role] || '';
        return next();
    };
}

/**
 * Zahteva da korisnik bude prijavljen; u suprotnom ga vraća na prijavu sa porukom.
 */
function requireLogin(req, res, next) {
    if (!req.currentUser) {
        return res.redirect('/?notice=login_required');
    }
    return next();
}

/**
 * Proverava da li prijavljeni korisnik ima jednu od dozvoljenih uloga.
 * Ako nema odgovarajuću ulogu, server vraća HTTP 403 i stranicu "Nemate pristup".
 */
function requireRole(...allowedRoles) {
    const roles = allowedRoles.flat();

    return function checkRole(req, res, next) {
        if (!req.currentUser) {
            return res.redirect('/?notice=login_required');
        }

        if (!roles.includes(req.currentUser.role)) {
            return res.status(403).render('errors/403', {
                title: 'Nemate pristup — Akademija'
            });
        }

        return next();
    };
}

module.exports = {
    noCache,
    createLoadUser,
    requireLogin,
    requireRole
};
