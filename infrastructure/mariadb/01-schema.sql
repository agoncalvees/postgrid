-- Fictitious reproduction of the legacy schema confirmed during the 30/11/2026
-- on-site review (MariaDB 11.8.6). Postgrid never runs this file in production.
CREATE DATABASE IF NOT EXISTS mailserver CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE mailserver;

CREATE TABLE virtual_domains (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name VARCHAR(255) NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY name (name)
) ENGINE=InnoDB;

CREATE TABLE virtual_users (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  domain_id INT UNSIGNED NOT NULL,
  email VARCHAR(320) NOT NULL,
  password VARCHAR(255) NOT NULL,
  active TINYINT(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (id),
  UNIQUE KEY email (email),
  KEY domain_id (domain_id),
  CONSTRAINT virtual_users_domain FOREIGN KEY (domain_id) REFERENCES virtual_domains (id)
) ENGINE=InnoDB;

CREATE TABLE virtual_aliases (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  domain_id INT UNSIGNED NOT NULL,
  source VARCHAR(320) NOT NULL,
  destination VARCHAR(320) NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY source_destination (source, destination),
  KEY domain_id (domain_id),
  CONSTRAINT virtual_aliases_domain FOREIGN KEY (domain_id) REFERENCES virtual_domains (id)
) ENGINE=InnoDB;
