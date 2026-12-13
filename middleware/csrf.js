const crypto = require('crypto');

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Generiše ili vraća postojeći CSRF token iz sesije korisnika.
 */
function ensureCsrfToken(req) {
    if (!req.session) {
        return '';
    }
    if (!req.session.csrfToken) {
        req.session.csrfToken = crypto.randomBytes(32).toString('hex');
    }
    return req.session.csrfToken;
}

/**
 * Poređenje tokena u konstantnom vremenu (zaštita od timing napada).
 */
function tokensMatch(sessionToken, submittedToken) {
    if (typeof sessionToken !== 'string' || typeof submittedToken !== 'string') {
        return false;
    }
    if (!sessionToken || !submittedToken) {
        return false;
    }
    const bufA = Buffer.from(sessionToken, 'utf8');
    const bufB = Buffer.from(submittedToken, 'utf8');
    if (bufA.length !== bufB.length) {
        return false;
    }
    return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Middleware za CSRF zaštitu svih formi koje menjaju stanje (POST itd.).
 * Za GET zahteve priprema csrfToken za šablone (res.locals.csrfToken),
 * a za POST zahteve proverava skriveno polje _csrf (ili x-csrf-token zaglavlje).
 */
function csrfProtection(req, res, next) {
    // Za sigurne metode (npr. GET) osiguravamo da token postoji u sesiji i šablonima
    if (SAFE_METHODS.has(req.method)) {
        res.locals.csrfToken = ensureCsrfToken(req);
        return next();
    }

    const sessionToken = req.session ? req.session.csrfToken : '';
    const submittedToken = (req.body && req.body._csrf) || req.get('x-csrf-token') || '';

    if (!tokensMatch(sessionToken, submittedToken)) {
        return res.status(403).render('errors/403', {
            title: '403 — Nevažeći sigurnosni token',
            message: 'Zahtev je odbijen zbog nevažećeg ili isteklog sigurnosnog tokena (CSRF). Osvežite stranicu i pokušajte ponovo.'
        });
    }

    res.locals.csrfToken = sessionToken;
    return next();
}

module.exports = {
    ensureCsrfToken,
    csrfProtection
};
