-- Read-only check of the credential's privileges (run as DBA over the socket).
-- Expected: the ten column grants of provisionar-leitor.sql, no other privilege
-- and a limit of 8 connections. SHOW GRANTS is deliberately not used: it prints
-- the password hash, which must not reach session records.
SELECT User, Host, max_user_connections
FROM mysql.user WHERE User = 'postgrid_reader' AND Host = 'localhost';
SELECT TABLE_NAME, COLUMN_NAME, PRIVILEGE_TYPE
FROM information_schema.COLUMN_PRIVILEGES
WHERE GRANTEE = '''postgrid_reader''@''localhost'''
ORDER BY TABLE_NAME, COLUMN_NAME;
SELECT COUNT(*) AS privilegios_de_tabela_ou_globais
FROM (
  SELECT GRANTEE FROM information_schema.TABLE_PRIVILEGES WHERE GRANTEE = '''postgrid_reader''@''localhost'''
  UNION ALL
  SELECT GRANTEE FROM information_schema.SCHEMA_PRIVILEGES WHERE GRANTEE = '''postgrid_reader''@''localhost'''
  UNION ALL
  SELECT GRANTEE FROM information_schema.USER_PRIVILEGES
  WHERE GRANTEE = '''postgrid_reader''@''localhost''' AND PRIVILEGE_TYPE <> 'USAGE'
) AS extra;
