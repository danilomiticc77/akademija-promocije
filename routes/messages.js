const express = require('express');
const { noCache, requireLogin } = require('../middleware/auth');
const { cleanText, isPositiveInt } = require('../utils/validation');

/**
 * Zajednički ruter za poruke (/messages) za sve prijavljene uloge.
 * Student može da piše samo administratoru ili profesoru; svako vidi samo svoje poruke.
 */
function createMessagesRouter({ messageService }) {
    const router = express.Router();

    router.use(noCache, requireLogin);

    router.get('/', (req, res) => {
        const inbox = messageService.listInbox(req.currentUser.id);
        const sent = messageService.listSent(req.currentUser.id);
        const recipients = messageService.listAllowedRecipients(req.currentUser);

        return res.render('messages/index', {
            title: 'Poruke',
            activePage: 'messages',
            inbox,
            sent,
            recipients,
            error: null,
            formData: {
                recipientId: '',
                subject: '',
                body: ''
            }
        });
    });

    router.post('/', (req, res) => {
        const body = req.body || {};
        const formData = {
            recipientId: cleanText(body.recipientId),
            subject: cleanText(body.subject),
            body: cleanText(body.body)
        };

        try {
            messageService.sendMessage(req.currentUser, formData);
            req.setFlash('success', 'Poruka je uspešno poslata.');
            return res.redirect('/messages');
        } catch (err) {
            if (err.statusCode === 403) {
                return res.status(403).render('errors/403', {
                    title: '403 — Nemate pristup',
                    message: err.message
                });
            }

            const inbox = messageService.listInbox(req.currentUser.id);
            const sent = messageService.listSent(req.currentUser.id);
            const recipients = messageService.listAllowedRecipients(req.currentUser);

            return res.status(err.statusCode || 400).render('messages/index', {
                title: 'Poruke',
                activePage: 'messages',
                inbox,
                sent,
                recipients,
                error: err.message,
                formData
            });
        }
    });

    router.get('/:id', (req, res) => {
        if (!isPositiveInt(req.params.id)) {
            return res.status(404).render('errors/404', { title: '404 — Poruka nije pronađena' });
        }

        try {
            const message = messageService.getMessageByIdForUser(req.params.id, req.currentUser.id);
            if (!message) {
                return res.status(404).render('errors/404', { title: '404 — Poruka nije pronađena' });
            }

            const isRecipient = Number(message.recipient_id) === Number(req.currentUser.id);
            const replyTargetId = isRecipient ? message.sender_id : message.recipient_id;
            const replySubject = message.subject.startsWith('Re: ') ? message.subject : `Re: ${message.subject}`;

            return res.render('messages/show', {
                title: message.subject,
                activePage: 'messages',
                message,
                replyTargetId,
                replySubject
            });
        } catch (err) {
            if (err.statusCode === 403) {
                return res.status(403).render('errors/403', {
                    title: '403 — Nemate pristup',
                    message: err.message
                });
            }
            return res.status(500).render('errors/500', { title: '500 — Greška na serveru' });
        }
    });

    return router;
}

module.exports = createMessagesRouter;
