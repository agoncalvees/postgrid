-- Run deliberately on the mail server before enabling Postgrid writes.
-- Keep both schemas on the same MariaDB instance. The legacy schema is untouched.
CREATE DATABASE IF NOT EXISTS postgrid_agent CHARACTER SET utf8mb4 COLLATE utf8mb4_bin;

CREATE TABLE IF NOT EXISTS postgrid_agent.operation_guard (
  id TINYINT UNSIGNED PRIMARY KEY
) ENGINE=InnoDB;
INSERT IGNORE INTO postgrid_agent.operation_guard (id) VALUES (1);

CREATE TABLE IF NOT EXISTS postgrid_agent.operation_receipt (
  operation CHAR(36) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
  domain_id INT NOT NULL,
  domain_name VARCHAR(253) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  action VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  target VARCHAR(520) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  status ENUM('applied', 'rejected') NOT NULL,
  code VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NULL,
  resource_id INT NULL,
  created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6)
) ENGINE=InnoDB;
