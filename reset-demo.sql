-- Rota da Fé — reset do ambiente de apresentação.
-- Execute este arquivo no mesmo banco do aplicativo. Pode ser executado novamente.
-- Mantém somente o admin principal: login admin / senha admin@123.

DELETE FROM rescue_events;
DELETE FROM rescue_churches;
DELETE FROM mission_costs;
DELETE FROM rescues;
DELETE FROM access_requests;
DELETE FROM user_churches WHERE user_id <> 'u-adm-1';
DELETE FROM users WHERE id <> 'u-adm-1';
DELETE FROM churches WHERE id <> 'church-default';

UPDATE users
SET username = 'admin',
    name = 'Administrador',
    email = 'admin@rotadafe.org',
    password = 'admin@123',
    role = 'ADMIN',
    team = 'Liderança Pastoral',
    phone = '',
    active = 1
WHERE id = 'u-adm-1';

INSERT OR IGNORE INTO users
  (id, username, name, email, password, role, team, phone, active, created_at)
VALUES
  ('u-adm-1', 'admin', 'Administrador', 'admin@rotadafe.org', 'admin@123',
   'ADMIN', 'Liderança Pastoral', '', 1, datetime('now'));

DELETE FROM user_churches WHERE user_id = 'u-adm-1';
INSERT INTO user_churches (user_id, church_id, created_at)
VALUES ('u-adm-1', 'church-default', datetime('now'));

UPDATE church_settings
SET name = 'Minha Igreja', phone = '', whatsapp = '',
    address = 'Ponto de acolhimento', city = '', updated_at = datetime('now')
WHERE id = 1;

UPDATE churches
SET name = 'Minha Igreja', cep = '', phone = '', whatsapp = '',
    address = 'Ponto de acolhimento', address_number = '',
    address_complement = '', neighborhood = '', city = '', state = '',
    contact_name = '', contact_phone = '', active = 1, updated_at = datetime('now')
WHERE id = 'church-default';
