CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('MISSIONARIO','ACOLHEDOR','ADMIN')),
  team TEXT DEFAULT 'Equipe Centro',
  phone TEXT,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS rescues (
  id TEXT PRIMARY KEY,
  person_name TEXT NOT NULL,
  nickname TEXT,
  person_phone TEXT,
  mood TEXT,
  photo_base64 TEXT,
  approach_location TEXT NOT NULL,
  tags TEXT NOT NULL DEFAULT '[]',
  notes TEXT,
  bus_line TEXT,
  bus_plate TEXT,
  drop_point TEXT,
  eta_at TEXT,
  status TEXT NOT NULL DEFAULT 'ABORDAGEM',
  missionary_id TEXT REFERENCES users(id),
  welcomer_id TEXT REFERENCES users(id),
  reunion_of_id TEXT REFERENCES rescues(id),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS rescue_events (
  id TEXT PRIMARY KEY,
  rescue_id TEXT NOT NULL REFERENCES rescues(id) ON DELETE CASCADE,
  from_status TEXT,
  to_status TEXT NOT NULL,
  note TEXT,
  actor_id TEXT REFERENCES users(id),
  actor_name TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS mission_costs (
  id TEXT PRIMARY KEY,
  rescue_id TEXT REFERENCES rescues(id) ON DELETE SET NULL,
  category TEXT NOT NULL,
  amount_cents INTEGER NOT NULL CHECK (amount_cents >= 0),
  description TEXT NOT NULL,
  missionary_id TEXT REFERENCES users(id),
  incurred_on TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_rescues_status ON rescues(status);
CREATE INDEX IF NOT EXISTS idx_rescues_updated_at ON rescues(updated_at);
CREATE INDEX IF NOT EXISTS idx_rescue_events_rescue_id ON rescue_events(rescue_id);
CREATE INDEX IF NOT EXISTS idx_mission_costs_created_at ON mission_costs(created_at);

CREATE TABLE IF NOT EXISTS church_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  name TEXT NOT NULL,
  phone TEXT,
  whatsapp TEXT,
  address TEXT,
  city TEXT,
  updated_at TEXT NOT NULL
);

INSERT OR IGNORE INTO church_settings
  (id, name, phone, whatsapp, address, city, updated_at)
VALUES
  (1, 'Minha Igreja', '', '', 'Ponto de acolhimento', '', datetime('now'));

CREATE TABLE IF NOT EXISTS churches (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  cep TEXT,
  phone TEXT,
  whatsapp TEXT,
  address TEXT NOT NULL,
  address_number TEXT,
  address_complement TEXT,
  neighborhood TEXT,
  city TEXT,
  state TEXT,
  contact_name TEXT,
  contact_phone TEXT,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS user_churches (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  church_id TEXT NOT NULL REFERENCES churches(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  PRIMARY KEY (user_id, church_id)
);

CREATE TABLE IF NOT EXISTS rescue_churches (
  rescue_id TEXT PRIMARY KEY REFERENCES rescues(id) ON DELETE CASCADE,
  church_id TEXT NOT NULL REFERENCES churches(id),
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_user_churches_user ON user_churches(user_id);
CREATE INDEX IF NOT EXISTS idx_user_churches_church ON user_churches(church_id);
CREATE INDEX IF NOT EXISTS idx_rescue_churches_church ON rescue_churches(church_id);

CREATE TABLE IF NOT EXISTS access_requests (
  id TEXT PRIMARY KEY,
  requester_name TEXT NOT NULL,
  requester_email TEXT NOT NULL,
  requester_phone TEXT,
  payload TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'PENDING',
  created_at TEXT NOT NULL,
  reviewed_at TEXT,
  reviewed_by TEXT
);

