const express = require('express');

/**
 * Kreira Express ruter za panele po ulogama (/admin, /professor, /student).
 * Zaštita ruta i šabloni biće dodati u koracima 2.5 i 2.6.
 */
function createPanelsRouter() {
    const router = express.Router();
    return router;
}

module.exports = createPanelsRouter;
