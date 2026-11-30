-- Postgrid agent read-only credential for Papa1 (MariaDB 11.8.6).
-- Applied by mariadb/provisionar-leitor.sh through the local administrative socket.
-- The password placeholder is replaced in memory by a random 48-character hexadecimal value;
-- this file never contains a credential. The legacy schema is not modified.
--
-- Least privilege by column:
--   virtual_domains: id, name
--   virtual_users:   id, domain_id, email, active   (never password)
--   virtual_aliases: id, domain_id, source, destination
-- No INSERT, UPDATE, DELETE, no postgrid_agent schema, no global privileges.
CREATE USER 'postgrid_reader'@'localhost' IDENTIFIED BY '__SENHA__'
  WITH MAX_USER_CONNECTIONS 8;
GRANT SELECT (id, name) ON mailserver.virtual_domains TO 'postgrid_reader'@'localhost';
GRANT SELECT (id, domain_id, email, active) ON mailserver.virtual_users TO 'postgrid_reader'@'localhost';
GRANT SELECT (id, domain_id, source, destination) ON mailserver.virtual_aliases TO 'postgrid_reader'@'localhost';
