// Núcleo compartido: datos (Supabase o demo), estado, preferencias y piezas de interfaz.
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/+esm';
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';
import { demoSeed } from './demo.js';
import {
  $, $$, esc, todayStr, addDays, parseDate, weekdayOf, COLORS, safeColor, uid, fmtShort, diffDays, KINDS,
} from './utils.js';

export const DEMO = new URLSearchParams(location.search).has('demo');
export const sb = DEMO ? null : createClient(SUPABASE_URL, SUPABASE_KEY);

// Ganchos que rellena app.js (para no crear dependencias circulares).
export const app = { render() {}, go() {} };

/* =========================================================
   Datos
   ========================================================= */
export const TABLES = [
  'subjects', 'class_sessions', 'tasks', 'routines', 'routine_logs', 'events', 'grades', 'study_sessions',
  'notes', 'journal', 'expenses', 'lists', 'list_items', 'countdowns', 'profile',
];

export function cascadeDelete(store, table, id) {
  const drop = (t, f) => { store[t] = store[t].filter((r) => r[f] !== id); };
  const nullify = (t, f) => store[t].forEach((r) => { if (r[f] === id) r[f] = null; });
  if (table === 'subjects') {
    drop('class_sessions', 'subject_id');
    drop('grades', 'subject_id');
    nullify('tasks', 'subject_id');
    nullify('study_sessions', 'subject_id');
    nullify('notes', 'subject_id');
  }
  if (table === 'routines') drop('routine_logs', 'routine_id');
  if (table === 'lists') drop('list_items', 'list_id');
  store[table] = store[table].filter((r) => r.id !== id);
}

function supabaseDb() {
  const ok = ({ data, error }) => { if (error) throw error; return data; };
  return {
    async list(t) {
      let q = sb.from(t).select('*');
      if (t === 'routine_logs') q = q.gte('day', addDays(todayStr(), -400));
      return ok(await q);
    },
    insert: async (t, row) => ok(await sb.from(t).insert(row).select().single()),
    update: async (t, id, patch) => ok(await sb.from(t).update(patch).eq('id', id).select().single()),
    remove: async (t, id) => { ok(await sb.from(t).delete().eq('id', id)); },
  };
}

function memoryDb() {
  const KEY = 'agenda-demo-v3';
  let store = null;
  try { store = JSON.parse(localStorage.getItem(KEY)); } catch { /* sin almacenamiento */ }
  if (!store) store = demoSeed();
  TABLES.forEach((t) => { store[t] ||= []; });
  const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch { /* nada */ } };
  const now = () => new Date().toISOString();
  const defaults = {
    subjects: () => ({ color: COLORS[0], teacher: null }),
    class_sessions: () => ({ room: null }),
    tasks: () => ({ kind: 'tarea', done: false, done_at: null, notes: null, subject_id: null, due_date: null, priority: 0 }),
    routines: () => ({ emoji: '✅', days: [1, 2, 3, 4, 5, 6, 7], active: true }),
    routine_logs: () => ({}),
    events: () => ({ end_date: null, start_time: null, end_time: null, color: COLORS[0], notes: null }),
    grades: () => ({ max_grade: 10, weight: 1, date: null }),
    study_sessions: () => ({ subject_id: null, day: todayStr() }),
    notes: () => ({ subject_id: null, body: null, pinned: false, updated_at: now() }),
    journal: () => ({ mood: null, sleep: null, water: 0, text: null }),
    expenses: () => ({ category: 'otros', is_income: false, day: todayStr() }),
    lists: () => ({ emoji: '📝' }),
    list_items: () => ({ done: false }),
    countdowns: () => ({ emoji: '🎉' }),
    profile: () => ({ name: null, city: null, lat: null, lon: null, budget: null }),
  };
  const clone = (x) => JSON.parse(JSON.stringify(x));
  return {
    list: async (t) => clone(store[t]),
    async insert(t, row) {
      const r = { id: uid(), created_at: now(), ...defaults[t](), ...row };
      store[t].push(r); persist(); return clone(r);
    },
    async update(t, id, patch) {
      const r = store[t].find((x) => x.id === id);
      if (!r) throw new Error('No encontrado');
      Object.assign(r, patch); persist(); return clone(r);
    },
    async remove(t, id) { cascadeDelete(store, t, id); persist(); },
    reset() { try { localStorage.removeItem(KEY); } catch { /* nada */ } },
  };
}

export const db = DEMO ? memoryDb() : supabaseDb();

/* =========================================================
   Estado
   ========================================================= */
export const state = {
  user: null,
  tab: 'hoy',
  horarioDay: weekdayOf(new Date()),
  horarioView: 'dia',
  tareasFilter: 'pendientes',
  tareasQuery: '',
  tareasSubject: '',
  calMonth: todayStr().slice(0, 8) + '01',
  calSelected: todayStr(),
  calView: 'mes',
  gastosMonth: todayStr().slice(0, 7),
  listOpen: null,
  notesQuery: '',
  lastLoad: 0,
};
TABLES.forEach((t) => { state[t] = []; });

export async function loadAll() {
  const results = await Promise.all(TABLES.map((t) => db.list(t)));
  TABLES.forEach((t, i) => { state[t] = results[i]; });
  state.lastLoad = Date.now();
}

export async function save(table, id, values) {
  const row = id ? await db.update(table, id, values) : await db.insert(table, values);
  const list = state[table];
  const i = list.findIndex((r) => r.id === row.id);
  if (i >= 0) list[i] = row; else list.push(row);
  return row;
}

export async function destroy(table, id) {
  await db.remove(table, id);
  cascadeDelete(state, table, id);
}

export const find = (table, id) => state[table].find((x) => x.id === id);
export const profile = () => state.profile[0] || {};
export const saveProfile = (patch) => save('profile', state.profile[0]?.id, patch);

/* ---------- Selectores ---------- */
export const subj = (id) => state.subjects.find((s) => s.id === id);
export const sortedSubjects = () => [...state.subjects].sort((a, b) => a.name.localeCompare(b.name, 'es'));
export const sessionsFor = (wd) =>
  state.class_sessions.filter((c) => c.weekday === wd).sort((a, b) => a.start_time.localeCompare(b.start_time));
export const routinesFor = (wd) => state.routines.filter((r) => r.active && r.days.includes(wd));
export const findLog = (rid, day) => state.routine_logs.find((l) => l.routine_id === rid && l.day === day);
export const eventsOn = (day) =>
  state.events
    .filter((e) => e.date <= day && (e.end_date || e.date) >= day)
    .sort((a, b) => (a.start_time || '').localeCompare(b.start_time || '') || a.title.localeCompare(b.title, 'es'));
const KIND_ORDER = { examen: 0, entrega: 1, tarea: 2, otro: 3 };
export const tasksOn = (day) =>
  state.tasks
    .filter((t) => t.due_date === day)
    .sort((a, b) => Number(a.done) - Number(b.done) || (b.priority || 0) - (a.priority || 0) || KIND_ORDER[a.kind] - KIND_ORDER[b.kind]);
export const byDue = (a, b) =>
  (a.due_date || '9999').localeCompare(b.due_date || '9999') ||
  (b.priority || 0) - (a.priority || 0) ||
  (a.created_at || '').localeCompare(b.created_at || '');
export const journalOf = (day) => state.journal.find((j) => j.day === day);

export function streak(r) {
  let day = todayStr();
  if (!findLog(r.id, day)) day = addDays(day, -1);
  let n = 0;
  for (let i = 0; i < 400; i++) {
    if (r.days.includes(weekdayOf(parseDate(day)))) {
      if (findLog(r.id, day)) n++; else break;
    }
    day = addDays(day, -1);
  }
  return n;
}

// Media de una asignatura sobre 10, ponderada por el peso de cada nota.
export function subjectAverage(subjectId) {
  const gs = state.grades.filter((g) => g.subject_id === subjectId);
  const w = gs.reduce((a, g) => a + Number(g.weight), 0);
  if (!w) return null;
  return gs.reduce((a, g) => a + (Number(g.grade) / Number(g.max_grade)) * 10 * Number(g.weight), 0) / w;
}

/* =========================================================
   Preferencias de este dispositivo
   ========================================================= */
const PREFS_KEY = 'agenda-prefs';
export const prefs = {
  theme: 'auto', accent: '#e0532f', confetti: true, sound: true, focus: 25, pause: 5,
  ...(() => { try { return JSON.parse(localStorage.getItem(PREFS_KEY)) || {}; } catch { return {}; } })(),
};
// El morado de la versión anterior pasa al nuevo bermellón.
if (prefs.accent === '#4f46e5') prefs.accent = '#e0532f';
export function savePrefs(patch) {
  Object.assign(prefs, patch);
  try { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch { /* nada */ }
  applyPrefs();
}
export function applyPrefs() {
  const r = document.documentElement;
  if (prefs.theme === 'auto') delete r.dataset.theme;
  else r.dataset.theme = prefs.theme === 'oscuro' ? 'dark' : 'light';
  r.style.setProperty('--accent', safeColor(prefs.accent));
}

/* =========================================================
   Piezas de interfaz
   ========================================================= */
export const section = (title, inner, meta = '') =>
  `<section class="section"><div class="section-head"><h2>${esc(title)}</h2>${meta}</div>${inner}</section>`;
export const list = (rows) => `<ul class="list">${rows.join('')}</ul>`;
export const empty = (text, btn = '') => `<div class="empty">${esc(text)}${btn ? `<div>${btn}</div>` : ''}</div>`;
export const subjTag = (s) => (s ? `<span class="subj" style="--c:${safeColor(s.color)}">${esc(s.name)}</span>` : '');
export const ICON_CHEV = '<svg class="chev" viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>';
export const demoBanner = () => (DEMO ? '<div class="demo-banner">Modo demo: datos de ejemplo guardados solo en este navegador</div>' : '');

export const subjectOptions = (selected) =>
  sortedSubjects().map((s) => `<option value="${esc(s.id)}" ${s.id === selected ? 'selected' : ''}>${esc(s.name)}</option>`).join('');

export const colorPicker = (name, current) => `<div class="swatches">${COLORS.map((c) =>
  `<label class="swatch" style="--c:${c}"><input type="radio" name="${name}" value="${c}" ${c === current ? 'checked' : ''} aria-label="Color ${c}"><span></span></label>`).join('')}</div>`;

export const seg = (name, options, current) => `<div class="seg">${Object.entries(options).map(([k, l]) =>
  `<label><input type="radio" name="${name}" value="${esc(k)}" ${String(current) === String(k) ? 'checked' : ''}><span>${esc(l)}</span></label>`).join('')}</div>`;

export const segButtons = (action, options, current, extra = '') => `<div class="seg">${Object.entries(options).map(([k, l]) =>
  `<button class="${current === k ? 'active' : ''}" data-action="${action}" data-value="${esc(k)}" ${extra}>${esc(l)}</button>`).join('')}</div>`;

export function dueLabel(t) {
  if (!t.due_date) return '';
  const d = diffDays(todayStr(), t.due_date);
  if (t.done) return `<span class="due">${esc(fmtShort(t.due_date))}</span>`;
  if (d < 0) return `<span class="due late">Atrasada · ${d === -1 ? 'ayer' : `hace ${-d} días`}</span>`;
  if (d === 0) return '<span class="due soon">Hoy</span>';
  if (d === 1) return '<span class="due soon">Mañana</span>';
  return `<span class="due">${esc(fmtShort(t.due_date))}</span>`;
}

export function taskRow(t) {
  const kind = t.kind !== 'tarea' ? `<span class="kind ${esc(t.kind)}">${esc(KINDS[t.kind] || t.kind)}</span>` : '';
  const prio = t.priority && !t.done ? `<span class="prio p${t.priority}" title="${t.priority === 2 ? 'Urgente' : 'Importante'}">${t.priority === 2 ? '‼' : '!'}</span>` : '';
  // Se puede deslizar: a la derecha la completa, a la izquierda la pasa a mañana.
  return `<li class="swipe-item" data-swipe="${esc(t.id)}">
    <div class="swipe-bg" aria-hidden="true"><span class="sb-done">✓ ${t.done ? 'Pendiente' : 'Hecha'}</span><span class="sb-later">Mañana →</span></div>
    <div class="row task ${t.done ? 'done' : ''}">
      <button class="check ${t.done ? 'on' : ''}" data-action="toggle-task" data-id="${esc(t.id)}"
        aria-label="${t.done ? 'Marcar como pendiente' : 'Marcar como hecha'}"></button>
      <div class="row-main" data-action="edit-task" data-id="${esc(t.id)}">
        <div class="row-title">${prio}${esc(t.title)}</div>
        <div class="row-sub">${kind}${subjTag(subj(t.subject_id))}${dueLabel(t)}</div>
      </div>
    </div>
  </li>`;
}

/* ---------- Hoja inferior ---------- */
export function openSheet({ title, body, submitLabel = 'Guardar', onSubmit, onDelete, deleteLabel = 'Eliminar', deleteConfirm }) {
  const dlg = $('#sheet');
  dlg.innerHTML = `<form class="sheet" novalidate>
    <div class="sheet-head"><div class="sheet-grip" style="grid-column:1/-1;margin:0 auto 6px" aria-hidden="true"></div>
      <button type="button" class="link" data-close>${submitLabel ? 'Cancelar' : 'Cerrar'}</button>
      <h2>${esc(title)}</h2>
      ${submitLabel ? `<button type="submit" class="link strong">${esc(submitLabel)}</button>` : '<span></span>'}
    </div>
    <div class="sheet-content">
      <p class="sheet-error" role="alert"></p>
      ${body}
      ${onDelete ? `<button type="button" class="btn danger block" data-delete>${esc(deleteLabel)}</button>` : ''}
    </div>
  </form>`;
  const form = $('form', dlg);
  const errEl = $('.sheet-error', form);
  const busy = (on) => $$('button', form).forEach((b) => { b.disabled = on; });
  const fail = (err) => { errEl.textContent = errMsg(err); dlg.scrollTo({ top: 0, behavior: 'smooth' }); };

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!onSubmit) return;
    errEl.textContent = '';
    if (!form.checkValidity()) {
      const bad = form.querySelector(':invalid');
      fail(new Error(bad?.dataset.msg || 'Revisa los campos marcados.'));
      bad?.focus();
      return;
    }
    busy(true);
    try {
      const keepOpen = await onSubmit(new FormData(form), form);
      if (keepOpen !== true) dlg.close();
      app.render();
    } catch (err) { fail(err); } finally { busy(false); }
  });
  $('[data-close]', form).addEventListener('click', () => dlg.close());
  if (onDelete) {
    $('[data-delete]', form).addEventListener('click', async () => {
      if (!confirm(deleteConfirm || '¿Seguro que quieres eliminarlo? No se puede deshacer.')) return;
      busy(true);
      try { await onDelete(); dlg.close(); app.render(); toast('Eliminado'); } catch (err) { fail(err); } finally { busy(false); }
    });
  }
  enableSheetDrag(dlg, $('.sheet-head', form));
  if (!dlg.open) dlg.showModal();
  dlg.scrollTop = 0;
  return form;
}

// Arrastrar la cabecera de la hoja hacia abajo la cierra.
function enableSheetDrag(dlg, handle) {
  let start = null;
  let dy = 0;
  handle.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button') || matchMedia('(min-width: 700px)').matches) return;
    start = e.clientY; dy = 0;
    dlg.classList.add('dragging');
    handle.setPointerCapture(e.pointerId);
  });
  handle.addEventListener('pointermove', (e) => {
    if (start == null) return;
    dy = Math.max(0, e.clientY - start);
    dlg.style.transform = `translateY(${dy}px)`;
  });
  const end = () => {
    if (start == null) return;
    start = null;
    dlg.classList.remove('dragging');
    if (dy > 110) {
      dlg.close();
      dlg.style.transform = '';
    } else {
      dlg.classList.add('snap');
      dlg.style.transform = '';
      setTimeout(() => dlg.classList.remove('snap'), 320);
    }
  };
  handle.addEventListener('pointerup', end);
  handle.addEventListener('pointercancel', end);
}

export function errMsg(err) {
  const m = err?.message || String(err);
  if (/Failed to fetch|NetworkError|Load failed/i.test(m)) return 'Sin conexión. Inténtalo de nuevo cuando tengas internet.';
  if (/Invalid login credentials/i.test(m)) return 'Email o contraseña incorrectos.';
  if (/Email not confirmed/i.test(m)) return 'Tienes que confirmar el email primero (mira tu correo).';
  if (/User already registered/i.test(m)) return 'Ya existe una cuenta con ese email. Entra con tu contraseña.';
  if (/Password should be at least/i.test(m)) return 'La contraseña tiene que tener al menos 6 caracteres.';
  if (/duplicate key/i.test(m)) return 'Eso ya estaba guardado. Actualiza los datos.';
  if (/JWT|session/i.test(m)) return 'La sesión ha caducado. Vuelve a entrar.';
  return m;
}

let toastTimer;
// Aviso breve. Con `undo` muestra un botón «Deshacer».
export function toast(text, undo = null) {
  const el = $('#toast');
  el.innerHTML = `<span>${esc(text)}</span>${undo ? '<button type="button">Deshacer</button>' : ''}`;
  if (undo) {
    $('button', el).addEventListener('click', async () => {
      el.classList.remove('show');
      try { await undo(); } catch (err) { toast(errMsg(err)); }
    }, { once: true });
  }
  el.classList.remove('show');
  void el.offsetWidth;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), undo ? 4500 : 2200);
  navigator.vibrate?.(8);
}

export function confetti() {
  if (!prefs.confetti || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const c = document.createElement('canvas');
  c.className = 'confetti';
  document.body.append(c);
  const ctx = c.getContext('2d');
  const dpr = window.devicePixelRatio || 1;
  const W = innerWidth;
  const H = innerHeight;
  c.width = W * dpr; c.height = H * dpr;
  ctx.scale(dpr, dpr);
  const parts = Array.from({ length: 110 }, () => ({
    x: W / 2 + (Math.random() - 0.5) * 60, y: H * 0.55,
    vx: (Math.random() - 0.5) * 14, vy: -Math.random() * 15 - 6,
    r: Math.random() * 7 + 4, c: COLORS[Math.floor(Math.random() * COLORS.length)],
    a: Math.random() * 6, va: (Math.random() - 0.5) * 0.4,
  }));
  const start = performance.now();
  const frame = (now) => {
    const t = now - start;
    ctx.clearRect(0, 0, W, H);
    for (const p of parts) {
      p.vy += 0.42; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.a += p.va;
      ctx.save();
      ctx.translate(p.x, p.y); ctx.rotate(p.a);
      ctx.globalAlpha = Math.max(0, 1 - t / 1800);
      ctx.fillStyle = p.c;
      ctx.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2);
      ctx.restore();
    }
    if (t < 1800) requestAnimationFrame(frame); else c.remove();
  };
  requestAnimationFrame(frame);
}

// Pitido corto (sin archivos de audio).
let audioCtx;
export function beep(times = 3) {
  if (!prefs.sound) return;
  try {
    audioCtx ||= new (window.AudioContext || window.webkitAudioContext)();
    for (let i = 0; i < times; i++) {
      const o = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      o.frequency.value = 880;
      o.connect(g); g.connect(audioCtx.destination);
      const t0 = audioCtx.currentTime + i * 0.3;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.3, t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.22);
      o.start(t0); o.stop(t0 + 0.25);
    }
  } catch { /* sin sonido */ }
}

// Descargar o compartir un archivo (en el iPhone abre el menú de compartir).
export async function shareFile(name, text, type) {
  const file = new File([text], name, { type });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = name;
  document.body.append(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
