const cron = require('node-cron');
const pool = require('../config/db');
const { readVariable } = require('./modbusService');

const activeJobs = new Map();

async function executePoll(variable) {
  const jobState = activeJobs.get(variable.id);
  if (!jobState || jobState.running) return;
  jobState.running = true;

  try {
    const result = await readVariable(variable);
    await pool.query(
      `INSERT INTO measurements (variable_id, value, status, error_message, recorded_at)
       VALUES (?, ?, ?, ?, NOW(3))`,
      [variable.id, result.value, result.status, result.errorMessage]
    );
  } catch (err) {
    console.error(`[Scheduler] Erreur enregistrement variable #${variable.id}:`, err.message);
  } finally {
    if (jobState) jobState.running = false;
  }
}

function buildCronExpression(intervalSeconds) {
  const sec = Math.max(1, Math.min(59, Number(intervalSeconds) || 5));
  return `*/${sec} * * * * *`;
}

function stopJob(variableId) {
  const existing = activeJobs.get(variableId);
  if (existing && existing.task) {
    existing.task.stop();
  }
  activeJobs.delete(variableId);
}

async function syncSchedules() {
  try {
    const [rows] = await pool.query('SELECT * FROM variables WHERE is_active = 1');
    const activeIds = new Set(rows.map((r) => r.id));

    for (const id of Array.from(activeJobs.keys())) {
      if (!activeIds.has(id)) {
        stopJob(id);
      }
    }

    for (const variable of rows) {
      const current = activeJobs.get(variable.id);
      const desiredInterval = Number(variable.interval_seconds) || 5;

      const needsRecreation =
        !current ||
        current.intervalSeconds !== desiredInterval ||
        JSON.stringify(current.snapshot) !== JSON.stringify(variable);

      if (needsRecreation) {
        stopJob(variable.id);
        const expr = buildCronExpression(desiredInterval);
        const task = cron.schedule(expr, () => executePoll(variable));
        activeJobs.set(variable.id, {
          intervalSeconds: desiredInterval,
          snapshot: variable,
          task,
          running: false
        });
      }
    }
  } catch (err) {
    console.error('[Scheduler] Erreur synchronisation:', err.message);
  }
}

function startScheduler() {
  syncSchedules();
  cron.schedule('*/3 * * * * *', syncSchedules);
}

module.exports = { startScheduler, syncSchedules };
