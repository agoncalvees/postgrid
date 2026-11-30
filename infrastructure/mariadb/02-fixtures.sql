USE mailserver;

INSERT INTO virtual_domains (id, name) VALUES
  (1, 'aroeira.test'), (2, 'contas.aroeira.test'), (3, 'jatoba.test');

-- The fixtures cannot authenticate. No password hashes are needed for inventory.
INSERT INTO virtual_users (domain_id, email, password, active) VALUES
  (1, 'contato@aroeira.test', '!', 1),
  (1, 'financeiro@aroeira.test', '!', 1),
  (1, 'arquivo@aroeira.test', '!', 0),
  (2, 'cobranca@contas.aroeira.test', '!', 1),
  (3, 'suporte@jatoba.test', '!', 1),
  (3, 'reservas@jatoba.test', '!', 0);

INSERT INTO virtual_users (domain_id, email, password, active)
SELECT 1, CONCAT('equipe', LPAD(seq, 2, '0'), '@aroeira.test'), '!', 1 FROM seq_1_to_26;

INSERT INTO virtual_aliases (domain_id, source, destination) VALUES
  (1, 'oi@aroeira.test', 'contato@aroeira.test');

-- One source with several destinations, as allowed by UNIQUE(source, destination).
-- Postfix expands every row; Postgrid lists them and refuses to edit one row.
INSERT INTO virtual_aliases (domain_id, source, destination) VALUES
  (1, 'equipe@aroeira.test', 'contato@aroeira.test'),
  (1, 'equipe@aroeira.test', 'financeiro@aroeira.test');
