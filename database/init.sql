CREATE DATABASE IF NOT EXISTS process_monitor
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE process_monitor;

CREATE TABLE IF NOT EXISTS variables (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  plc_ip VARCHAR(45) NOT NULL,
  plc_port INT NOT NULL DEFAULT 502,
  unit_id TINYINT UNSIGNED NOT NULL DEFAULT 1,
  register_type ENUM('holding', 'input') NOT NULL DEFAULT 'holding',
  register_address INT UNSIGNED NOT NULL,
  scale_factor DECIMAL(10, 4) NOT NULL DEFAULT 1.0000,
  unit VARCHAR(20) NOT NULL DEFAULT '',
  interval_seconds INT UNSIGNED NOT NULL DEFAULT 5,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS measurements (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  variable_id INT NOT NULL,
  value DECIMAL(12, 4) NOT NULL,
  status ENUM('OK', 'ERROR') NOT NULL DEFAULT 'OK',
  error_message VARCHAR(255) NULL,
  recorded_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX idx_var_time (variable_id, recorded_at),
  CONSTRAINT fk_measurements_variable
    FOREIGN KEY (variable_id) REFERENCES variables(id)
    ON DELETE CASCADE
);

INSERT INTO variables (name, plc_ip, plc_port, unit_id, register_type, register_address, scale_factor, unit, interval_seconds)
VALUES
  ('Température Four 1', '192.168.1.50', 502, 1, 'holding', 0, 0.1, '°C', 3),
  ('Pression Ligne A', '192.168.1.50', 502, 1, 'holding', 1, 0.01, 'bar', 5);
