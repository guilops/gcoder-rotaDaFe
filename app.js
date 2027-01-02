/**
 * ============================================================================
 * ROTA DA FÉ APP — Lógica da Aplicação (app.js)
 * ES6+ Modular • Reativo • Offline-First • Web Audio API • Compressão Canvas
 * ============================================================================
 */

import {
  CONFIG,
  STATUS_META,
  ROLE_META,
  COST_CATEGORIES,
  login,
  logout,
  getCurrentUser,
  getResgates,
  getResgateById,
  findMatchesByName,
  createResgate,
  linkResgateChurch,
  updateStatus,
  addQuickEvent,
  updateResgate,
  getCustos,
  addCusto,
  deleteCusto,
  deleteChurch,
  deleteUser,
  getUsers,
  createUser,
  updateUser,
  getChurchSettings,
  saveChurchSettings,
  getChurches,
  createChurch,
  updateChurch,
  setUserChurches,
  toggleUserActive,
  updateUserPassword,
  exportFullBackupJson,
  importFullBackupJson,
  resetDemo,
  exportCsvData,
  createAccessRequest,
  getAccessRequests,
  approveAccessRequest,
  rejectAccessRequest,
} from './db.js';

// ----------------------------------------------------------------------------
// Constantes de UI (chips touch-friendly)
// ----------------------------------------------------------------------------
const LOCATION_OPTIONS = [
  'Praça da Sé',
  'Cracolândia / Luz',
  'Anhangabaú',
  'Terminal Parque Dom Pedro',
  'Outro',
];

const CONDITION_TAGS = [
  'Com mochila',
  'Machucado no pé',
  'Muito frio',
  'Pedido de oração',
  'Sem documentos',
  'Com fome',
  'Precisa de atendimento médico',
  'Aceitou ajuda',
];
const MOOD_OPTIONS = ['Tranquilo', 'Ansioso', 'Triste', 'Agitado', 'Confuso', 'Sonolento', 'Não informado'];

// ----------------------------------------------------------------------------
// Estado de Interface
// ----------------------------------------------------------------------------
const ui = {
  tab: 'home',
  rescuesFilter: 'ALL',
  rescuesSearch: '',
  costFilterMissionary: 'ALL',
  costFilterCategory: 'ALL',
  selectedLocation: LOCATION_OPTIONS[0],
  selectedTags: new Set(['Com mochila', 'Pedido de oração']),
  selectedEtaMin: 45,
  selectedMood: '',
  selectedPhotoBase64: null,
  selectedReunionId: null,
  selectedCostCategory: 'PASSAGEM',
  selectedCostRescueId: '',
  activeDetailId: null,
  countdownTimer: null,
  deferredInstallPrompt: null,
  lastAlertedCount: 0,
  adminPeriod: 'MONTH', // 'TODAY' | 'WEEK' | 'MONTH' | 'ALL' | 'CUSTOM'
  adminStartDate: '',
  adminEndDate: '',
  detailEditing: false,
  draftRescueId: '',
  cameraStream: null,
};

const QUICK_NOTES = [
  '🙏 Orou conosco',
  '☕ Aceitou café',
  '🧥 Recebeu agasalho',
  '🍞 Recebeu marmita',
  '📞 Família avisada',
];

// ----------------------------------------------------------------------------
// Utilitários
// ----------------------------------------------------------------------------
const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function initials(name) {
  const parts = String(name || 'RF').trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function formatBRL(cents) {
  return (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function formatTimeHHMM(iso) {
  if (!iso) return '--:--';
  return new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

function formatShortDate(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
}

function formatCountdown(etaIso) {
  if (!etaIso) return 'Sem previsão';
  const diffMin = Math.round((new Date(etaIso).getTime() - Date.now()) / 60000);
  if (diffMin > 60) {
    const h = Math.floor(diffMin / 60);
    const m = diffMin % 60;
    return `restam ${h}h${m > 0 ? ` ${m}m` : ''}`;
  }
  if (diffMin > 0) return `restam ${diffMin} min`;
  if (diffMin === 0) return 'chegando agora!';
  return `atrasado ${Math.abs(diffMin)} min`;
}

function isToday(iso) {
  const d = new Date(iso);
  const now = new Date();
  return (
    d.getDate() === now.getDate() &&
    d.getMonth() === now.getMonth() &&
    d.getFullYear() === now.getFullYear()
  );
}

function refreshIcons() {
  if (window.lucide && typeof window.lucide.createIcons === 'function') {
    window.lucide.createIcons();
  }
}

let toastTimer = null;
function showToast(message, type = 'info') {
  const el = $('#toast');
  if (!el) return;
  const styles = {
    info: 'bg-slate-900 text-white border-slate-700',
    success: 'bg-emerald-600 text-white border-emerald-500',
    warning: 'bg-orange-600 text-white border-orange-500',
    error: 'bg-red-600 text-white border-red-500',
  };
  el.className = `toast show rounded-2xl border px-4 py-3 text-sm font-bold shadow-2xl flex items-center gap-2.5 ${styles[type] || styles.info}`;
  el.innerHTML = `<span>${esc(message)}</span>`;
  el.onclick = () => el.classList.remove('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 900);
}

// ----------------------------------------------------------------------------
// Alerta Sonoro (Web Audio API — leve, sem arquivo MP3 externo)
// ----------------------------------------------------------------------------
function playArrivalChime() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [523.25, 659.25, 783.99]; // Dó - Mi - Sol (suave e acolhedor)
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const start = ctx.currentTime + idx * 0.14;
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.14, start + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.38);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.4);
    });
  } catch (err) {
    console.warn('Áudio bloqueado pelo navegador:', err);
  }
}

// ----------------------------------------------------------------------------
// Gerador de Link WhatsApp (1 toque para o grupo dos pastores)
// ----------------------------------------------------------------------------
function buildWhatsAppText({ personName, nickname, busLine, busPlate, dropPoint, etaAt, approachLocation, tags, notes, status }) {
  const displayName = nickname ? `${personName} ("${nickname}")` : personName;
  const statusLabel = STATUS_META[status]?.label || status || 'A caminho';
  const etaStr = etaAt ? `${formatTimeHHMM(etaAt)} (${formatCountdown(etaAt)})` : 'A confirmar';
  const tagsStr = tags && tags.length ? tags.join(', ') : 'Sem observações rápidas';

  const headerMap = {
    ABORDAGEM: '*ROTA DA FÉ APP - EM ABORDAGEM*',
    NO_ONIBUS: '*ROTA DA FÉ APP - IRMÃO A CAMINHO*',
    CHEGOU: '*ROTA DA FÉ APP - IRMÃO CHEGOU NA CASA*',
    ACOLHIDO: '*ROTA DA FÉ APP - IRMÃO ACOLHIDO*',
    NAO_CHEGOU: '*ROTA DA FÉ APP - NÃO APARECEU NO ÔNIBUS*',
    EVADIU: '*ROTA DA FÉ APP - SAIU DA CASA*',
  };

  return [
    headerMap[status] || `*ROTA DA FÉ APP - ${statusLabel.toUpperCase()}*`,
    ``,
    `👤 *Nome:* ${displayName}`,
    `📌 *Status:* ${statusLabel}`,
    `📍 *Local da abordagem:* ${approachLocation || 'Centro SP'}`,
    busLine ? `🚌 *Ônibus:* ${busLine}` : null,
    busPlate ? `🚘 *Placa/Carro:* ${busPlate}` : null,
    busLine || status === 'NO_ONIBUS' ? `🚏 *Desembarque:* ${dropPoint || 'Casa de Recuperação'}` : null,
    status === 'NO_ONIBUS' ? `⏰ *Previsão:* ${etaStr}` : null,
    `🏷️ *Detalhes:* ${tagsStr}`,
    notes ? `📝 *Obs:* ${notes}` : null,
    ``,
    `Orem pela vida desse irmão! 🙏`,
  ]
    .filter((line) => line !== null)
    .join('\n');
}

function buildWhatsAppUrl(data) {
  const phone = (CONFIG.WHATSAPP_PHONE || '').replace(/\D/g, '');
  return `https://wa.me/${phone}?text=${encodeURIComponent(buildWhatsAppText(data))}`;
}

function buildWhatsAppSummaryUrl(list, filterKey) {
  const filterLabels = {
    ALL: 'RESUMO GERAL (TODOS)',
    NO_ONIBUS: 'IRMÃOS A CAMINHO (NO ÔNIBUS)',
    ABORDAGEM: 'IRMÃOS EM ABORDAGEM',
    CHEGOU: 'IRMÃOS QUE CHEGARAM',
    ACOLHIDO: 'IRMÃOS ACOLHIDOS',
    NAO_CHEGOU: 'NÃO CHEGARAM NO ÔNIBUS',
    EVADIU: 'EVADIRAM / FORAM EMBORA',
  };

  const targetList =
    filterKey === 'ALL'
      ? list
      : list.filter((r) => r.status === filterKey);

  const lines = [
    `*ROTA DA FÉ APP - ${filterLabels[filterKey] || 'RESUMO'}*`,
    `📅 ${new Date().toLocaleDateString('pt-BR')} às ${new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`,
    `Total: *${targetList.length}*`,
    ``,
  ];

  if (!targetList.length) {
    lines.push('Nenhum irmão registrado neste filtro até o momento.');
  } else {
    targetList.forEach((r, idx) => {
      const nick = r.nickname ? ` ("${r.nickname}")` : '';
      const st = STATUS_META[r.status]?.label || r.status;
      lines.push(
        `${idx + 1}. *${r.personName}${nick}* — ${st}` +
          `\n   📍 ${r.approachLocation || 'Centro SP'}` +
          (r.busLine ? ` | 🚌 ${r.busLine}` : '') +
          (r.status === 'NO_ONIBUS' && r.etaAt ? ` (prev. ${formatTimeHHMM(r.etaAt)})` : '') +
          (r.notes ? `\n   📝 ${r.notes}` : '')
      );
    });
  }

  lines.push('', 'Enviado pelo Rota da Fé 🙏');

  const phone = (CONFIG.WHATSAPP_PHONE || '').replace(/\D/g, '');
  return `https://wa.me/${phone}?text=${encodeURIComponent(lines.join('\n'))}`;
}

// ----------------------------------------------------------------------------
// Compressão de Imagem via <canvas> (~60KB JPEG Base64)
// ----------------------------------------------------------------------------
async function compressImageFile(file, maxSide = 640, targetBytes = 65000) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Não foi possível ler a imagem.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Arquivo de imagem inválido.'));
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let { width, height } = img;
        if (width > height && width > maxSide) {
          height = Math.round((height * maxSide) / width);
          width = maxSide;
        } else if (height > maxSide) {
          width = Math.round((width * maxSide) / height);
          height = maxSide;
        }
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);

        let quality = 0.78;
        let dataUrl = canvas.toDataURL('image/jpeg', quality);
        while (dataUrl.length * 0.75 > targetBytes && quality > 0.35) {
          quality -= 0.08;
          dataUrl = canvas.toDataURL('image/jpeg', quality);
        }
        const approxKB = Math.round((dataUrl.length * 0.75) / 1024);
        resolve({ dataUrl, approxKB });
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

// ----------------------------------------------------------------------------
// Controle de Sheets (Modais)
// ----------------------------------------------------------------------------
function openSheet(id) {
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.add('open');
  el.setAttribute('aria-hidden', 'false');
  refreshIcons();
}

function closeSheet(id) {
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.remove('open');
  el.setAttribute('aria-hidden', 'true');
}

// ----------------------------------------------------------------------------
// Cabeçalho e Autenticação
// ----------------------------------------------------------------------------
function renderAuthState() {
  const user = getCurrentUser();
  if (!user) {
    $('#login-screen').classList.remove('hidden');
    $('#main-shell').classList.add('hidden');
    stopCountdownLoop();
    refreshIcons();
    return;
  }

  $('#login-screen').classList.add('hidden');
  $('#main-shell').classList.remove('hidden');

  const shortName = user.name.split(' ').slice(0, 2).join(' ');
  $('#header-avatar').textContent = initials(user.name);
  $('#header-greeting').textContent = `Olá, ${shortName}`;
  $('#header-role').textContent = `${ROLE_META[user.role]?.label || user.role} • ${user.team}`;

  // Apenas ADMIN vê a aba Admin
  const isAdmin = user.role === 'ADMIN';
  const navAdmin = $('#nav-admin');
  const bottomNav = $('#bottom-nav');
  if (navAdmin) navAdmin.classList.toggle('hidden', !isAdmin);
  if (bottomNav) bottomNav.setAttribute('data-cols', isAdmin ? '4' : '3');
  if (!isAdmin && ui.tab === 'admin') ui.tab = 'home';

  startCountdownLoop();
  switchTab(ui.tab);
}

async function updateBellBadge() {
  const rescues = await getResgates({ status: 'NO_ONIBUS' });
  const badge = $('#header-bell-badge');
  if (!badge) return;
  if (rescues.length > 0) {
    badge.textContent = String(rescues.length);
    badge.classList.remove('hidden');
  } else {
    badge.classList.add('hidden');
  }
  ui.lastAlertedCount = rescues.length;
}

// ----------------------------------------------------------------------------
// Navegação de Abas
// ----------------------------------------------------------------------------
async function switchTab(tab) {
  const user = getCurrentUser();
  if (tab === 'admin' && user?.role !== 'ADMIN') {
    showToast('Acesso restrito ao Administrador.', 'warning');
    tab = 'home';
  }
  ui.tab = tab;
  $$('.nav-item').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tab === tab);
  });
  ['home', 'rescues', 'costs', 'admin'].forEach((name) => {
    const sec = $(`#view-${name}`);
    if (sec) sec.classList.toggle('hidden', name !== tab);
  });

  await renderCurrentTab();
  await updateBellBadge();
  refreshIcons();
}

async function renderCurrentTab() {
  if (ui.tab === 'home') await renderHomeView();
  else if (ui.tab === 'rescues') await renderRescuesView();
  else if (ui.tab === 'costs') await renderCostsView();
  else if (ui.tab === 'admin') await renderAdminView();
  refreshIcons();
}

// ----------------------------------------------------------------------------
// ABA: INÍCIO (Dashboard Missionário / Acolhedor / Admin)
// ----------------------------------------------------------------------------
function openChurchContactPicker(kind, churches) {
  const available = churches.filter((church) => kind === 'duty' ? church.phone : church.whatsapp);
  if (!available.length) {
    showToast(kind === 'duty' ? 'Nenhum telefone de plantão foi configurado nas suas igrejas.' : 'Nenhum WhatsApp de oração foi configurado nas suas igrejas.', 'warning');
    return;
  }
  const openContact = (church) => {
    closeSheet('modal-church-contact');
    if (kind === 'duty') window.location.href = `tel:${String(church.phone).replace(/\D/g, '')}`;
    else {
      const text = encodeURIComponent('*ROTA DA FÉ APP* — Preciso de apoio/oração na rua agora! 🙏');
      window.open(`https://wa.me/${String(church.whatsapp).replace(/\D/g, '')}?text=${text}`, '_blank', 'noopener');
    }
  };
  if (available.length === 1) { openContact(available[0]); return; }
  $('#church-contact-title').textContent = kind === 'duty' ? 'Escolha o plantão da igreja' : 'Escolha a igreja para pedir oração';
  $('#church-contact-list').innerHTML = available.map((church) =>
    `<button type="button" data-contact-church="${esc(church.id)}" class="btn-touch btn-outline w-full justify-start text-left"><span class="font-extrabold">${esc(church.name)}</span><span class="text-xs text-slate-500">${esc(kind === 'duty' ? church.phone : church.whatsapp)}</span></button>`
  ).join('');
  $$('[data-contact-church]').forEach((button) => button.addEventListener('click', () => openContact(available.find((church) => church.id === button.dataset.contactChurch))));
  openSheet('modal-church-contact');
}

async function renderHomeView() {
  const user = getCurrentUser();
  const rescues = await getResgates();
  const churches = await getChurches();
  const inTransit = rescues.filter((r) => r.status === 'NO_ONIBUS');
  const approaching = rescues.filter((r) => r.status === 'ABORDAGEM');
  const arrived = rescues.filter((r) => r.status === 'CHEGOU');
  const welcomedToday = rescues.filter((r) => r.status === 'ACOLHIDO' && isToday(r.updatedAt));
  const welcomedTotal = rescues.filter((r) => r.status === 'ACOLHIDO').length;
  const activeCount = inTransit.length + arrived.length + approaching.length;

  const firstTransit = inTransit[0];

  const alertBannerHtml = firstTransit
    ? `
      <div class="alert-pulse rounded-2xl bg-gradient-to-br from-orange-600 to-amber-600 text-white p-4 space-y-3">
        <div class="flex items-start justify-between gap-2">
          <div class="flex items-center gap-2">
            <span class="w-3 h-3 rounded-full bg-white dot-pulse shrink-0"></span>
            <span class="text-xs font-black uppercase tracking-wider text-orange-100">
              ${user?.role === 'ACOLHEDOR' ? 'Recepção Prioritária' : 'Irmão a Caminho'}
            </span>
          </div>
          <span class="text-xs font-black bg-black/20 px-2.5 py-1 rounded-full">${inTransit.length} em trânsito</span>
        </div>

        <div>
          <p class="text-xl font-black leading-tight">🚨 ${esc(firstTransit.personName)}</p>
          <p class="text-sm font-semibold text-orange-50 mt-0.5">
            ${esc(firstTransit.busLine || 'Linha em confirmação')} &bull; Previsão ${formatTimeHHMM(firstTransit.etaAt)}
          </p>
          <p class="text-sm font-black text-amber-100 mt-1" data-countdown-id="${esc(firstTransit.id)}" data-eta="${esc(firstTransit.etaAt || '')}">
            ⏱ ${formatCountdown(firstTransit.etaAt)}
          </p>
        </div>

        <div class="grid grid-cols-2 gap-2.5 pt-1">
          <button type="button" data-open-detail="${esc(firstTransit.id)}" class="btn-touch bg-white text-orange-700 min-h-[48px] text-sm rounded-xl">
            <i data-lucide="clipboard-check" class="w-4 h-4"></i>
            <span>Abrir Ficha</span>
          </button>
          <button type="button" id="btn-banner-sound" class="btn-touch bg-black/20 hover:bg-black/30 text-white border border-white/25 min-h-[48px] text-sm rounded-xl">
            <i data-lucide="volume-2" class="w-4 h-4"></i>
            <span>Tocar Alerta</span>
          </button>
        </div>
      </div>
    `
    : '';

  const transitCardsHtml = inTransit
    .map((r) => {
      const meta = STATUS_META[r.status];
      return `
        <article class="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 space-y-3">
          <div class="flex items-start justify-between gap-2">
            <div class="flex items-center gap-3 min-w-0">
              ${
                r.photoBase64
                  ? `<img src="${r.photoBase64}" alt="${esc(r.personName)}" class="w-12 h-12 rounded-full object-cover border border-slate-200 shrink-0" />`
                  : `<div class="w-12 h-12 rounded-full bg-slate-900 text-white font-black text-sm flex items-center justify-center shrink-0">${initials(r.personName)}</div>`
              }
              <div class="min-w-0">
                <h3 class="text-lg font-extrabold text-slate-900 leading-tight truncate">${esc(r.personName)}</h3>
                <p class="text-xs font-semibold text-slate-500 truncate">
                  ${r.nickname ? `"${esc(r.nickname)}" • ` : ''}${esc(r.approachLocation)}
                </p>
              </div>
            </div>
            <span class="shrink-0 text-[11px] font-black uppercase px-2.5 py-1 rounded-full ${meta.solidClass}">
              A caminho
            </span>
          </div>

          <div class="text-sm text-slate-700 space-y-1.5 border-t border-slate-100 pt-2.5">
            <p class="flex items-center gap-2 font-semibold">
              <i data-lucide="bus" class="w-4 h-4 text-orange-600 shrink-0"></i>
              <span class="truncate">${esc(r.busLine || 'Ônibus a informar')} → ${esc(r.dropPoint || 'Casa de Recuperação')}</span>
            </p>
            <p class="flex items-center gap-2 font-semibold">
              <i data-lucide="clock" class="w-4 h-4 text-slate-500 shrink-0"></i>
              <span>Previsão: <strong>${formatTimeHHMM(r.etaAt)}</strong> (<span class="text-orange-700" data-countdown-id="${esc(r.id)}" data-eta="${esc(r.etaAt || '')}">${formatCountdown(r.etaAt)}</span>)</span>
            </p>
          </div>

          <!-- Progresso visual do trajeto -->
          <div class="pt-1 pb-1">
            <div class="route-track">
              <div class="route-track-fill" style="width: ${meta.progress}%"></div>
              <div class="route-track-thumb" style="left: ${meta.progress}%"></div>
            </div>
          </div>

          <div class="grid grid-cols-2 gap-2.5">
            <button type="button" data-open-detail="${esc(r.id)}" class="btn-touch btn-outline min-h-[48px] text-sm rounded-xl">
              <i data-lucide="map-pin" class="w-4 h-4 text-slate-700"></i>
              <span>Ver Ficha</span>
            </button>
            <a href="${buildWhatsAppUrl(r)}" target="_blank" rel="noopener" class="btn-touch btn-outline min-h-[48px] text-sm rounded-xl text-emerald-700 border-emerald-200 bg-emerald-50/50">
              <i data-lucide="message-circle" class="w-4 h-4"></i>
              <span>WhatsApp</span>
            </a>
          </div>
        </article>
      `;
    })
    .join('');

  const arrivedHtml = arrived.length
    ? `
      <div class="space-y-2.5">
        <p class="text-xs font-extrabold uppercase tracking-wider text-purple-700 flex items-center gap-1.5">
          <i data-lucide="map-pin-check" class="w-4 h-4"></i>
          Aguardando desfecho na Casa (${arrived.length})
        </p>
        ${arrived.map((r) => renderCompactRescueCard(r)).join('')}
      </div>
    `
    : '';

  const conversionPct = rescues.length ? Math.round((welcomedTotal / rescues.length) * 100) : 0;

  $('#view-home').innerHTML = `
    ${alertBannerHtml}

    <!-- Ações Rápidas (inspiradas no mockup) -->
    <div class="space-y-2.5">
      <p class="text-xs font-extrabold uppercase tracking-wider text-slate-500 px-0.5">Ações Rápidas</p>
      <button type="button" id="btn-home-new-rescue" class="btn-touch btn-primary w-full text-lg tracking-wide">
        <i data-lucide="user-plus" class="w-6 h-6"></i>
        <span>NOVO RESGATE</span>
      </button>

      <div class="grid grid-cols-2 gap-2.5">
        <button type="button" id="btn-quick-transit" class="btn-touch btn-navy text-sm px-2.5">
          <i data-lucide="bus" class="w-5 h-5 shrink-0"></i>
          <span>EM TRÂNSITO (${inTransit.length})</span>
        </button>
        <button type="button" id="btn-quick-welcomed" class="btn-touch btn-emerald text-sm px-2.5">
          <i data-lucide="home" class="w-5 h-5 shrink-0"></i>
          <span>ACOLHIDOS (${welcomedToday.length})</span>
        </button>
      </div>
    </div>

    ${arrivedHtml}

    <!-- Resgates em andamento -->
    <div class="space-y-2.5">
      <div class="flex items-center justify-between px-0.5">
        <p class="text-xs font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-2">
          <span class="w-2.5 h-2.5 rounded-full bg-orange-500"></span>
          Resgates em Andamento (${inTransit.length})
        </p>
        <button type="button" data-go-tab="rescues" class="text-xs font-bold text-orange-600">Ver todos</button>
      </div>
      ${
        transitCardsHtml ||
        `<div class="bg-white rounded-2xl border border-slate-200 p-5 text-center text-slate-500 text-sm font-medium">
          Nenhum irmão no ônibus agora. Toque em <strong>NOVO RESGATE</strong> para cadastrar uma abordagem.
        </div>`
      }
    </div>

    <!-- Resumo do Mês -->
    <div class="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 space-y-2.5">
      <div class="flex items-center justify-between">
        <p class="text-xs font-extrabold uppercase tracking-wider text-slate-500">Acolhimentos do Mês</p>
        <span class="text-xs font-black text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">${conversionPct}% acolhidos</span>
      </div>
      <div class="flex items-baseline gap-2 flex-wrap">
        <span class="text-2xl font-black text-slate-900">${rescues.length}</span>
        <span class="text-sm font-semibold text-slate-600">resgates registrados</span>
        <span class="text-slate-300">&bull;</span>
        <span class="text-sm font-bold text-slate-800">${activeCount} em acompanhamento</span>
      </div>
      <div class="cost-bar-track">
        <div class="cost-bar-fill bg-gradient-to-r from-sky-600 to-emerald-500" style="width: ${conversionPct}%"></div>
      </div>
    </div>

    <!-- Atalhos de Apoio e Emergência -->
    <div class="space-y-2">
      <p class="text-xs font-extrabold uppercase tracking-wider text-slate-500 px-0.5">Apoio Rápido &amp; Emergência</p>
      <div class="grid grid-cols-3 gap-2">
        <a href="tel:192" class="bg-white rounded-2xl border border-red-200 p-3 text-center shadow-sm active:scale-95 transition">
          <span class="text-xl block">🚑</span>
          <span class="text-xs font-extrabold text-red-700">SAMU 192</span>
        </a>
        <button type="button" id="btn-home-duty" class="bg-white rounded-2xl border border-slate-200 p-3 text-center shadow-sm active:scale-95 transition">
          <span class="text-xl block">📞</span>
          <span class="text-xs font-extrabold text-slate-800">Plantão</span>
        </button>
        <button type="button" id="btn-home-prayer" class="bg-white rounded-2xl border border-emerald-200 p-3 text-center shadow-sm active:scale-95 transition">
          <span class="text-xl block">🙏</span>
          <span class="text-xs font-extrabold text-emerald-700">Pedir Oração</span>
        </button>
      </div>
    </div>
  `;

  $('#btn-home-new-rescue')?.addEventListener('click', openNewRescueModal);
  $('#btn-home-duty')?.addEventListener('click', () => openChurchContactPicker('duty', churches));
  $('#btn-home-prayer')?.addEventListener('click', () => openChurchContactPicker('prayer', churches));
  $('#btn-banner-sound')?.addEventListener('click', () => {
    playArrivalChime();
    showToast('Alerta sonoro tocado para a Casa de Recuperação!', 'warning');
  });
  $('#btn-quick-transit')?.addEventListener('click', () => {
    ui.rescuesFilter = 'NO_ONIBUS';
    switchTab('rescues');
  });
  $('#btn-quick-welcomed')?.addEventListener('click', () => {
    ui.rescuesFilter = 'ACOLHIDO';
    switchTab('rescues');
  });
  bindDynamicCardHandlers('#view-home');
}

function renderCompactRescueCard(r, { showWhatsApp = false } = {}) {
  const meta = STATUS_META[r.status] || STATUS_META.ABORDAGEM;
  return `
    <article class="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-sm space-y-2.5">
      <div data-open-detail="${esc(r.id)}" class="flex items-center gap-3 cursor-pointer active:scale-[0.99] transition">
        ${
          r.photoBase64
            ? `<img src="${r.photoBase64}" alt="${esc(r.personName)}" class="w-12 h-12 rounded-full object-cover border border-slate-200 shrink-0" />`
            : `<div class="w-12 h-12 rounded-full bg-slate-800 text-white font-black text-sm flex items-center justify-center shrink-0">${initials(r.personName)}</div>`
        }
        <div class="flex-1 min-w-0">
          <div class="flex items-center justify-between gap-2">
            <h3 class="text-base font-extrabold text-slate-900 truncate">${esc(r.personName)}</h3>
            <span class="shrink-0 text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${meta.badgeClass}">
              ${esc(meta.shortLabel)}
            </span>
          </div>
          <p class="text-xs font-semibold text-slate-500 truncate mt-0.5">
            📍 ${esc(r.approachLocation)}${r.nickname ? ` • "${esc(r.nickname)}"` : ''}
          </p>
          <p class="text-[11px] font-semibold text-slate-400 truncate mt-0.5">
            👤 ${esc(r.missionaryName || 'Equipe')}${r.welcomerName ? ` • 🏠 ${esc(r.welcomerName)}` : ''}
          </p>
          <p class="text-xs font-semibold mt-1 ${r.status === 'NO_ONIBUS' ? 'text-orange-700' : 'text-slate-400'}">
            ${
              r.status === 'NO_ONIBUS'
                ? `🚌 ${esc(r.busLine || 'Ônibus')} • <span data-countdown-id="${esc(r.id)}" data-eta="${esc(r.etaAt || '')}">${formatCountdown(r.etaAt)}</span>`
                : `🕒 Atualizado ${formatShortDate(r.updatedAt)} às ${formatTimeHHMM(r.updatedAt)}`
            }
          </p>
        </div>
        <i data-lucide="chevron-right" class="w-5 h-5 text-slate-400 shrink-0"></i>
      </div>
      ${
        showWhatsApp
          ? `
        <a href="${buildWhatsAppUrl(r)}" target="_blank" rel="noopener" class="btn-touch btn-outline min-h-[44px] w-full text-xs font-extrabold rounded-xl text-emerald-700 border-emerald-200 bg-emerald-50/70">
          <i data-lucide="message-circle" class="w-4 h-4"></i>
          <span>Enviar detalhes de ${esc(r.personName.split(' ')[0])} no WhatsApp</span>
        </a>
      `
          : ''
      }
    </article>
  `;
}

// ----------------------------------------------------------------------------
// ABA: TODOS OS RESGATADOS (Busca + Filtros com Contagem + Resumo WhatsApp)
// ----------------------------------------------------------------------------
async function renderRescuesView() {
  const allRescues = await getResgates({ status: 'ALL', search: ui.rescuesSearch });
  const counts = {
    ALL: allRescues.length,
    NO_ONIBUS: 0,
    ABORDAGEM: 0,
    CHEGOU: 0,
    ACOLHIDO: 0,
    NAO_CHEGOU: 0,
    EVADIU: 0,
  };
  allRescues.forEach((r) => {
    if (counts[r.status] !== undefined) counts[r.status] += 1;
  });

  const filters = [
    { key: 'ALL', label: `Todos (${counts.ALL})` },
    { key: 'NO_ONIBUS', label: `A caminho (${counts.NO_ONIBUS})` },
    { key: 'ABORDAGEM', label: `Abordagem (${counts.ABORDAGEM})` },
    { key: 'CHEGOU', label: `Chegou (${counts.CHEGOU})` },
    { key: 'ACOLHIDO', label: `Acolhidos (${counts.ACOLHIDO})` },
    { key: 'NAO_CHEGOU', label: `Não chegaram (${counts.NAO_CHEGOU})` },
    { key: 'EVADIU', label: `Evadiram (${counts.EVADIU})` },
  ];

  const list =
    ui.rescuesFilter === 'ALL'
      ? allRescues
      : allRescues.filter((r) => r.status === ui.rescuesFilter);

  const summaryLabelMap = {
    ALL: `Enviar resumo de Todos (${counts.ALL}) no WhatsApp`,
    NO_ONIBUS: `Enviar A caminho (${counts.NO_ONIBUS}) no WhatsApp`,
    ABORDAGEM: `Enviar Abordagem (${counts.ABORDAGEM}) no WhatsApp`,
    CHEGOU: `Enviar Chegou (${counts.CHEGOU}) no WhatsApp`,
    ACOLHIDO: `Enviar Acolhidos (${counts.ACOLHIDO}) no WhatsApp`,
    NAO_CHEGOU: `Enviar Não chegaram (${counts.NAO_CHEGOU}) no WhatsApp`,
    EVADIU: `Enviar Evadiram (${counts.EVADIU}) no WhatsApp`,
  };

  $('#view-rescues').innerHTML = `
    <div class="flex items-center justify-between gap-2">
      <div>
        <h2 class="text-xl font-black text-slate-900">Todos os Resgatados</h2>
        <p class="text-xs font-semibold text-slate-500">${list.length} ficha(s) exibida(s)</p>
      </div>
      <button type="button" id="btn-rescues-new" class="btn-touch btn-primary min-h-[46px] px-3.5 text-sm rounded-xl">
        <i data-lucide="plus" class="w-4 h-4"></i>
        <span>Novo</span>
      </button>
    </div>

    <!-- Busca instantânea -->
    <div class="relative">
      <i data-lucide="search" class="w-5 h-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2"></i>
      <input
        id="rescues-search-input"
        type="search"
        value="${esc(ui.rescuesSearch)}"
        placeholder="Buscar por nome, apelido, local ou linha..."
        class="input-touch pl-11"
      />
    </div>

    <!-- Filtros por status com contagem -->
    <div class="flex gap-2 overflow-x-auto no-scrollbar pb-1">
      ${filters
        .map(
          (f) => `
          <button type="button" data-filter-status="${f.key}" class="chip ${ui.rescuesFilter === f.key ? 'active' : ''}">
            ${esc(f.label)}
          </button>
        `
        )
        .join('')}
    </div>

    <!-- Botão de Resumo WhatsApp para o filtro selecionado -->
    <a href="${buildWhatsAppSummaryUrl(allRescues, ui.rescuesFilter)}" target="_blank" rel="noopener" class="btn-touch btn-whatsapp w-full min-h-[50px] text-sm rounded-xl">
      <i data-lucide="message-circle" class="w-5 h-5"></i>
      <span>${esc(summaryLabelMap[ui.rescuesFilter] || 'Enviar resumo no WhatsApp')}</span>
    </a>

    <!-- Lista -->
    <div class="space-y-2.5">
      ${
        list.length
          ? list.map((r) => renderCompactRescueCard(r, { showWhatsApp: true })).join('')
          : `<div class="bg-white rounded-2xl border border-slate-200 p-6 text-center text-slate-500 text-sm font-semibold">
              Nenhuma ficha encontrada para este filtro.
            </div>`
      }
    </div>
  `;

  $('#btn-rescues-new')?.addEventListener('click', openNewRescueModal);
  const searchEl = $('#rescues-search-input');
  searchEl?.addEventListener('input', (e) => {
    ui.rescuesSearch = e.target.value;
    renderRescuesView().then(() => {
      const next = $('#rescues-search-input');
      if (next) {
        next.focus();
        next.setSelectionRange(next.value.length, next.value.length);
      }
    });
  });
  $$('[data-filter-status]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ui.rescuesFilter = btn.dataset.filterStatus;
      renderRescuesView();
    });
  });
  bindDynamicCardHandlers('#view-rescues');
}

// ----------------------------------------------------------------------------
// ABA: CUSTOS DA MISSÃO
// ----------------------------------------------------------------------------
async function renderCostsView() {
  const allCosts = await getCustos();
  const filteredCosts = await getCustos({
    missionaryId: ui.costFilterMissionary,
    category: ui.costFilterCategory,
  });
  const rescues = await getResgates();
  const users = await getUsers();
  const userMap = Object.fromEntries(users.map((u) => [u.id, u.name]));
  const rescueMap = Object.fromEntries(rescues.map((r) => [r.id, r.personName]));

  const totalMonthCents = allCosts.reduce((acc, c) => acc + c.amountCents, 0);
  const welcomedCount = rescues.filter((r) => r.status === 'ACOLHIDO').length || 1;
  const avgPerWelcomedCents = Math.round(totalMonthCents / welcomedCount);

  const byCat = {};
  Object.keys(COST_CATEGORIES).forEach((k) => {
    byCat[k] = 0;
  });
  allCosts.forEach((c) => {
    byCat[c.category] = (byCat[c.category] || 0) + c.amountCents;
  });
  const maxCatCents = Math.max(...Object.values(byCat), 1);

  $('#view-costs').innerHTML = `
    <!-- Resumo no topo -->
    <div class="bg-[#0F172A] text-white rounded-2xl p-4 shadow-md space-y-3">
      <p class="text-xs font-extrabold uppercase tracking-wider text-amber-400">Resumo Financeiro da Missão</p>
      <div class="grid grid-cols-2 gap-3">
        <div class="bg-white/10 rounded-xl p-3">
          <p class="text-xs text-slate-300 font-semibold">Total Gasto no Mês</p>
          <p class="text-xl font-black mt-0.5">${formatBRL(totalMonthCents)}</p>
        </div>
        <div class="bg-emerald-500/20 border border-emerald-400/30 rounded-xl p-3">
          <p class="text-xs text-emerald-200 font-semibold">Média / Irmão Acolhido</p>
          <p class="text-xl font-black text-emerald-300 mt-0.5">${formatBRL(avgPerWelcomedCents)}</p>
        </div>
      </div>

      <!-- Gráfico de barras CSS por categoria -->
      <div class="space-y-2 pt-1">
        ${Object.values(COST_CATEGORIES)
          .map((cat) => {
            const val = byCat[cat.key] || 0;
            const pct = Math.round((val / maxCatCents) * 100);
            return `
              <div class="space-y-1">
                <div class="flex items-center justify-between text-xs font-semibold">
                  <span>${cat.emoji} ${cat.label}</span>
                  <span>${formatBRL(val)}</span>
                </div>
                <div class="cost-bar-track bg-white/15">
                  <div class="cost-bar-fill" style="width: ${pct}%; background: ${cat.color === '#0F172A' ? '#38BDF8' : cat.color};"></div>
                </div>
              </div>
            `;
          })
          .join('')}
      </div>
    </div>

    <!-- Atalhos rápidos para registrar gasto -->
    <div class="space-y-2">
      <p class="text-xs font-extrabold uppercase tracking-wider text-slate-500 px-0.5">Lançamento Rápido por Categoria</p>
      <div class="grid grid-cols-2 gap-2">
        ${Object.values(COST_CATEGORIES)
          .map(
            (cat) => `
            <button type="button" data-quick-cost="${cat.key}" class="btn-touch btn-outline min-h-[52px] justify-start text-sm px-3 rounded-xl">
              <span class="text-lg">${cat.emoji}</span>
              <span class="truncate">${cat.label}</span>
            </button>
          `
          )
          .join('')}
      </div>
    </div>

    <!-- Filtros -->
    <div class="grid grid-cols-2 gap-2">
      <select id="cost-filter-cat" class="input-touch min-h-[46px] py-2 text-sm">
        <option value="ALL">Todas categorias</option>
        ${Object.values(COST_CATEGORIES)
          .map((c) => `<option value="${c.key}" ${ui.costFilterCategory === c.key ? 'selected' : ''}>${c.emoji} ${c.label}</option>`)
          .join('')}
      </select>
      <select id="cost-filter-user" class="input-touch min-h-[46px] py-2 text-sm">
        <option value="ALL">Todos missionários</option>
        ${users
          .map((u) => `<option value="${esc(u.id)}" ${ui.costFilterMissionary === u.id ? 'selected' : ''}>${esc(u.name.split(' ').slice(0, 2).join(' '))}</option>`)
          .join('')}
      </select>
    </div>

    <!-- Histórico -->
    <div class="space-y-2">
      <p class="text-xs font-extrabold uppercase tracking-wider text-slate-500 px-0.5">Lançamentos (${filteredCosts.length})</p>
      ${
        filteredCosts.length
          ? filteredCosts
              .map((c) => {
                const cat = COST_CATEGORIES[c.category] || COST_CATEGORIES.OUTROS;
                const linkedPerson = c.rescueId ? rescueMap[c.rescueId] : null;
                return `
                  <div class="bg-white rounded-2xl border border-slate-200 p-3.5 flex items-center gap-3">
                    <div class="w-11 h-11 rounded-xl bg-slate-100 flex items-center justify-center text-xl shrink-0">${cat.emoji}</div>
                    <div class="flex-1 min-w-0">
                      <p class="text-sm font-extrabold text-slate-900 truncate">${esc(c.description)}</p>
                      <p class="text-xs font-semibold text-slate-500 truncate">
                        ${esc(userMap[c.missionaryId] || 'Equipe')} &bull; ${c.incurredOn.split('-').reverse().join('/')}${linkedPerson ? ` • ${esc(linkedPerson)}` : ''}
                      </p>
                    </div>
                    <div class="text-right shrink-0">
                      <p class="text-sm font-black text-slate-900">${formatBRL(c.amountCents)}</p>
                      <button type="button" data-del-cost="${esc(c.id)}" class="text-[11px] font-bold text-red-600 mt-0.5">Remover</button>
                    </div>
                  </div>
                `;
              })
              .join('')
          : `<div class="bg-white rounded-2xl border border-slate-200 p-5 text-center text-sm text-slate-500 font-semibold">Nenhum gasto neste filtro.</div>`
      }
    </div>
  `;

  $$('[data-quick-cost]').forEach((btn) => {
    btn.addEventListener('click', () => openNewCostModal(btn.dataset.quickCost));
  });
  $('#cost-filter-cat')?.addEventListener('change', (e) => {
    ui.costFilterCategory = e.target.value;
    renderCostsView();
  });
  $('#cost-filter-user')?.addEventListener('change', (e) => {
    ui.costFilterMissionary = e.target.value;
    renderCostsView();
  });
  $$('[data-del-cost]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await deleteCusto(btn.dataset.delCost);
      showToast('Lançamento removido.', 'info');
      renderCostsView();
    });
  });
}

// ----------------------------------------------------------------------------
// ABA: ADMIN (Exclusiva do Admin — Relatórios por Período, Ranking, Usuários, Backup)
// ----------------------------------------------------------------------------
function getAdminDateRange() {
  const now = new Date();
  const fmt = (d) => d.toISOString().slice(0, 10);
  if (ui.adminPeriod === 'TODAY') {
    const today = fmt(now);
    return { start: today, end: today, label: 'Hoje' };
  }
  if (ui.adminPeriod === 'WEEK') {
    const start = new Date(now);
    start.setDate(start.getDate() - 6);
    return { start: fmt(start), end: fmt(now), label: 'Últimos 7 dias' };
  }
  if (ui.adminPeriod === 'MONTH') {
    const start = new Date(now.getFullYear(), now.getMonth(), 1);
    return { start: fmt(start), end: fmt(now), label: 'Este mês' };
  }
  if (ui.adminPeriod === 'CUSTOM') {
    return {
      start: ui.adminStartDate || '',
      end: ui.adminEndDate || '',
      label: 'Período personalizado',
    };
  }
  return { start: '', end: '', label: 'Todo o histórico' };
}

async function fillChurchAddressFromCep(cepSelector, addressSelector, citySelector, stateSelector, neighborhoodSelector) {
  const input = $(cepSelector);
  const cep = String(input?.value || '').replace(/\D/g, '');
  if (cep.length !== 8) return;
  input.value = cep.slice(0, 5) + '-' + cep.slice(5);
  try {
    const response = await fetch(`https://viacep.com.br/ws/${cep}/json/`);
    const data = await response.json();
    if (data.erro) throw new Error('CEP não encontrado.');
    const address = data.logradouro || '';
    $(addressSelector).value = address;
    $(neighborhoodSelector).value = data.bairro || '';
    $(citySelector).value = data.localidade || '';
    $(stateSelector).value = data.uf || '';
    $(addressSelector).focus();
  } catch (err) {
    showToast(err.message || 'Não foi possível consultar o CEP.', 'warning');
  }
}

function openChurchModal(church = null) {
  $('#church-modal-id').value = church?.id || '';
  $('#church-modal-title').textContent = church ? 'Editar Igreja/Casa' : 'Nova Igreja/Casa';
  $('#modal-church-cep').value = church?.cep || '';
  $('#modal-church-name').value = church?.name || '';
  $('#modal-church-address').value = church?.address || '';
  $('#modal-church-number').value = church?.addressNumber || '';
  $('#modal-church-complement').value = church?.addressComplement || '';
  $('#modal-church-neighborhood').value = church?.neighborhood || '';
  $('#modal-church-city').value = church?.city || '';
  $('#modal-church-state').value = church?.state || '';
  $('#modal-church-phone').value = church?.phone || '';
  $('#modal-church-whatsapp').value = church?.whatsapp || '';
  $('#modal-church-contact-name').value = church?.contactName || '';
  $('#modal-church-contact-phone').value = church?.contactPhone || '';
  openSheet('modal-church');
}

async function renderAdminView() {
  const allRescues = await getResgates();
  const allCosts = await getCustos();
  const users = await getUsers();
  const church = await getChurchSettings();
  const churches = await getChurches();
  const accessRequests = await getAccessRequests();
  const canDeleteRecords = getCurrentUser()?.id === 'u-adm-1' || getCurrentUser()?.username === 'admin';
  const userMap = Object.fromEntries(users.map((u) => [u.id, u]));

  const range = getAdminDateRange();
  const inRange = (iso) => {
    const d = String(iso || '').slice(0, 10);
    if (range.start && d < range.start) return false;
    if (range.end && d > range.end) return false;
    return true;
  };

  const rescues = allRescues.filter((r) => inRange(r.createdAt));
  const costs = allCosts.filter((c) => inRange(c.incurredOn));

  const counts = {};
  Object.keys(STATUS_META).forEach((k) => {
    counts[k] = 0;
  });
  rescues.forEach((r) => {
    counts[r.status] = (counts[r.status] || 0) + 1;
  });
  const total = rescues.length;
  const conversion = total ? Math.round(((counts.ACOLHIDO || 0) / total) * 100) : 0;
  const totalCostCents = costs.reduce((acc, c) => acc + c.amountCents, 0);

  // Ranking por usuário (quem mais trouxe irmãos / acolheu no período)
  const statsByUser = {};
  users.forEach((u) => {
    statsByUser[u.id] = {
      user: u,
      rescued: 0,
      welcomed: 0,
      welcomedAsHost: 0,
      costsCents: 0,
    };
  });
  rescues.forEach((r) => {
    if (r.missionaryId && statsByUser[r.missionaryId]) {
      statsByUser[r.missionaryId].rescued += 1;
      if (r.status === 'ACOLHIDO') statsByUser[r.missionaryId].welcomed += 1;
    }
    if (r.welcomerId && statsByUser[r.welcomerId] && r.status === 'ACOLHIDO') {
      statsByUser[r.welcomerId].welcomedAsHost += 1;
    }
  });
  costs.forEach((c) => {
    if (c.missionaryId && statsByUser[c.missionaryId]) {
      statsByUser[c.missionaryId].costsCents += c.amountCents;
    }
  });

  const ranking = Object.values(statsByUser).sort((a, b) => {
    if (b.rescued !== a.rescued) return b.rescued - a.rescued;
    return b.welcomedAsHost - a.welcomedAsHost;
  });
  const maxBrought = Math.max(...ranking.map((x) => x.rescued), 1);

  const medals = ['🥇', '🥈', '🥉'];
  const periods = [
    { key: 'TODAY', label: 'Hoje' },
    { key: 'WEEK', label: '7 dias' },
    { key: 'MONTH', label: 'Este mês' },
    { key: 'ALL', label: 'Tudo' },
    { key: 'CUSTOM', label: 'Período' },
  ];

  $('#view-admin').innerHTML = `
    <div class="bg-white rounded-2xl border border-amber-200 shadow-sm p-4 space-y-3">
      <div class="flex items-center justify-between gap-3"><div><h3 class="text-base font-extrabold text-slate-900">Solicitações de acesso</h3><p class="text-xs font-semibold text-slate-500">Rascunhos aguardando sua aprovação</p></div><span class="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-black text-amber-800">${accessRequests.filter((r) => r.status === 'PENDING').length} pendente(s)</span></div>
      <div class="space-y-2">${accessRequests.length ? accessRequests.map((r) => { const p = r.payload || {}; const c = p.church || {}; const u = p.user || {}; return `<div class="rounded-xl border ${r.status === 'PENDING' ? 'border-amber-200 bg-amber-50/60' : 'border-slate-200 bg-slate-50'} p-3 space-y-2"><div><p class="text-sm font-extrabold text-slate-900">${esc(r.requester_name || p.requesterName)}</p><p class="text-xs font-semibold text-slate-600">${esc(c.name)} • ${esc(u.email)} • ${esc(ROLE_META[u.role]?.label || u.role)}</p><p class="text-[11px] text-slate-500">${esc(c.address)}, ${esc(c.city || '')} • enviado em ${formatShortDate(r.created_at)}</p></div>${r.status === 'PENDING' ? `<div class="flex gap-2"><button type="button" data-approve-access="${esc(r.id)}" class="flex-1 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-extrabold text-white">Aprovar e ativar</button><button type="button" data-reject-access="${esc(r.id)}" class="rounded-lg border border-red-200 bg-white px-3 py-2 text-xs font-extrabold text-red-700">Recusar</button></div>` : `<span class="text-xs font-black ${r.status === 'APPROVED' ? 'text-emerald-700' : 'text-red-700'}">${r.status === 'APPROVED' ? 'APROVADA / ATIVADA' : 'RECUSADA'}</span>`}</div>`; }).join('') : '<p class="text-sm font-semibold text-slate-500">Nenhuma solicitação recebida.</p>'}</div>
    </div>
    <!-- Filtros de Período -->
    <div class="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 space-y-3">
      <div class="flex items-center justify-between">
        <div>
          <h2 class="text-lg font-black text-slate-900">Painel da Liderança</h2>
          <p class="text-xs font-semibold text-slate-500">Relatório: <strong>${esc(range.label)}</strong></p>
        </div>
        <span class="text-2xl font-black text-emerald-600">${conversion}%</span>
      </div>

      <div class="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        ${periods
          .map(
            (p) => `<button type="button" data-admin-period="${p.key}" class="chip min-h-[38px] text-xs px-3 ${ui.adminPeriod === p.key ? 'active' : ''}">${p.label}</button>`
          )
          .join('')}
      </div>

      ${
        ui.adminPeriod === 'CUSTOM'
          ? `
        <div class="grid grid-cols-2 gap-2 pt-1">
          <div>
            <label class="text-[11px] font-bold text-slate-500 block mb-1">Data inicial</label>
            <input id="admin-start-date" type="date" value="${esc(ui.adminStartDate)}" class="input-touch min-h-[44px] py-1.5 text-sm" />
          </div>
          <div>
            <label class="text-[11px] font-bold text-slate-500 block mb-1">Data final</label>
            <input id="admin-end-date" type="date" value="${esc(ui.adminEndDate)}" class="input-touch min-h-[44px] py-1.5 text-sm" />
          </div>
        </div>
      `
          : ''
      }

      <div class="cost-bar-track h-3">
        <div class="cost-bar-fill bg-emerald-600" style="width: ${conversion}%"></div>
      </div>

      <div class="grid grid-cols-4 gap-1.5 pt-1 text-center">
        <div class="bg-slate-50 rounded-xl p-2 border border-slate-200">
          <p class="text-base font-black text-slate-900">${total}</p>
          <p class="text-[10px] font-bold text-slate-600">Total</p>
        </div>
        <div class="bg-orange-50 rounded-xl p-2 border border-orange-100">
          <p class="text-base font-black text-orange-700">${counts.NO_ONIBUS}</p>
          <p class="text-[10px] font-bold text-orange-800">Ônibus</p>
        </div>
        <div class="bg-emerald-50 rounded-xl p-2 border border-emerald-100">
          <p class="text-base font-black text-emerald-700">${counts.ACOLHIDO}</p>
          <p class="text-[10px] font-bold text-emerald-800">Acolhidos</p>
        </div>
        <div class="bg-sky-50 rounded-xl p-2 border border-sky-100">
          <p class="text-[13px] font-black text-sky-800 leading-tight pt-0.5">${formatBRL(totalCostCents).replace(',00', '')}</p>
          <p class="text-[10px] font-bold text-sky-700">Custos</p>
        </div>
      </div>
    </div>

    <!-- Ranking de Usuários -->
    <div class="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 space-y-3">
      <div class="flex items-center justify-between">
        <h3 class="text-base font-extrabold text-slate-900">🏆 Ranking da Equipe</h3>
        <span class="text-[11px] font-bold text-slate-500">${esc(range.label)}</span>
      </div>
      <div class="space-y-2.5">
        ${ranking
          .map((item, idx) => {
            const pct = Math.round((item.rescued / maxBrought) * 100);
            const conv = item.rescued ? Math.round((item.welcomed / item.rescued) * 100) : 0;
            return `
              <div class="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                <div class="flex items-center justify-between gap-2">
                  <p class="text-sm font-extrabold text-slate-900 truncate">
                    ${medals[idx] || `#${idx + 1}`} ${esc(item.user.name)}
                    <span class="text-[11px] font-semibold text-slate-500">(${esc(ROLE_META[item.user.role]?.label || item.user.role)})</span>
                  </p>
                  <span class="text-xs font-black text-orange-700 shrink-0">${item.rescued} resgate(s)</span>
                </div>
                <div class="cost-bar-track h-2">
                  <div class="cost-bar-fill bg-orange-500" style="width: ${item.rescued ? Math.max(pct, 6) : 0}%"></div>
                </div>
                <p class="text-[11px] font-semibold text-slate-500 flex items-center justify-between">
                  <span>✅ ${item.welcomed} acolhido(s) (${conv}%) &bull; 🏠 ${item.welcomedAsHost} recepção(ões)</span>
                  <span>${formatBRL(item.costsCents)}</span>
                </p>
              </div>
            `;
          })
          .join('')}
      </div>
    </div>

    <!-- Prestação de Contas & Backup -->
    <div class="space-y-2">
      <button type="button" id="btn-export-csv" class="btn-touch btn-navy w-full">
        <i data-lucide="download" class="w-5 h-5"></i>
        <span>Exportar Relatório CSV (${esc(range.label)})</span>
      </button>

      <div class="grid grid-cols-2 gap-2">
        <button type="button" id="btn-backup-export" class="btn-touch btn-outline min-h-[48px] text-xs rounded-xl">
          <i data-lucide="archive" class="w-4 h-4"></i>
          <span>Backup JSON</span>
        </button>
        <label class="btn-touch btn-outline min-h-[48px] text-xs rounded-xl cursor-pointer">
          <i data-lucide="upload" class="w-4 h-4"></i>
          <span>Restaurar JSON</span>
          <input id="input-backup-import" type="file" accept="application/json,.json" class="hidden" />
        </label>
      </div>

      ${
        ui.deferredInstallPrompt
          ? `<button type="button" id="btn-install-pwa" class="btn-touch btn-emerald w-full">
              <i data-lucide="smartphone" class="w-5 h-5"></i>
              <span>Instalar Rota da Fé no Celular</span>
            </button>`
          : ''
      }
    </div>

    <!-- Gestão de Equipe (Exclusiva Admin) -->
    <div class="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 space-y-3">
      <div class="flex items-center justify-between">
        <h3 class="text-base font-extrabold text-slate-900">Usuários (${users.length})</h3>
        <button type="button" id="btn-open-new-user" class="text-xs font-extrabold text-orange-600 bg-orange-50 border border-orange-200 px-3 py-1.5 rounded-full">
          + Novo Usuário
        </button>
      </div>
      <div class="space-y-2">
        ${users
          .map(
            (u) => `
            <div class="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
              <div class="flex items-center gap-3">
                <div class="w-10 h-10 rounded-full ${u.active ? 'bg-slate-900' : 'bg-slate-400'} text-white text-xs font-black flex items-center justify-center shrink-0">
                  ${initials(u.name)}
                </div>
                <div class="flex-1 min-w-0">
                  <p class="text-sm font-extrabold text-slate-900 truncate">
                    ${esc(u.name)}
                    ${!u.active ? '<span class="ml-1 text-[10px] font-black text-red-600 uppercase">INATIVO</span>' : ''}
                  </p>
                  <p class="text-xs font-medium text-slate-500 truncate">${esc(ROLE_META[u.role]?.label || u.role)} • login: <strong>${esc(u.username || u.email)}</strong></p>
                </div>
              </div>
              <div class="flex gap-2">
                <button type="button" data-edit-user="${esc(u.id)}" class="text-[11px] font-bold px-2.5 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700">
                  Editar
                </button>
                <button type="button" data-reset-pass="${esc(u.id)}" data-user-name="${esc(u.name)}" class="text-[11px] font-bold px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 text-slate-700">
                  Trocar senha
                </button>
                ${
                  u.username !== 'admin'
                    ? `<button type="button" data-toggle-user="${esc(u.id)}" class="text-[11px] font-bold px-2.5 py-1.5 rounded-lg ${u.active ? 'bg-red-50 text-red-700 border border-red-200' : 'bg-emerald-50 text-emerald-700 border border-emerald-200'}">
                        ${u.active ? 'Desativar' : 'Reativar'}
                      </button>${canDeleteRecords ? `<button type="button" data-delete-user="${esc(u.id)}" class="text-[11px] font-bold px-2.5 py-1.5 rounded-lg bg-red-50 text-red-700 border border-red-200">Excluir</button>` : ''}`
                    : `<span class="text-[11px] font-bold text-slate-400 py-1.5 px-1">Admin principal</span>`
                }
              </div>
            </div>
          `
          )
          .join('')}
      </div>
    </div>

    <div class="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 space-y-3">
      <div class="flex items-center justify-between gap-3">
        <h3 class="text-base font-extrabold text-slate-900">Igrejas/Casas de Acolhimento (${churches.length})</h3>
        <button type="button" id="btn-open-new-church" class="text-xs font-extrabold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-full whitespace-nowrap">
          + Nova Igreja/Casa
        </button>
      </div>
      <div class="space-y-2">
        ${churches.map((c) => `<div class="flex items-center gap-3 rounded-xl bg-slate-50 border border-slate-200 p-3"><div class="w-9 h-9 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0"><i data-lucide="church" class="w-4 h-4"></i></div><div class="min-w-0 flex-1"><p class="text-sm font-extrabold text-slate-900 truncate">${esc(c.name)}</p><p class="text-xs font-semibold text-slate-500 truncate">${esc(c.city || c.address || 'Endereço não informado')}${c.state ? ` / ${esc(c.state)}` : ''}</p></div><button type="button" data-edit-church="${esc(c.id)}" class="text-xs font-bold text-slate-600 bg-white border border-slate-300 px-2.5 py-1.5 rounded-lg">Editar</button>${canDeleteRecords ? `<button type="button" data-delete-church="${esc(c.id)}" class="text-xs font-bold text-red-700 bg-red-50 border border-red-200 px-2.5 py-1.5 rounded-lg">Excluir</button>` : ''}</div>`).join('')}
      </div>
    </div>

    <div class="hidden">
    <!-- Igreja / Casa de Acolhimento -->
    <div class="bg-white rounded-2xl border border-emerald-200 shadow-sm p-4 space-y-3">
      <div class="flex items-center gap-2">
        <div class="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
          <i data-lucide="church" class="w-5 h-5"></i>
        </div>
        <div>
          <h3 class="text-base font-extrabold text-slate-900">Igreja padrão / Casa de Acolhimento</h3>
          <p class="text-xs font-semibold text-slate-500">Destino padrão e contatos usados nos avisos</p>
        </div>
      </div>
      <form id="form-church-settings" class="space-y-2.5">
        <input id="church-cep" required inputmode="numeric" maxlength="9" class="input-touch" value="${esc(church.cep)}" placeholder="CEP — digite primeiro" />
        <input id="church-name" required class="input-touch" value="${esc(church.name)}" placeholder="Nome da igreja" />
        <input id="church-address" required class="input-touch" value="${esc(church.address)}" placeholder="Endereço da igreja / casa de acolhimento" />
        <div class="grid grid-cols-2 gap-2">
          <div class="col-span-2 grid grid-cols-2 gap-2">
          <input id="church-number" inputmode="numeric" pattern="[0-9]*" class="input-touch" value="${esc(church.addressNumber)}" placeholder="Número" />
            <input id="church-complement" class="input-touch" value="${esc(church.addressComplement)}" placeholder="Complemento" />
          </div>
          <input id="church-neighborhood" class="input-touch" value="${esc(church.neighborhood)}" placeholder="Bairro" />
          <input id="church-city" class="input-touch" value="${esc(church.city)}" placeholder="Cidade" />
          <input id="church-state" maxlength="2" class="input-touch" value="${esc(church.state)}" placeholder="UF" />
          <input id="church-phone" type="tel" inputmode="numeric" pattern="[0-9]*" class="input-touch" value="${esc(church.phone)}" placeholder="Telefone fixo — somente números" />
        </div>
        <input id="church-whatsapp" required type="tel" inputmode="numeric" pattern="[0-9]*" class="input-touch" value="${esc(church.whatsapp)}" placeholder="WhatsApp — somente números" />
        <input id="church-contact-name" class="input-touch" value="${esc(church.contactName)}" placeholder="Nome da pessoa responsável" />
        <input id="church-contact-phone" class="input-touch" value="${esc(church.contactPhone)}" placeholder="Telefone do responsável" />
        <button type="submit" class="btn-touch btn-emerald w-full">
          <i data-lucide="save" class="w-5 h-5"></i>
          <span>Salvar dados da igreja</span>
        </button>
      </form>
    </div>

    <div class="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 space-y-3">
      <h3 class="text-base font-extrabold text-slate-900">Minhas igrejas (${churches.length})</h3>
      <div class="space-y-2">
        ${churches.map((c) => `<div class="rounded-xl bg-slate-50 border border-slate-200 p-3"><p class="text-sm font-extrabold text-slate-900">${esc(c.name)}</p><p class="text-xs font-semibold text-slate-500">${esc(c.address)}${c.city ? ` • ${esc(c.city)}` : ''}${c.cep ? ` • CEP ${esc(c.cep)}` : ''}</p><p class="text-xs text-emerald-700 font-bold">WhatsApp: ${esc(c.whatsapp || 'não informado')}</p>${c.contactName ? `<p class="text-xs text-slate-500">Responsável: ${esc(c.contactName)}${c.contactPhone ? ` • ${esc(c.contactPhone)}` : ''}</p>` : ''}</div>`).join('')}
      </div>
      <form id="form-new-church" class="border-t border-slate-200 pt-3 space-y-2.5">
        <p class="text-xs font-extrabold uppercase tracking-wider text-slate-500">Cadastrar outra igreja</p>
        <input id="new-church-cep" required inputmode="numeric" maxlength="9" class="input-touch" placeholder="CEP — digite primeiro" />
        <input id="new-church-name" required class="input-touch" placeholder="Nome da igreja" />
        <input id="new-church-address" required class="input-touch" placeholder="Endereço" />
        <div class="grid grid-cols-2 gap-2"><input id="new-church-number" class="input-touch" placeholder="Número" /><input id="new-church-complement" class="input-touch" placeholder="Complemento" /></div>
        <input id="new-church-neighborhood" class="input-touch" placeholder="Bairro" />
        <div class="grid grid-cols-2 gap-2"><input id="new-church-city" class="input-touch" placeholder="Cidade" /><input id="new-church-state" maxlength="2" class="input-touch" placeholder="UF" /></div>
        <input id="new-church-whatsapp" type="tel" inputmode="numeric" pattern="[0-9]*" class="input-touch" placeholder="WhatsApp — somente números" />
        <input id="new-church-phone" type="tel" inputmode="numeric" pattern="[0-9]*" class="input-touch" placeholder="Telefone fixo — somente números" />
        <input id="new-church-contact-name" class="input-touch" placeholder="Pessoa responsável" />
        <input id="new-church-contact-phone" class="input-touch" placeholder="Telefone do responsável" />
        <button type="submit" class="btn-touch btn-outline w-full"><i data-lucide="plus" class="w-5 h-5"></i><span>Adicionar igreja</span></button>
      </form>
    </div>

    </div>

    <!-- Banco de Dados & Turso -->
    <div class="rounded-2xl bg-slate-900 text-slate-200 p-4 space-y-2">
      <div class="flex items-center gap-2 text-amber-400">
        <i data-lucide="database" class="w-5 h-5"></i>
        <h3 class="text-sm font-extrabold uppercase tracking-wider">Camada de Dados Híbrida</h3>
      </div>
      <p class="text-xs leading-relaxed text-slate-300">
        Conectado diretamente ao <strong>Turso</strong>. Os resgates, usuários, eventos e custos ficam salvos no banco de dados.
      </p>
      <button type="button" id="btn-reset-demo" class="mt-1 text-xs font-bold text-red-300 underline">
        Resetar ambiente de apresentação (manter apenas admin)
      </button>
    </div>
  `;

  $$('[data-admin-period]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ui.adminPeriod = btn.dataset.adminPeriod;
      renderAdminView();
    });
  });
  $('#admin-start-date')?.addEventListener('change', (e) => {
    ui.adminStartDate = e.target.value;
    renderAdminView();
  });
  $('#admin-end-date')?.addEventListener('change', (e) => {
    ui.adminEndDate = e.target.value;
    renderAdminView();
  });

  $$('[data-approve-access]').forEach((btn) => btn.addEventListener('click', async () => {
    if (!window.confirm('Aprovar esta solicitação e ativar a igreja e o usuário?')) return;
    try { await approveAccessRequest(btn.dataset.approveAccess); showToast('Solicitação aprovada e acesso ativado!', 'success'); await renderAdminView(); }
    catch (err) { showToast(err.message, 'error'); }
  }));
  $$('[data-reject-access]').forEach((btn) => btn.addEventListener('click', async () => {
    if (!window.confirm('Recusar esta solicitação?')) return;
    try { await rejectAccessRequest(btn.dataset.rejectAccess); showToast('Solicitação recusada.', 'info'); await renderAdminView(); }
    catch (err) { showToast(err.message, 'error'); }
  }));

  $('#btn-export-csv')?.addEventListener('click', async () => {
    const csv = await exportCsvData({ startDate: range.start, endDate: range.end });
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `rota-da-fe-relatorio-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Relatório CSV exportado!', 'success');
  });

  $('#btn-backup-export')?.addEventListener('click', async () => {
    const json = await exportFullBackupJson();
    const blob = new Blob([json], { type: 'application/json;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `rota-da-fe-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Backup JSON baixado!', 'success');
  });

  $('#input-backup-import')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      await importFullBackupJson(text);
      showToast('Backup restaurado com sucesso!', 'success');
      await updateBellBadge();
      renderAdminView();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  $$('[data-toggle-user]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        const updated = await toggleUserActive(btn.dataset.toggleUser);
        showToast(`${updated.name} ${updated.active ? 'reativado' : 'desativado'}.`, 'info');
        renderAdminView();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  });

  $$('[data-reset-pass]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const np = window.prompt(`Nova senha para ${btn.dataset.userName}:`);
      if (!np) return;
      try {
        await updateUserPassword(btn.dataset.resetPass, np);
        showToast('Senha atualizada com sucesso!', 'success');
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  });

  $('#btn-open-new-user')?.addEventListener('click', () => openSheet('modal-new-user'));

  $('#btn-open-new-church')?.addEventListener('click', () => openChurchModal());
  $$('[data-edit-church]').forEach((button) => {
    button.addEventListener('click', () => openChurchModal(churches.find((c) => c.id === button.dataset.editChurch)));
  });
  $$('[data-delete-church]').forEach((button) => {
    button.addEventListener('click', async () => {
      if (!window.confirm('Excluir esta igreja? A exclusão só será feita se não houver vínculos.')) return;
      try { await deleteChurch(button.dataset.deleteChurch); showToast('Igreja excluída.', 'success'); await renderAdminView(); }
      catch (err) { showToast(err.message, 'error'); }
    });
  });
  $$('[data-delete-user]').forEach((button) => {
    button.addEventListener('click', async () => {
      if (!window.confirm('Excluir este usuário? A exclusão só será feita se não houver vínculos.')) return;
      try { await deleteUser(button.dataset.deleteUser); showToast('Usuário excluído.', 'success'); await renderAdminView(); }
      catch (err) { showToast(err.message, 'error'); }
    });
  });
  const churchModalForm = $('#form-church-modal');
  if (churchModalForm && !churchModalForm.dataset.bound) {
    churchModalForm.dataset.bound = '1';
    $('#modal-church-cep')?.addEventListener('blur', () => fillChurchAddressFromCep('#modal-church-cep', '#modal-church-address', '#modal-church-city', '#modal-church-state', '#modal-church-neighborhood'));
    churchModalForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (churchModalForm.dataset.saving === '1') return;
    churchModalForm.dataset.saving = '1';
    const data = {
      name: $('#modal-church-name').value,
      cep: $('#modal-church-cep').value,
      address: $('#modal-church-address').value,
      addressNumber: $('#modal-church-number').value,
      addressComplement: $('#modal-church-complement').value,
      neighborhood: $('#modal-church-neighborhood').value,
      city: $('#modal-church-city').value,
      state: $('#modal-church-state').value,
      phone: $('#modal-church-phone').value,
      whatsapp: $('#modal-church-whatsapp').value,
      contactName: $('#modal-church-contact-name').value,
      contactPhone: $('#modal-church-contact-phone').value,
    };
    try {
      const churchId = $('#church-modal-id').value;
      if (churchId) await updateChurch(churchId, data);
      else await createChurch(data);
      closeSheet('modal-church');
      showToast('Igreja salva com sucesso!', 'success');
      renderAdminView();
    } catch (err) { showToast(err.message, 'error'); }
    finally { churchModalForm.dataset.saving = '0'; }
    });
  }

  $('#form-church-settings')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const saved = await saveChurchSettings({
        name: $('#church-name').value,
        cep: $('#church-cep').value,
        address: $('#church-address').value,
        addressNumber: $('#church-number').value,
        addressComplement: $('#church-complement').value,
        neighborhood: $('#church-neighborhood').value,
        city: $('#church-city').value,
        state: $('#church-state').value,
        phone: $('#church-phone').value,
        whatsapp: $('#church-whatsapp').value,
        contactName: $('#church-contact-name').value,
        contactPhone: $('#church-contact-phone').value,
      });
      CONFIG.WHATSAPP_PHONE = saved.whatsapp;
      showToast('Dados da igreja salvos!', 'success');
      renderAdminView();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  $('#form-new-church')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    if (form.dataset.saving === '1') return;
    form.dataset.saving = '1';
    try {
      await createChurch({ name: $('#new-church-name').value, cep: $('#new-church-cep').value, address: $('#new-church-address').value, addressNumber: $('#new-church-number').value, addressComplement: $('#new-church-complement').value, neighborhood: $('#new-church-neighborhood').value, city: $('#new-church-city').value, state: $('#new-church-state').value, phone: $('#new-church-phone').value, whatsapp: $('#new-church-whatsapp').value, contactName: $('#new-church-contact-name').value, contactPhone: $('#new-church-contact-phone').value });
      showToast('Igreja adicionada!', 'success');
      renderAdminView();
    } catch (err) { showToast(err.message, 'error'); }
    finally { form.dataset.saving = '0'; }
  });

  $('#church-cep')?.addEventListener('blur', () => fillChurchAddressFromCep('#church-cep', '#church-address', '#church-city', '#church-state', '#church-neighborhood'));
  $('#new-church-cep')?.addEventListener('blur', () => fillChurchAddressFromCep('#new-church-cep', '#new-church-address', '#new-church-city', '#new-church-state', '#new-church-neighborhood'));

  $('#nu-churches').innerHTML = churches.map((c) => `<label class="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold"><input type="checkbox" name="nu-church" value="${esc(c.id)}" class="w-4 h-4 accent-orange-600" /> <span>${esc(c.name)}</span></label>`).join('');

  $$('[data-edit-user]').forEach((button) => {
    button.addEventListener('click', () => {
      const selected = users.find((u) => u.id === button.dataset.editUser);
      if (!selected) return;
      $('#eu-id').value = selected.id;
      $('#eu-name').value = selected.name || '';
      $('#eu-username').value = selected.username || '';
      $('#eu-email').value = selected.email || '';
      $('#eu-role').value = selected.role || 'MISSIONARIO';
      $('#eu-phone').value = selected.phone || '';
      $('#eu-team').value = selected.team || '';
      $('#eu-password').value = '';
      $('#eu-churches').innerHTML = churches.map((c) => `<label class="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold"><input type="checkbox" name="eu-church" value="${esc(c.id)}" class="w-4 h-4 accent-orange-600" ${selected.churchIds?.includes(c.id) ? 'checked' : ''} /> <span>${esc(c.name)}</span></label>`).join('');
      openSheet('modal-edit-user');
    });
  });

  $('#form-edit-user')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const updated = await updateUser($('#eu-id').value, { name: $('#eu-name').value, username: $('#eu-username').value, email: $('#eu-email').value, role: $('#eu-role').value, phone: $('#eu-phone').value, team: $('#eu-team').value, password: $('#eu-password').value, churchIds: $$('input[name="eu-church"]:checked').map((input) => input.value) });
      if (getCurrentUser()?.id === updated.id) Object.assign(getCurrentUser(), updated);
      closeSheet('modal-edit-user');
      showToast('Membro atualizado!', 'success');
      renderAdminView();
    } catch (err) { showToast(err.message, 'error'); }
  });

  $('#btn-install-pwa')?.addEventListener('click', async () => {
    if (!ui.deferredInstallPrompt) return;
    ui.deferredInstallPrompt.prompt();
    await ui.deferredInstallPrompt.userChoice;
    ui.deferredInstallPrompt = null;
    renderAdminView();
  });

  $('#btn-reset-demo')?.addEventListener('click', async () => {
    if (!window.confirm('Tem certeza? Isso vai apagar resgates, custos, usuários, igrejas e solicitações. Somente o admin será mantido e a configuração voltará ao padrão.')) {
      return;
    }
    try {
      await resetDemo();
      showToast('Ambiente resetado. Login admin mantido.', 'success');
      await updateBellBadge();
      await renderCurrentTab();
    } catch (err) {
      showToast(err.message || 'Não foi possível resetar o ambiente.', 'error');
    }
  });

  // Mantém referência de userMap sem warnings
  void userMap;
}

// ----------------------------------------------------------------------------
// MODAL: NOVO RESGATE (Chips, Foto Canvas, Alerta de Reencontro, WhatsApp)
// ----------------------------------------------------------------------------
function renderNewRescueChips() {
  $('#nr-location-chips').innerHTML = LOCATION_OPTIONS.map(
    (loc) => `
      <button type="button" data-loc="${esc(loc)}" class="chip nr-location-chip ${ui.selectedLocation === loc ? 'active' : ''}">
        ${esc(loc)}
      </button>
    `
  ).join('');

  $$('#nr-location-chips [data-loc]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ui.selectedLocation = btn.dataset.loc;
      $('#nr-location-other').classList.toggle('hidden', ui.selectedLocation !== 'Outro');
      renderNewRescueChips();
    });
  });

  $('#nr-tag-chips').innerHTML = CONDITION_TAGS.map(
    (tag) => `
      <button type="button" data-tag="${esc(tag)}" class="chip nr-condition-chip ${ui.selectedTags.has(tag) ? 'active' : ''}">
        ${esc(tag)}
      </button>
    `
  ).join('');

  $$('#nr-tag-chips [data-tag]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const t = btn.dataset.tag;
      if (ui.selectedTags.has(t)) ui.selectedTags.delete(t);
      else ui.selectedTags.add(t);
      renderNewRescueChips();
    });
  });

  $('#nr-mood-chips').innerHTML = MOOD_OPTIONS.map((mood) =>
    `<button type="button" data-mood="${esc(mood)}" class="chip nr-mood-chip ${ui.selectedMood === mood ? 'active' : ''}">${esc(mood)}</button>`
  ).join('');
  $$('[data-mood]').forEach((btn) => btn.addEventListener('click', () => {
    ui.selectedMood = btn.dataset.mood;
    renderNewRescueChips();
  }));

  $('#nr-quick-notes').innerHTML = QUICK_NOTES.map((note) =>
    `<button type="button" data-nr-quick-note="${esc(note)}" class="chip min-h-[38px] text-xs px-3">${esc(note)}</button>`
  ).join('');
  $$('[data-nr-quick-note]').forEach((btn) => btn.addEventListener('click', async () => {
    const draft = await ensureDraftRescue();
    if (!draft) return;
    try {
      await addQuickEvent(draft.id, btn.dataset.nrQuickNote);
      btn.classList.add('active');
      showToast(`Registrado: ${btn.dataset.nrQuickNote}`, 'success');
    } catch (err) { showToast(err.message, 'error'); }
  }));

  updateEtaPreview();
}

function updateEtaPreview() {
  const etaDate = new Date(Date.now() + ui.selectedEtaMin * 60000);
  $('#nr-eta-preview').textContent = `Previsão calculada: ${formatTimeHHMM(etaDate.toISOString())} (daqui a ${ui.selectedEtaMin} min)`;
  $$('#nr-eta-chips [data-eta-min]').forEach((btn) => {
    btn.classList.toggle('active', Number(btn.dataset.etaMin) === ui.selectedEtaMin);
  });
}

async function openNewRescueModal() {
  ui.selectedPhotoBase64 = null;
  ui.selectedReunionId = null;
  ui.selectedLocation = LOCATION_OPTIONS[0];
  ui.selectedTags = new Set();
  ui.selectedMood = '';
  ui.selectedEtaMin = 45;
  ui.draftRescueId = '';

  $('#form-new-rescue').reset();
  const churches = await getChurches();
  $('#nr-church').innerHTML = '<option value="">Selecione a igreja</option>' + churches.map((c) => `<option value="${esc(c.id)}">${esc(c.name)} — ${esc(c.address)}</option>`).join('');
  if (churches.length === 1) $('#nr-church').value = churches[0].id;
  $('#nr-church').onchange = () => {
    const selected = churches.find((c) => c.id === $('#nr-church').value);
    $('#nr-drop').value = selected ? `${selected.name} — ${selected.address}` : '';
  };
  $('#nr-drop').value = '';
  $('#nr-location-other').classList.add('hidden');
  $('#nr-reunion-alert').classList.add('hidden');
  $('#btn-nr-camera').classList.remove('hidden');
  $('#nr-photo-preview-wrap').classList.add('hidden');

  renderNewRescueChips();
  openSheet('modal-new-rescue');
  // Sempre inicia o foco no campo "Nome do Irmão"
  setTimeout(() => {
    $('#nr-name')?.focus();
  }, 80);
}

async function openRescueCamera() {
  const error = $('#nr-camera-error');
  error.classList.add('hidden');
  if (!navigator.mediaDevices?.getUserMedia) {
    showToast('A câmera não está disponível neste navegador. Use a galeria.', 'warning');
    return;
  }
  try {
    ui.cameraStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
    $('#nr-camera-video').srcObject = ui.cameraStream;
    openSheet('modal-camera');
  } catch (err) {
    error.textContent = 'Não foi possível abrir a câmera. Verifique a permissão do navegador ou use a galeria.';
    error.classList.remove('hidden');
  }
}

function stopRescueCamera() {
  ui.cameraStream?.getTracks().forEach((track) => track.stop());
  ui.cameraStream = null;
  if ($('#nr-camera-video')) $('#nr-camera-video').srcObject = null;
}

async function captureRescuePhoto() {
  const video = $('#nr-camera-video');
  const canvas = $('#nr-camera-canvas');
  if (!video.videoWidth) return;
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.72));
  if (!blob) return;
  const file = new File([blob], 'camera.jpg', { type: 'image/jpeg' });
  const { dataUrl, approxKB } = await compressImageFile(file);
  ui.selectedPhotoBase64 = dataUrl;
  $('#nr-photo-preview').src = dataUrl;
  $('#nr-photo-size').textContent = `Comprimida: ~${approxKB} KB`;
  $('#btn-nr-camera').classList.add('hidden');
  $('#nr-photo-preview-wrap').classList.remove('hidden');
  stopRescueCamera();
  closeSheet('modal-camera');
  showToast(`Foto salva leve (~${approxKB} KB)!`, 'success');
}

function readNewRescueFormData(statusOverride) {
  const loc =
    ui.selectedLocation === 'Outro'
      ? $('#nr-location-other').value.trim() || 'Outro local (Centro SP)'
      : ui.selectedLocation;
  const etaAt = new Date(Date.now() + ui.selectedEtaMin * 60000).toISOString();

  return {
    personName: $('#nr-name').value.trim(),
    nickname: $('#nr-nickname').value.trim(),
    phone: $('#nr-phone').value.trim(),
    mood: ui.selectedMood,
    photoBase64: ui.selectedPhotoBase64,
    approachLocation: loc,
    tags: Array.from(ui.selectedTags),
    notes: $('#nr-notes').value.trim(),
    busLine: $('#nr-bus').value.trim(),
    busPlate: ($('#nr-bus-plate')?.value || '').trim(),
    churchId: $('#nr-church').value,
    dropPoint: $('#nr-drop').value.trim() || ' ',
    etaAt: statusOverride === 'ABORDAGEM' ? null : etaAt,
    status: statusOverride,
    reunionOfId: ui.selectedReunionId,
  };
}

async function createLinkedRescue(data) {
  const saved = await createResgate(data);
  if (data.churchId) await linkResgateChurch(saved.id, data.churchId);
  return { ...saved, churchId: data.churchId };
}

async function safelyCreateLinkedRescue(data) {
  try {
    return await createLinkedRescue(data);
  } catch (err) {
    console.error('Erro ao salvar resgate:', err);
    showToast(`NÃ£o foi possÃ­vel salvar: ${err.message || 'erro de conexÃ£o'}`, 'error');
    return null;
  }
}

function validateNewRescueData(data) {
  if (!data.personName) { showToast('Informe o nome do irmão.', 'error'); return false; }
  if (!data.churchId) { showToast('Selecione a igreja responsável por este atendimento.', 'warning'); return false; }
  return true;
}

async function ensureDraftRescue() {
  if (ui.draftRescueId) return getResgateById(ui.draftRescueId);
  const data = readNewRescueFormData('ABORDAGEM');
  if (!validateNewRescueData(data)) return null;
  const saved = await safelyCreateLinkedRescue(data);
  if (saved) ui.draftRescueId = saved.id;
  return saved;
}

async function persistNewRescue(data, status) {
  if (!ui.draftRescueId) return createLinkedRescue(data);
  await updateResgate(ui.draftRescueId, data);
  if (data.churchId) await linkResgateChurch(ui.draftRescueId, data.churchId);
  if (status !== 'ABORDAGEM') await updateStatus(ui.draftRescueId, status, { etaAt: data.etaAt, busLine: data.busLine });
  return getResgateById(ui.draftRescueId);
}

async function safelyPersistNewRescue(data, status) {
  try {
    return await persistNewRescue(data, status);
  } catch (err) {
    console.error('Erro ao salvar resgate:', err);
    showToast(`Não foi possível salvar: ${err.message || 'erro de conexão'}`, 'error');
    return null;
  }
}

// Alerta de Reencontro / Histórico ao digitar nome ou apelido
async function checkReunionAlert() {
  const q = $('#nr-name').value.trim() || $('#nr-nickname').value.trim();
  const box = $('#nr-reunion-alert');
  if (q.length < 3) {
    box.classList.add('hidden');
    ui.selectedReunionId = null;
    return;
  }
  const matches = await findMatchesByName(q);
  if (!matches.length) {
    box.classList.add('hidden');
    ui.selectedReunionId = null;
    return;
  }
  const m = matches[0];
  ui.selectedReunionId = m.id;
  box.classList.remove('hidden');
  box.innerHTML = `
    <div class="flex items-start gap-2.5">
      <i data-lucide="history" class="w-5 h-5 text-amber-700 shrink-0 mt-0.5"></i>
      <div class="flex-1 text-xs font-semibold leading-relaxed">
        <p class="font-extrabold text-sm">Este irmão já esteve conosco em ${formatShortDate(m.createdAt)}</p>
        <p>${esc(m.personName)}${m.nickname ? ` ("${esc(m.nickname)}")` : ''} — último status: <strong>${esc(STATUS_META[m.status]?.label || m.status)}</strong>.</p>
        <button type="button" id="btn-view-reunion" class="underline font-black text-amber-800 mt-1">Ver histórico anterior</button>
      </div>
    </div>
  `;
  $('#btn-view-reunion')?.addEventListener('click', () => {
    closeSheet('modal-new-rescue');
    openDetailModal(m.id);
  });
  refreshIcons();
}

// ----------------------------------------------------------------------------
// MODAL: FICHA DO IRMÃO (Máquina de Estados & Botões Gigantes do Acolhedor)
// ----------------------------------------------------------------------------
async function openDetailModal(rescueId) {
  const r = await getResgateById(rescueId);
  if (!r) return;
  ui.activeDetailId = rescueId;

  const meta = STATUS_META[r.status] || STATUS_META.ABORDAGEM;
  $('#detail-header-status').textContent = meta.label.toUpperCase();

  const tagsHtml = (r.tags || [])
    .map((t) => `<span class="text-xs font-bold px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 border border-slate-200">${esc(t)}</span>`)
    .join('');

  const eventsHtml = (r.events || [])
    .map(
      (ev) => `
      <div class="flex gap-3">
        <div class="flex flex-col items-center">
          <span class="w-3 h-3 rounded-full mt-1.5 ${STATUS_META[ev.toStatus]?.dotClass || 'bg-slate-400'}"></span>
          <span class="w-0.5 flex-1 bg-slate-200 mt-1"></span>
        </div>
        <div class="pb-3 flex-1 min-w-0">
          <p class="text-xs font-extrabold text-slate-900">
            ${esc(STATUS_META[ev.toStatus]?.label || ev.toStatus)}
            <span class="font-medium text-slate-400 ml-1">${formatShortDate(ev.createdAt)} ${formatTimeHHMM(ev.createdAt)}</span>
          </p>
          <p class="text-xs text-slate-600 mt-0.5">${esc(ev.note)}</p>
          <p class="text-[11px] text-slate-400 font-semibold">${esc(ev.actorName || 'Equipe')}</p>
        </div>
      </div>
    `
    )
    .join('');

  const costsTotal = (r.costs || []).reduce((acc, c) => acc + c.amountCents, 0);

  $('#detail-body').innerHTML = `
    <!-- Identificação -->
    <div class="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
      <div class="flex items-center gap-3.5">
        ${
          r.photoBase64
            ? `<img src="${r.photoBase64}" alt="${esc(r.personName)}" class="w-20 h-20 rounded-2xl object-cover border border-slate-200 shrink-0" />`
            : `<div class="w-16 h-16 rounded-2xl bg-slate-900 text-white text-xl font-black flex items-center justify-center shrink-0">${initials(r.personName)}</div>`
        }
        <div class="min-w-0 flex-1">
          <h3 class="text-xl font-black text-slate-900 leading-tight">${esc(r.personName)}</h3>
          ${r.nickname ? `<p class="text-sm font-bold text-slate-500">"${esc(r.nickname)}"</p>` : ''}
          ${r.phone ? `<p class="text-xs font-bold text-slate-600 mt-1">📱 ${esc(r.phone)}</p>` : ''}
          ${r.mood ? `<p class="text-xs font-bold text-indigo-700 mt-1">Humor: ${esc(r.mood)}</p>` : ''}
          <p class="text-xs font-semibold text-slate-500 mt-1">📍 ${esc(r.approachLocation)}</p>
          <p class="text-[11px] font-semibold text-slate-400 mt-0.5">
            Resgatado por: <strong>${esc(r.missionaryName || 'Equipe')}</strong>
            ${r.welcomerName ? ` • Acolhido por: <strong>${esc(r.welcomerName)}</strong>` : ''}
          </p>
          ${r.reunionOfId ? `<span class="inline-flex items-center gap-1 mt-1.5 text-[11px] font-extrabold bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full">↺ Reencontro</span>` : ''}
        </div>
      </div>

      <button type="button" id="btn-toggle-edit-detail" class="text-xs font-bold text-orange-600 underline">
        ${ui.detailEditing ? 'Cancelar edição' : '✏️ Editar dados deste irmão'}
      </button>

      ${
        ui.detailEditing
          ? `
        <form id="form-edit-detail" class="space-y-2 pt-2 border-t border-slate-100">
          <input id="ed-name" type="text" required value="${esc(r.personName)}" placeholder="Nome" class="input-touch min-h-[44px] py-2 text-sm" />
          <input id="ed-nick" type="text" value="${esc(r.nickname || '')}" placeholder="Apelido" class="input-touch min-h-[44px] py-2 text-sm" />
          <input id="ed-loc" type="text" value="${esc(r.approachLocation || '')}" placeholder="Local" class="input-touch min-h-[44px] py-2 text-sm" />
          <input id="ed-bus" type="text" value="${esc(r.busLine || '')}" placeholder="Linha do ônibus" class="input-touch min-h-[44px] py-2 text-sm" />
          <input id="ed-bus-plate" type="text" value="${esc(r.busPlate || '')}" placeholder="Placa / prefixo do carro (opcional)" class="input-touch min-h-[44px] py-2 text-sm" />
          <input id="ed-notes" type="text" value="${esc(r.notes || '')}" placeholder="Observações" class="input-touch min-h-[44px] py-2 text-sm" />
          <button type="submit" class="btn-touch btn-navy min-h-[46px] w-full text-sm rounded-xl">Salvar Alterações</button>
        </form>
      `
          : ''
      }
    </div>

    <!-- Barra de status e rota -->
    <div class="bg-white rounded-2xl border border-slate-200 p-4 space-y-2.5">
      <div class="flex items-center justify-between text-xs font-bold text-slate-500">
        <span>Trajeto</span>
        <span class="${r.status === 'NO_ONIBUS' ? 'text-orange-700 font-black' : ''}">
          ${r.status === 'NO_ONIBUS' ? formatCountdown(r.etaAt) : meta.label}
        </span>
      </div>
      <div class="route-track">
        <div class="route-track-fill" style="width: ${meta.progress}%"></div>
        <div class="route-track-thumb" style="left: ${meta.progress}%"></div>
      </div>
      ${
        r.busLine
          ? `<p class="text-sm font-bold text-slate-800 pt-1">🚌 ${esc(r.busLine)} → ${esc(r.dropPoint || 'Casa de Recuperação')}</p>`
          : `<p class="text-xs font-semibold text-slate-400 pt-1">Ônibus ainda não informado.</p>`
      }
      ${
        r.busPlate
          ? `<p class="text-xs font-bold text-slate-600">🚘 Placa / Carro: <span class="text-slate-900">${esc(r.busPlate)}</span></p>`
          : ''
      }
      ${tagsHtml ? `<div class="flex flex-wrap gap-1.5 pt-1">${tagsHtml}</div>` : ''}
      ${r.notes ? `<p class="text-sm text-slate-700 bg-slate-50 rounded-xl p-3 border border-slate-100">${esc(r.notes)}</p>` : ''}
    </div>

    <!-- Ações Rápidas -->
    <div class="grid grid-cols-3 gap-2">
      <a href="${buildWhatsAppUrl(r)}" target="_blank" rel="noopener" class="btn-touch btn-whatsapp text-xs min-h-[48px] px-2 rounded-xl">
        <i data-lucide="message-circle" class="w-4 h-4 shrink-0"></i>
        <span>WhatsApp</span>
      </a>
      <button type="button" id="btn-detail-copy-wa" class="btn-touch btn-outline text-xs min-h-[48px] px-2 rounded-xl">
        <i data-lucide="copy" class="w-4 h-4 shrink-0"></i>
        <span>Copiar</span>
      </button>
      <button type="button" id="btn-detail-add-cost" class="btn-touch btn-outline text-xs min-h-[48px] px-2 rounded-xl">
        <i data-lucide="receipt" class="w-4 h-4 shrink-0"></i>
        <span>${formatBRL(costsTotal).replace(',00', '')}</span>
      </button>
    </div>

    <!-- Transições de Status (regras claras por perfil e sem repetir o status atual) -->
    ${(() => {
      const user = getCurrentUser();
      const canManageOutcome = user?.role === 'ACOLHEDOR' || user?.role === 'ADMIN';
      const isFinal = ['ACOLHIDO', 'NAO_CHEGOU', 'EVADIU'].includes(r.status);

      const actionButtons = [
        {
          status: 'NO_ONIBUS',
          label: '🚌 Colocar no ônibus (+45 min)',
          cls: 'btn-primary',
          allow: r.status === 'ABORDAGEM',
        },
        {
          status: 'CHEGOU',
          label: '📍 Chegou no ponto',
          cls: 'bg-purple-700 text-white shadow-md',
              allow: canManageOutcome && !isFinal && r.status === 'NO_ONIBUS',
        },
        {
          status: 'ACOLHIDO',
          label: '✅ Ficou na Casa (Acolhido)',
          cls: 'btn-emerald',
              allow: canManageOutcome && !isFinal,
        },
        {
          status: 'NAO_CHEGOU',
          label: '❌ Não apareceu no ônibus',
          cls: 'btn-danger',
              allow: canManageOutcome && !isFinal,
        },
        {
          status: 'EVADIU',
          label: '🚪 Saiu da Casa (Foi embora)',
          cls: 'bg-slate-700 text-white',
              allow: canManageOutcome && !isFinal,
        },
      ].filter((b) => b.allow);

      return `
        <div class="bg-white rounded-2xl border border-slate-200 p-4 space-y-2.5">
          <div class="flex items-center justify-between gap-2">
            <p class="text-xs font-extrabold uppercase tracking-wider text-slate-500">Status atual</p>
            <span class="text-xs font-black px-2.5 py-1 rounded-full border ${meta.badgeClass}">${esc(meta.label)}</span>
          </div>

          ${
            !canManageOutcome && r.status !== 'ABORDAGEM'
              ? `<div class="rounded-xl bg-blue-50 border border-blue-200 p-3 text-xs font-semibold text-blue-900 leading-relaxed">
                  🔒 A confirmação de chegada e acolhimento é feita apenas pela equipe de <strong>Acolhedores</strong> na Casa.
                </div>`
              : ''
          }

          ${
            actionButtons.length
              ? `
            <p class="text-[11px] font-bold text-slate-400 pt-1">
              ${isFinal ? 'Mudar status (se a situação mudou):' : 'Próximo passo:'}
            </p>
            <div class="space-y-2">
              ${actionButtons
                .map(
                  (b) => `<button type="button" data-change-status="${b.status}" class="btn-touch ${b.cls} w-full min-h-[52px] text-sm">${b.label}</button>`
                )
                .join('')}
            </div>
          `
              : ''
          }
        </div>
      `;
    })()}

    <!-- Notas rápidas (1 toque) -->
    <div class="bg-white rounded-2xl border border-slate-200 p-4 space-y-2.5">
      <p class="text-xs font-extrabold uppercase tracking-wider text-slate-500">Registro Rápido (1 toque)</p>
      <div class="flex flex-wrap gap-1.5">
        ${QUICK_NOTES.map(
          (note) => `<button type="button" data-quick-note="${esc(note)}" class="chip min-h-[38px] text-xs px-3">${esc(note)}</button>`
        ).join('')}
      </div>
    </div>

    <!-- Linha do tempo -->
    <div class="bg-white rounded-2xl border border-slate-200 p-4 space-y-2.5">
      <p class="text-xs font-extrabold uppercase tracking-wider text-slate-500">Linha do Tempo</p>
      <div>${eventsHtml || '<p class="text-xs text-slate-400">Sem eventos registrados.</p>'}</div>
    </div>
  `;

  $('#btn-toggle-edit-detail')?.addEventListener('click', () => {
    ui.detailEditing = !ui.detailEditing;
    openDetailModal(r.id);
  });

  $('#form-edit-detail')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    await updateResgate(r.id, {
      personName: $('#ed-name').value,
      nickname: $('#ed-nick').value,
      approachLocation: $('#ed-loc').value,
      busLine: $('#ed-bus').value,
      busPlate: $('#ed-bus-plate')?.value || '',
      notes: $('#ed-notes').value,
    });
    ui.detailEditing = false;
    showToast('Dados atualizados!', 'success');
    await renderCurrentTab();
    await openDetailModal(r.id);
  });

  $$('#detail-body [data-quick-note]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await addQuickEvent(r.id, btn.dataset.quickNote);
      showToast(`Registrado: ${btn.dataset.quickNote}`, 'success');
      await openDetailModal(r.id);
    });
  });

  $('#btn-detail-copy-wa')?.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(buildWhatsAppText(r));
      showToast('Texto copiado!', 'success');
    } catch {
      showToast('Não foi possível copiar.', 'warning');
    }
  });

  $('#btn-detail-add-cost')?.addEventListener('click', () => {
    closeSheet('modal-detail');
    openNewCostModal('PASSAGEM', r.id);
  });

  $$('#detail-body [data-change-status]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const next = btn.dataset.changeStatus;
      const extra =
        next === 'NO_ONIBUS'
          ? {
              etaAt: new Date(Date.now() + 45 * 60000).toISOString(),
              busLine: r.busLine || 'Linha 412 - Terminal Tietê',
              note: 'Embarcou e está a caminho da Casa de Recuperação.',
            }
          : {};
      await updateStatus(r.id, next, extra);
      showToast(`Status atualizado: ${STATUS_META[next]?.label}`, next === 'ACOLHIDO' ? 'success' : 'info');
      if (next === 'NO_ONIBUS') playArrivalChime();
      await updateBellBadge();
      await renderCurrentTab();
      await openDetailModal(r.id);
    });
  });

  openSheet('modal-detail');
}

// ----------------------------------------------------------------------------
// MODAL: NOVO CUSTO
// ----------------------------------------------------------------------------
async function openNewCostModal(defaultCategory = 'PASSAGEM', defaultRescueId = '') {
  ui.selectedCostCategory = defaultCategory;
  ui.selectedCostRescueId = defaultRescueId;

  const rescues = await getResgates();
  $('#nc-rescue').innerHTML =
    `<option value="">Geral da Missão (sem irmão específico)</option>` +
    rescues
      .map(
        (r) =>
          `<option value="${esc(r.id)}" ${r.id === defaultRescueId ? 'selected' : ''}>${esc(r.personName)}${r.nickname ? ` (${esc(r.nickname)})` : ''}</option>`
      )
      .join('');

  renderCostCategoryChips();
  $('#nc-amount').value = defaultCategory === 'PASSAGEM' ? '5.00' : '';
  $('#nc-desc').value = '';
  openSheet('modal-new-cost');
}

function renderCostCategoryChips() {
  $('#nc-category-chips').innerHTML = Object.values(COST_CATEGORIES)
    .map(
      (cat) => `
      <button type="button" data-nc-cat="${cat.key}" class="chip ${ui.selectedCostCategory === cat.key ? 'active' : ''}">
        <span>${cat.emoji}</span>
        <span>${cat.label}</span>
      </button>
    `
    )
    .join('');

  $$('[data-nc-cat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ui.selectedCostCategory = btn.dataset.ncCat;
      renderCostCategoryChips();
    });
  });
}

// ----------------------------------------------------------------------------
// Handlers Compartilhados e Contador Regressivo ao Vivo
// ----------------------------------------------------------------------------
function bindDynamicCardHandlers(scopeSelector) {
  $$(`${scopeSelector} [data-open-detail]`).forEach((el) => {
    el.addEventListener('click', () => openDetailModal(el.dataset.openDetail));
  });
  $$(`${scopeSelector} [data-go-tab]`).forEach((el) => {
    el.addEventListener('click', () => switchTab(el.dataset.goTab));
  });
}

function startCountdownLoop() {
  stopCountdownLoop();
  ui.countdownTimer = setInterval(() => {
    $$('[data-countdown-id]').forEach((el) => {
      const eta = el.dataset.eta;
      if (eta) el.textContent = formatCountdown(eta);
    });
  }, 30000);
}

function stopCountdownLoop() {
  if (ui.countdownTimer) {
    clearInterval(ui.countdownTimer);
    ui.countdownTimer = null;
  }
}

function showRecoveryRoute() {
  $('#login-screen')?.classList.add('hidden');
  $('#main-shell')?.classList.add('hidden');
  $('#recovery-screen')?.classList.remove('hidden');
  $('#recovery-screen')?.classList.add('flex');
}

function showLoginRoute(push = false) {
  if (push) window.history.pushState({}, '', '/');
  $('#recovery-screen')?.classList.add('hidden');
  $('#recovery-screen')?.classList.remove('flex');
  renderAuthState();
}

// ----------------------------------------------------------------------------
// Bootstrap / Eventos Globais
// ----------------------------------------------------------------------------
function initEvents() {
  const numericFields = ['#nu-phone','#church-cep','#church-number','#church-phone','#church-whatsapp','#church-contact-phone','#new-church-cep','#new-church-number','#new-church-whatsapp','#new-church-phone','#new-church-contact-phone','#modal-church-cep','#modal-church-number','#modal-church-phone','#modal-church-whatsapp','#modal-church-contact-phone'];
  const numericIds = new Set(numericFields.map((selector) => selector.slice(1)));
  document.addEventListener('input', (event) => {
    if (numericIds.has(event.target.id)) event.target.value = event.target.value.replace(/\D/g, '');
  });
  numericFields.forEach((selector) => $(selector)?.addEventListener('input', (event) => {
    event.target.value = event.target.value.replace(/\D/g, '');
  }));
  // Login por usuário e senha
  $('#login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await login({
        username: $('#login-username').value,
        password: $('#login-password').value,
      });
      $('#login-password').value = '';
      showToast('Bem-vindo à Rota da Fé!', 'success');
      renderAuthState();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  $('#login-recovery-link')?.addEventListener('click', (e) => { e.preventDefault(); window.history.pushState({}, '', '/recovery'); showRecoveryRoute(); });
  $('#back-to-login')?.addEventListener('click', (e) => { e.preventDefault(); showLoginRoute(true); });
  $('#form-recovery')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const identity = $('#recovery-identity').value.trim();
    if (!identity) return;
    showToast('Solicitação recebida. O administrador entrará em contato para confirmar a recuperação.', 'success');
    $('#form-recovery').reset();
  });

  $('#btn-request-access')?.addEventListener('click', () => openSheet('modal-access-request'));
  $('#form-access-request')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const requesterName = $('#ar-user-name').value.trim();
    try {
      await createAccessRequest({
        requesterName,
        church: {
          name: $('#ar-church-name').value, cep: $('#ar-church-cep').value, address: $('#ar-church-address').value,
          addressNumber: $('#ar-church-number').value, addressComplement: $('#ar-church-complement').value,
          neighborhood: $('#ar-church-neighborhood').value, city: $('#ar-church-city').value, state: $('#ar-church-state').value,
          whatsapp: $('#ar-church-whatsapp').value, contactName: $('#ar-church-contact').value,
        },
        user: {
          name: requesterName, email: $('#ar-user-email').value, phone: $('#ar-user-phone').value,
          username: $('#ar-user-username').value, password: $('#ar-user-password').value, role: $('#ar-user-role').value,
          team: 'Equipe da igreja',
        },
      });
      closeSheet('modal-access-request');
      $('#form-access-request').reset();
      showToast('Solicitação enviada! Em até 2 dias úteis você será contatado para informarmos o resultado da sua solicitação.', 'success');
    } catch (err) { showToast(err.message, 'error'); }
  });

  // Logout
  $('#btn-logout').addEventListener('click', async () => {
    await logout();
    renderAuthState();
  });

  // Botão do avatar / "Olá, ..." no cabeçalho sempre volta para o Início
  $('#header-home-btn')?.addEventListener('click', () => switchTab('home'));

  // Modo Noite (persiste no navegador)
  const savedNight = false;
  if (savedNight) document.body.classList.add('night-mode');
  $('#btn-night-mode')?.addEventListener('click', () => {
    const isNight = document.body.classList.toggle('night-mode');
    showToast(isNight ? 'Modo Noite ativado 🌙' : 'Modo Claro ativado ☀️', 'info');
  });

  // Sino alerta sonoro
  $('#btn-sound-alert').addEventListener('click', () => {
    playArrivalChime();
    showToast(
      ui.lastAlertedCount > 0
        ? `Alerta sonoro: ${ui.lastAlertedCount} irmão(s) a caminho no ônibus!`
        : 'Alerta sonoro testado. Nenhum irmão em trânsito agora.',
      ui.lastAlertedCount > 0 ? 'warning' : 'info'
    );
  });

  // Navegação inferior
  $$('.nav-item').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  // Fechar modais: NENHUM modal fecha clicando fora da tela — apenas pelo botão Voltar ou salvar
  $$('[data-close-sheet]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ui.detailEditing = false;
      if (btn.dataset.closeSheet === 'modal-camera') stopRescueCamera();
      closeSheet(btn.dataset.closeSheet);
    });
  });

  // Chips de ETA no Novo Resgate
  $$('#nr-eta-chips [data-eta-min]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ui.selectedEtaMin = Number(btn.dataset.etaMin);
      updateEtaPreview();
    });
  });

  // Reencontro ao digitar
  $('#nr-name').addEventListener('input', checkReunionAlert);
  $('#nr-nickname').addEventListener('input', checkReunionAlert);

  $('#btn-nr-camera').addEventListener('click', openRescueCamera);
  $('#btn-nr-capture').addEventListener('click', captureRescuePhoto);

  // Foto com compressão via canvas
  $('#nr-photo-input').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const { dataUrl, approxKB } = await compressImageFile(file);
      ui.selectedPhotoBase64 = dataUrl;
      $('#nr-photo-preview').src = dataUrl;
      $('#nr-photo-size').textContent = `Comprimida: ~${approxKB} KB`;
      $('#btn-nr-camera').classList.add('hidden');
      $('#nr-photo-preview-wrap').classList.remove('hidden');
      showToast(`Foto salva leve (~${approxKB} KB)!`, 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  // O mesmo processamento serve para a cÃ¢mera e para o upload da galeria/arquivo.
  $('#nr-photo-upload').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const { dataUrl, approxKB } = await compressImageFile(file);
      ui.selectedPhotoBase64 = dataUrl;
      $('#nr-photo-preview').src = dataUrl;
      $('#nr-photo-size').textContent = `Comprimida: ~${approxKB} KB`;
      $('#btn-nr-camera').classList.add('hidden');
      $('#nr-photo-preview-wrap').classList.remove('hidden');
      showToast(`Foto carregada (~${approxKB} KB)!`, 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  $('#nr-photo-remove').addEventListener('click', () => {
    ui.selectedPhotoBase64 = null;
    $('#nr-photo-input').value = '';
    $('#nr-photo-upload').value = '';
    $('#btn-nr-camera').classList.remove('hidden');
    $('#nr-photo-preview-wrap').classList.add('hidden');
  });

  // Submit Novo Resgate (NO_ONIBUS)
  $('#form-new-rescue').addEventListener('submit', async (e) => {
    e.preventDefault();
    const data = readNewRescueFormData('NO_ONIBUS');
    if (!data.personName) {
      showToast('Informe o nome do irmão.', 'error');
      return;
    }
    if (!validateNewRescueData(data)) return;
    const saved = await safelyPersistNewRescue(data, 'NO_ONIBUS');
    if (!saved) return;
    closeSheet('modal-new-rescue');
    playArrivalChime();
    showToast(`${data.personName} cadastrado e alerta enviado!`, 'success');
    await updateBellBadge();
    ui.tab = 'home';
    switchTab('home');
  });

  // Salvar só como Abordagem
  $('#btn-nr-abordagem').addEventListener('click', async () => {
    const data = readNewRescueFormData('ABORDAGEM');
    if (!data.personName) {
      showToast('Informe o nome do irmão.', 'error');
      return;
    }
    if (!validateNewRescueData(data)) return;
    const saved = await safelyPersistNewRescue(data, 'ABORDAGEM');
    if (!saved) return;
    closeSheet('modal-new-rescue');
    showToast(`${data.personName} salvo em Abordagem.`, 'success');
    await updateBellBadge();
    await renderCurrentTab();
  });

  // Salvar e Enviar Alerta no WhatsApp (salva como NO_ONIBUS + abre WhatsApp)
  $('#btn-nr-whatsapp').addEventListener('click', async () => {
    const data = readNewRescueFormData('NO_ONIBUS');
    if (!data.personName) {
      showToast('Informe o nome do irmão antes de salvar e enviar.', 'warning');
      $('#nr-name')?.focus();
      return;
    }
    if (!validateNewRescueData(data)) return;
    const saved = await safelyPersistNewRescue(data, 'NO_ONIBUS');
    if (!saved) return;
    closeSheet('modal-new-rescue');
    playArrivalChime();
    showToast(`${saved.personName} salvo e abrindo WhatsApp!`, 'success');
    await updateBellBadge();
    ui.tab = 'home';
    await switchTab('home');
    window.open(buildWhatsAppUrl(saved), '_blank', 'noopener');
  });

  $('#btn-nr-cost').addEventListener('click', async () => {
    const draft = await ensureDraftRescue();
    if (!draft) return;
    closeSheet('modal-new-rescue');
    await openNewCostModal('OUTROS', draft.id);
  });

  // Submit Novo Custo
  $('#form-new-cost').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await addCusto({
        rescueId: $('#nc-rescue').value || null,
        category: ui.selectedCostCategory,
        amountReais: $('#nc-amount').value,
        description: $('#nc-desc').value,
      });
      closeSheet('modal-new-cost');
      showToast('Custo registrado com sucesso!', 'success');
      await renderCostsView();
      refreshIcons();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  // Submit Novo Usuário
  $('#form-new-user').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await createUser({
        name: $('#nu-name').value,
        username: $('#nu-username').value,
        email: $('#nu-email').value,
        password: $('#nu-password').value,
        role: $('#nu-role').value,
        team: $('#nu-team').value,
        phone: $('#nu-phone').value,
        churchIds: $$('input[name="nu-church"]:checked').map((input) => input.value),
      });
      closeSheet('modal-new-user');
      $('#form-new-user').reset();
      showToast('Usuário cadastrado na equipe!', 'success');
      await renderAdminView();
      refreshIcons();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  // Captura prompt de instalação PWA no Android
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    ui.deferredInstallPrompt = e;
    if (ui.tab === 'admin') renderAdminView();
  });
}

// Inicialização
initEvents();
if (window.location.pathname === '/recovery' || window.location.pathname === '/recovery/') showRecoveryRoute();
else renderAuthState();
refreshIcons();
