/**
 * Middleware za jednokratne flash poruke (potvrde i greške) kroz sesiju.
 * Omogućava obrazac POST -> Redirect -> GET bez gubitka poruke.
 */
function flashMessages(req, res, next) {
    const existing = req.session && req.session.flash ? req.session.flash : null;
    res.locals.flash = existing || { success: null, error: null };

    if (req.session && req.session.flash) {
        delete req.session.flash;
    }

    req.setFlash = function setFlash(type, message) {
        if (!req.session) {
            return;
        }
        req.session.flash = {
            success: type === 'success' ? String(message) : null,
            error: type === 'error' ? String(message) : null
        };
    };

    next();
}

module.exports = {
    flashMessages
};
