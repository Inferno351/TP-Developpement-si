const mysql = require('mysql2/promise');
require('dotenv').config();

const pool = mysql.createPool({
  host: process.env.DB_HOST || 'mariadb',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'monitor_user',
  password: process.env.DB_PASSWORD || 'monitor_password',
  database: process.env.DB_NAME || 'process_monitor',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0
});

module.exports = pool;
