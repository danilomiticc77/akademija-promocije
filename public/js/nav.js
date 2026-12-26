/**
 * Upravljanje responzivnim bočnim menijem na mobilnim ekranima (<= 768px).
 * Bezbedno odvojeno u eksterni fajl (bez inline <script>).
 */
(function () {
    document.addEventListener('DOMContentLoaded', () => {
        const toggle = document.getElementById('nav-toggle');
        const panel = document.getElementById('sidebar-nav-panel');
        if (!toggle || !panel) return;

        toggle.addEventListener('click', () => {
            const isOpen = panel.classList.toggle('is-open');
            toggle.setAttribute('aria-expanded', String(isOpen));
            toggle.setAttribute('aria-label', isOpen ? 'Zatvori navigacioni meni' : 'Otvori navigacioni meni');
        });
    });
})();
