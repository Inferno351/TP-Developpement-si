const ModbusRTU = require('modbus-serial');

const SIMULATE = (process.env.MODBUS_SIMULATE || 'true').toLowerCase() === 'true';

async function readVariable(variable) {
  if (SIMULATE) {
    const base = variable.register_address === 0 ? 215 : 420;
    const jitter = Math.floor(Math.random() * 25) - 10;
    const rawValue = Math.max(0, base + jitter);
    const scaledValue = Number((rawValue * Number(variable.scale_factor || 1)).toFixed(4));
    return { value: scaledValue, status: 'OK', errorMessage: null, source: 'simulation' };
  }

  const client = new ModbusRTU();
  try {
    client.setTimeout(2000);
    await client.connectTCP(variable.plc_ip, { port: Number(variable.plc_port || 502) });
    client.setID(Number(variable.unit_id || 1));

    const addr = Number(variable.register_address);
    const res =
      variable.register_type === 'input'
        ? await client.readInputRegisters(addr, 1)
        : await client.readHoldingRegisters(addr, 1);

    const rawValue = res.data[0];
    const scaledValue = Number((rawValue * Number(variable.scale_factor || 1)).toFixed(4));

    return { value: scaledValue, status: 'OK', errorMessage: null, source: 'modbus' };
  } catch (err) {
    return {
      value: 0,
      status: 'ERROR',
      errorMessage: err.message || 'Erreur de lecture Modbus'
    };
  } finally {
    try {
      client.close();
    } catch (_) {}
  }
}

module.exports = { readVariable };
