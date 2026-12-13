const express = require('express');

/**
 * Kreira Express ruter za autentifikaciju (prijava, odjava, promena i reset lozinke).
 * Rute samo primaju HTTP zahtev i pozivaju AuthService — bez SQL upita u rutama.
 */
function createAuthRouter(authService) {
    const router = express.Router();

    // Privremena početna ruta dok ne implementiramo login formu u Koraku 2.3
    router.get('/', (req, res) => {
        res.status(200).send('Promotivne aktivnosti Akademije — Express server radi (Korak 2.1).');
    });

    return router;
}

module.exports = createAuthRouter;
