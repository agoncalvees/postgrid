-- Execute as DBA after separately creating this localhost-only account.
GRANT SELECT (id, name) ON mailserver.virtual_domains TO 'postgrid_reader'@'localhost';
GRANT SELECT (id, domain_id, email, active) ON mailserver.virtual_users TO 'postgrid_reader'@'localhost';
GRANT SELECT (id, domain_id, source, destination) ON mailserver.virtual_aliases TO 'postgrid_reader'@'localhost';
