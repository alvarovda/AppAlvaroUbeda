import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/+esm';
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';

// Con ?demo en la URL la app funciona con datos de ejemplo guardados solo en el navegador.
const DEMO = new URLSearchParams(location.search).has('demo');
const sb = DEMO ? null : createClient(SUPABASE_URL, SUPABASE_KEY);

/* =========================================================
   Utilidades
   ========================================================= */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (v) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = (n) => String(n).padStart(2, '0');
const dateStr = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const todayStr = () => dateStr(new Date());
const parseDate = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = parseDate(s); d.setDate(d.getDate() + n); return dateStr(d); };
const diffDays = (from, to) => Math.round((parseDate(to) - parseDate(from)) / 86400000);
const weekdayOf = (d) => ((d.getDay() + 6) % 7) + 1; // 1 = lunes … 7 = domingo
const hm = (t) => (t || '').slice(0, 5);
const nowHM = () => { const d = new Date(); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

const DAYS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
const DAYS_SHORT = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
const COLORS = ['#6366f1', '#0ea5e9', '#10b981', '#f59e0b', '#ef4444', '#ec4899', '#8b5cf6', '#14b8a6', '#f97316', '#64748b'];
const KINDS = { tarea: 'Tarea', examen: 'Examen', entrega: 'Entrega', otro: 'Otro' };
const EMOJIS = ['✅', '💪', '📚', '🏃', '💧', '🧘', '😴', '🍎', '🎸', '🧹', '💊', '✍️'];
const safeColor = (c) => (/^#[0-9a-f]{6}$/i.test(c || '') ? c : COLORS[0]);

const fmtLong = (s) => parseDate(s).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
const fmtShort = (s) => parseDate(s).toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' });

const ICON_CHEV = '<svg class="chev" viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>';

/* =========================================================
   Datos (Supabase o modo demo)
   ========================================================= */
const TABLES = ['subjects', 'class_sessions', 'tasks', 'routines', 'routine_logs', 'events'];

function cascadeDelete(store, table, id) {
  if (table === 'subjects') {
    store.class_sessions = store.class_sessions.filter((c) => c.subject_id !== id);
    store.tasks.forEach((t) => { if (t.subject_id === id) t.subject_id = null; });
  }
  if (table === 'routines') store.routine_logs = store.routine_logs.filter((l) => l.routine_id !== id);
  store[table] = store[table].filter((r) => r.id !== id);
}

function supabaseDb() {
  const ok = ({ data, error }) => { if (error) throw error; return data; };
  return {
    async list(t) {
      let q = sb.from(t).select('*');
      if (t === 'routine_logs') q = q.gte('day', addDays(todayStr(), -180));
      return ok(await q);
    },
    insert: async (t, row) => ok(await sb.from(t).insert(row).select().single()),
    update: async (t, id, patch) => ok(await sb.from(t).update(patch).eq('id', id).select().single()),
    remove: async (t, id) => { ok(await sb.from(t).delete().eq('id', id)); },
  };
}

function memoryDb() {
  const KEY = 'agenda-demo';
  let store = null;
  try { store = JSON.parse(localStorage.getItem(KEY)); } catch { /* sin almacenamiento */ }
  if (!store) store = demoSeed();
  store.events ||= [];
  const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch { /* nada */ } };
  const defaults = {
    subjects: { color: COLORS[0], teacher: null },
    class_sessions: { room: null },
    tasks: { kind: 'tarea', done: false, done_at: null, notes: null, subject_id: null, due_date: null },
    routines: { emoji: '✅', days: [1, 2, 3, 4, 5, 6, 7], active: true },
    routine_logs: {},
    events: { end_date: null, start_time: null, end_time: null, color: COLORS[0], notes: null },
  };
  const clone = (x) => JSON.parse(JSON.stringify(x));
  return {
    list: async (t) => clone(store[t]),
    async insert(t, row) {
      const r = { id: crypto.randomUUID(), created_at: new Date().toISOString(), ...defaults[t], ...row };
      store[t].push(r); persist(); return clone(r);
    },
    async update(t, id, patch) {
      const r = store[t].find((x) => x.id === id); Object.assign(r, patch); persist(); return clone(r);
    },
    async remove(t, id) { cascadeDelete(store, t, id); persist(); },
    reset() { try { localStorage.removeItem(KEY); } catch { /* nada */ } },
  };
}

function demoSeed() {
  const id = () => crypto.randomUUID();
  const now = new Date().toISOString();
  const t = todayStr();
  const s = [
    { id: id(), name: 'Matemáticas', color: '#6366f1', teacher: 'Ana Ruiz' },
    { id: id(), name: 'Física', color: '#0ea5e9', teacher: 'Luis Gómez' },
    { id: id(), name: 'Inglés', color: '#10b981', teacher: null },
    { id: id(), name: 'Historia', color: '#f59e0b', teacher: null },
  ].map((x) => ({ ...x, created_at: now }));
  const cls = (si, wd, a, b, room) => ({ id: id(), subject_id: s[si].id, weekday: wd, start_time: a + ':00', end_time: b + ':00', room, created_at: now });
  const class_sessions = [
    cls(0, 1, '09:00', '10:00', 'A-12'), cls(1, 1, '10:00', '11:00', 'Lab 3'), cls(2, 1, '11:30', '12:30', 'B-04'),
    cls(3, 2, '09:00', '11:00', 'A-08'), cls(0, 2, '11:30', '12:30', 'A-12'),
    cls(1, 3, '09:00', '10:00', 'Lab 3'), cls(2, 3, '10:00', '11:00', 'B-04'), cls(0, 3, '12:00', '13:00', 'A-12'),
    cls(3, 4, '09:00', '10:00', 'A-08'), cls(1, 4, '10:00', '12:00', 'Lab 3'),
    cls(0, 5, '09:00', '10:00', 'A-12'), cls(2, 5, '10:00', '11:00', 'B-04'),
  ];
  const task = (si, title, kind, due, done = false) => ({
    id: id(), subject_id: si == null ? null : s[si].id, title, kind, due_date: due, notes: null,
    done, done_at: done ? now : null, created_at: now,
  });
  const tasks = [
    task(0, 'Examen tema 4: derivadas', 'examen', addDays(t, 5)),
    task(3, 'Examen Edad Media', 'examen', addDays(t, 12)),
    task(1, 'Práctica del péndulo', 'entrega', addDays(t, 1)),
    task(2, 'Redacción: my last holidays', 'tarea', t),
    task(3, 'Resumen capítulo 6', 'tarea', addDays(t, -1)),
    task(null, 'Comprar calculadora', 'otro', null),
    task(0, 'Ejercicios página 82', 'tarea', addDays(t, -2), true),
  ];
  const routines = [
    { id: id(), name: 'Gimnasio', emoji: '💪', days: [1, 3, 5], active: true, created_at: now },
    { id: id(), name: 'Leer 20 minutos', emoji: '📚', days: [1, 2, 3, 4, 5, 6, 7], active: true, created_at: now },
    { id: id(), name: 'Repasar apuntes', emoji: '✍️', days: [1, 2, 3, 4, 5], active: true, created_at: now },
  ];
  const routine_logs = [];
  for (let i = 1; i <= 9; i++) {
    const day = addDays(t, -i);
    const wd = weekdayOf(parseDate(day));
    routines.forEach((r, ri) => {
      if (r.days.includes(wd) && !(ri === 2 && i === 4)) routine_logs.push({ id: id(), routine_id: r.id, day, created_at: now });
    });
  }
  const ev = (title, date, extra = {}) => ({
    id: id(), title, date, end_date: null, start_time: null, end_time: null, color: '#ec4899', notes: null, created_at: now, ...extra,
  });
  const events = [
    ev('Cumpleaños de Marta', addDays(t, 3), { color: '#ec4899' }),
    ev('Dentista', addDays(t, 1), { start_time: '17:30:00', end_time: '18:00:00', color: '#0ea5e9' }),
    ev('Excursión al museo', addDays(t, 8), { end_date: addDays(t, 9), color: '#10b981' }),
    ev('Partido de fútbol', t, { start_time: '19:00:00', color: '#f97316' }),
  ];
  return { subjects: s, class_sessions, tasks, routines, routine_logs, events };
}

const db = DEMO ? memoryDb() : supabaseDb();

/* =========================================================
   Estado
   ========================================================= */
const state = {
  user: null,
  tab: 'hoy',
  horarioDay: weekdayOf(new Date()),
  tareasFilter: 'pendientes',
  calMonth: todayStr().slice(0, 8) + '01',
  calSelected: todayStr(),
  lastLoad: 0,
  subjects: [], class_sessions: [], tasks: [], routines: [], routine_logs: [], events: [],
};

async function loadAll() {
  const results = await Promise.all(TABLES.map((t) => db.list(t)));
  TABLES.forEach((t, i) => { state[t] = results[i]; });
  state.lastLoad = Date.now();
}

async function save(table, id, values) {
  const row = id ? await db.update(table, id, values) : await db.insert(table, values);
  const list = state[table];
  const i = list.findIndex((r) => r.id === row.id);
  if (i >= 0) list[i] = row; else list.push(row);
  return row;
}

async function destroy(table, id) {
  await db.remove(table, id);
  cascadeDelete(state, table, id);
}

const subj = (id) => state.subjects.find((s) => s.id === id);
const sortedSubjects = () => [...state.subjects].sort((a, b) => a.name.localeCompare(b.name, 'es'));
const sessionsFor = (wd) =>
  state.class_sessions.filter((c) => c.weekday === wd).sort((a, b) => a.start_time.localeCompare(b.start_time));
const routinesFor = (wd) => state.routines.filter((r) => r.active && r.days.includes(wd));
const findLog = (rid, day) => state.routine_logs.find((l) => l.routine_id === rid && l.day === day);
const eventsOn = (day) =>
  state.events
    .filter((e) => e.date <= day && (e.end_date || e.date) >= day)
    .sort((a, b) => (a.start_time || '').localeCompare(b.start_time || '') || a.title.localeCompare(b.title, 'es'));
const KIND_ORDER = { examen: 0, entrega: 1, tarea: 2, otro: 3 };
const tasksOn = (day) =>
  state.tasks
    .filter((t) => t.due_date === day)
    .sort((a, b) => Number(a.done) - Number(b.done) || KIND_ORDER[a.kind] - KIND_ORDER[b.kind]);
const byDue = (a, b) =>
  (a.due_date || '9999').localeCompare(b.due_date || '9999') || (a.created_at || '').localeCompare(b.created_at || '');

function streak(r) {
  let day = todayStr();
  if (!findLog(r.id, day)) day = addDays(day, -1);
  let n = 0;
  for (let i = 0; i < 180; i++) {
    if (r.days.includes(weekdayOf(parseDate(day)))) {
      if (findLog(r.id, day)) n++; else break;
    }
    day = addDays(day, -1);
  }
  return n;
}

/* =========================================================
   Piezas de interfaz
   ========================================================= */
const subjTag = (s) => (s ? `<span class="subj" style="--c:${safeColor(s.color)}">${esc(s.name)}</span>` : '');

function dueLabel(t) {
  if (!t.due_date) return '';
  const d = diffDays(todayStr(), t.due_date);
  if (t.done) return `<span class="due">${esc(fmtShort(t.due_date))}</span>`;
  if (d < 0) return `<span class="due late">Atrasada · ${d === -1 ? 'ayer' : `hace ${-d} días`}</span>`;
  if (d === 0) return '<span class="due soon">Hoy</span>';
  if (d === 1) return '<span class="due soon">Mañana</span>';
  return `<span class="due">${esc(fmtShort(t.due_date))}</span>`;
}

function taskRow(t) {
  const kind = t.kind !== 'tarea' ? `<span class="kind ${esc(t.kind)}">${esc(KINDS[t.kind] || t.kind)}</span>` : '';
  return `<li class="row task ${t.done ? 'done' : ''}">
    <button class="check ${t.done ? 'on' : ''}" data-action="toggle-task" data-id="${esc(t.id)}"
      aria-label="${t.done ? 'Marcar como pendiente' : 'Marcar como hecha'}"></button>
    <div class="row-main" data-action="edit-task" data-id="${esc(t.id)}">
      <div class="row-title">${esc(t.title)}</div>
      <div class="row-sub">${kind}${subjTag(subj(t.subject_id))}${dueLabel(t)}</div>
    </div>
  </li>`;
}

function classRow(c, { badge = '', past = false } = {}) {
  const s = subj(c.subject_id);
  const sub = [c.room, s?.teacher].filter(Boolean).map(esc).join(' · ');
  return `<li class="row ${past ? 'past' : ''}" data-action="edit-class" data-id="${esc(c.id)}">
    <div class="time"><b>${esc(hm(c.start_time))}</b><span>${esc(hm(c.end_time))}</span></div>
    <div class="bar" style="--c:${safeColor(s?.color)}"></div>
    <div class="row-main">
      <div class="row-title">${esc(s?.name || 'Asignatura')}${badge}</div>
      ${sub ? `<div class="row-sub">${sub}</div>` : ''}
    </div>
  </li>`;
}

function eventTime(e, day) {
  const multi = e.end_date && e.end_date !== e.date;
  if (multi) {
    const n = diffDays(e.date, day) + 1;
    const total = diffDays(e.date, e.end_date) + 1;
    return `Día ${n}/${total}`;
  }
  if (!e.start_time) return 'Todo el día';
  return e.end_time ? `${hm(e.start_time)}–${hm(e.end_time)}` : hm(e.start_time);
}

function eventRow(e, day) {
  const multi = e.end_date && e.end_date !== e.date;
  const range = multi ? `${fmtShort(e.date)} → ${fmtShort(e.end_date)}` : '';
  const sub = [range, e.notes].filter(Boolean).map(esc).join(' · ');
  return `<li class="row" data-action="edit-event" data-id="${esc(e.id)}">
    <div class="time"><b style="font-size:13px">${esc(eventTime(e, day))}</b></div>
    <div class="bar" style="--c:${safeColor(e.color)}"></div>
    <div class="row-main">
      <div class="row-title">${esc(e.title)}</div>
      ${sub ? `<div class="row-sub">${sub}</div>` : ''}
    </div>
  </li>`;
}

const section = (title, inner, meta = '') =>
  `<section class="section"><div class="section-head"><h2>${esc(title)}</h2>${meta}</div>${inner}</section>`;
const list = (rows) => `<ul class="list">${rows.join('')}</ul>`;
const empty = (text, btn = '') => `<div class="empty">${esc(text)}${btn ? `<div>${btn}</div>` : ''}</div>`;

/* =========================================================
   Vistas
   ========================================================= */
function viewHoy() {
  const today = todayStr();
  const wd = weekdayOf(new Date());
  const now = nowHM();
  const classes = sessionsFor(wd);
  const routines = routinesFor(wd);
  const doneRoutines = routines.filter((r) => findLog(r.id, today)).length;
  const limit = addDays(today, 7);
  const pending = state.tasks
    .filter((t) => !t.done && t.kind !== 'examen' && t.due_date && t.due_date <= limit)
    .sort(byDue);
  const exams = state.tasks
    .filter((t) => !t.done && t.kind === 'examen' && t.due_date && t.due_date >= today)
    .sort(byDue)
    .slice(0, 4);

  const todayEvents = eventsOn(today);
  const nothingYet = !state.subjects.length && !state.tasks.length && !state.routines.length && !state.events.length;
  if (nothingYet) {
    return `${demoBanner()}<div class="hero"><div class="hero-date">${esc(cap(fmtLong(today)))}</div></div>
    <section class="section"><div class="card welcome">
      <h2>¡Bienvenido! 👋</h2>
      <div class="hint">Para empezar:</div>
      <ol class="hint">
        <li>Mete tu <b>horario</b> de clases.</li>
        <li>Apunta tus <b>tareas y exámenes</b>.</li>
        <li>Crea tus <b>rutinas</b> diarias.</li>
      </ol>
      <div style="margin-top:14px"><button class="btn block" data-action="goto" data-tab="horario">Añadir mi horario</button></div>
    </div></section>`;
  }

  const bits = [];
  bits.push(classes.length ? plural(classes.length, 'clase', 'clases') : 'Sin clases');
  if (todayEvents.length) bits.push(plural(todayEvents.length, 'evento', 'eventos'));
  const pendingToday = pending.filter((t) => t.due_date <= today).length;
  if (pendingToday) bits.push(plural(pendingToday, 'tarea para hoy', 'tareas para hoy'));
  if (routines.length) bits.push(`${doneRoutines}/${routines.length} rutinas`);

  let html = `${demoBanner()}<div class="hero">
    <div class="hero-date">${esc(cap(fmtLong(today)))}</div>
    <div class="hero-sub">${esc(bits.join(' · '))}</div>
  </div>`;

  if (exams.length) {
    html += section('Próximos exámenes', `<div class="exams">${exams.map((t) => {
      const d = diffDays(today, t.due_date);
      const s = subj(t.subject_id);
      const count = d === 0 ? 'Hoy' : d === 1 ? 'Mañana' : `${d} <small>días</small>`;
      return `<button class="exam ${d <= 3 ? 'urgent' : ''}" style="--c:${safeColor(s?.color)}" data-action="edit-task" data-id="${esc(t.id)}">
        <div class="count">${count}</div>
        <div class="t">${esc(t.title)}</div>
        <div class="s">${esc(s?.name || '')}${s ? ' · ' : ''}${esc(fmtShort(t.due_date))}</div>
      </button>`;
    }).join('')}</div>`);
  }

  if (todayEvents.length) html += section('Eventos de hoy', list(todayEvents.map((e) => eventRow(e, today))));

  const nextIdx = classes.findIndex((c) => hm(c.start_time) > now);
  html += section('Clases de hoy', classes.length
    ? list(classes.map((c, i) => {
      const live = hm(c.start_time) <= now && now < hm(c.end_time);
      const past = hm(c.end_time) <= now;
      const badge = live ? '<span class="badge live">Ahora</span>' : i === nextIdx ? '<span class="badge next">Siguiente</span>' : '';
      return classRow(c, { badge, past });
    }))
    : empty(wd >= 6 ? 'Hoy no hay clases. ¡A descansar! 😎' : 'Hoy no tienes clases en el horario.'));

  if (routines.length) {
    const pct = Math.round((doneRoutines / routines.length) * 100);
    html += section('Rutinas', `<div class="progress"><div style="width:${pct}%"></div></div>${list(routines.map((r) => {
      const on = !!findLog(r.id, today);
      const st = streak(r);
      return `<li class="row">
        <button class="check ${on ? 'on' : ''}" data-action="toggle-routine" data-id="${esc(r.id)}" aria-label="Marcar ${esc(r.name)}"></button>
        <span class="emoji">${esc(r.emoji)}</span>
        <div class="row-main" data-action="toggle-routine" data-id="${esc(r.id)}"><div class="row-title">${esc(r.name)}</div></div>
        ${st ? `<span class="streak">🔥 ${st}</span>` : ''}
      </li>`;
    }))}`, `<span class="meta">${doneRoutines}/${routines.length}</span>`);
  }

  const late = pending.filter((t) => t.due_date < today).length;
  html += section('Pendiente esta semana', pending.length
    ? list(pending.map(taskRow))
    : empty('Nada pendiente para los próximos 7 días. 🎉'),
  late ? `<span class="meta late">${plural(late, 'atrasada', 'atrasadas')}</span>` : '');

  return html;
}

function viewHorario() {
  const d = state.horarioDay;
  const todayWd = weekdayOf(new Date());
  const chips = DAYS_SHORT.map((l, i) => {
    const wd = i + 1;
    const n = sessionsFor(wd).length;
    return `<button class="chip ${wd === d ? 'active' : ''} ${wd === todayWd ? 'today' : ''}" data-action="set-day" data-day="${wd}"
      aria-label="${DAYS[i]}">${l}${n ? `<i>${n}</i>` : ''}</button>`;
  }).join('');
  const classes = sessionsFor(d);
  let html = `${demoBanner()}<div class="chips">${chips}</div>`;
  html += section(DAYS[d - 1], classes.length
    ? list(classes.map((c) => classRow(c)))
    : empty(`No hay clases el ${DAYS[d - 1].toLowerCase()}.`, '<button class="btn secondary" data-action="add-class">＋ Añadir clase</button>'),
  classes.length ? `<span class="meta">${plural(classes.length, 'clase', 'clases')}</span>` : '');

  const subs = sortedSubjects();
  html += section('Asignaturas', subs.length
    ? list(subs.map((s) => {
      const n = state.class_sessions.filter((c) => c.subject_id === s.id).length;
      const pend = state.tasks.filter((t) => t.subject_id === s.id && !t.done).length;
      const sub = [s.teacher, n ? plural(n, 'clase/semana', 'clases/semana') : null, pend ? plural(pend, 'pendiente', 'pendientes') : null]
        .filter(Boolean).map(esc).join(' · ');
      return `<li class="row" data-action="edit-subject" data-id="${esc(s.id)}">
        <span class="color-dot" style="--c:${safeColor(s.color)}"></span>
        <div class="row-main"><div class="row-title">${esc(s.name)}</div>${sub ? `<div class="row-sub">${sub}</div>` : ''}</div>
        ${ICON_CHEV}
      </li>`;
    }).concat(['<li class="row" data-action="add-subject"><div class="row-main" style="color:var(--accent);font-weight:600">＋ Nueva asignatura</div></li>']))
    : empty('Aún no tienes asignaturas. Se crean al añadir tu primera clase.'));
  return html;
}

function viewTareas() {
  const today = todayStr();
  const tomorrow = addDays(today, 1);
  const week = addDays(today, 7);
  const f = state.tareasFilter;
  const seg = `<div class="seg" role="tablist">
    <button class="${f === 'pendientes' ? 'active' : ''}" data-action="set-filter" data-filter="pendientes">Pendientes (${state.tasks.filter((t) => !t.done).length})</button>
    <button class="${f === 'hechas' ? 'active' : ''}" data-action="set-filter" data-filter="hechas">Hechas</button>
  </div>`;
  let html = demoBanner() + seg;

  if (f === 'hechas') {
    const done = state.tasks.filter((t) => t.done)
      .sort((a, b) => (b.done_at || '').localeCompare(a.done_at || '')).slice(0, 100);
    html += section('Completadas', done.length ? list(done.map(taskRow)) : empty('Todavía no has completado ninguna tarea.'));
    return html;
  }

  const pending = state.tasks.filter((t) => !t.done).sort(byDue);
  if (!pending.length) {
    return html + `<section class="section">${empty('No tienes nada pendiente. 🎉', '<button class="btn" data-action="add-task">＋ Nueva tarea</button>')}</section>`;
  }
  const groups = [
    ['Atrasadas', (t) => t.due_date && t.due_date < today],
    ['Hoy', (t) => t.due_date === today],
    ['Mañana', (t) => t.due_date === tomorrow],
    ['Próximos 7 días', (t) => t.due_date > tomorrow && t.due_date <= week],
    ['Más adelante', (t) => t.due_date > week],
    ['Sin fecha', (t) => !t.due_date],
  ];
  for (const [title, fn] of groups) {
    const items = pending.filter(fn);
    if (items.length) html += section(title, list(items.map(taskRow)), `<span class="meta ${title === 'Atrasadas' ? 'late' : ''}">${items.length}</span>`);
  }
  return html;
}

function viewRutinas() {
  const today = todayStr();
  const days = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
  const all = [...state.routines].sort((a, b) => (a.created_at || '').localeCompare(b.created_at || ''));
  let html = demoBanner();
  if (!all.length) {
    return html + empty('Crea rutinas para lo que quieras hacer a menudo: gimnasio, leer, estudiar…',
      '<button class="btn" data-action="add-routine">＋ Nueva rutina</button>');
  }
  html += `<p class="hint" style="margin:0 4px">Toca un círculo para marcar o desmarcar ese día.</p>`;
  html += section('Últimos 7 días', list(all.map((r) => {
    const st = streak(r);
    const daysTxt = r.days.length === 7 ? 'Todos los días'
      : r.days.length === 5 && [1, 2, 3, 4, 5].every((d) => r.days.includes(d)) ? 'Entre semana'
        : [...r.days].sort().map((d) => DAYS_SHORT[d - 1]).join(' · ');
    const dots = days.map((day) => {
      const wd = weekdayOf(parseDate(day));
      const scheduled = r.days.includes(wd);
      const on = !!findLog(r.id, day);
      const cls = ['wd', on ? 'on' : '', !scheduled && !on ? 'off' : '', day === today ? 'today' : ''].join(' ');
      const label = `${DAYS[wd - 1]} ${parseDate(day).getDate()}`;
      return scheduled || on
        ? `<button class="${cls}" data-action="toggle-routine" data-id="${esc(r.id)}" data-day="${day}" aria-label="${label}">${DAYS_SHORT[wd - 1]}</button>`
        : `<span class="${cls}" aria-label="${label}: no toca">${DAYS_SHORT[wd - 1]}</span>`;
    }).join('');
    return `<li class="row" style="align-items:flex-start">
      <span class="emoji" style="margin-top:2px">${esc(r.emoji)}</span>
      <div class="row-main">
        <div class="row-title" data-action="edit-routine" data-id="${esc(r.id)}">${esc(r.name)}</div>
        <div class="row-sub">${esc(daysTxt)}${st ? `<span class="streak">🔥 ${plural(st, 'día seguido', 'días seguidos')}</span>` : ''}</div>
        <div class="week">${dots}</div>
      </div>
      <button class="icon-btn" style="width:34px;height:34px" data-action="edit-routine" data-id="${esc(r.id)}" aria-label="Editar ${esc(r.name)}">
        <svg viewBox="0 0 24 24" style="width:16px;height:16px"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>
      </button>
    </li>`;
  })));
  return html;
}

function calChip(label, color, cls = '') {
  return `<span class="cal-chip ${cls}" style="--c:${safeColor(color)}">${esc(label)}</span>`;
}

function viewCalendario() {
  const today = todayStr();
  const month = state.calMonth;
  const first = parseDate(month);
  const nextMonth = dateStr(new Date(first.getFullYear(), first.getMonth() + 1, 1));
  const start = addDays(month, -(weekdayOf(first) - 1));
  const sel = state.calSelected;

  const cells = [];
  for (let d = start; d < nextMonth || cells.length % 7 !== 0; d = addDays(d, 1)) {
    const evs = eventsOn(d);
    const tks = tasksOn(d);
    const chips = [
      ...evs.map((e) => calChip(e.title, e.color, 'ev')),
      ...tks.map((t) => calChip(t.title, t.kind === 'examen' ? '#ef4444' : subj(t.subject_id)?.color || '#64748b',
        `tk ${t.kind === 'examen' ? 'exam' : ''} ${t.done ? 'done' : ''}`)),
    ];
    const MAX = 2;
    const shown = chips.slice(0, MAX).join('') + (chips.length > MAX ? `<span class="cal-more">+${chips.length - MAX}</span>` : '');
    const cls = ['cal-cell', d.slice(0, 8) !== month.slice(0, 8) ? 'out' : '', d === today ? 'today' : '', d === sel ? 'sel' : ''].join(' ');
    const label = `${fmtLong(d)}${chips.length ? `, ${plural(chips.length, 'cosa', 'cosas')}` : ''}`;
    cells.push(`<button class="${cls}" data-action="cal-select" data-day="${d}" aria-label="${esc(label)}">
      <span class="cal-num">${parseDate(d).getDate()}</span>${shown}</button>`);
  }

  const title = cap(first.toLocaleDateString('es-ES', { month: 'long', year: 'numeric' }));
  let html = `${demoBanner()}<div class="cal-head">
      <h2>${esc(title)}</h2>
      ${month.slice(0, 8) !== today.slice(0, 8) || sel !== today ? '<button class="btn secondary cal-today" data-action="cal-today">Hoy</button>' : ''}
      <button class="icon-btn" data-action="cal-move" data-dir="-1" aria-label="Mes anterior"><svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg></button>
      <button class="icon-btn" data-action="cal-move" data-dir="1" aria-label="Mes siguiente"><svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg></button>
    </div>
    <div class="cal">
      <div class="cal-week">${DAYS_SHORT.map((l) => `<span>${l}</span>`).join('')}</div>
      <div class="cal-grid">${cells.join('')}</div>
    </div>`;

  // Lo que hay el día seleccionado
  const evs = eventsOn(sel);
  const tks = tasksOn(sel);
  const cls = sessionsFor(weekdayOf(parseDate(sel)));
  const rows = [...evs.map((e) => eventRow(e, sel)), ...tks.map(taskRow)];
  const addBtn = `<button class="btn secondary block" style="margin-top:10px" data-action="add-on-day" data-day="${sel}">＋ Añadir el ${parseDate(sel).getDate()}</button>`;
  html += section(cap(fmtLong(sel)), (rows.length ? list(rows) : empty('Nada apuntado este día.')) + addBtn,
    sel === today ? '<span class="meta">Hoy</span>' : `<span class="meta">${esc(relDay(sel))}</span>`);
  if (cls.length) html += section('Clases', list(cls.map((c) => classRow(c))));
  return html;
}

function relDay(day) {
  const d = diffDays(todayStr(), day);
  if (d === 1) return 'Mañana';
  if (d === -1) return 'Ayer';
  return d > 0 ? `En ${d} días` : `Hace ${-d} días`;
}

const demoBanner = () => (DEMO ? '<div class="demo-banner">Modo demo: datos de ejemplo guardados solo en este navegador</div>' : '');

const VIEWS = { hoy: viewHoy, calendario: viewCalendario, horario: viewHorario, tareas: viewTareas, rutinas: viewRutinas };
const TITLES = { hoy: 'Hoy', calendario: 'Calendario', horario: 'Horario', tareas: 'Tareas', rutinas: 'Rutinas' };

function render() {
  $('#main').innerHTML = VIEWS[state.tab]();
  $('#title').textContent = TITLES[state.tab];
  $$('.tab').forEach((b) => {
    const on = b.dataset.tab === state.tab;
    b.classList.toggle('active', on);
    b.setAttribute('aria-current', on ? 'page' : 'false');
  });
}

/* =========================================================
   Hoja inferior con formularios
   ========================================================= */
function openSheet({ title, body, submitLabel = 'Guardar', onSubmit, onDelete, deleteLabel = 'Eliminar', deleteConfirm }) {
  const dlg = $('#sheet');
  dlg.innerHTML = `<form class="sheet" novalidate>
    <div class="sheet-head">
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
    errEl.textContent = '';
    if (!form.checkValidity()) {
      const bad = form.querySelector(':invalid');
      fail(new Error(bad?.dataset.msg || 'Revisa los campos marcados.'));
      bad?.focus();
      return;
    }
    busy(true);
    try { await onSubmit(new FormData(form), form); dlg.close(); render(); } catch (err) { fail(err); } finally { busy(false); }
  });
  $('[data-close]', form).addEventListener('click', () => dlg.close());
  if (onDelete) {
    $('[data-delete]', form).addEventListener('click', async () => {
      if (!confirm(deleteConfirm || '¿Seguro que quieres eliminarlo? No se puede deshacer.')) return;
      busy(true);
      try { await onDelete(); dlg.close(); render(); toast('Eliminado'); } catch (err) { fail(err); } finally { busy(false); }
    });
  }
  if (!dlg.open) dlg.showModal();
  dlg.scrollTop = 0;
  return form;
}

// Selector de tipo al crear algo nuevo: permite pasar de "evento" a "tarea/examen…" y al revés.
const TYPES = { evento: 'Evento', ...KINDS };
const typeSeg = (current) => `<div class="field"><span>Tipo</span><div class="seg seg-type">${Object.entries(TYPES).map(([k, l]) =>
  `<label><input type="radio" name="kind" value="${k}" ${current === k ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div></div>`;

function wireTypeSwitch(form, dateField) {
  form.addEventListener('change', (e) => {
    if (e.target.name !== 'kind') return;
    const kind = e.target.value;
    const title = form.elements.title.value;
    const date = form.elements[dateField].value || todayStr();
    const isEventForm = dateField === 'date';
    if (kind === 'evento' && !isEventForm) eventForm(null, { title, date });
    if (kind !== 'evento' && isEventForm) taskForm(null, { title, kind, due_date: date });
  });
}

const subjectOptions = (selected) =>
  sortedSubjects().map((s) => `<option value="${esc(s.id)}" ${s.id === selected ? 'selected' : ''}>${esc(s.name)}</option>`).join('');

const colorPicker = (name, current) => `<div class="swatches">${COLORS.map((c) =>
  `<label class="swatch" style="--c:${c}"><input type="radio" name="${name}" value="${c}" ${c === current ? 'checked' : ''} aria-label="Color ${c}"><span></span></label>`).join('')}</div>`;

const nextColor = () => COLORS.find((c) => !state.subjects.some((s) => s.color === c)) || COLORS[state.subjects.length % COLORS.length];

function taskForm(t = null, preset = {}) {
  const v = t || { kind: 'tarea', due_date: todayStr(), ...preset };
  const form = openSheet({
    title: t ? 'Editar tarea' : 'Nuevo',
    body: `
      ${t ? `<div class="field"><span>Tipo</span><div class="seg">${Object.entries(KINDS).map(([k, l]) =>
        `<label><input type="radio" name="kind" value="${k}" ${v.kind === k ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div></div>` : typeSeg(v.kind)}
      <label class="field"><span>Título</span>
        <input name="title" required maxlength="200" value="${esc(v.title)}" placeholder="Ej: Ejercicios tema 3" autocomplete="off" data-msg="Escribe un título."></label>
      <label class="field"><span>Asignatura</span>
        <select name="subject_id"><option value="">Ninguna</option>${subjectOptions(v.subject_id)}</select></label>
      <label class="field"><span>Fecha límite</span>
        <input type="date" name="due_date" value="${esc(v.due_date || '')}"></label>
      <label class="field"><span>Notas</span>
        <textarea name="notes" rows="3" maxlength="2000" placeholder="Opcional">${esc(v.notes)}</textarea></label>`,
    onSubmit: async (fd) => {
      const title = fd.get('title').trim();
      if (!title) throw new Error('Escribe un título.');
      await save('tasks', t?.id, {
        title,
        kind: fd.get('kind') || 'tarea',
        subject_id: fd.get('subject_id') || null,
        due_date: fd.get('due_date') || null,
        notes: fd.get('notes').trim() || null,
      });
      toast(t ? 'Guardado' : 'Añadido');
    },
    onDelete: t ? () => destroy('tasks', t.id) : null,
  });
  if (!t) wireTypeSwitch(form, 'due_date');
}

function eventForm(ev = null, preset = {}) {
  const v = ev || { date: todayStr(), color: COLORS[0], ...preset };
  const allDay = !v.start_time;
  const form = openSheet({
    title: ev ? 'Editar evento' : 'Nuevo',
    body: `
      ${ev ? '' : typeSeg('evento')}
      <label class="field"><span>Título</span>
        <input name="title" required maxlength="200" value="${esc(v.title)}" placeholder="Ej: Cumpleaños de Marta, dentista…" autocomplete="off" data-msg="Escribe un título."></label>
      <div class="two">
        <label class="field"><span>Fecha</span><input type="date" name="date" required value="${esc(v.date)}" data-msg="Elige una fecha."></label>
        <label class="field"><span>Hasta <small>(opcional)</small></span><input type="date" name="end_date" value="${esc(v.end_date || '')}"></label>
      </div>
      <label class="switch-row"><span>Todo el día</span><input type="checkbox" name="all_day" class="switch" ${allDay ? 'checked' : ''}></label>
      <div class="two times" ${allDay ? 'hidden' : ''}>
        <label class="field"><span>Empieza</span><input type="time" name="start_time" value="${esc(hm(v.start_time) || '10:00')}"></label>
        <label class="field"><span>Termina <small>(opcional)</small></span><input type="time" name="end_time" value="${esc(hm(v.end_time))}"></label>
      </div>
      <div class="field"><span>Color</span>${colorPicker('color', safeColor(v.color))}</div>
      <label class="field"><span>Notas</span>
        <textarea name="notes" rows="3" maxlength="2000" placeholder="Opcional">${esc(v.notes)}</textarea></label>`,
    onSubmit: async (fd) => {
      const title = fd.get('title').trim();
      if (!title) throw new Error('Escribe un título.');
      const date = fd.get('date');
      let endDate = fd.get('end_date') || null;
      if (endDate && endDate < date) throw new Error('La fecha «hasta» no puede ser anterior a la de inicio.');
      if (endDate === date) endDate = null;
      const all = fd.get('all_day') === 'on';
      const start = all ? null : fd.get('start_time') || null;
      let end = all ? null : fd.get('end_time') || null;
      if (!all && !start) throw new Error('Pon la hora de inicio o marca «Todo el día».');
      if (end && !endDate && end <= start) throw new Error('La hora de fin tiene que ser posterior a la de inicio.');
      if (!start) end = null;
      await save('events', ev?.id, {
        title, date, end_date: endDate, start_time: start, end_time: end,
        color: fd.get('color') || COLORS[0], notes: fd.get('notes').trim() || null,
      });
      state.calSelected = date;
      toast(ev ? 'Guardado' : 'Evento añadido');
    },
    onDelete: ev ? () => destroy('events', ev.id) : null,
    deleteLabel: 'Eliminar evento',
  });
  const sw = form.elements.all_day;
  sw.addEventListener('change', () => { $('.times', form).hidden = sw.checked; });
  if (!ev) wireTypeSwitch(form, 'date');
}

function classForm(c = null) {
  const v = c || { weekday: state.horarioDay, start_time: '09:00', end_time: '10:00' };
  const hasSubjects = state.subjects.length > 0;
  const form = openSheet({
    title: c ? 'Editar clase' : 'Nueva clase',
    body: `
      <label class="field"><span>Asignatura</span>
        <select name="subject_id">${subjectOptions(v.subject_id)}
          <option value="__new" ${hasSubjects ? '' : 'selected'}>＋ Nueva asignatura…</option></select></label>
      <div class="new-subject" ${hasSubjects ? 'hidden' : ''}>
        <label class="field"><span>Nombre de la asignatura</span>
          <input name="new_name" maxlength="80" placeholder="Ej: Matemáticas" autocomplete="off"></label>
        <div class="field"><span>Color</span>${colorPicker('new_color', nextColor())}</div>
      </div>
      <label class="field"><span>Día</span>
        <select name="weekday">${DAYS.map((d, i) => `<option value="${i + 1}" ${v.weekday === i + 1 ? 'selected' : ''}>${d}</option>`).join('')}</select></label>
      <div class="two">
        <label class="field"><span>Empieza</span><input type="time" name="start_time" required value="${esc(hm(v.start_time))}" data-msg="Pon la hora de inicio."></label>
        <label class="field"><span>Termina</span><input type="time" name="end_time" required value="${esc(hm(v.end_time))}" data-msg="Pon la hora de fin."></label>
      </div>
      <label class="field"><span>Aula</span>
        <input name="room" maxlength="60" value="${esc(v.room)}" placeholder="Opcional, ej: A-12" autocomplete="off"></label>`,
    onSubmit: async (fd) => {
      const start = fd.get('start_time');
      const end = fd.get('end_time');
      if (end <= start) throw new Error('La hora de fin tiene que ser posterior a la de inicio.');
      let sid = fd.get('subject_id');
      if (sid === '__new') {
        const name = fd.get('new_name').trim();
        if (!name) throw new Error('Escribe el nombre de la asignatura.');
        sid = (await save('subjects', null, { name, color: fd.get('new_color') || nextColor() })).id;
      }
      const weekday = Number(fd.get('weekday'));
      await save('class_sessions', c?.id, { subject_id: sid, weekday, start_time: start, end_time: end, room: fd.get('room').trim() || null });
      state.horarioDay = weekday;
      toast(c ? 'Guardado' : 'Clase añadida');
    },
    onDelete: c ? () => destroy('class_sessions', c.id) : null,
    deleteLabel: 'Eliminar clase',
  });
  const sel = $('select[name=subject_id]', form);
  const box = $('.new-subject', form);
  sel.addEventListener('change', () => { box.hidden = sel.value !== '__new'; if (!box.hidden) $('input', box).focus(); });
}

function subjectForm(s = null) {
  const v = s || { color: nextColor() };
  const n = s ? state.class_sessions.filter((c) => c.subject_id === s.id).length : 0;
  openSheet({
    title: s ? 'Editar asignatura' : 'Nueva asignatura',
    body: `
      <label class="field"><span>Nombre</span>
        <input name="name" required maxlength="80" value="${esc(v.name)}" placeholder="Ej: Matemáticas" autocomplete="off" data-msg="Escribe el nombre."></label>
      <label class="field"><span>Profesor/a</span>
        <input name="teacher" maxlength="80" value="${esc(v.teacher)}" placeholder="Opcional" autocomplete="off"></label>
      <div class="field"><span>Color</span>${colorPicker('color', safeColor(v.color))}</div>`,
    onSubmit: async (fd) => {
      const name = fd.get('name').trim();
      if (!name) throw new Error('Escribe el nombre.');
      await save('subjects', s?.id, { name, teacher: fd.get('teacher').trim() || null, color: fd.get('color') || v.color });
      toast(s ? 'Guardado' : 'Asignatura creada');
    },
    onDelete: s ? () => destroy('subjects', s.id) : null,
    deleteLabel: 'Eliminar asignatura',
    deleteConfirm: n
      ? `Se eliminará la asignatura y sus ${n} clases del horario. Las tareas se quedan, pero sin asignatura. ¿Continuar?`
      : '¿Eliminar esta asignatura? Las tareas se quedan, pero sin asignatura.',
  });
}

function routineForm(r = null) {
  const v = r || { emoji: '✅', days: [1, 2, 3, 4, 5, 6, 7] };
  const form = openSheet({
    title: r ? 'Editar rutina' : 'Nueva rutina',
    body: `
      <label class="field"><span>Nombre</span>
        <input name="name" required maxlength="80" value="${esc(v.name)}" placeholder="Ej: Gimnasio, leer 20 min…" autocomplete="off" data-msg="Escribe un nombre."></label>
      <div class="field"><span>Icono</span>
        <div class="two" style="grid-template-columns:64px 1fr;align-items:start">
          <input name="emoji" maxlength="8" value="${esc(v.emoji)}" style="text-align:center;font-size:22px" aria-label="Emoji">
          <div class="emojis">${EMOJIS.map((e) => `<button type="button" data-emoji="${e}" aria-label="Usar ${e}">${e}</button>`).join('')}</div>
        </div></div>
      <div class="field"><span>¿Qué días?</span>
        <div class="daypick">${DAYS_SHORT.map((l, i) => `<label><input type="checkbox" name="days" value="${i + 1}" ${v.days.includes(i + 1) ? 'checked' : ''} aria-label="${DAYS[i]}"><span>${l}</span></label>`).join('')}</div>
        <div style="display:flex;gap:8px;margin-top:4px">
          <button type="button" class="linkbtn" data-days="1,2,3,4,5,6,7">Todos</button>
          <button type="button" class="linkbtn" data-days="1,2,3,4,5">Entre semana</button>
          <button type="button" class="linkbtn" data-days="6,7">Fin de semana</button>
        </div></div>`,
    onSubmit: async (fd) => {
      const name = fd.get('name').trim();
      if (!name) throw new Error('Escribe un nombre.');
      const days = fd.getAll('days').map(Number).sort();
      if (!days.length) throw new Error('Elige al menos un día.');
      await save('routines', r?.id, { name, emoji: fd.get('emoji').trim() || '✅', days });
      toast(r ? 'Guardado' : 'Rutina creada');
    },
    onDelete: r ? () => destroy('routines', r.id) : null,
    deleteLabel: 'Eliminar rutina',
    deleteConfirm: '¿Eliminar esta rutina y todo su historial?',
  });
  form.addEventListener('click', (e) => {
    const em = e.target.closest('[data-emoji]');
    if (em) form.elements.emoji.value = em.dataset.emoji;
    const ds = e.target.closest('[data-days]');
    if (ds) {
      const set = ds.dataset.days.split(',');
      $$('input[name=days]', form).forEach((cb) => { cb.checked = set.includes(cb.value); });
    }
  });
}

function settingsSheet() {
  const email = DEMO ? 'Modo demo' : state.user?.email;
  const counts = `${plural(state.subjects.length, 'asignatura', 'asignaturas')} · ${plural(state.tasks.length, 'tarea', 'tareas')} · ${plural(state.routines.length, 'rutina', 'rutinas')}`;
  const form = openSheet({
    title: 'Cuenta',
    submitLabel: null,
    body: `
      <ul class="list settings-list">
        <li class="row"><div class="row-main"><div class="row-sub">Sesión iniciada como</div><div class="row-title">${esc(email)}</div></div></li>
        <li class="row"><div class="row-main"><div class="row-sub">Tus datos</div><div class="row-title" style="font-weight:500">${esc(counts)}</div></div></li>
      </ul>
      <button type="button" class="btn secondary block" data-refresh>Actualizar datos</button>
      ${DEMO
        ? '<button type="button" class="btn danger block" data-reset>Reiniciar datos de ejemplo</button>'
        : '<button type="button" class="btn danger block" data-logout>Cerrar sesión</button>'}
      <p class="hint">Para usarla como app en el iPhone: ábrela en Safari → botón Compartir → «Añadir a pantalla de inicio».</p>`,
  });
  form.addEventListener('click', async (e) => {
    if (e.target.closest('[data-refresh]')) { await refresh(true); $('#sheet').close(); toast('Datos actualizados'); }
    if (e.target.closest('[data-reset]')) { db.reset(); location.reload(); }
    if (e.target.closest('[data-logout]')) { await sb.auth.signOut(); $('#sheet').close(); showLogin(); }
  });
}

/* =========================================================
   Acciones
   ========================================================= */
async function toggleTask(id) {
  const t = state.tasks.find((x) => x.id === id);
  if (!t) return;
  const prev = { done: t.done, done_at: t.done_at };
  const done = !t.done;
  Object.assign(t, { done, done_at: done ? new Date().toISOString() : null });
  render();
  if (done) toast('¡Hecha! ✓');
  try { await db.update('tasks', id, { done: t.done, done_at: t.done_at }); } catch (err) { Object.assign(t, prev); render(); throw err; }
}

async function toggleRoutine(id, day = todayStr()) {
  const log = findLog(id, day);
  if (log) {
    if (String(log.id).startsWith('tmp-')) return;
    state.routine_logs = state.routine_logs.filter((l) => l !== log);
    render();
    try { await db.remove('routine_logs', log.id); } catch (err) { state.routine_logs.push(log); render(); throw err; }
  } else {
    const tmp = { id: `tmp-${Date.now()}`, routine_id: id, day };
    state.routine_logs.push(tmp);
    render();
    try { Object.assign(tmp, await db.insert('routine_logs', { routine_id: id, day })); } catch (err) {
      state.routine_logs = state.routine_logs.filter((l) => l !== tmp); render(); throw err;
    }
  }
}

const find = (table, id) => state[table].find((x) => x.id === id);

async function handleAction(el) {
  const { action, id } = el.dataset;
  switch (action) {
    case 'toggle-task': return toggleTask(id);
    case 'toggle-routine': return toggleRoutine(id, el.dataset.day);
    case 'edit-task': return taskForm(find('tasks', id));
    case 'edit-class': return classForm(find('class_sessions', id));
    case 'edit-subject': return subjectForm(find('subjects', id));
    case 'edit-routine': return routineForm(find('routines', id));
    case 'add-task': return taskForm();
    case 'add-class': return classForm();
    case 'add-subject': return subjectForm();
    case 'add-routine': return routineForm();
    case 'edit-event': return eventForm(find('events', id));
    case 'add-on-day': return eventForm(null, { date: el.dataset.day || state.calSelected });
    case 'cal-select': state.calSelected = el.dataset.day; state.calMonth = el.dataset.day.slice(0, 8) + '01'; return render();
    case 'cal-move': return moveMonth(Number(el.dataset.dir));
    case 'cal-today': state.calSelected = todayStr(); state.calMonth = todayStr().slice(0, 8) + '01'; return render();
    case 'set-day': state.horarioDay = Number(el.dataset.day); return render();
    case 'set-filter': state.tareasFilter = el.dataset.filter; return render();
    case 'goto': return goTab(el.dataset.tab);
    default: return undefined;
  }
}

function goTab(tab) {
  state.tab = tab;
  render();
  window.scrollTo(0, 0);
}

function moveMonth(dir) {
  const m = parseDate(state.calMonth);
  const next = new Date(m.getFullYear(), m.getMonth() + dir, 1);
  state.calMonth = dateStr(next);
  // Selecciona el día 1 del nuevo mes, o hoy si es el mes actual.
  state.calSelected = todayStr().slice(0, 8) === state.calMonth.slice(0, 8) ? todayStr() : state.calMonth;
  render();
}

const FAB_ACTION = { hoy: 'add-task', calendario: 'add-on-day', horario: 'add-class', tareas: 'add-task', rutinas: 'add-routine' };

function errMsg(err) {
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
function toast(text) {
  const el = $('#toast');
  el.textContent = text;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
}

async function refresh(force = false) {
  if (!state.user) return;
  if (!force && Date.now() - state.lastLoad < 20000) return;
  if ($('#sheet').open) return;
  try { await loadAll(); render(); } catch (err) { if (force) toast(errMsg(err)); }
}

/* =========================================================
   Inicio de sesión
   ========================================================= */
let signupMode = false;

function showLogin(message = '', kind = '') {
  state.user = null;
  $('#splash').hidden = true;
  $('#app').hidden = true;
  $('#login').hidden = false;
  setLoginMode(false);
  const msg = $('#login-msg');
  msg.textContent = message;
  msg.className = `msg ${kind}`;
}

function setLoginMode(signup) {
  signupMode = signup;
  $('#login-submit').textContent = signup ? 'Crear cuenta' : 'Entrar';
  $('#login-toggle').textContent = signup ? '¿Ya tienes cuenta? Entra' : '¿No tienes cuenta? Créala';
  $('#login-sub').textContent = signup ? 'Crea tu cuenta (solo hace falta una vez).' : 'Entra para ver tu horario, tareas y rutinas.';
  $('#login-form').elements.password.autocomplete = signup ? 'new-password' : 'current-password';
}

async function onLoginSubmit(e) {
  e.preventDefault();
  const form = e.currentTarget;
  const msg = $('#login-msg');
  const btn = $('#login-submit');
  const email = form.elements.email.value.trim();
  const password = form.elements.password.value;
  msg.textContent = '';
  if (!form.checkValidity()) { msg.className = 'msg err'; msg.textContent = 'Escribe tu email y una contraseña de al menos 6 caracteres.'; return; }
  btn.disabled = true;
  try {
    if (signupMode) {
      const redirect = location.origin + location.pathname;
      const { data, error } = await sb.auth.signUp({ email, password, options: { emailRedirectTo: redirect } });
      if (error) throw error;
      if (data.session) { await startApp(data.session.user); return; }
      setLoginMode(false);
      msg.className = 'msg ok';
      msg.textContent = 'Cuenta creada. Te hemos enviado un email: confírmalo y luego entra aquí.';
    } else {
      const { data, error } = await sb.auth.signInWithPassword({ email, password });
      if (error) throw error;
      await startApp(data.user);
    }
  } catch (err) {
    msg.className = 'msg err';
    msg.textContent = errMsg(err);
  } finally {
    btn.disabled = false;
  }
}

async function startApp(user) {
  state.user = user;
  $('#login').hidden = true;
  $('#splash').hidden = false;
  try {
    await loadAll();
  } catch (err) {
    showLogin(errMsg(err), 'err');
    return;
  }
  $('#splash').hidden = true;
  $('#app').hidden = false;
  render();
}

/* =========================================================
   Arranque
   ========================================================= */
function wireEvents() {
  $('#main').addEventListener('click', async (e) => {
    const el = e.target.closest('[data-action]');
    if (!el) return;
    try { await handleAction(el); } catch (err) { toast(errMsg(err)); }
  });
  $$('.tab').forEach((b) => b.addEventListener('click', () => goTab(b.dataset.tab)));
  $('#fab').addEventListener('click', () => handleAction({ dataset: { action: FAB_ACTION[state.tab] } }));
  $('#btn-settings').addEventListener('click', settingsSheet);

  // Deslizar a izquierda/derecha sobre el calendario cambia de mes.
  let touch = null;
  $('#main').addEventListener('touchstart', (e) => {
    touch = e.target.closest('.cal') ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null;
  }, { passive: true });
  $('#main').addEventListener('touchend', (e) => {
    if (!touch) return;
    const dx = e.changedTouches[0].clientX - touch.x;
    const dy = e.changedTouches[0].clientY - touch.y;
    touch = null;
    if (Math.abs(dx) > 50 && Math.abs(dy) < 40) moveMonth(dx < 0 ? 1 : -1);
  }, { passive: true });
  $('#sheet').addEventListener('click', (e) => { if (e.target === e.currentTarget) e.currentTarget.close(); });
  $('#login-form').addEventListener('submit', onLoginSubmit);
  $('#login-toggle').addEventListener('click', () => { setLoginMode(!signupMode); $('#login-msg').textContent = ''; });

  // Al volver a la app (p. ej. desde otra app del iPhone) se recargan los datos.
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
  // Cada minuto se actualiza la vista de Hoy ("Ahora", "Siguiente"…) y se cambia de día si toca.
  let lastDay = todayStr();
  setInterval(() => {
    if (document.hidden || $('#sheet').open || !state.user) return;
    if (todayStr() !== lastDay) { lastDay = todayStr(); state.horarioDay = weekdayOf(new Date()); }
    if (state.tab === 'hoy') render();
  }, 60000);
}

async function boot() {
  wireEvents();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});

  if (DEMO) { await startApp({ email: 'demo' }); return; }

  sb.auth.onAuthStateChange((event) => { if (event === 'SIGNED_OUT' && state.user) showLogin(); });
  const { data: { session } } = await sb.auth.getSession();
  if (session) await startApp(session.user);
  else showLogin();
}

boot().catch((err) => {
  $('#splash').textContent = `No se ha podido cargar la app: ${errMsg(err)}`;
});
