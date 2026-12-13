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

module.exports = {
    noCache
};
