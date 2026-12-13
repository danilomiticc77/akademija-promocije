require('dotenv').config();

const { createApp } = require('./app');

const PORT = Number(process.env.PORT) || 3000;
const app = createApp();

// Pokreće HTTP server na zadatom portu
app.listen(PORT, () => {
    console.log(`Server je pokrenut na http://localhost:${PORT}`);
});
