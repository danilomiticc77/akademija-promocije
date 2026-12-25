const { getDatabase } = require('../db/database');
const { cleanText } = require('../utils/validation');

/**
 * Servis za upravljanje lokacijama promotivnih aktivnosti.
 * Svi SQL upiti su parametrizovani.
 */
class LocationService {
    constructor(db = getDatabase()) {
        this.db = db;
    }

    /**
     * Vraća sve lokacije sa brojem aktivnosti koje ih koriste.
     */
    listLocations() {
        return this.db.prepare(`
            SELECT
                l.id,
                l.name,
                l.address,
                l.city,
                (SELECT COUNT(*) FROM activities a WHERE a.location_id = l.id) AS activities_count
            FROM locations l
            ORDER BY l.city ASC, l.name ASC
        `).all();
    }

    /**
     * Pronalazi lokaciju po ID-u.
     */
    findById(id) {
        return this.db
            .prepare('SELECT id, name, address, city FROM locations WHERE id = ?')
            .get(Number(id)) || null;
    }

    /**
     * Broji koliko aktivnosti koristi zadatu lokaciju.
     */
    countActivitiesForLocation(id) {
        return this.db
            .prepare('SELECT COUNT(*) AS cnt FROM activities WHERE location_id = ?')
            .get(Number(id)).cnt;
    }

    /**
     * Validira polja lokacije.
     */
    _validateFields(data) {
        const name = cleanText(data.name);
        const address = cleanText(data.address);
        const city = cleanText(data.city);

        if (!name || !address || !city) {
            throw new Error('Naziv, adresa i grad su obavezna polja.');
        }
        if (name.length > 150 || address.length > 200 || city.length > 100) {
            throw new Error('Uneseni tekst je predugačak.');
        }

        return { name, address, city };
    }

    /**
     * Dodaje novu lokaciju.
     */
    createLocation(data) {
        const { name, address, city } = this._validateFields(data);
        const result = this.db
            .prepare('INSERT INTO locations (name, address, city) VALUES (?, ?, ?)')
            .run(name, address, city);
        return this.findById(result.lastInsertRowid);
    }

    /**
     * Menja postojeću lokaciju.
     */
    updateLocation(id, data) {
        const existing = this.findById(id);
        if (!existing) {
            throw new Error('Lokacija nije pronađena.');
        }

        const { name, address, city } = this._validateFields(data);
        this.db
            .prepare('UPDATE locations SET name = ?, address = ?, city = ? WHERE id = ?')
            .run(name, address, city, existing.id);

        return this.findById(existing.id);
    }

    /**
     * Briše lokaciju samo ako se ne koristi ni u jednoj aktivnosti.
     */
    deleteLocation(id) {
        const existing = this.findById(id);
        if (!existing) {
            throw new Error('Lokacija nije pronađena.');
        }

        const usedCount = this.countActivitiesForLocation(existing.id);
        if (usedCount > 0) {
            throw new Error(
                `Lokaciju nije moguće obrisati jer se trenutno koristi u ${usedCount} aktivnosti.`
            );
        }

        this.db.prepare('DELETE FROM locations WHERE id = ?').run(existing.id);
        return { deleted: true, id: existing.id };
    }
}

module.exports = LocationService;
