/**
 * Zajedničke pomoćne funkcije za validaciju unosa na serveru.
 * Koriste se kroz servise i rute da pravila provere budu na jednom mestu.
 */

function cleanText(value) {
    return String(value === undefined || value === null ? '' : value).trim();
}

function isNonEmpty(value) {
    return cleanText(value).length > 0;
}

function isValidEmail(email) {
    const value = cleanText(email);
    if (!value || value.length > 254) {
        return false;
    }
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

/**
 * Proverava format telefona (opciono polje: ako je uneto, mora imati 6-15 cifara).
 */
function isValidPhone(phone) {
    const value = cleanText(phone);
    if (!value) {
        return true;
    }
    if (!/^[0-9+\-\s/()]{6,25}$/.test(value)) {
        return false;
    }
    const digitsOnly = value.replace(/\D/g, '');
    return digitsOnly.length >= 6 && digitsOnly.length <= 15;
}

function isPositiveInt(value) {
    const num = Number(value);
    return Number.isInteger(num) && num > 0;
}

function isNonNegativeNumber(value) {
    if (value === '' || value === null || value === undefined) {
        return false;
    }
    const num = Number(value);
    return Number.isFinite(num) && num >= 0;
}

/**
 * Proverava da li je datum u formatu YYYY-MM-DD i da li je validan kalendarski datum.
 */
function isValidDateString(dateStr) {
    const value = cleanText(dateStr);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        return false;
    }
    const [year, month, day] = value.split('-').map(Number);
    const parsed = new Date(Date.UTC(year, month - 1, day));
    return (
        parsed.getUTCFullYear() === year &&
        parsed.getUTCMonth() === month - 1 &&
        parsed.getUTCDate() === day
    );
}

/**
 * Vraća današnji datum u formatu YYYY-MM-DD (lokalno vreme).
 */
function getTodayDateString() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

/**
 * Proverava da li je datum danas ili u budućnosti.
 */
function isDateNotInPast(dateStr) {
    if (!isValidDateString(dateStr)) {
        return false;
    }
    return cleanText(dateStr) >= getTodayDateString();
}

/**
 * Proverava vreme u 24-časovnom formatu HH:MM.
 */
function isValidTimeString(timeStr) {
    const value = cleanText(timeStr);
    return /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

module.exports = {
    cleanText,
    isNonEmpty,
    isValidEmail,
    isValidPhone,
    isPositiveInt,
    isNonNegativeNumber,
    isValidDateString,
    getTodayDateString,
    isDateNotInPast,
    isValidTimeString
};
