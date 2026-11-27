USE mailserver;

INSERT INTO virtual_domains (id, name) VALUES
  (1, 'oficinas.aroeira.test'), (2, 'operacao.jatoba.test');

INSERT INTO virtual_users (id, domain_id, email, password, active) VALUES
  (1, 1, 'contato@oficinas.aroeira.test', '!', 1),
  (2, 1, 'agenda@oficinas.aroeira.test', '!', 1),
  (3, 2, 'suporte@operacao.jatoba.test', '!', 1);

INSERT INTO virtual_aliases (id, domain_id, source, destination) VALUES
  (1, 1, 'oi@oficinas.aroeira.test', 'contato@oficinas.aroeira.test');
