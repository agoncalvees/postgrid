-- Execute as DBA after authorizing writes and creating the operational schema.
GRANT SELECT (id, name) ON mailserver.virtual_domains TO 'postgrid_writer'@'localhost';
GRANT SELECT (id, domain_id, email, active), INSERT (domain_id, email, password, active), UPDATE (password, active)
  ON mailserver.virtual_users TO 'postgrid_writer'@'localhost';
GRANT SELECT (id, domain_id, source, destination), INSERT (domain_id, source, destination), UPDATE (source, destination), DELETE
  ON mailserver.virtual_aliases TO 'postgrid_writer'@'localhost';
GRANT SELECT (id) ON postgrid_agent.operation_guard TO 'postgrid_writer'@'localhost';
GRANT SELECT (operation, domain_id, domain_name, action, target, status, code, resource_id),
  INSERT (operation, domain_id, domain_name, action, target, status, code, resource_id)
  ON postgrid_agent.operation_receipt TO 'postgrid_writer'@'localhost';
GRANT SELECT (operation, domain_id, domain_name, action, target, status, code, resource_id)
  ON postgrid_agent.operation_receipt TO 'postgrid_reader'@'localhost';
