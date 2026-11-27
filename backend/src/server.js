const express = require('express');
const cors = require('cors');
require('dotenv').config();

const pool = require('./config/db');
const apiRoutes = require('./routes/api');
const { startScheduler } = require('./services/schedulerService');

const app = express();
const PORT = Number(process.env.PORT || 3000);

app.use(cors());
app.use(express.json());

app.get('/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'OK', database: 'connected' });
  } catch (err) {
    res.status(500).json({ status: 'ERROR', error: err.message });
  }
});

app.use('/api', apiRoutes);

async function bootstrap() {
  let connected = false;
  for (let i = 0; i < 15; i++) {
    try {
      await pool.query('SELECT 1');
      connected = true;
      break;
    } catch (_) {
      console.log('Attente de MariaDB...');
      await new Promise((r) => setTimeout(r, 2000));
    }
  }

  if (!connected) {
    console.error('Impossible de se connecter à MariaDB.');
    process.exit(1);
  }

  startScheduler();
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Backend démarré sur le port ${PORT}`);
  });
}

bootstrap();
