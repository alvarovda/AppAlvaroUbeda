import {
  $, $$, esc, todayStr, parseDate, addDays, diffDays, weekdayOf, mondayOf, hm, toMin, nowHM, cap, plural,
  DAYS, DAYS_SHORT, COLORS, KINDS, PRIORITIES, EMOJIS, safeColor, fmtLong, fmtShort, relDay, dateStr,
} from './utils.js';
import {
  DEMO, sb, app, db, state, loadAll, save, destroy, find, subj, sortedSubjects, sessionsFor, routinesFor, findLog,
  eventsOn, tasksOn, byDue, streak, section, list, empty, subjTag, ICON_CHEV, demoBanner, subjectOptions,
  colorPicker, seg, segButtons, taskRow, openSheet, errMsg, toast, confetti, applyPrefs,
} from './core.js';
import { extra } from './mas.js';

/* =========================================================
   Piezas de interfaz
   ========================================================= */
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
  if (e.end_date && e.end_date !== e.date) return `Día ${diffDays(e.date, day) + 1}/${diffDays(e.date, e.end_date) + 1}`;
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

const taskColor = (t) => (t.kind === 'examen' ? '#ef4444' : subj(t.subject_id)?.color || '#64748b');
const calChip = (label, color, cls = '', attrs = '') =>
  `<span class="cal-chip ${cls}" style="--c:${safeColor(color)}" ${attrs}>${esc(label)}</span>`;

/* ---------- Rejilla por horas (vista semana) ---------- */
function timeGrid(cols) {
  let minH = 8;
  let maxH = 20;
  cols.forEach((c) => c.blocks.forEach((b) => {
    minH = Math.min(minH, Math.floor(toMin(b.start) / 60));
    maxH = Math.max(maxH, Math.ceil(toMin(b.end) / 60));
  }));
  maxH = Math.min(24, maxH);
  const PX = 44;
  const hours = Array.from({ length: maxH - minH }, (_, i) => minH + i);
  const hasAllday = cols.some((c) => c.allday.length);
  const nowMin = toMin(nowHM());
  const tpl = `style="grid-template-columns:30px repeat(${cols.length}, minmax(0,1fr))"`;

  const colHtml = cols.map((c) => {
    const blocks = [...c.blocks].sort((a, b) => toMin(a.start) - toMin(b.start));
    // Reparte en carriles los bloques que se solapan.
    const lanes = [];
    blocks.forEach((b) => {
      let lane = lanes.findIndex((end) => end <= toMin(b.start));
      if (lane < 0) { lane = lanes.length; lanes.push(0); }
      lanes[lane] = toMin(b.end);
      b.lane = lane;
    });
    const n = Math.max(1, lanes.length);
    const items = blocks.map((b) => {
      const top = ((toMin(b.start) - minH * 60) / 60) * PX;
      const h = Math.max(20, ((toMin(b.end) - toMin(b.start)) / 60) * PX - 2);
      return `<div class="tg-block ${b.muted ? 'muted' : ''}" data-action="${b.action}" data-id="${esc(b.id)}"
        style="top:${top}px;height:${h}px;left:${(b.lane / n) * 100}%;width:calc(${100 / n}% - 2px);--c:${safeColor(b.color)}">
        <b>${esc(b.title)}</b>${h > 36 && b.sub ? `<span>${esc(b.sub)}</span>` : ''}</div>`;
    }).join('');
    const now = c.today && nowMin >= minH * 60 && nowMin <= maxH * 60
      ? `<div class="tg-now" style="top:${((nowMin - minH * 60) / 60) * PX}px"></div>` : '';
    return `<div class="tg-col ${c.today ? 'today' : ''}">${items}${now}</div>`;
  }).join('');

  return `<div class="tg">
    <div class="tg-head" ${tpl}><span></span>${cols.map((c) =>
      `<button class="tg-day ${c.today ? 'today' : ''} ${c.sel ? 'sel' : ''}" ${c.headAttrs || ''}>${esc(c.head)}${c.sub ? `<b>${esc(c.sub)}</b>` : ''}</button>`).join('')}</div>
    ${hasAllday ? `<div class="tg-allday" ${tpl}><span class="tg-label">todo el día</span>${cols.map((c) => `<div>${c.allday.join('')}</div>`).join('')}</div>` : ''}
    <div class="tg-body" ${tpl} style="--px:${PX}px">
      <div class="tg-hours" style="height:${hours.length * PX}px">${hours.map((h) => `<span style="top:${(h - minH) * PX}px">${h}</span>`).join('')}</div>
      ${colHtml}
    </div>
  </div>`;
}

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
  const pending = state.tasks.filter((t) => !t.done && t.kind !== 'examen' && t.due_date && t.due_date <= limit).sort(byDue);
  const exams = state.tasks.filter((t) => !t.done && t.kind === 'examen' && t.due_date && t.due_date >= today).sort(byDue).slice(0, 4);
  const todayEvents = eventsOn(today);

  const nothingYet = !state.subjects.length && !state.tasks.length && !state.routines.length && !state.events.length;
  if (nothingYet) {
    return `${demoBanner()}${extra.hoyTop()}
    <section class="section"><div class="card welcome">
      <h2>¡Bienvenido! 👋</h2>
      <div class="hint">Para empezar:</div>
      <ol class="hint">
        <li>Mete tu <b>horario</b> de clases.</li>
        <li>Apunta tus <b>tareas, exámenes</b> y eventos en el calendario.</li>
        <li>Crea tus <b>rutinas</b> y echa un ojo a todo lo que hay en <b>Más</b>.</li>
      </ol>
      <div style="margin-top:14px;display:grid;gap:8px">
        <button class="btn block" data-action="goto" data-tab="horario">Añadir mi horario</button>
        <button class="btn secondary block" data-action="goto" data-tab="ajustes">Poner mi nombre y ciudad</button>
      </div>
    </div></section>`;
  }

  const bits = [];
  bits.push(classes.length ? plural(classes.length, 'clase', 'clases') : 'Sin clases');
  if (todayEvents.length) bits.push(plural(todayEvents.length, 'evento', 'eventos'));
  const pendingToday = pending.filter((t) => t.due_date <= today).length;
  if (pendingToday) bits.push(plural(pendingToday, 'tarea para hoy', 'tareas para hoy'));
  if (routines.length) bits.push(`${doneRoutines}/${routines.length} rutinas`);

  let html = `${demoBanner()}${extra.hoyTop(bits.join(' · '))}`;
  html += extra.hoyPomodoro();

  if (exams.length) {
    html += section('Próximos exámenes', `<div class="exams">${exams.map((t) => {
      const d = diffDays(today, t.due_date);
      const s = subj(t.subject_id);
      const count = d === 0 ? 'Hoy' : d === 1 ? 'Mañana' : `<span data-count="${d}">${d}</span> <small>días</small>`;
      return `<button class="exam ${d <= 3 ? 'urgent' : ''}" style="--c:${safeColor(s?.color)}" data-action="edit-task" data-id="${esc(t.id)}">
        <div class="count">${count}</div>
        <div class="t">${esc(t.title)}</div>
        <div class="s">${esc(s?.name || '')}${s ? ' · ' : ''}${esc(fmtShort(t.due_date))}</div>
      </button>`;
    }).join('')}</div>`);
  }

  html += section('Tu día', dayTimeline(classes, todayEvents, now, wd), classes.length ? `<span class="meta">${plural(classes.length, 'clase', 'clases')}</span>` : '');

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

  html += extra.hoyDiario();

  const late = pending.filter((t) => t.due_date < today).length;
  html += section('Pendiente esta semana', pending.length
    ? list(pending.map(taskRow))
    : empty('Nada pendiente para los próximos 7 días. 🎉'),
  late ? `<span class="meta late">${plural(late, 'atrasada', 'atrasadas')}</span>` : '');

  html += extra.hoyBottom();
  return html;
}

// Línea de tiempo del día: clases y eventos con hora, y una marca de "ahora".
function dayTimeline(classes, events, now, wd) {
  const today = todayStr();
  const allDay = events.filter((e) => !e.start_time || (e.end_date && e.end_date !== e.date));
  const items = [
    ...classes.map((c) => {
      const s = subj(c.subject_id);
      return {
        start: hm(c.start_time), end: hm(c.end_time), title: s?.name || 'Clase', sub: [c.room, s?.teacher].filter(Boolean).join(' · '),
        color: s?.color, action: 'edit-class', id: c.id,
      };
    }),
    ...events.filter((e) => !allDay.includes(e)).map((e) => ({
      start: hm(e.start_time), end: e.end_time ? hm(e.end_time) : '', title: e.title, sub: e.notes || 'Evento', color: e.color, action: 'edit-event', id: e.id,
    })),
  ].sort((a, b) => a.start.localeCompare(b.start));

  let html = '';
  if (allDay.length) {
    html += `<div class="allday">${allDay.map((e) => `<button class="allday-chip" style="--c:${safeColor(e.color)}" data-action="edit-event" data-id="${esc(e.id)}">${esc(e.title)} <small>${esc(eventTime(e, today))}</small></button>`).join('')}</div>`;
  }
  if (!items.length) {
    return html + empty(wd >= 6 ? 'Hoy no hay clases. Día libre para lo que quieras.' : 'Nada con hora para hoy.');
  }
  const rows = [];
  let nowPlaced = false;
  const nowRow = `<li class="tl-now" aria-label="Ahora, ${now}"><time>Ahora</time><span class="tl-dot"></span><span class="tl-rule" data-t="${now}"></span></li>`;
  items.forEach((it) => {
    const end = it.end || it.start;
    const live = it.start <= now && now < end;
    const past = end <= now && !live;
    if (!nowPlaced && !live && it.start > now) { rows.push(nowRow); nowPlaced = true; }
    if (live) nowPlaced = true;
    rows.push(`<li class="tl-item ${live ? 'live' : ''} ${past ? 'past' : ''}" style="--c:${safeColor(it.color)}">
      <time>${esc(it.start)}${it.end ? `<small>${esc(it.end)}</small>` : ''}</time>
      <span class="tl-dot"></span>
      <div class="tl-body" data-action="${it.action}" data-id="${esc(it.id)}">
        <b>${esc(it.title)}${live ? '<span class="badge live">Ahora</span>' : ''}</b>
        ${it.sub ? `<span>${esc(it.sub)}</span>` : ''}
      </div>
    </li>`);
  });
  if (!nowPlaced) rows.push(nowRow);
  return `${html}<ol class="timeline">${rows.join('')}</ol>`;
}

/* ---------- Calendario ---------- */
function viewCalendario() {
  const today = todayStr();
  const sel = state.calSelected;
  const v = state.calView;
  const modes = segButtons('cal-view', { mes: 'Mes', semana: 'Semana', agenda: 'Agenda' }, v);
  let html = `${demoBanner()}${modes}`;

  if (v === 'agenda') return html + calAgenda();

  let title;
  if (v === 'mes') {
    title = cap(parseDate(state.calMonth).toLocaleDateString('es-ES', { month: 'long', year: 'numeric' }));
  } else {
    const mon = mondayOf(sel);
    const sun = addDays(mon, 6);
    title = `${parseDate(mon).getDate()} – ${parseDate(sun).getDate()} ${parseDate(sun).toLocaleDateString('es-ES', { month: 'short' })}`;
  }
  const atToday = v === 'mes' ? state.calMonth.slice(0, 7) === today.slice(0, 7) && sel === today : mondayOf(sel) === mondayOf(today);
  html += `<div class="cal-head">
      <h2>${esc(title)}</h2>
      ${atToday ? '' : '<button class="btn secondary cal-today" data-action="cal-today">Hoy</button>'}
      <button class="icon-btn" data-action="cal-move" data-dir="-1" aria-label="Anterior"><svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg></button>
      <button class="icon-btn" data-action="cal-move" data-dir="1" aria-label="Siguiente"><svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg></button>
    </div>`;

  html += v === 'mes' ? calMonthGrid() : calWeekGrid();

  // Lo que hay el día seleccionado
  const evs = eventsOn(sel);
  const tks = tasksOn(sel);
  const cls = sessionsFor(weekdayOf(parseDate(sel)));
  const rows = [...evs.map((e) => eventRow(e, sel)), ...tks.map(taskRow)];
  const addBtn = `<button class="btn secondary block" style="margin-top:10px" data-action="add-on-day" data-day="${sel}">＋ Añadir el ${parseDate(sel).getDate()}</button>`;
  html += section(cap(fmtLong(sel)), (rows.length ? list(rows) : empty('Nada apuntado este día.')) + addBtn, `<span class="meta">${esc(relDay(sel))}</span>`);
  if (cls.length && v === 'mes') html += section('Clases', list(cls.map((c) => classRow(c))));
  return html;
}

function calMonthGrid() {
  const today = todayStr();
  const month = state.calMonth;
  const first = parseDate(month);
  const nextMonth = dateStr(new Date(first.getFullYear(), first.getMonth() + 1, 1));
  const start = mondayOf(month);
  const sel = state.calSelected;
  const cells = [];
  for (let d = start; d < nextMonth || cells.length % 7 !== 0; d = addDays(d, 1)) {
    const chips = [
      ...eventsOn(d).map((e) => calChip(e.title, e.color, 'ev')),
      ...tasksOn(d).map((t) => calChip(t.title, taskColor(t), `tk ${t.kind === 'examen' ? 'exam' : ''} ${t.done ? 'done' : ''}`)),
    ];
    const MAX = 2;
    const shown = chips.slice(0, MAX).join('') + (chips.length > MAX ? `<span class="cal-more">+${chips.length - MAX}</span>` : '');
    const cls = ['cal-cell', d.slice(0, 7) !== month.slice(0, 7) ? 'out' : '', d === today ? 'today' : '', d === sel ? 'sel' : ''].join(' ');
    const label = `${fmtLong(d)}${chips.length ? `, ${plural(chips.length, 'cosa', 'cosas')}` : ''}`;
    cells.push(`<button class="${cls}" data-action="cal-select" data-day="${d}" aria-label="${esc(label)}">
      <span class="cal-num">${parseDate(d).getDate()}</span>${shown}</button>`);
  }
  return `<div class="cal swipe">
    <div class="cal-week">${DAYS_SHORT.map((l) => `<span>${l}</span>`).join('')}</div>
    <div class="cal-grid">${cells.join('')}</div>
  </div>`;
}

function calWeekGrid() {
  const today = todayStr();
  const mon = mondayOf(state.calSelected);
  const cols = Array.from({ length: 7 }, (_, i) => {
    const d = addDays(mon, i);
    const wd = i + 1;
    const blocks = [];
    sessionsFor(wd).forEach((c) => {
      const s = subj(c.subject_id);
      blocks.push({ start: c.start_time, end: c.end_time, title: s?.name || 'Clase', sub: c.room, color: s?.color, action: 'edit-class', id: c.id, muted: true });
    });
    const allday = [];
    eventsOn(d).forEach((e) => {
      if (e.start_time && !(e.end_date && e.end_date !== e.date)) {
        const end = e.end_time || `${String(Math.min(23, Number(hm(e.start_time).slice(0, 2)) + 1)).padStart(2, '0')}:${hm(e.start_time).slice(3)}`;
        blocks.push({ start: e.start_time, end, title: e.title, sub: eventTime(e, d), color: e.color, action: 'edit-event', id: e.id });
      } else {
        allday.push(calChip(e.title, e.color, 'ev', `data-action="edit-event" data-id="${esc(e.id)}"`));
      }
    });
    tasksOn(d).forEach((t) => allday.push(calChip(t.title, taskColor(t), `tk ${t.kind === 'examen' ? 'exam' : ''} ${t.done ? 'done' : ''}`, `data-action="edit-task" data-id="${esc(t.id)}"`)));
    return {
      head: DAYS_SHORT[i], sub: String(parseDate(d).getDate()), today: d === today, sel: d === state.calSelected,
      headAttrs: `data-action="cal-select" data-day="${d}"`, blocks, allday,
    };
  });
  return `<div class="swipe">${timeGrid(cols)}</div><p class="hint" style="margin:8px 4px 0">Las clases salen en gris claro. Toca un día para ver su detalle abajo.</p>`;
}

function calAgenda() {
  const today = todayStr();
  let html = '';
  let count = 0;
  for (let i = 0; i < 90 && count < 40; i++) {
    const d = addDays(today, i);
    const evs = eventsOn(d);
    const tks = tasksOn(d).filter((t) => !t.done);
    if (!evs.length && !tks.length) continue;
    count += evs.length + tks.length;
    html += section(`${cap(fmtLong(d))}`, list([...evs.map((e) => eventRow(e, d)), ...tks.map(taskRow)]), `<span class="meta">${esc(relDay(d))}</span>`);
  }
  return html || `<section class="section">${empty('No hay nada en los próximos 3 meses.', '<button class="btn" data-action="add-on-day">＋ Añadir algo</button>')}</section>`;
}

/* ---------- Tareas ---------- */
function viewTareas() {
  const f = state.tareasFilter;
  const subs = sortedSubjects();
  let html = demoBanner();
  html += segButtons('set-filter', { pendientes: `Pendientes (${state.tasks.filter((t) => !t.done).length})`, hechas: 'Hechas' }, f);
  html += `<div class="search"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>
    <input id="task-search" type="search" data-live="tasks" placeholder="Buscar tareas…" value="${esc(state.tareasQuery)}" autocomplete="off" enterkeyhint="search"></div>`;
  if (subs.length) {
    html += `<div class="pills">${[['', 'Todas', null], ...subs.map((s) => [s.id, s.name, s.color])].map(([id, name, color]) =>
      `<button class="pill ${state.tareasSubject === id ? 'active' : ''}" data-action="task-subject" data-value="${esc(id)}" ${color ? `style="--c:${safeColor(color)}"` : ''}>${color ? '<i></i>' : ''}${esc(name)}</button>`).join('')}</div>`;
  }
  return `${html}<div id="tareas-results">${tareasResults()}</div>`;
}

function tareasResults() {
  const today = todayStr();
  const tomorrow = addDays(today, 1);
  const week = addDays(today, 7);
  const q = state.tareasQuery.trim().toLowerCase();
  const match = (t) => (!q || t.title.toLowerCase().includes(q) || (t.notes || '').toLowerCase().includes(q) || (subj(t.subject_id)?.name || '').toLowerCase().includes(q))
    && (!state.tareasSubject || t.subject_id === state.tareasSubject);

  if (state.tareasFilter === 'hechas') {
    const done = state.tasks.filter((t) => t.done && match(t)).sort((a, b) => (b.done_at || '').localeCompare(a.done_at || '')).slice(0, 150);
    return section('Completadas', done.length ? list(done.map(taskRow)) : empty(q ? 'Ninguna tarea hecha coincide.' : 'Todavía no has completado ninguna tarea.'));
  }
  const pending = state.tasks.filter((t) => !t.done && match(t)).sort(byDue);
  if (!pending.length) {
    return `<section class="section">${empty(q || state.tareasSubject ? 'Ninguna tarea coincide.' : 'No tienes nada pendiente. 🎉', q ? '' : '<button class="btn" data-action="add-task">＋ Nueva tarea</button>')}</section>`;
  }
  const groups = [
    ['Atrasadas', (t) => t.due_date && t.due_date < today],
    ['Hoy', (t) => t.due_date === today],
    ['Mañana', (t) => t.due_date === tomorrow],
    ['Próximos 7 días', (t) => t.due_date > tomorrow && t.due_date <= week],
    ['Más adelante', (t) => t.due_date > week],
    ['Sin fecha', (t) => !t.due_date],
  ];
  let html = '';
  for (const [title, fn] of groups) {
    const items = pending.filter(fn);
    if (items.length) html += section(title, list(items.map(taskRow)), `<span class="meta ${title === 'Atrasadas' ? 'late' : ''}">${items.length}</span>`);
  }
  return html;
}

/* ---------- Horario ---------- */
function viewHorario() {
  let html = demoBanner() + segButtons('horario-view', { dia: 'Por días', semana: 'Semana' }, state.horarioView);

  if (state.horarioView === 'semana') {
    const todayWd = weekdayOf(new Date());
    const weekend = sessionsFor(6).length || sessionsFor(7).length;
    const cols = DAYS_SHORT.slice(0, weekend ? 7 : 5).map((l, i) => {
      const wd = i + 1;
      return {
        head: DAYS[i].slice(0, 3), today: wd === todayWd, headAttrs: `data-action="set-day" data-day="${wd}" data-switch="dia"`, allday: [],
        blocks: sessionsFor(wd).map((c) => {
          const s = subj(c.subject_id);
          return { start: c.start_time, end: c.end_time, title: s?.name || 'Clase', sub: [c.room, `${hm(c.start_time)}–${hm(c.end_time)}`].filter(Boolean).join(' · '), color: s?.color, action: 'edit-class', id: c.id };
        }),
      };
    });
    html += `<section class="section">${state.class_sessions.length ? timeGrid(cols) : empty('Aún no hay clases en el horario.', '<button class="btn" data-action="add-class">＋ Añadir clase</button>')}</section>`;
    const totalMin = state.class_sessions.reduce((a, c) => a + toMin(c.end_time) - toMin(c.start_time), 0);
    if (totalMin) html += `<p class="hint" style="margin:10px 4px">${plural(state.class_sessions.length, 'clase', 'clases')} a la semana · ${Math.round(totalMin / 6) / 10} horas en total.</p>`;
    return html + subjectsSection();
  }

  const d = state.horarioDay;
  const todayWd = weekdayOf(new Date());
  const chips = DAYS_SHORT.map((l, i) => {
    const wd = i + 1;
    const n = sessionsFor(wd).length;
    return `<button class="chip ${wd === d ? 'active' : ''} ${wd === todayWd ? 'today' : ''}" data-action="set-day" data-day="${wd}"
      aria-label="${DAYS[i]}">${l}${n ? `<i>${n}</i>` : ''}</button>`;
  }).join('');
  const classes = sessionsFor(d);
  html += `<div class="chips" style="margin-top:12px">${chips}</div>`;
  html += section(DAYS[d - 1], classes.length
    ? list(classes.map((c) => classRow(c)))
    : empty(`No hay clases el ${DAYS[d - 1].toLowerCase()}.`, '<button class="btn secondary" data-action="add-class">＋ Añadir clase</button>'),
  classes.length ? `<span class="meta">${plural(classes.length, 'clase', 'clases')}</span>` : '');
  return html + subjectsSection();
}

function subjectsSection() {
  const subs = sortedSubjects();
  return section('Asignaturas', subs.length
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
}

/* ---------- Rutinas ---------- */
function viewRutinas() {
  const today = todayStr();
  const days = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
  const all = [...state.routines].sort((a, b) => (a.created_at || '').localeCompare(b.created_at || ''));
  let html = demoBanner();
  if (!all.length) {
    return html + empty('Crea rutinas para lo que quieras hacer a menudo: gimnasio, leer, estudiar…',
      '<button class="btn" data-action="add-routine">＋ Nueva rutina</button>');
  }
  html += '<p class="hint" style="margin:0 4px">Toca un círculo para marcar o desmarcar ese día.</p>';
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
  html += extra.routineHeatmap();
  return html;
}

const VIEWS = { hoy: viewHoy, calendario: viewCalendario, tareas: viewTareas, horario: viewHorario, rutinas: viewRutinas };
const TITLES = { hoy: 'Hoy', calendario: 'Calendario', tareas: 'Tareas', horario: 'Horario', rutinas: 'Rutinas' };
const MAIN_TABS = ['hoy', 'calendario', 'tareas', 'horario', 'mas'];

function render() {
  const views = { ...VIEWS, ...extra.views };
  const titles = { ...TITLES, ...extra.titles };
  if (!views[state.tab]) state.tab = 'hoy';
  $('#main').innerHTML = views[state.tab]();
  $('#title').textContent = typeof titles[state.tab] === 'function' ? titles[state.tab]() : titles[state.tab];
  const sub = !MAIN_TABS.includes(state.tab);
  $('#btn-back').hidden = !sub;
  const active = sub ? 'mas' : state.tab;
  $$('.tab').forEach((b) => {
    const on = b.dataset.tab === active;
    b.classList.toggle('active', on);
    b.setAttribute('aria-current', on ? 'page' : 'false');
  });
  moveIndicator();
  $('#fab').hidden = !FAB()[state.tab];
  extra.afterRender?.();
}

// La "píldora" del dock se desliza hasta la pestaña activa.
function moveIndicator() {
  const tab = $('.tab.active');
  const ind = $('.tab-indicator');
  if (!tab || !ind) return;
  ind.style.width = `${tab.offsetWidth - 8}px`;
  ind.style.transform = `translateX(${tab.offsetLeft + 4}px)`;
}
window.addEventListener('resize', moveIndicator);

// Los números marcados con data-count suben desde 0.
function countUp(root) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  root.querySelectorAll('[data-count]').forEach((el) => {
    const target = Number(el.dataset.count);
    if (!Number.isFinite(target)) return;
    const dec = Number(el.dataset.dec || 0);
    const fmt = (v) => v.toLocaleString('es-ES', { minimumFractionDigits: dec, maximumFractionDigits: dec });
    const t0 = performance.now();
    const step = (now) => {
      const p = Math.min(1, (now - t0) / 700);
      const eased = 1 - (1 - p) ** 3;
      el.textContent = fmt(target * eased);
      if (p < 1) requestAnimationFrame(step); else el.textContent = fmt(target);
    };
    requestAnimationFrame(step);
  });
}

function goTab(tab) {
  const main = $('#main');
  state.tab = tab;
  render();
  window.scrollTo(0, 0);
  main.classList.remove('enter');
  void main.offsetWidth;
  main.classList.add('enter');
  countUp(main);
  clearTimeout(goTab.t);
  goTab.t = setTimeout(() => main.classList.remove('enter'), 900);
}
app.render = render;
app.go = goTab;

/* =========================================================
   Formularios
   ========================================================= */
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

function taskForm(t = null, preset = {}) {
  const v = t || { kind: 'tarea', due_date: todayStr(), priority: 0, ...preset };
  const canPlan = t && t.kind === 'examen' && !t.done && t.due_date && diffDays(todayStr(), t.due_date) >= 2;
  const form = openSheet({
    title: t ? 'Editar' : 'Nuevo',
    body: `
      ${t ? `<div class="field"><span>Tipo</span>${seg('kind', KINDS, v.kind)}</div>` : typeSeg(v.kind)}
      <label class="field"><span>Título</span>
        <input name="title" required maxlength="200" value="${esc(v.title)}" placeholder="Ej: Ejercicios tema 3" autocomplete="off" data-msg="Escribe un título."></label>
      <label class="field"><span>Asignatura</span>
        <select name="subject_id"><option value="">Ninguna</option>${subjectOptions(v.subject_id)}</select></label>
      <div class="two">
        <label class="field"><span>Fecha límite</span><input type="date" name="due_date" value="${esc(v.due_date || '')}"></label>
        <div class="field"><span>Prioridad</span>
          <select name="priority">${PRIORITIES.map((p, i) => `<option value="${i}" ${Number(v.priority || 0) === i ? 'selected' : ''}>${['', '! ', '‼ '][i]}${p}</option>`).join('')}</select></div>
      </div>
      <label class="field"><span>Notas</span>
        <textarea name="notes" rows="3" maxlength="2000" placeholder="Opcional">${esc(v.notes)}</textarea></label>
      ${canPlan ? '<button type="button" class="btn secondary block" data-plan>📚 Planificar el estudio de este examen</button>' : ''}`,
    onSubmit: async (fd) => {
      const title = fd.get('title').trim();
      if (!title) throw new Error('Escribe un título.');
      await save('tasks', t?.id, {
        title,
        kind: fd.get('kind') || 'tarea',
        subject_id: fd.get('subject_id') || null,
        due_date: fd.get('due_date') || null,
        priority: Number(fd.get('priority') || 0),
        notes: fd.get('notes').trim() || null,
      });
      toast(t ? 'Guardado' : 'Añadido');
    },
    onDelete: t ? () => destroy('tasks', t.id) : null,
  });
  if (!t) wireTypeSwitch(form, 'due_date');
  $('[data-plan]', form)?.addEventListener('click', () => studyPlanForm(t));
}

// Reparte sesiones de estudio en los días que quedan hasta un examen.
function studyPlanForm(exam) {
  const today = todayStr();
  const avail = diffDays(today, exam.due_date) - 1; // días entre mañana y la víspera
  const def = Math.min(4, Math.max(1, avail));
  openSheet({
    title: 'Plan de estudio',
    submitLabel: 'Crear',
    body: `
      <p class="hint">Se crearán tareas de estudio repartidas entre mañana y la víspera de <b>${esc(exam.title)}</b> (${esc(fmtShort(exam.due_date))}).</p>
      <label class="field"><span>¿Cuántas sesiones?</span>
        <input type="number" name="n" min="1" max="${avail}" value="${def}" inputmode="numeric" required data-msg="Elige entre 1 y ${avail}."></label>
      <label class="field"><span>¿Qué hacer en cada una? (opcional, una por línea)</span>
        <textarea name="topics" rows="4" placeholder="Leer el tema&#10;Hacer ejercicios&#10;Repasar fallos&#10;Simulacro"></textarea></label>`,
    onSubmit: async (fd) => {
      const n = Math.round(Number(fd.get('n')));
      if (!(n >= 1 && n <= avail)) throw new Error(`Elige entre 1 y ${avail} sesiones.`);
      const topics = fd.get('topics').split('\n').map((s) => s.trim()).filter(Boolean);
      const days = Array.from({ length: avail }, (_, i) => addDays(today, i + 1));
      for (let i = 0; i < n; i++) {
        const idx = n === 1 ? avail - 1 : Math.round((i * (avail - 1)) / (n - 1));
        const topic = topics[i] ? `: ${topics[i]}` : '';
        await save('tasks', null, {
          title: `Estudiar ${exam.title} (${i + 1}/${n})${topic}`, kind: 'tarea', subject_id: exam.subject_id, due_date: days[idx], priority: 1, notes: null,
        });
      }
      toast(`${plural(n, 'sesión creada', 'sesiones creadas')} 📚`);
    },
  });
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
        <textarea name="notes" rows="3" maxlength="2000" placeholder="Opcional">${esc(v.notes)}</textarea></label>
      ${ev ? '<button type="button" class="btn secondary block" data-dup>Duplicar a la semana siguiente</button>' : ''}`,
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
      state.calMonth = date.slice(0, 8) + '01';
      toast(ev ? 'Guardado' : 'Evento añadido');
    },
    onDelete: ev ? () => destroy('events', ev.id) : null,
    deleteLabel: 'Eliminar evento',
  });
  const sw = form.elements.all_day;
  sw.addEventListener('change', () => { $('.times', form).hidden = sw.checked; });
  if (!ev) wireTypeSwitch(form, 'date');
  $('[data-dup]', form)?.addEventListener('click', async () => {
    const { id, created_at, user_id, ...rest } = ev;
    await save('events', null, { ...rest, date: addDays(ev.date, 7), end_date: ev.end_date ? addDays(ev.end_date, 7) : null });
    $('#sheet').close(); render(); toast('Duplicado a la semana siguiente');
  });
}

function classForm(c = null) {
  const v = c || { weekday: state.horarioDay, start_time: '09:00', end_time: '10:00' };
  const hasSubjects = state.subjects.length > 0;
  const nextColor = COLORS.find((col) => !state.subjects.some((s) => s.color === col)) || COLORS[state.subjects.length % COLORS.length];
  const form = openSheet({
    title: c ? 'Editar clase' : 'Nueva clase',
    body: `
      <label class="field"><span>Asignatura</span>
        <select name="subject_id">${subjectOptions(v.subject_id)}
          <option value="__new" ${hasSubjects ? '' : 'selected'}>＋ Nueva asignatura…</option></select></label>
      <div class="new-subject" ${hasSubjects ? 'hidden' : ''}>
        <label class="field"><span>Nombre de la asignatura</span>
          <input name="new_name" maxlength="80" placeholder="Ej: Matemáticas" autocomplete="off"></label>
        <div class="field"><span>Color</span>${colorPicker('new_color', nextColor)}</div>
      </div>
      <div class="field"><span>Días</span>
        <div class="daypick">${DAYS_SHORT.map((l, i) => `<label><input type="checkbox" name="weekday" value="${i + 1}" ${v.weekday === i + 1 ? 'checked' : ''} aria-label="${DAYS[i]}"><span>${l}</span></label>`).join('')}</div>
        ${c ? '' : '<span class="hint">Puedes marcar varios días con el mismo horario.</span>'}</div>
      <div class="two">
        <label class="field"><span>Empieza</span><input type="time" name="start_time" required value="${esc(hm(v.start_time))}" data-msg="Pon la hora de inicio."></label>
        <label class="field"><span>Termina</span><input type="time" name="end_time" required value="${esc(hm(v.end_time))}" data-msg="Pon la hora de fin."></label>
      </div>
      <label class="field"><span>Aula</span>
        <input name="room" maxlength="60" value="${esc(v.room)}" placeholder="Opcional, ej: A-12" autocomplete="off"></label>`,
    onSubmit: async (fd) => {
      const start = fd.get('start_time');
      const end = fd.get('end_time');
      const days = fd.getAll('weekday').map(Number);
      if (!days.length) throw new Error('Elige al menos un día.');
      if (c && days.length > 1) throw new Error('Al editar una clase, elige un solo día.');
      if (end <= start) throw new Error('La hora de fin tiene que ser posterior a la de inicio.');
      let sid = fd.get('subject_id');
      if (sid === '__new') {
        const name = fd.get('new_name').trim();
        if (!name) throw new Error('Escribe el nombre de la asignatura.');
        sid = (await save('subjects', null, { name, color: fd.get('new_color') || nextColor })).id;
      }
      const room = fd.get('room').trim() || null;
      if (c) await save('class_sessions', c.id, { subject_id: sid, weekday: days[0], start_time: start, end_time: end, room });
      else for (const wd of days) await save('class_sessions', null, { subject_id: sid, weekday: wd, start_time: start, end_time: end, room });
      state.horarioDay = days[0];
      toast(c ? 'Guardado' : days.length > 1 ? `${days.length} clases añadidas` : 'Clase añadida');
    },
    onDelete: c ? () => destroy('class_sessions', c.id) : null,
    deleteLabel: 'Eliminar clase',
  });
  const sel = $('select[name=subject_id]', form);
  const box = $('.new-subject', form);
  sel.addEventListener('change', () => { box.hidden = sel.value !== '__new'; if (!box.hidden) $('input', box).focus(); });
}

function subjectForm(s = null) {
  const nextColor = COLORS.find((col) => !state.subjects.some((x) => x.color === col)) || COLORS[0];
  const v = s || { color: nextColor };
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
    deleteConfirm: `Se eliminará la asignatura${n ? `, sus ${n} clases del horario` : ''} y sus notas (calificaciones). Las tareas y apuntes se quedan, pero sin asignatura. ¿Continuar?`,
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
        <div style="display:flex;gap:8px;margin-top:4px;flex-wrap:wrap">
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
  if (done) {
    confetti();
    toast(t.kind === 'examen' ? '¡Examen hecho! Mucha suerte 🍀 +10 XP' : '¡Hecha! +10 XP', () => toggleTask(id));
  }
  try { await db.update('tasks', id, { done: t.done, done_at: t.done_at }); } catch (err) { Object.assign(t, prev); render(); throw err; }
}

// Pasa una tarea al día siguiente (o a mañana si ya estaba atrasada).
async function postponeTask(id) {
  const t = state.tasks.find((x) => x.id === id);
  if (!t || t.done) return;
  const prevDue = t.due_date;
  const today = todayStr();
  const next = !prevDue || prevDue < today ? addDays(today, 1) : addDays(prevDue, 1);
  t.due_date = next;
  render();
  toast(`Pasada al ${fmtShort(next)}`, async () => { await save('tasks', id, { due_date: prevDue }); render(); });
  try { await db.update('tasks', id, { due_date: next }); } catch (err) { t.due_date = prevDue; render(); throw err; }
}

// Deslizar filas de tareas con el dedo (o el ratón).
function wireSwipe() {
  let s = null;
  const main = $('#main');
  main.addEventListener('pointerdown', (e) => {
    const item = e.target.closest('.swipe-item');
    if (!item || e.button > 0 || e.target.closest('.check')) return;
    s = { item, row: item.querySelector('.row'), x: e.clientX, y: e.clientY, dx: 0, active: false, id: e.pointerId };
  });
  main.addEventListener('pointermove', (e) => {
    if (!s || e.pointerId !== s.id) return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    if (!s.active) {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { s = null; return; }
      if (Math.abs(dx) < 12) return;
      s.active = true;
      s.item.classList.add('dragging');
      try { s.item.setPointerCapture(e.pointerId); } catch { /* nada */ }
    }
    const done = s.row.classList.contains('done');
    s.dx = dx < 0 && done ? 0 : Math.max(-160, Math.min(160, dx));
    s.row.style.transform = `translateX(${s.dx}px)`;
    s.item.classList.toggle('dir-r', s.dx > 0);
    s.item.classList.toggle('dir-l', s.dx < 0);
  });
  const end = (e) => {
    if (!s || (e && e.pointerId !== s.id)) return;
    const { item, row, dx, active } = s;
    s = null;
    if (!active) return;
    item.classList.remove('dragging');
    // Evita que el "clic" al soltar abra la tarea.
    const block = (ev) => { ev.stopPropagation(); ev.preventDefault(); };
    window.addEventListener('click', block, { capture: true, once: true });
    setTimeout(() => window.removeEventListener('click', block, { capture: true }), 50);
    const id = item.dataset.swipe;
    if (dx > 90) {
      row.style.transform = 'translateX(110%)';
      navigator.vibrate?.(12);
      setTimeout(() => toggleTask(id).catch((err) => toast(errMsg(err))), 180);
    } else if (dx < -90) {
      row.style.transform = 'translateX(-110%)';
      navigator.vibrate?.(12);
      setTimeout(() => postponeTask(id).catch((err) => toast(errMsg(err))), 180);
    } else {
      row.style.transform = '';
      setTimeout(() => item.classList.remove('dir-r', 'dir-l'), 300);
    }
  };
  main.addEventListener('pointerup', end);
  main.addEventListener('pointercancel', end);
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
    const today = todayStr();
    const todays = routinesFor(weekdayOf(new Date()));
    if (day === today && todays.length && todays.every((r) => findLog(r.id, today))) {
      confetti();
      toast('¡Todas las rutinas de hoy hechas! 🔥');
    }
    try { Object.assign(tmp, await db.insert('routine_logs', { routine_id: id, day })); } catch (err) {
      state.routine_logs = state.routine_logs.filter((l) => l !== tmp); render(); throw err;
    }
  }
}

function moveCal(dir) {
  if (state.calView === 'semana') {
    state.calSelected = addDays(state.calSelected, 7 * dir);
    state.calMonth = state.calSelected.slice(0, 8) + '01';
  } else {
    const m = parseDate(state.calMonth);
    state.calMonth = dateStr(new Date(m.getFullYear(), m.getMonth() + dir, 1));
    state.calSelected = todayStr().slice(0, 7) === state.calMonth.slice(0, 7) ? todayStr() : state.calMonth;
  }
  render();
}

const CORE_ACTIONS = {
  'toggle-task': (el) => toggleTask(el.dataset.id),
  'toggle-routine': (el) => toggleRoutine(el.dataset.id, el.dataset.day),
  'edit-task': (el) => taskForm(find('tasks', el.dataset.id)),
  'edit-class': (el) => classForm(find('class_sessions', el.dataset.id)),
  'edit-subject': (el) => subjectForm(find('subjects', el.dataset.id)),
  'edit-routine': (el) => routineForm(find('routines', el.dataset.id)),
  'edit-event': (el) => eventForm(find('events', el.dataset.id)),
  'add-task': () => taskForm(),
  'add-class': () => classForm(),
  'add-subject': () => subjectForm(),
  'add-routine': () => routineForm(),
  'add-on-day': (el) => eventForm(null, { date: el?.dataset?.day || state.calSelected }),
  'cal-select': (el) => { state.calSelected = el.dataset.day; state.calMonth = el.dataset.day.slice(0, 8) + '01'; render(); },
  'cal-move': (el) => moveCal(Number(el.dataset.dir)),
  'cal-today': () => { state.calSelected = todayStr(); state.calMonth = todayStr().slice(0, 8) + '01'; render(); },
  'cal-view': (el) => { state.calView = el.dataset.value; render(); },
  'set-day': (el) => { state.horarioDay = Number(el.dataset.day); if (el.dataset.switch) state.horarioView = el.dataset.switch; render(); },
  'horario-view': (el) => { state.horarioView = el.dataset.value; render(); },
  'set-filter': (el) => { state.tareasFilter = el.dataset.value; render(); },
  'task-subject': (el) => { state.tareasSubject = el.dataset.value; render(); },
  goto: (el) => goTab(el.dataset.tab),
};

async function handleAction(el) {
  const fn = CORE_ACTIONS[el.dataset.action] || extra.actions[el.dataset.action];
  if (fn) await fn(el);
}

const FAB_ACTION = { hoy: 'add-task', calendario: 'add-on-day', tareas: 'add-task', horario: 'add-class', rutinas: 'add-routine' };
const FAB = () => ({ ...FAB_ACTION, ...extra.fab });

function runFab() {
  return handleAction({ dataset: { action: FAB()[state.tab] } });
}

let refreshing = false;
async function refresh(force = false) {
  if (!state.user || refreshing) return;
  if (!force && Date.now() - state.lastLoad < 20000) return;
  if ($('#sheet').open) return;
  refreshing = true;
  try { await loadAll(); render(); } catch (err) { if (force) toast(errMsg(err)); } finally { refreshing = false; }
}
extra.setup({ refresh, taskForm, eventForm, goTab, render });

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
extra.showLogin = showLogin;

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
  goTab(state.tab);
  extra.onStart();
  // Recolocar la píldora del dock cuando carguen las fuentes.
  document.fonts?.ready.then(moveIndicator);
}

/* =========================================================
   Arranque
   ========================================================= */
function wireEvents() {
  wireSwipe();
  $('#main').addEventListener('click', async (e) => {
    const el = e.target.closest('[data-action]');
    if (!el) return;
    try { await handleAction(el); } catch (err) { toast(errMsg(err)); }
  });
  $('#main').addEventListener('input', (e) => {
    const live = e.target.dataset?.live;
    if (live === 'tasks') { state.tareasQuery = e.target.value; $('#tareas-results').innerHTML = tareasResults(); }
    else if (live) extra.live[live]?.(e.target);
  });
  $('#main').addEventListener('submit', async (e) => {
    const handler = extra.submits[e.target.dataset.submit];
    if (!handler) return;
    e.preventDefault();
    try { await handler(e.target); } catch (err) { toast(errMsg(err)); }
  });
  $$('.tab').forEach((b) => b.addEventListener('click', () => goTab(b.dataset.tab)));
  $('#fab').addEventListener('click', () => runFab().catch((err) => toast(errMsg(err))));
  $('#btn-settings').addEventListener('click', () => goTab('ajustes'));
  $('#btn-back').addEventListener('click', () => { if (!extra.back?.()) goTab('mas'); });
  $('#sheet').addEventListener('click', (e) => { if (e.target === e.currentTarget) e.currentTarget.close(); });
  $('#login-form').addEventListener('submit', onLoginSubmit);
  $('#login-toggle').addEventListener('click', () => { setLoginMode(!signupMode); $('#login-msg').textContent = ''; });

  // Deslizar a izquierda/derecha sobre el calendario cambia de mes o semana.
  let touch = null;
  $('#main').addEventListener('touchstart', (e) => {
    touch = e.target.closest('.swipe') ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null;
  }, { passive: true });
  $('#main').addEventListener('touchend', (e) => {
    if (!touch) return;
    const dx = e.changedTouches[0].clientX - touch.x;
    const dy = e.changedTouches[0].clientY - touch.y;
    touch = null;
    if (Math.abs(dx) > 60 && Math.abs(dy) < 40) moveCal(dx < 0 ? 1 : -1);
  }, { passive: true });

  // Atajos de teclado (ordenador).
  document.addEventListener('keydown', (e) => {
    if (!state.user || $('#sheet').open || e.metaKey || e.ctrlKey || e.altKey) return;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName)) {
      if (e.key === 'Escape') document.activeElement.blur();
      return;
    }
    const tabs = { 1: 'hoy', 2: 'calendario', 3: 'tareas', 4: 'horario', 5: 'mas' };
    if (tabs[e.key]) { goTab(tabs[e.key]); e.preventDefault(); return; }
    if (e.key === 'n' && FAB()[state.tab]) { runFab(); e.preventDefault(); return; }
    if (e.key === '/') { goTab('tareas'); setTimeout(() => $('#task-search')?.focus(), 0); e.preventDefault(); return; }
    if (state.tab === 'calendario' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { moveCal(e.key === 'ArrowLeft' ? -1 : 1); return; }
    if (e.key === 't' && state.tab === 'calendario') CORE_ACTIONS['cal-today']();
    if (e.key === 'Escape' && $('#btn-back') && !$('#btn-back').hidden) $('#btn-back').click();
  });

  // Al volver a la app (p. ej. desde otra app del iPhone) se recargan los datos.
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { refresh(); extra.onVisible?.(); } });
  // Cada minuto se actualiza la vista de Hoy ("Ahora", "Siguiente"…) y se cambia de día si toca.
  let lastDay = todayStr();
  setInterval(() => {
    if (document.hidden || $('#sheet').open || !state.user) return;
    if (todayStr() !== lastDay) { lastDay = todayStr(); state.horarioDay = weekdayOf(new Date()); }
    if (state.tab === 'hoy' || (state.tab === 'calendario' && state.calView === 'semana')) render();
  }, 60000);
}

async function boot() {
  applyPrefs();
  wireEvents();
  if ('serviceWorker' in navigator) {
    // Cuando se publica una versión nueva, la app se recarga sola para usarla.
    const hadController = !!navigator.serviceWorker.controller;
    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || reloaded || $('#sheet').open) return;
      reloaded = true;
      location.reload();
    });
    navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then((reg) => {
      document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
    }).catch(() => {});
  }

  if (DEMO) { await startApp({ email: 'demo' }); return; }

  sb.auth.onAuthStateChange((event) => { if (event === 'SIGNED_OUT' && state.user) showLogin(); });
  const { data: { session } } = await sb.auth.getSession();
  if (session) await startApp(session.user);
  else showLogin();
}

boot().catch((err) => {
  $('#splash').textContent = `No se ha podido cargar la app: ${errMsg(err)}`;
});
