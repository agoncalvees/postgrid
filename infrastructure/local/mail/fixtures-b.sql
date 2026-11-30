USE mailserver;

-- Server B exercises the full width of the legacy identifiers:
-- domain 1 repeats the ID used on server A, domain 4000000002 exceeds INT,
-- mailbox IDs exceed 2^53 and alias IDs approach the BIGINT UNSIGNED limit.
INSERT INTO virtual_domains (id, name) VALUES
  (1, 'oficinas.aroeira.test'), (4000000002, 'operacao.jatoba.test');

INSERT INTO virtual_users (id, domain_id, email, password, active) VALUES
  (9007199254740993, 1, 'contato@oficinas.aroeira.test', '!', 1),
  (9007199254740995, 1, 'agenda@oficinas.aroeira.test', '!', 1),
  (9007199254740997, 4000000002, 'suporte@operacao.jatoba.test', '!', 1);

INSERT INTO virtual_aliases (id, domain_id, source, destination) VALUES
  (18446744073709550001, 1, 'oi@oficinas.aroeira.test', 'contato@oficinas.aroeira.test'),
  (18446744073709550003, 1, 'equipe@oficinas.aroeira.test', 'contato@oficinas.aroeira.test'),
  (18446744073709550005, 1, 'equipe@oficinas.aroeira.test', 'agenda@oficinas.aroeira.test');
