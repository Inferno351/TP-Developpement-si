const express = require('express');
const pool = require('../config/db');
const { syncSchedules } = require('../services/schedulerService');
const { readVariable } = require('../services/modbusService');

const router = express.Router();

router.post('/modbus/read', async (req, res) => {
  const {
    plc_ip,
    plc_port = 502,
    unit_id = 1,
    register_type = 'holding',
    register_address,
    scale_factor = 1
  } = req.body || {};

  const port = Number(plc_port);
  const unitId = Number(unit_id);
  const address = Number(register_address);
  const scale = Number(scale_factor);

  if (
    typeof plc_ip !== 'string' ||
    !plc_ip.trim() ||
    !Number.isInteger(port) ||
    port < 1 ||
    port > 65535 ||
    !Number.isInteger(unitId) ||
    unitId < 1 ||
    unitId > 247 ||
    !['holding', 'input'].includes(register_type) ||
    !Number.isInteger(address) ||
    address < 0 ||
    address > 65535 ||
    !Number.isFinite(scale)
  ) {
    return res.status(400).json({ error: 'Configuration Modbus invalide.' });
  }

  try {
    const result = await readVariable({
      plc_ip: plc_ip.trim(),
      plc_port: port,
      unit_id: unitId,
      register_type,
      register_address: address,
      scale_factor: scale
    });

    if (result.status === 'ERROR') {
      return res.status(502).json({ error: result.errorMessage });
    }

    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/variables', async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM variables ORDER BY id ASC');
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/variables', async (req, res) => {
  try {
    const {
      name,
      plc_ip,
      plc_port = 502,
      unit_id = 1,
      register_type = 'holding',
      register_address,
      scale_factor = 1,
      unit = '',
      interval_seconds = 5,
      is_active = 1
    } = req.body;

    if (!name || !plc_ip || register_address === undefined) {
      return res.status(400).json({ error: 'name, plc_ip et register_address sont requis.' });
    }

    const [result] = await pool.query(
      `INSERT INTO variables
        (name, plc_ip, plc_port, unit_id, register_type, register_address, scale_factor, unit, interval_seconds, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        name,
        plc_ip,
        Number(plc_port),
        Number(unit_id),
        register_type,
        Number(register_address),
        Number(scale_factor),
        unit,
        Number(interval_seconds),
        is_active ? 1 : 0
      ]
    );

    await syncSchedules();
    const [created] = await pool.query('SELECT * FROM variables WHERE id = ?', [result.insertId]);
    res.status(201).json(created[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/variables/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    const {
      name,
      plc_ip,
      plc_port = 502,
      unit_id = 1,
      register_type = 'holding',
      register_address,
      scale_factor = 1,
      unit = '',
      interval_seconds = 5,
      is_active = 1
    } = req.body;

    const [result] = await pool.query(
      `UPDATE variables
       SET name = ?, plc_ip = ?, plc_port = ?, unit_id = ?, register_type = ?,
           register_address = ?, scale_factor = ?, unit = ?, interval_seconds = ?, is_active = ?
       WHERE id = ?`,
      [
        name,
        plc_ip,
        Number(plc_port),
        Number(unit_id),
        register_type,
        Number(register_address),
        Number(scale_factor),
        unit,
        Number(interval_seconds),
        is_active ? 1 : 0,
        id
      ]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Variable introuvable.' });
    }

    await syncSchedules();
    const [updated] = await pool.query('SELECT * FROM variables WHERE id = ?', [id]);
    res.json(updated[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/variables/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    const [result] = await pool.query('DELETE FROM variables WHERE id = ?', [id]);
    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Variable introuvable.' });
    }
    await syncSchedules();
    res.json({ deleted: true, id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/variables/:id/measurements', async (req, res) => {
  try {
    const id = Number(req.params.id);
    const limit = Math.min(500, Math.max(1, Number(req.query.limit || 50)));

    const [rows] = await pool.query(
      `SELECT id, variable_id, value, status, error_message, recorded_at
       FROM measurements
       WHERE variable_id = ?
       ORDER BY recorded_at DESC
       LIMIT ?`,
      [id, limit]
    );

    res.json(rows.reverse());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/measurements/export.csv', async (req, res) => {
  try {
    const { variableId, start, end } = req.query;
    const conditions = [];
    const params = [];

    if (variableId) {
      conditions.push('m.variable_id = ?');
      params.push(Number(variableId));
    }
    if (start) {
      conditions.push('m.recorded_at >= ?');
      params.push(start);
    }
    if (end) {
      conditions.push('m.recorded_at <= ?');
      params.push(end);
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const [rows] = await pool.query(
      `SELECT m.recorded_at, v.name AS variable_name, v.plc_ip, v.register_address,
              m.value, v.unit, m.status, COALESCE(m.error_message, '') AS error_message
       FROM measurements m
       JOIN variables v ON v.id = m.variable_id
       ${whereClause}
       ORDER BY m.recorded_at ASC`,
      params
    );

    const header = 'timestamp;variable;plc_ip;register;value;unit;status;error';
    const lines = rows.map((r) =>
      [
        new Date(r.recorded_at).toISOString(),
        `"${String(r.variable_name).replace(/"/g, '""')}"`,
        r.plc_ip,
        r.register_address,
        r.value,
        r.unit,
        r.status,
        `"${String(r.error_message).replace(/"/g, '""')}"`
      ].join(';')
    );

    const csvContent = [header, ...lines].join('\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="historique_process.csv"');
    res.status(200).send('﻿' + csvContent);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
