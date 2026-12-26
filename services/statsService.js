const { getDatabase } = require('../db/database');
const { cleanText, isValidDateString } = require('../utils/validation');

/**
 * ============================================================================
 * DEFINICIJE STATISTIČKIH METRIKA (jedinstven izvor istine za celu aplikaciju)
 * ============================================================================
 * - Valuta: RSD (isti prikaz kao na stranici završenih aktivnosti).
 * - Planirana / realizovana / otkazana aktivnost: status 'planned' / 'completed' / 'cancelled'.
 * - Aktivna prijava: status 'registered'. Otkazana: 'cancelled'. Uklonjena: 'removed'.
 * - Učesnik: student sa aktivnom prijavom ('registered') na REALIZOVANOJ aktivnosti ('completed').
 *   Prikazuju se i broj prijava učesnika (participants) i broj različitih studenata (uniqueStudents).
 * - Popunjenost (%) = aktivne prijave / zbir kapaciteta termina × 100.
 *   Ako nema termina ili je kapacitet 0, vrednost je null (u prikazu "n/a").
 * - Realizacija (%) = realizovane / (realizovane + otkazane) × 100.
 *   Ako je imenilac 0, vrednost je null (u prikazu "n/a").
 * - Predviđeni trošak = zbir activities.planned_cost za aktivnosti u periodu.
 * - Stvarni trošak = zbir expenses.amount, isključivo za REALIZOVANE aktivnosti u periodu.
 * - Razlika = stvarni trošak - predviđeni trošak.
 * - Trošak po učesniku = stvarni trošak / broj učesnika (null ako je 0 -> "n/a").
 * - Period (filter od-do): po datumu aktivnosti (activities.activity_date), granice su UKLJUČENE.
 *   Bez filtera: sve aktivnosti u bazi.
 * - Zaokruživanje: zbirovi se računaju nad punim vrednostima, a na 2 decimale se zaokružuje tek pri prikazu.
 * - Prevencija fan-out greške: svaki agregat (kapacitet, prijave, troškovi) računa se u
 *   zasebnom podupitu po aktivnosti (activity_id), pa se tek onda spaja sa tabelom activities.
 */

function round2(value) {
    return Math.round((Number(value || 0) + Number.EPSILON) * 100) / 100;
}

function formatPercent(value) {
    if (value === null || value === undefined || !Number.isFinite(value)) {
        return 'n/a';
    }
    return `${round2(value).toFixed(2)}%`;
}

function formatCurrency(value) {
    if (value === null || value === undefined || !Number.isFinite(value)) {
        return 'n/a';
    }
    return `${round2(value).toLocaleString('sr-RS', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} RSD`;
}

/**
 * Gradi neprekinut niz meseci formata 'YYYY-MM' između startMonth i endMonth (uključujući oba).
 */
function buildMonthRange(startMonth, endMonth) {
    if (!startMonth || !endMonth || startMonth > endMonth) {
        return [];
    }
    const months = [];
    let [year, month] = startMonth.split('-').map(Number);
    const [endYear, endMonthNum] = endMonth.split('-').map(Number);

    while (year < endYear || (year === endYear && month <= endMonthNum)) {
        months.push(`${year}-${String(month).padStart(2, '0')}`);
        month += 1;
        if (month > 12) {
            month = 1;
            year += 1;
        }
    }
    return months;
}

/**
 * Gradi parametrizovani WHERE uslov za period po datumu aktivnosti (granice uključene).
 */
function buildDateWhere(filter = {}, alias = 'a') {
    const clauses = [];
    const params = [];

    if (filter.from) {
        clauses.push(`${alias}.activity_date >= ?`);
        params.push(filter.from);
    }
    if (filter.to) {
        clauses.push(`${alias}.activity_date <= ?`);
        params.push(filter.to);
    }

    return {
        sql: clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '',
        params
    };
}

class StatsService {
    constructor(db = getDatabase()) {
        this.db = db;
    }

    /**
     * Validira GET filter perioda ({ from, to }).
     * Prazne vrednosti znače "bez ograničenja".
     */
    validateFilter(query = {}) {
        const from = cleanText(query.from);
        const to = cleanText(query.to);
        const errors = [];

        if (from && !isValidDateString(from)) {
            errors.push('Datum „Od“ mora biti validan datum u formatu YYYY-MM-DD.');
        }
        if (to && !isValidDateString(to)) {
            errors.push('Datum „Do“ mora biti validan datum u formatu YYYY-MM-DD.');
        }
        if (from && to && isValidDateString(from) && isValidDateString(to) && from > to) {
            errors.push('Datum „Od“ ne može biti posle datuma „Do“.');
        }

        return {
            valid: errors.length === 0,
            errors,
            filter: {
                from: errors.length === 0 ? (from || '') : '',
                to: errors.length === 0 ? (to || '') : ''
            }
        };
    }

    /**
     * Vraća statistiku po svakoj pojedinačnoj aktivnosti.
     * Svaki agregat (termini, prijave, troškovi) računa se u zasebnom podupitu
     * kako bi se izbeglo množenje redova (fan-out greška).
     */
    getPerActivity(filter = {}) {
        const where = buildDateWhere(filter, 'a');

        const rows = this.db.prepare(`
            SELECT
                a.id,
                a.title,
                a.activity_date,
                a.status,
                a.planned_cost,
                COALESCE(slot_totals.total_capacity, 0) AS capacity,
                COALESCE(reg_totals.active_count, 0) AS active_registrations,
                COALESCE(reg_totals.cancelled_count, 0) AS cancelled_registrations,
                COALESCE(reg_totals.removed_count, 0) AS removed_registrations,
                CASE
                    WHEN a.status = 'completed' THEN COALESCE(exp_totals.total_expenses, 0)
                    ELSE 0
                END AS actual_cost
            FROM activities a
            LEFT JOIN (
                SELECT activity_id, SUM(capacity) AS total_capacity
                FROM time_slots
                GROUP BY activity_id
            ) slot_totals ON slot_totals.activity_id = a.id
            LEFT JOIN (
                SELECT
                    ts.activity_id,
                    SUM(CASE WHEN r.status = 'registered' THEN 1 ELSE 0 END) AS active_count,
                    SUM(CASE WHEN r.status = 'cancelled' THEN 1 ELSE 0 END) AS cancelled_count,
                    SUM(CASE WHEN r.status = 'removed' THEN 1 ELSE 0 END) AS removed_count
                FROM time_slots ts
                LEFT JOIN registrations r ON r.slot_id = ts.id
                GROUP BY ts.activity_id
            ) reg_totals ON reg_totals.activity_id = a.id
            LEFT JOIN (
                SELECT activity_id, SUM(amount) AS total_expenses
                FROM expenses
                GROUP BY activity_id
            ) exp_totals ON exp_totals.activity_id = a.id
            ${where.sql}
            ORDER BY a.activity_date ASC, a.id ASC
        `).all(...where.params);

        return rows.map((row) => {
            const capacity = Number(row.capacity || 0);
            const activeRegistrations = Number(row.active_registrations || 0);
            const plannedCost = Number(row.planned_cost || 0);
            const actualCost = Number(row.actual_cost || 0);
            const occupancyPercent = capacity > 0 ? (activeRegistrations / capacity) * 100 : null;
            const costDiff = actualCost - plannedCost;

            return {
                id: row.id,
                title: row.title,
                activityDate: row.activity_date,
                status: row.status,
                capacity,
                activeRegistrations,
                cancelledRegistrations: Number(row.cancelled_registrations || 0),
                removedRegistrations: Number(row.removed_registrations || 0),
                occupancyPercent,
                plannedCost,
                actualCost,
                costDiff
            };
        });
    }

    /**
     * Vraća zbirne pokazatelje za kartice na stranici Statistika.
     * Sabira iz getPerActivity radi 100% konzistentnosti sa tabelom po aktivnostima.
     */
    getOverview(filter = {}) {
        const perActivity = this.getPerActivity(filter);

        let plannedActivities = 0;
        let completedActivities = 0;
        let cancelledActivities = 0;
        let totalCapacity = 0;
        let activeRegistrations = 0;
        let cancelledRegistrations = 0;
        let removedRegistrations = 0;
        let participants = 0;
        let plannedCost = 0;
        let actualCost = 0;

        for (const a of perActivity) {
            if (a.status === 'planned') plannedActivities += 1;
            else if (a.status === 'completed') {
                completedActivities += 1;
                participants += a.activeRegistrations;
            } else if (a.status === 'cancelled') cancelledActivities += 1;

            totalCapacity += a.capacity;
            activeRegistrations += a.activeRegistrations;
            cancelledRegistrations += a.cancelledRegistrations;
            removedRegistrations += a.removedRegistrations;
            plannedCost += a.plannedCost;
            actualCost += a.actualCost;
        }

        const where = buildDateWhere(filter, 'a');
        const uniqueRow = this.db.prepare(`
            SELECT COUNT(DISTINCT r.student_id) AS unique_students
            FROM registrations r
            JOIN time_slots ts ON ts.id = r.slot_id
            JOIN activities a ON a.id = ts.activity_id
            ${where.sql ? `${where.sql} AND` : 'WHERE'}
                a.status = 'completed' AND r.status = 'registered'
        `).get(...where.params);

        const uniqueStudents = Number(uniqueRow ? uniqueRow.unique_students : 0);
        const realizationDenom = completedActivities + cancelledActivities;
        const realizationPercent = realizationDenom > 0 ? (completedActivities / realizationDenom) * 100 : null;
        const occupancyPercent = totalCapacity > 0 ? (activeRegistrations / totalCapacity) * 100 : null;
        const costDiff = actualCost - plannedCost;
        const costPerParticipant = participants > 0 ? actualCost / participants : null;

        return {
            totalActivities: perActivity.length,
            plannedActivities,
            completedActivities,
            cancelledActivities,
            totalCapacity,
            activeRegistrations,
            cancelledRegistrations,
            removedRegistrations,
            participants,
            uniqueStudents,
            realizationPercent,
            occupancyPercent,
            plannedCost,
            actualCost,
            costDiff,
            costPerParticipant
        };
    }

    /**
     * Vraća neprekinut niz meseci sa brojem aktivnosti po statusu.
     */
    getActivitiesByMonth(filter = {}) {
        const where = buildDateWhere(filter, 'a');
        const rows = this.db.prepare(`
            SELECT
                strftime('%Y-%m', a.activity_date) AS month,
                SUM(CASE WHEN a.status = 'planned' THEN 1 ELSE 0 END) AS planned,
                SUM(CASE WHEN a.status = 'completed' THEN 1 ELSE 0 END) AS completed,
                SUM(CASE WHEN a.status = 'cancelled' THEN 1 ELSE 0 END) AS cancelled
            FROM activities a
            ${where.sql}
            GROUP BY strftime('%Y-%m', a.activity_date)
            ORDER BY month ASC
        `).all(...where.params);

        if (rows.length === 0 && (!filter.from || !filter.to)) {
            return [];
        }

        const startMonth = filter.from ? filter.from.slice(0, 7) : rows[0].month;
        const endMonth = filter.to ? filter.to.slice(0, 7) : rows[rows.length - 1].month;
        const byMonth = new Map(rows.map((r) => [r.month, r]));

        return buildMonthRange(startMonth, endMonth).map((month) => {
            const row = byMonth.get(month);
            return {
                month,
                planned: Number(row ? row.planned : 0),
                completed: Number(row ? row.completed : 0),
                cancelled: Number(row ? row.cancelled : 0)
            };
        });
    }

    /**
     * Vraća neprekinut niz meseci sa brojem prijava po statusu (grupisano po mesecu aktivnosti).
     */
    getRegistrationsByMonth(filter = {}) {
        const where = buildDateWhere(filter, 'a');
        const rows = this.db.prepare(`
            SELECT
                strftime('%Y-%m', a.activity_date) AS month,
                SUM(CASE WHEN r.status = 'registered' THEN 1 ELSE 0 END) AS registered,
                SUM(CASE WHEN r.status = 'cancelled' THEN 1 ELSE 0 END) AS cancelled,
                SUM(CASE WHEN r.status = 'removed' THEN 1 ELSE 0 END) AS removed
            FROM activities a
            LEFT JOIN time_slots ts ON ts.activity_id = a.id
            LEFT JOIN registrations r ON r.slot_id = ts.id
            ${where.sql}
            GROUP BY strftime('%Y-%m', a.activity_date)
            ORDER BY month ASC
        `).all(...where.params);

        if (rows.length === 0 && (!filter.from || !filter.to)) {
            return [];
        }

        const startMonth = filter.from ? filter.from.slice(0, 7) : rows[0].month;
        const endMonth = filter.to ? filter.to.slice(0, 7) : rows[rows.length - 1].month;
        const byMonth = new Map(rows.map((r) => [r.month, r]));

        return buildMonthRange(startMonth, endMonth).map((month) => {
            const row = byMonth.get(month);
            return {
                month,
                registered: Number(row ? row.registered : 0),
                cancelled: Number(row ? row.cancelled : 0),
                removed: Number(row ? row.removed : 0)
            };
        });
    }
}

module.exports = StatsService;
module.exports.round2 = round2;
module.exports.formatPercent = formatPercent;
module.exports.formatCurrency = formatCurrency;
