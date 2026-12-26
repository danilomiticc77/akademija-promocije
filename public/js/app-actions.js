/**
 * Zajedničke klijentske akcije bez inline event handlera (usklađeno sa Helmet CSP):
 * - forme sa data-confirm atributom traže potvrdu pre slanja,
 * - izbor termina (#inviteSlot) ažurira action URL forme (#inviteForm) kod profesora.
 */
(function () {
    document.addEventListener('DOMContentLoaded', () => {
        document.querySelectorAll('form[data-confirm]').forEach((form) => {
            form.addEventListener('submit', (event) => {
                const msg = form.getAttribute('data-confirm') || 'Da li ste sigurni?';
                if (!window.confirm(msg)) {
                    event.preventDefault();
                }
            });
        });

        const inviteSlot = document.getElementById('inviteSlot');
        const inviteForm = document.getElementById('inviteForm');
        if (inviteSlot && inviteForm) {
            inviteSlot.addEventListener('change', () => {
                inviteForm.action = `/professor/slots/${encodeURIComponent(inviteSlot.value)}/register`;
            });
        }
    });
})();
