-- Rollback: removes only the Postgrid read-only credential. The legacy schema
-- and its data are untouched.
DROP USER IF EXISTS 'postgrid_reader'@'localhost';
