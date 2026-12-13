const { getDatabase } = require('../db/database');

/**
 * Servis za prikupljanje osnovnih zbirnih podataka za administratorski panel.
 * Svi upiti su parametrizovani / fiksni i vraćaju samo numeričke preglede.
 */
class AdminDashboardService {
    constructor(db = getDatabase()) {
        this.db = db;
    }

    /**
     * Računa pregled stanja sistema iz baze za početnu stranicu admin panela.
     */
    getDashboardStats() {
        const userStats = this.db.prepare(`
            SELECT
                COALESCE(SUM(CASE WHEN role = 'admin' AND status = 'active' THEN 1 ELSE 0 END), 0) AS activeAdmins,
                COALESCE(SUM(CASE WHEN role = 'professor' AND status = 'active' THEN 1 ELSE 0 END), 0) AS activeProfessors,
                COALESCE(SUM(CASE WHEN role = 'student' AND status = 'active' THEN 1 ELSE 0 END), 0) AS activeStudents,
                COALESCE(SUM(CASE WHEN status = 'blocked' THEN 1 ELSE 0 END), 0) AS blockedUsers
            FROM users
        `).get();

        const activityStats = this.db.prepare(`
            SELECT
                COALESCE(SUM(CASE WHEN status = 'planned' THEN 1 ELSE 0 END), 0) AS plannedActivities,
                COALESCE(SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END), 0) AS completedActivities
            FROM activities
        `).get();

        const regStats = this.db.prepare(`
            SELECT
                COUNT(*) AS totalRegistrations,
                COALESCE(SUM(CASE WHEN status = 'registered' THEN 1 ELSE 0 END), 0) AS activeRegistrations
            FROM registrations
        `).get();

        return {
            activeAdmins: userStats.activeAdmins,
            activeProfessors: userStats.activeProfessors,
            activeStudents: userStats.activeStudents,
            blockedUsers: userStats.blockedUsers,
            plannedActivities: activityStats.plannedActivities,
            completedActivities: activityStats.completedActivities,
            totalRegistrations: regStats.totalRegistrations,
            activeRegistrations: regStats.activeRegistrations
        };
    }
}

module.exports = AdminDashboardService;
