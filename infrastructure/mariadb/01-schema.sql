CREATE DATABASE IF NOT EXISTS mailserver CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE mailserver;

CREATE TABLE virtual_domains (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(253) NOT NULL UNIQUE
);

CREATE TABLE virtual_users (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  domain_id INT NOT NULL,
  email VARCHAR(254) NOT NULL UNIQUE,
  password VARCHAR(255) NOT NULL,
  active TINYINT(1) NOT NULL DEFAULT 1,
  CONSTRAINT user_domain FOREIGN KEY (domain_id) REFERENCES virtual_domains(id)
);

CREATE TABLE virtual_aliases (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  domain_id INT NOT NULL,
  source VARCHAR(254) NOT NULL,
  destination VARCHAR(254) NOT NULL,
  CONSTRAINT alias_domain FOREIGN KEY (domain_id) REFERENCES virtual_domains(id),
  INDEX alias_source (source)
);
