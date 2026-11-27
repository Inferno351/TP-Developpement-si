const API_BASE = '/api';
let variables = [];
let selectedVariableId = null;
let chart = null;

function initChart() {
  const ctx = document.getElementById('liveChart').getContext('2d');
  chart = new Chart(ctx, {
    type: 'line',
    data: {
      labels: [],
      datasets: [
        {
          label: 'Valeur mesurée',
          data: [],
          borderColor: '#0d6efd',
          backgroundColor: 'rgba(13, 110, 253, 0.12)',
          tension: 0.25,
          fill: true
        }
      ]
    },
    options: {
      animation: false,
      scales: {
        x: { ticks: { maxTicksLimit: 10 } }
      }
    }
  });
}

async function fetchVariables() {
  const res = await fetch(`${API_BASE}/variables`);
  variables = await res.json();
  renderVariablesList();

  if (!selectedVariableId && variables.length > 0) {
    selectVariable(variables[0].id);
  }
}

function renderVariablesList() {
  const container = document.getElementById('variablesList');
  container.innerHTML = '';

  variables.forEach((v) => {
    const item = document.createElement('div');
    item.className = `list-group-item d-flex justify-content-between align-items-center ${
      v.id === selectedVariableId ? 'active' : ''
    }`;
    item.style.cursor = 'pointer';
    item.onclick = () => selectVariable(v.id);

    item.innerHTML = `
      <div>
        <div class="fw-bold">${v.name} <span class="badge ${v.is_active ? 'bg-success' : 'bg-secondary'}">${v.interval_seconds}s</span></div>
        <small>${v.plc_ip}:${v.plc_port} — Reg ${v.register_address} (${v.unit || '-'})</small>
      </div>
      <div class="btn-group btn-group-sm" onclick="event.stopPropagation()">
        <button class="btn btn-outline-warning" onclick="editVariable(${v.id})">Éditer</button>
        <button class="btn btn-outline-danger" onclick="deleteVariable(${v.id})">Suppr</button>
      </div>
    `;
    container.appendChild(item);
  });
}

function selectVariable(id) {
  selectedVariableId = id;
  renderVariablesList();
  refreshMeasurements();
}

async function refreshMeasurements() {
  if (!selectedVariableId) return;
  const v = variables.find((item) => item.id === selectedVariableId);
  if (!v) return;

  const res = await fetch(`${API_BASE}/variables/${selectedVariableId}/measurements?limit=40`);
  const rows = await res.json();

  document.getElementById('chartTitle').textContent = `${v.name} (${v.plc_ip} — Reg ${v.register_address})`;
  chart.data.labels = rows.map((r) => new Date(r.recorded_at).toLocaleTimeString());
  chart.data.datasets[0].label = `${v.name} (${v.unit || ''})`;
  chart.data.datasets[0].data = rows.map((r) => (r.status === 'OK' ? Number(r.value) : null));
  chart.update();

  if (rows.length > 0) {
    const last = rows[rows.length - 1];
    const badge = document.getElementById('latestValueBadge');
    badge.textContent = last.status === 'OK' ? `${last.value} ${v.unit || ''}` : `Erreur: ${last.error_message}`;
    badge.className = `fs-5 fw-bold ${last.status === 'OK' ? 'text-primary' : 'text-danger'}`;
  }
}

window.editVariable = function (id) {
  const v = variables.find((item) => item.id === id);
  if (!v) return;

  document.getElementById('varId').value = v.id;
  document.getElementById('varName').value = v.name;
  document.getElementById('varIp').value = v.plc_ip;
  document.getElementById('varPort').value = v.plc_port;
  document.getElementById('varRegType').value = v.register_type;
  document.getElementById('varUnitId').value = v.unit_id;
  document.getElementById('varRegAddr').value = v.register_address;
  document.getElementById('varScale').value = v.scale_factor;
  document.getElementById('varUnit').value = v.unit || '';
  document.getElementById('varInterval').value = v.interval_seconds;
  document.getElementById('varActive').checked = Boolean(v.is_active);

  document.getElementById('submitBtn').textContent = 'Mettre à jour';
  document.getElementById('cancelEditBtn').classList.remove('d-none');
};

function resetForm() {
  document.getElementById('variableForm').reset();
  document.getElementById('varId').value = '';
  document.getElementById('submitBtn').textContent = 'Enregistrer';
  document.getElementById('cancelEditBtn').classList.add('d-none');
  const result = document.getElementById('connectionResult');
  result.className = 'alert d-none mt-3 mb-0';
  result.textContent = '';
}

window.deleteVariable = async function (id) {
  if (!confirm('Supprimer cette variable et son historique ?')) return;
  await fetch(`${API_BASE}/variables/${id}`, { method: 'DELETE' });
  if (selectedVariableId === id) selectedVariableId = null;
  await fetchVariables();
};

document.getElementById('cancelEditBtn').addEventListener('click', resetForm);

document.getElementById('testConnectionBtn').addEventListener('click', async () => {
  const resultElement = document.getElementById('connectionResult');
  resultElement.className = 'alert alert-info mt-3 mb-0';
  resultElement.textContent = 'Lecture du registre en cours...';

  const payload = {
    plc_ip: document.getElementById('varIp').value.trim(),
    plc_port: Number(document.getElementById('varPort').value),
    unit_id: Number(document.getElementById('varUnitId').value),
    register_type: document.getElementById('varRegType').value,
    register_address: Number(document.getElementById('varRegAddr').value),
    scale_factor: Number(document.getElementById('varScale').value)
  };

  try {
    const response = await fetch(`${API_BASE}/modbus/read`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Échec de la lecture Modbus.');

    const mode = data.source === 'simulation' ? ' (simulation)' : '';
    resultElement.className = 'alert alert-success mt-3 mb-0';
    resultElement.textContent = `Lecture réussie${mode} : ${data.value} ${document.getElementById('varUnit').value.trim()}`;
  } catch (err) {
    resultElement.className = 'alert alert-danger mt-3 mb-0';
    resultElement.textContent = `Échec de la lecture : ${err.message}`;
  }
});

document.getElementById('variableForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const id = document.getElementById('varId').value;
  const payload = {
    name: document.getElementById('varName').value.trim(),
    plc_ip: document.getElementById('varIp').value.trim(),
    plc_port: Number(document.getElementById('varPort').value),
    unit_id: Number(document.getElementById('varUnitId').value),
    register_type: document.getElementById('varRegType').value,
    register_address: Number(document.getElementById('varRegAddr').value),
    scale_factor: Number(document.getElementById('varScale').value),
    unit: document.getElementById('varUnit').value.trim(),
    interval_seconds: Number(document.getElementById('varInterval').value),
    is_active: document.getElementById('varActive').checked ? 1 : 0
  };

  if (id) {
    await fetch(`${API_BASE}/variables/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
  } else {
    await fetch(`${API_BASE}/variables`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
  }

  resetForm();
  await fetchVariables();
});

document.getElementById('exportForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const params = new URLSearchParams();
  if (selectedVariableId) params.set('variableId', selectedVariableId);
  const start = document.getElementById('exportStart').value;
  const end = document.getElementById('exportEnd').value;
  if (start) params.set('start', start.replace('T', ' ') + ':00');
  if (end) params.set('end', end.replace('T', ' ') + ':59');

  window.location.href = `${API_BASE}/measurements/export.csv?${params.toString()}`;
});

initChart();
fetchVariables();
setInterval(refreshMeasurements, 2000);
