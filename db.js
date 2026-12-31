/**
 * ============================================================================
 * ROTA DA FÉ APP — Camada de Dados Híbrida (db.js)
 * Memória + localStorage (offline-first, instantâneo na rua)
 * Interface async/await pronta para migrar para Neon Postgres / API REST.
 *
 * COMO CONECTAR AO NEON SERVERLESS:
 *   1. Rode o arquivo `schema.sql` no SQL Editor do console Neon.
 *   2. Crie um endpoint REST (ex: Vercel Functions / Neon Functions) OU use
 *      `import { neon } from '@neondatabase/serverless';` no backend.
 *   3. Troque `CONFIG.MODE = 'LOCAL'` para `'API'` e aponte `CONFIG.API_URL`.
 *      Nenhuma tela em `app.js` precisa mudar!
 * ============================================================================
 */

export const CONFIG = {
  MODE: 'LOCAL', // 'LOCAL' | 'API'
  API_URL: '',   // Ex: 'https://sua-api.exemplo.com/api'
  STORAGE_KEY: 'rota_da_fe_state_v4',
  SESSION_KEY: 'rota_da_fe_session_v4',
  APP_NAME: 'Rota da Fé App',
  WHATSAPP_PHONE: '5511953687653', // (11) 95368-7653
  THEME_KEY: 'rota_da_fe_theme_v1',
};

export const STATUS_META = {
  ABORDAGEM: {
    key: 'ABORDAGEM',
    label: 'Abordagem',
    shortLabel: 'Conversando',
    badgeClass: 'bg-blue-100 text-blue-800 border-blue-200',
    solidClass: 'bg-blue-600 text-white',
    dotClass: 'bg-blue-600',
    description: 'Missionário conversando e acolhendo na rua',
    progress: 20,
  },
  NO_ONIBUS: {
    key: 'NO_ONIBUS',
    label: 'No Ônibus',
    shortLabel: 'A caminho',
    badgeClass: 'bg-orange-100 text-orange-800 border-orange-300',
    solidClass: 'bg-orange-600 text-white',
    dotClass: 'bg-orange-600',
    description: 'Embarcou e está a caminho da Casa de Recuperação',
    progress: 55,
  },
  CHEGOU: {
    key: 'CHEGOU',
    label: 'Chegou',
    shortLabel: 'Recepcionado',
    badgeClass: 'bg-purple-100 text-purple-800 border-purple-200',
    solidClass: 'bg-purple-600 text-white',
    dotClass: 'bg-purple-600',
    description: 'Desceu no ponto e foi recepcionado pela equipe',
    progress: 80,
  },
  ACOLHIDO: {
    key: 'ACOLHIDO',
    label: 'Acolhido',
    shortLabel: 'Acolhido',
    badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    solidClass: 'bg-emerald-600 text-white',
    dotClass: 'bg-emerald-600',
    description: 'Ficou na Casa e aceitou iniciar a recuperação',
    progress: 100,
  },
  NAO_CHEGOU: {
    key: 'NAO_CHEGOU',
    label: 'Não Chegou',
    shortLabel: 'Não desceu',
    badgeClass: 'bg-red-100 text-red-800 border-red-200',
    solidClass: 'bg-red-600 text-white',
    dotClass: 'bg-red-600',
    description: 'Ônibus chegou, mas o irmão não desceu / desistiu',
    progress: 55,
  },
  EVADIU: {
    key: 'EVADIU',
    label: 'Evadiu',
    shortLabel: 'Foi embora',
    badgeClass: 'bg-slate-200 text-slate-800 border-slate-300',
    solidClass: 'bg-slate-700 text-white',
    dotClass: 'bg-slate-600',
    description: 'Entrou na Casa, mas decidiu ir embora',
    progress: 100,
  },
};

export const ROLE_META = {
  MISSIONARIO: {
    key: 'MISSIONARIO',
    label: 'Missionário',
    subtitle: 'Rua • Centro SP',
    badgeClass: 'bg-orange-500/20 text-orange-300 border-orange-400/30',
  },
  ACOLHEDOR: {
    key: 'ACOLHEDOR',
    label: 'Acolhedor',
    subtitle: 'Casa de Recuperação',
    badgeClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/30',
  },
  ADMIN: {
    key: 'ADMIN',
    label: 'Administrador',
    subtitle: 'Pastores • Liderança',
    badgeClass: 'bg-sky-500/20 text-sky-300 border-sky-400/30',
  },
};

export const COST_CATEGORIES = {
  PASSAGEM: { key: 'PASSAGEM', label: 'Passagem', emoji: '🚌', color: '#0F172A' },
  ALIMENTACAO: { key: 'ALIMENTACAO', label: 'Alimentação', emoji: '🍲', color: '#EA580C' },
  ROUPAS: { key: 'ROUPAS', label: 'Roupas/Calçados', emoji: '👕', color: '#2563EB' },
  FARMACIA: { key: 'FARMACIA', label: 'Farmácia/Higiene', emoji: '💊', color: '#059669' },
  OUTROS: { key: 'OUTROS', label: 'Outros', emoji: '📦', color: '#64748B' },
};

// ----------------------------------------------------------------------------
// Utilitários internos
// ----------------------------------------------------------------------------
function uuid(prefix = 'id') {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
}

function isoOffsetMinutes(minutesFromNow) {
  return new Date(Date.now() + minutesFromNow * 60 * 1000).toISOString();
}

function isoOffsetDays(daysFromNow, hour = 14, minute = 0) {
  const d = new Date();
  d.setDate(d.getDate() + daysFromNow);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}

function dateOnlyOffsetDays(daysFromNow) {
  const d = new Date();
  d.setDate(d.getDate() + daysFromNow);
  return d.toISOString().slice(0, 10);
}

// ----------------------------------------------------------------------------
// Estado inicial limpo: APENAS o usuário admin fixo existe.
// O admin cria os demais acessos (Missionário, Acolhedor ou Admin).
// Tudo o que for cadastrado fica salvo no cache (localStorage) do navegador.
// ----------------------------------------------------------------------------
function createSeedState() {
  const users = [
    {
      id: 'u-adm-1',
      username: 'admin',
      name: 'Administrador',
      email: 'admin@rotadafe.org',
      password: 'admin@123',
      role: 'ADMIN',
      team: 'Liderança Pastoral',
      phone: '(11) 95368-7653',
      active: true,
      createdAt: new Date().toISOString(),
    },
  ];

  return {
    users,
    rescues: [],
    rescueEvents: [],
    missionCosts: [],
  };
}

// ----------------------------------------------------------------------------
// StateStore em Memória + localStorage
// ----------------------------------------------------------------------------
class HybridStore {
  constructor() {
    this.state = this._load();
    this.sessionUserId = this._loadSession();
  }

  _load() {
    try {
      const raw = localStorage.getItem(CONFIG.STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.users) && Array.isArray(parsed.rescues)) {
          return parsed;
        }
      }
    } catch (err) {
      console.warn('Falha ao ler localStorage, usando seed em memória:', err);
    }
    const seed = createSeedState();
    this._save(seed);
    return seed;
  }

  _save(nextState = this.state) {
    this.state = nextState;
    try {
      localStorage.setItem(CONFIG.STORAGE_KEY, JSON.stringify(this.state));
    } catch (err) {
      console.warn('Falha ao salvar no localStorage (armazenamento cheio?):', err);
    }
  }

  _loadSession() {
    try {
      return localStorage.getItem(CONFIG.SESSION_KEY) || null;
    } catch {
      return null;
    }
  }

  _saveSession(userId) {
    this.sessionUserId = userId;
    try {
      if (userId) localStorage.setItem(CONFIG.SESSION_KEY, userId);
      else localStorage.removeItem(CONFIG.SESSION_KEY);
    } catch {
      // ignora em modo privado restrito
    }
  }

  resetDemoData() {
    const seed = createSeedState();
    this._save(seed);
    return seed;
  }
}

const store = new HybridStore();

// Helper opcional para modo API REST (futuro Neon Serverless)
async function apiFetch(path, options = {}) {
  const res = await fetch(`${CONFIG.API_URL}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  if (!res.ok) throw new Error(`API ${res.status}: ${await res.text()}`);
  return res.json();
}

// ============================================================================
// API PÚBLICA ASSÍNCRONA (pronta para Neon Postgres)
// ============================================================================

/** Autentica usuário por usuário e senha fixos */
export async function login({ username, password } = {}) {
  /*
   * NEON SQL EQUIVALENTE:
   * SELECT id, name, email, role, team, phone
   * FROM users
   * WHERE LOWER(email) = LOWER($1) AND pin_hash = $2 AND active = TRUE
   * LIMIT 1;
   */
  if (CONFIG.MODE === 'API') {
    return apiFetch('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });
  }

  const cleanUser = (username || '').trim().toLowerCase();
  const cleanPass = String(password || '').trim();

  const user = store.state.users.find(
    (u) =>
      ((u.username || '').toLowerCase() === cleanUser ||
        u.email.toLowerCase() === cleanUser) &&
      u.password === cleanPass
  );

  if (!user) {
    throw new Error('Usuário ou senha inválidos.');
  }
  if (!user.active) {
    throw new Error('Este usuário está desativado. Procure o Administrador.');
  }

  store._saveSession(user.id);
  return { ...user };
}

export async function logout() {
  store._saveSession(null);
}

export function getCurrentUser() {
  if (!store.sessionUserId) return null;
  return store.state.users.find((u) => u.id === store.sessionUserId) || null;
}

/** Lista resgates ordenados pelos mais recentes (ou filtrados) */
export async function getResgates({ status = 'ALL', search = '' } = {}) {
  /*
   * NEON SQL EQUIVALENTE:
   * SELECT * FROM rescues
   * WHERE ($1 = 'ALL' OR status = $1)
   *   AND ($2 = '' OR LOWER(person_name) LIKE $3 OR LOWER(nickname) LIKE $3)
   * ORDER BY
   *   CASE WHEN status = 'NO_ONIBUS' THEN 0 WHEN status = 'CHEGOU' THEN 1 ELSE 2 END,
   *   updated_at DESC;
   */
  if (CONFIG.MODE === 'API') {
    const qs = new URLSearchParams({ status, search }).toString();
    return apiFetch(`/rescues?${qs}`);
  }

  const term = search.trim().toLowerCase();
  const list = store.state.rescues
    .filter((r) => {
      if (status !== 'ALL' && r.status !== status) return false;
      if (!term) return true;
      return (
        r.personName.toLowerCase().includes(term) ||
        (r.nickname || '').toLowerCase().includes(term) ||
        (r.approachLocation || '').toLowerCase().includes(term) ||
        (r.busLine || '').toLowerCase().includes(term)
      );
    })
    .sort((a, b) => {
      const rank = (s) => (s === 'NO_ONIBUS' ? 0 : s === 'CHEGOU' ? 1 : s === 'ABORDAGEM' ? 2 : 3);
      const diff = rank(a.status) - rank(b.status);
      if (diff !== 0) return diff;
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    });

  return list.map((r) => ({ ...r }));
}

export async function getResgateById(id) {
  if (CONFIG.MODE === 'API') return apiFetch(`/rescues/${id}`);
  const rescue = store.state.rescues.find((r) => r.id === id);
  if (!rescue) return null;
  const events = store.state.rescueEvents
    .filter((e) => e.rescueId === id)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  const costs = store.state.missionCosts.filter((c) => c.rescueId === id);
  return { ...rescue, events, costs };
}

/** Detecta reencontros / histórico por nome ou apelido */
export async function findMatchesByName(nameOrNick) {
  /*
   * NEON SQL EQUIVALENTE:
   * SELECT id, person_name, nickname, status, created_at
   * FROM rescues
   * WHERE LOWER(person_name) LIKE $1 OR LOWER(COALESCE(nickname, '')) LIKE $1
   * ORDER BY created_at DESC LIMIT 5;
   */
  const term = (nameOrNick || '').trim().toLowerCase();
  if (term.length < 3) return [];
  return store.state.rescues
    .filter(
      (r) =>
        r.personName.toLowerCase().includes(term) ||
        (r.nickname || '').toLowerCase().includes(term)
    )
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 3)
    .map((r) => ({ ...r }));
}

/** Cria nova ficha de resgate + evento inicial */
export async function createResgate(payload) {
  /*
   * NEON SQL EQUIVALENTE:
   * INSERT INTO rescues (
   *   person_name, nickname, photo_base64, approach_location,
   *   tags, notes, bus_line, drop_point, eta_at, status, missionary_id, reunion_of_id
   * ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
   * RETURNING *;
   */
  if (CONFIG.MODE === 'API') {
    return apiFetch('/rescues', { method: 'POST', body: JSON.stringify(payload) });
  }

  const now = new Date().toISOString();
  const actor = getCurrentUser();
  const rescue = {
    id: uuid('res'),
    personName: payload.personName.trim(),
    nickname: (payload.nickname || '').trim(),
    photoBase64: payload.photoBase64 || null,
    approachLocation: payload.approachLocation || 'Praça da Sé',
    tags: Array.isArray(payload.tags) ? payload.tags : [],
    notes: (payload.notes || '').trim(),
    busLine: (payload.busLine || '').trim(),
    busPlate: (payload.busPlate || '').trim(),
    dropPoint: (payload.dropPoint || 'Ponto da Casa de Recuperação').trim(),
    etaAt: payload.etaAt || null,
    status: payload.status || (payload.busLine ? 'NO_ONIBUS' : 'ABORDAGEM'),
    missionaryId: actor?.id || 'u-adm-1',
    missionaryName: actor?.name || 'Administrador',
    welcomerId: null,
    welcomerName: null,
    reunionOfId: payload.reunionOfId || null,
    createdAt: now,
    updatedAt: now,
  };

  store.state.rescues.unshift(rescue);
  store.state.rescueEvents.unshift({
    id: uuid('ev'),
    rescueId: rescue.id,
    fromStatus: null,
    toStatus: rescue.status,
    note:
      rescue.status === 'NO_ONIBUS'
        ? `Cadastrado e embarcado (${rescue.busLine || 'Ônibus informado'}).`
        : `Abordagem iniciada em ${rescue.approachLocation}.`,
    actorId: actor?.id || null,
    actorName: actor?.name || 'Missionário',
    createdAt: now,
  });

  store._save();
  return { ...rescue };
}

/** Atualiza status da máquina de estados e registra evento na linha do tempo */
export async function updateStatus(rescueId, nextStatus, { note = '', busLine, etaAt } = {}) {
  /*
   * NEON SQL EQUIVALENTE:
   * UPDATE rescues
   * SET status = $2, bus_line = COALESCE($3, bus_line), eta_at = COALESCE($4, eta_at),
   *     welcomer_id = COALESCE($5, welcomer_id)
   * WHERE id = $1
   * RETURNING *;
   * -- Seguido de INSERT INTO rescue_events (...)
   */
  if (CONFIG.MODE === 'API') {
    return apiFetch(`/rescues/${rescueId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status: nextStatus, note, busLine, etaAt }),
    });
  }

  const rescue = store.state.rescues.find((r) => r.id === rescueId);
  if (!rescue) throw new Error('Resgate não encontrado.');

  const actor = getCurrentUser();
  const prevStatus = rescue.status;
  const now = new Date().toISOString();

  rescue.status = nextStatus;
  rescue.updatedAt = now;
  if (busLine !== undefined) rescue.busLine = busLine;
  if (etaAt !== undefined) rescue.etaAt = etaAt;
  if (['CHEGOU', 'ACOLHIDO', 'NAO_CHEGOU', 'EVADIU'].includes(nextStatus)) {
    rescue.welcomerId = actor?.id || rescue.welcomerId;
    rescue.welcomerName = actor?.name || rescue.welcomerName;
  }

  store.state.rescueEvents.unshift({
    id: uuid('ev'),
    rescueId,
    fromStatus: prevStatus,
    toStatus: nextStatus,
    note: note.trim() || STATUS_META[nextStatus]?.description || 'Status atualizado.',
    actorId: actor?.id || null,
    actorName: actor?.name || 'Equipe Rota da Fé',
    createdAt: now,
  });

  store._save();
  return { ...rescue };
}

/** Lista custos da missão com filtro opcional por missionário/categoria */
export async function getCustos({ missionaryId = 'ALL', category = 'ALL' } = {}) {
  /*
   * NEON SQL EQUIVALENTE:
   * SELECT c.*, r.person_name, u.name AS missionary_name
   * FROM mission_costs c
   * LEFT JOIN rescues r ON r.id = c.rescue_id
   * LEFT JOIN users u ON u.id = c.missionary_id
   * WHERE ($1 = 'ALL' OR c.missionary_id = $1)
   *   AND ($2 = 'ALL' OR c.category = $2)
   * ORDER BY c.incurred_on DESC, c.created_at DESC;
   */
  if (CONFIG.MODE === 'API') {
    const qs = new URLSearchParams({ missionaryId, category }).toString();
    return apiFetch(`/costs?${qs}`);
  }

  return store.state.missionCosts
    .filter((c) => {
      if (missionaryId !== 'ALL' && c.missionaryId !== missionaryId) return false;
      if (category !== 'ALL' && c.category !== category) return false;
      return true;
    })
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .map((c) => ({ ...c }));
}

/** Registra novo custo da missão */
export async function addCusto({ rescueId = null, category, amountReais, description }) {
  /*
   * NEON SQL EQUIVALENTE:
   * INSERT INTO mission_costs (rescue_id, category, amount_cents, description, missionary_id)
   * VALUES ($1, $2, $3, $4, $5)
   * RETURNING *;
   */
  if (CONFIG.MODE === 'API') {
    return apiFetch('/costs', {
      method: 'POST',
      body: JSON.stringify({ rescueId, category, amountReais, description }),
    });
  }

  const actor = getCurrentUser();
  const amountCents = Math.round(Number(amountReais) * 100);
  if (!Number.isFinite(amountCents) || amountCents <= 0) {
    throw new Error('Informe um valor válido maior que zero.');
  }

  const cost = {
    id: uuid('cost'),
    rescueId: rescueId || null,
    category: category || 'OUTROS',
    amountCents,
    description: (description || COST_CATEGORIES[category]?.label || 'Custo da missão').trim(),
    missionaryId: actor?.id || 'u-miss-1',
    incurredOn: new Date().toISOString().slice(0, 10),
    createdAt: new Date().toISOString(),
  };

  store.state.missionCosts.unshift(cost);
  store._save();
  return { ...cost };
}

export async function deleteCusto(costId) {
  store.state.missionCosts = store.state.missionCosts.filter((c) => c.id !== costId);
  store._save();
}

export async function getUsers() {
  if (CONFIG.MODE === 'API') return apiFetch('/users');
  return store.state.users.map((u) => ({ ...u }));
}

export async function createUser({ name, username, email, password, role, team, phone }) {
  /*
   * NEON SQL EQUIVALENTE:
   * INSERT INTO users (name, email, pin_hash, role, team, phone)
   * VALUES ($1, $2, $3, $4, $5, $6) RETURNING *;
   */
  if (CONFIG.MODE === 'API') {
    return apiFetch('/users', {
      method: 'POST',
      body: JSON.stringify({ name, username, email, password, role, team, phone }),
    });
  }

  const cleanUsername = (username || email || '').trim().toLowerCase();
  const cleanEmail = (email || `${cleanUsername}@rotadafe.org`).trim().toLowerCase();
  if (!cleanUsername || !password) {
    throw new Error('Informe usuário e senha.');
  }
  if (
    store.state.users.some(
      (u) =>
        (u.username || '').toLowerCase() === cleanUsername ||
        u.email.toLowerCase() === cleanEmail
    )
  ) {
    throw new Error('Já existe um usuário cadastrado com este login.');
  }

  const user = {
    id: uuid('u'),
    username: cleanUsername,
    name: name.trim(),
    email: cleanEmail,
    password: String(password).trim(),
    role: role || 'MISSIONARIO',
    team: (team || 'Equipe Centro SP').trim(),
    phone: (phone || '').trim(),
    active: true,
    createdAt: new Date().toISOString(),
  };

  store.state.users.push(user);
  store._save();
  return { ...user };
}

export async function resetDemo() {
  store.resetDemoData();
}

/** Adiciona nota rápida na linha do tempo sem alterar o status */
export async function addQuickEvent(rescueId, note) {
  const rescue = store.state.rescues.find((r) => r.id === rescueId);
  if (!rescue) throw new Error('Resgate não encontrado.');
  const actor = getCurrentUser();
  const now = new Date().toISOString();
  rescue.updatedAt = now;
  store.state.rescueEvents.unshift({
    id: uuid('ev'),
    rescueId,
    fromStatus: rescue.status,
    toStatus: rescue.status,
    note: note.trim(),
    actorId: actor?.id || null,
    actorName: actor?.name || 'Equipe Rota da Fé',
    createdAt: now,
  });
  store._save();
  return { ...rescue };
}

/** Atualiza dados cadastrais básicos do irmão */
export async function updateResgate(rescueId, patch = {}) {
  const rescue = store.state.rescues.find((r) => r.id === rescueId);
  if (!rescue) throw new Error('Resgate não encontrado.');
  const allowed = ['personName', 'nickname', 'approachLocation', 'busLine', 'busPlate', 'dropPoint', 'notes'];
  allowed.forEach((k) => {
    if (patch[k] !== undefined) rescue[k] = String(patch[k]).trim();
  });
  rescue.updatedAt = new Date().toISOString();
  store._save();
  return { ...rescue };
}

/** Ativa / desativa usuário (Admin) */
export async function toggleUserActive(userId) {
  const user = store.state.users.find((u) => u.id === userId);
  if (!user) throw new Error('Usuário não encontrado.');
  if (user.username === 'admin') {
    throw new Error('O usuário admin principal não pode ser desativado.');
  }
  user.active = !user.active;
  store._save();
  return { ...user };
}

/** Redefine senha de um usuário (Admin) */
export async function updateUserPassword(userId, newPassword) {
  const user = store.state.users.find((u) => u.id === userId);
  if (!user) throw new Error('Usuário não encontrado.');
  const clean = String(newPassword || '').trim();
  if (clean.length < 4) throw new Error('A senha deve ter pelo menos 4 caracteres.');
  user.password = clean;
  store._save();
  return { ...user };
}

/** Backup completo JSON (resgates + eventos + custos + usuários) */
export async function exportFullBackupJson() {
  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      app: CONFIG.APP_NAME,
      data: store.state,
    },
    null,
    2
  );
}

/** Restaura backup JSON completo */
export async function importFullBackupJson(jsonText) {
  const parsed = JSON.parse(jsonText);
  const data = parsed?.data || parsed;
  if (!data || !Array.isArray(data.users) || !Array.isArray(data.rescues)) {
    throw new Error('Arquivo de backup inválido.');
  }
  // Garante que o admin principal sempre exista
  if (!data.users.some((u) => u.username === 'admin')) {
    data.users.unshift(createSeedState().users[0]);
  }
  store._save({
    users: data.users,
    rescues: data.rescues || [],
    rescueEvents: data.rescueEvents || [],
    missionCosts: data.missionCosts || [],
  });
}

/** Gera linhas para exportação CSV de prestação de contas */
export async function exportCsvData({ startDate = '', endDate = '' } = {}) {
  const allRescues = await getResgates();
  const allCosts = await getCustos();
  const users = await getUsers();
  const userMap = Object.fromEntries(users.map((u) => [u.id, u.name]));

  const inRange = (isoDate) => {
    const d = String(isoDate || '').slice(0, 10);
    if (startDate && d < startDate) return false;
    if (endDate && d > endDate) return false;
    return true;
  };

  const rescues = allRescues.filter((r) => inRange(r.createdAt));
  const costs = allCosts.filter((c) => inRange(c.incurredOn));

  const escapeCsv = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;

  const lines = [
    [
      'TIPO',
      'DATA',
      'NOME/DESCRICAO',
      'LOCAL/CATEGORIA',
      'STATUS',
      'LINHA_ONIBUS',
      'VALOR_BRL',
      'MISSIONARIO',
      'ACOLHEDOR',
    ]
      .map(escapeCsv)
      .join(';'),
  ];

  rescues.forEach((r) => {
    lines.push(
      [
        'RESGATE',
        new Date(r.createdAt).toLocaleString('pt-BR'),
        `${r.personName}${r.nickname ? ` (${r.nickname})` : ''}`,
        r.approachLocation,
        STATUS_META[r.status]?.label || r.status,
        r.busLine || '-',
        '',
        r.missionaryName || userMap[r.missionaryId] || '-',
        r.welcomerName || userMap[r.welcomerId] || '-',
      ]
        .map(escapeCsv)
        .join(';')
    );
  });

  costs.forEach((c) => {
    lines.push(
      [
        'CUSTO',
        c.incurredOn,
        c.description,
        COST_CATEGORIES[c.category]?.label || c.category,
        'PAGO',
        '-',
        (c.amountCents / 100).toFixed(2).replace('.', ','),
        userMap[c.missionaryId] || '-',
        '-',
      ]
        .map(escapeCsv)
        .join(';')
    );
  });

  return lines.join('\n');
}
