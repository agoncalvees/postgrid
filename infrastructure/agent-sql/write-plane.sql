-- Run deliberately on the mail server before enabling Postgrid writes.
-- Keep both schemas on the same MariaDB instance. The legacy schema is untouched.
-- Identifier widths follow the legacy schema: virtual_domains.id is INT UNSIGNED
-- and mailbox and alias identifiers are BIGINT UNSIGNED.
CREATE DATABASE IF NOT EXISTS postgrid_agent CHARACTER SET utf8mb4 COLLATE utf8mb4_bin;

CREATE TABLE IF NOT EXISTS postgrid_agent.operation_guard (
  id TINYINT UNSIGNED PRIMARY KEY
) ENGINE=InnoDB;
INSERT IGNORE INTO postgrid_agent.operation_guard (id) VALUES (1);

CREATE TABLE IF NOT EXISTS postgrid_agent.operation_receipt (
  operation CHAR(36) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
  domain_id INT UNSIGNED NOT NULL,
  domain_name VARCHAR(253) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  action VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  target VARCHAR(600) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  status ENUM('applied', 'rejected') NOT NULL,
  code VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NULL,
  resource_id BIGINT UNSIGNED NULL,
  created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6)
) ENGINE=InnoDB;

-- Widen receipts created by earlier releases. Existing values are preserved.
ALTER TABLE postgrid_agent.operation_receipt
  MODIFY domain_id INT UNSIGNED NOT NULL,
  MODIFY target VARCHAR(600) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  MODIFY resource_id BIGINT UNSIGNED NULL;
