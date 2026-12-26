/**
 * Klijentska skripta za stranicu Statistika (/admin/statistics).
 * Podatke učitava bezbedno preko JSON rute (/admin/statistics/data),
 * bez ugrađivanja podataka u inline <script> (zaštita od XSS).
 */
(function () {
    function getCssVar(name, fallback) {
        const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
        return value || fallback;
    }

    function showStatus(message, isError) {
        const box = document.getElementById('charts-status');
        if (!box) return;
        box.textContent = message;
        box.className = isError ? 'alert alert-error' : 'alert alert-info';
        box.hidden = false;
    }

    function hideChartsGrid() {
        const grid = document.getElementById('charts-grid');
        if (grid) {
            grid.hidden = true;
        }
    }

    function round2(val) {
        return Math.round((Number(val || 0) + Number.EPSILON) * 100) / 100;
    }

    function shortLabel(text, maxLen = 24) {
        const str = String(text || '');
        return str.length > maxLen ? `${str.slice(0, maxLen - 1)}…` : str;
    }

    async function loadStatistics() {
        if (typeof window.Chart !== 'function') {
            showStatus('Biblioteka za grafikone nije dostupna.', true);
            hideChartsGrid();
            return;
        }

        const params = new URLSearchParams(window.location.search);
        const query = new URLSearchParams();
        if (params.get('from')) query.set('from', params.get('from'));
        if (params.get('to')) query.set('to', params.get('to'));

        const url = `/admin/statistics/data${query.toString() ? `?${query.toString()}` : ''}`;

        let data;
        try {
            const response = await fetch(url, {
                headers: { Accept: 'application/json' },
                credentials: 'same-origin'
            });
            if (!response.ok) {
                if (response.status === 400) {
                    showStatus('Filter perioda nije ispravan. Ispravite datume i pokušajte ponovo.', true);
                } else {
                    showStatus('Učitavanje podataka za grafikone trenutno nije uspelo.', true);
                }
                hideChartsGrid();
                return;
            }
            data = await response.json();
        } catch (err) {
            showStatus('Učitavanje podataka za grafikone trenutno nije uspelo.', true);
            hideChartsGrid();
            return;
        }

        if (!data || !data.ok || !Array.isArray(data.perActivity) || data.perActivity.length === 0) {
            showStatus('Nema aktivnosti za izabrani period, pa grafikoni nisu prikazani.', false);
            hideChartsGrid();
            return;
        }

        const colors = {
            primary: getCssVar('--primary', '#5b50d6'),
            primaryDark: getCssVar('--primary-dark', '#453ab8'),
            success: getCssVar('--success', '#21996c'),
            danger: getCssVar('--danger', '#e5665c'),
            muted: getCssVar('--muted', '#727a91'),
            ink: getCssVar('--ink', '#17203a'),
            line: getCssVar('--line', '#e8eaf1')
        };

        const baseOptions = {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    position: 'bottom',
                    labels: { color: colors.ink }
                }
            }
        };

        // 1. Aktivnosti po mesecu i statusu (složeni stubići)
        const actMonths = data.activitiesByMonth.map((m) => m.month);
        new Chart(document.getElementById('chart-activities-month'), {
            type: 'bar',
            data: {
                labels: actMonths,
                datasets: [
                    { label: 'Planirane', data: data.activitiesByMonth.map((m) => m.planned), backgroundColor: colors.primary },
                    { label: 'Realizovane', data: data.activitiesByMonth.map((m) => m.completed), backgroundColor: colors.success },
                    { label: 'Otkazane', data: data.activitiesByMonth.map((m) => m.cancelled), backgroundColor: colors.danger }
                ]
            },
            options: {
                ...baseOptions,
                scales: {
                    x: { stacked: true, title: { display: true, text: 'Mesec', color: colors.muted } },
                    y: {
                        stacked: true,
                        beginAtZero: true,
                        ticks: { precision: 0 },
                        title: { display: true, text: 'Broj aktivnosti', color: colors.muted }
                    }
                }
            }
        });

        // 2. Prijave po mesecu: aktivne, otkazane, uklonjene (grupisani stubići)
        const regMonths = data.registrationsByMonth.map((m) => m.month);
        new Chart(document.getElementById('chart-registrations-month'), {
            type: 'bar',
            data: {
                labels: regMonths,
                datasets: [
                    { label: 'Aktivne', data: data.registrationsByMonth.map((m) => m.registered), backgroundColor: colors.success },
                    { label: 'Otkazane', data: data.registrationsByMonth.map((m) => m.cancelled), backgroundColor: colors.primary },
                    { label: 'Uklonjene', data: data.registrationsByMonth.map((m) => m.removed), backgroundColor: colors.danger }
                ]
            },
            options: {
                ...baseOptions,
                scales: {
                    x: { title: { display: true, text: 'Mesec aktivnosti', color: colors.muted } },
                    y: {
                        beginAtZero: true,
                        ticks: { precision: 0 },
                        title: { display: true, text: 'Broj prijava', color: colors.muted }
                    }
                }
            }
        });

        // 3. Popunjenost po aktivnosti u % (horizontalni stubići)
        const activityLabels = data.perActivity.map((a) => shortLabel(a.title));
        new Chart(document.getElementById('chart-occupancy'), {
            type: 'bar',
            data: {
                labels: activityLabels,
                datasets: [
                    {
                        label: 'Popunjenost (%)',
                        data: data.perActivity.map((a) => (a.occupancyPercent === null ? 0 : round2(a.occupancyPercent))),
                        backgroundColor: colors.primary
                    }
                ]
            },
            options: {
                ...baseOptions,
                indexAxis: 'y',
                scales: {
                    x: {
                        beginAtZero: true,
                        suggestedMax: 100,
                        title: { display: true, text: 'Popunjenost (%)', color: colors.muted }
                    },
                    y: { title: { display: false } }
                },
                plugins: {
                    ...baseOptions.plugins,
                    tooltip: {
                        callbacks: {
                            label(ctx) {
                                const act = data.perActivity[ctx.dataIndex];
                                if (!act || act.occupancyPercent === null) {
                                    return 'Popunjenost: n/a (nema termina)';
                                }
                                return `Popunjenost: ${round2(act.occupancyPercent)}%`;
                            }
                        }
                    }
                }
            }
        });

        // 4. Predviđeni naspram stvarnog troška po aktivnosti (grupisani stubići)
        new Chart(document.getElementById('chart-costs'), {
            type: 'bar',
            data: {
                labels: activityLabels,
                datasets: [
                    { label: 'Predviđeni trošak (RSD)', data: data.perActivity.map((a) => round2(a.plannedCost)), backgroundColor: colors.primary },
                    { label: 'Stvarni trošak (RSD)', data: data.perActivity.map((a) => round2(a.actualCost)), backgroundColor: colors.success }
                ]
            },
            options: {
                ...baseOptions,
                scales: {
                    x: { title: { display: true, text: 'Aktivnost', color: colors.muted } },
                    y: {
                        beginAtZero: true,
                        title: { display: true, text: 'Iznos (RSD)', color: colors.muted }
                    }
                }
            }
        });
    }

    document.addEventListener('DOMContentLoaded', loadStatistics);
})();
