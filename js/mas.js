// Módulos extra: Pomodoro, notas, estadísticas, apuntes, diario, gastos, listas, cuenta atrás,
// logros, ajustes, el tiempo y frases del día.
import {
  $, esc, todayStr, parseDate, addDays, diffDays, weekdayOf, mondayOf, hm, cap, plural, sum, clamp,
  DAYS, DAYS_SHORT, COLORS, KINDS, MOODS, MOOD_NAMES, safeColor, fmtLong, fmtShort, fmtDay, fmtMonth, fmtMoney,
  fmtNum, minutesText, parseNumber, relDay, dateStr,
} from './utils.js';
import {
  DEMO, sb, db, state, save, destroy, find, subj, sortedSubjects, subjectAverage, journalOf, profile, saveProfile,
  prefs, savePrefs, section, list, empty, subjTag, ICON_CHEV, demoBanner, subjectOptions, seg, segButtons, openSheet,
  toast, confetti, beep, shareFile, streak, findLog, routinesFor, errMsg, TABLES,
} from './core.js';

let ctx = {};
const rerender = () => { if (!$('#sheet').open) ctx.render(); };

/* =========================================================
   Frases del día (escritas para la app)
   ========================================================= */
const QUOTES = [
  'Poco a poco se llega lejos.',
  'Hoy cuenta más que mañana.',
  'Hecho es mejor que perfecto.',
  'Un rato de estudio hoy es un susto menos el día del examen.',
  'No hace falta ganas, hace falta empezar.',
  'Cinco minutos. Solo empieza cinco minutos.',
  'La constancia gana a la motivación.',
  'Cada tarea tachada es una victoria pequeña.',
  'Descansar también es parte del plan.',
  'Mejor un 1% cada día que un 100% un solo día.',
  'Lo difícil de hoy es lo fácil de mañana.',
  'Tu yo del futuro te lo va a agradecer.',
  'Organízate hoy, relájate el finde.',
  'No compares tu capítulo 1 con el capítulo 20 de otro.',
  'Si te equivocas, al menos estás aprendiendo.',
  'Agua, sueño y un plan: la combinación ganadora.',
  'Primero lo importante, luego lo urgente… y luego el móvil.',
  'Un examen no te define, pero prepararlo bien ayuda.',
  'Termina lo que empiezas, aunque sea despacio.',
  'Hoy es un buen día para tachar algo de la lista.',
  'El que pregunta aprende el doble.',
  'Los días buenos se construyen, no se esperan.',
  'Haz hoy algo que te acerque a donde quieres estar.',
  'La disciplina es elegir entre lo que quieres ahora y lo que quieres de verdad.',
  'Aprender cansa, pero no aprender cansa más.',
  'Pequeños hábitos, grandes resultados.',
  'No tienes que verlo todo claro, solo el siguiente paso.',
  'Sonríe: ya has hecho más de lo que crees.',
  'Concentración: un móvil boca abajo vale oro.',
  'Si hoy cuesta, mañana costará menos.',
];
const dayOfYear = () => { const n = new Date(); return Math.floor((n - new Date(n.getFullYear(), 0, 0)) / 86400000); };
const quoteOfDay = () => QUOTES[dayOfYear() % QUOTES.length];

/* =========================================================
   El tiempo (Open-Meteo, sin clave)
   ========================================================= */
const W_KEY = 'agenda-weather';
let weather = (() => { try { return JSON.parse(localStorage.getItem(W_KEY)); } catch { return null; } })();

function weatherInfo(code) {
  if (code === 0) return ['☀️', 'Despejado'];
  if (code <= 2) return ['🌤️', 'Poco nuboso'];
  if (code === 3) return ['☁️', 'Nublado'];
  if (code === 45 || code === 48) return ['🌫️', 'Niebla'];
  if (code >= 51 && code <= 57) return ['🌦️', 'Llovizna'];
  if (code >= 61 && code <= 67) return ['🌧️', 'Lluvia'];
  if (code >= 71 && code <= 77) return ['🌨️', 'Nieve'];
  if (code >= 80 && code <= 82) return ['🌦️', 'Chubascos'];
  if (code >= 85 && code <= 86) return ['🌨️', 'Nieve'];
  if (code >= 95) return ['⛈️', 'Tormenta'];
  return ['🌡️', ''];
}

async function fetchWeather(force = false) {
  const p = profile();
  if (p.lat == null || p.lon == null) return;
  if (!force && weather && weather.lat === p.lat && weather.lon === p.lon && Date.now() - weather.at < 30 * 60000) return;
  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${p.lat}&longitude=${p.lon}`
      + '&current=temperature_2m,weather_code&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=1';
    const j = await (await fetch(url)).json();
    weather = {
      lat: p.lat, lon: p.lon, at: Date.now(), temp: j.current.temperature_2m, code: j.current.weather_code,
      max: j.daily.temperature_2m_max[0], min: j.daily.temperature_2m_min[0], rain: j.daily.precipitation_probability_max[0],
    };
    try { localStorage.setItem(W_KEY, JSON.stringify(weather)); } catch { /* nada */ }
    if (state.tab === 'hoy') rerender();
  } catch { /* sin tiempo, no pasa nada */ }
}

function weatherPill() {
  const p = profile();
  if (!weather || weather.lat !== p.lat) return '';
  const [e, txt] = weatherInfo(weather.code);
  const rain = weather.rain >= 40 ? ` · ☔ ${weather.rain}%` : '';
  return `<span class="pill-info" title="${esc(txt)} en ${esc(p.city || '')}">${e} ${Math.round(weather.temp)}° <small>${Math.round(weather.min)}°/${Math.round(weather.max)}°${rain}</small></span>`;
}

async function geocode(city) {
  const r = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=es&format=json`);
  const j = await r.json();
  const g = j.results?.[0];
  if (!g) throw new Error(`No encuentro la ciudad «${city}». Prueba con otro nombre.`);
  return { city: g.name, lat: g.latitude, lon: g.longitude };
}

/* =========================================================
   Estadísticas, XP y logros
   ========================================================= */
const studyOn = (day) => sum(state.study_sessions.filter((s) => s.day === day), (s) => s.minutes);
const studyToday = () => studyOn(todayStr());
const normGrade = (g) => (Number(g.grade) / Number(g.max_grade)) * 10;

function overallAverage() {
  const avgs = state.subjects.map((s) => subjectAverage(s.id)).filter((a) => a != null);
  return avgs.length ? avgs.reduce((a, b) => a + b, 0) / avgs.length : null;
}

function monthTotals(month) {
  const items = state.expenses.filter((e) => e.day.slice(0, 7) === month);
  const spent = sum(items.filter((e) => !e.is_income), (e) => e.amount);
  const income = sum(items.filter((e) => e.is_income), (e) => e.amount);
  return { items, spent, income, balance: income - spent };
}

function stats() {
  const hours = state.study_sessions.map((s) => new Date(s.created_at).getHours());
  return {
    doneTasks: state.tasks.filter((t) => t.done).length,
    examsDone: state.tasks.filter((t) => t.done && t.kind === 'examen').length,
    logs: state.routine_logs.length,
    maxStreak: Math.max(0, ...state.routines.map(streak)),
    studyMin: sum(state.study_sessions, (s) => s.minutes),
    sessions: state.study_sessions.length,
    early: hours.some((h) => h < 8),
    late: hours.some((h) => h >= 23),
    bestGrade: Math.max(0, ...state.grades.map(normGrade)),
    grades: state.grades.length,
    classes: state.class_sessions.length,
    subjects: state.subjects.length,
    events: state.events.length,
    journal: state.journal.length,
    maxWater: Math.max(0, ...state.journal.map((j) => j.water || 0)),
    notes: state.notes.length,
    lists: state.lists.some((l) => {
      const items = state.list_items.filter((i) => i.list_id === l.id);
      return items.length >= 3 && items.every((i) => i.done);
    }),
    saver: (() => { const t = monthTotals(todayStr().slice(0, 7)); return t.income > 0 && t.balance > 0; })(),
    expenses: state.expenses.length,
    countdowns: state.countdowns.length,
    avg: overallAverage(),
  };
}

function xpInfo(s = stats()) {
  const xp = s.doneTasks * 10 + s.logs * 5 + Math.round(s.studyMin / 2) + s.journal * 5 + s.events * 2 + s.grades * 3;
  const level = Math.floor(Math.sqrt(xp / 50)) + 1;
  const cur = 50 * (level - 1) ** 2;
  const next = 50 * level ** 2;
  return { xp, level, pct: ((xp - cur) / (next - cur)) * 100, toNext: next - xp };
}
const LEVEL_NAMES = ['Novato', 'Aprendiz', 'Constante', 'Aplicado', 'Organizado', 'Imparable', 'Máquina', 'Crack', 'Leyenda'];
const levelName = (l) => LEVEL_NAMES[Math.min(l - 1, LEVEL_NAMES.length - 1)];

const ACHIEVEMENTS = [
  ['🌱', 'Primer paso', 'Completa tu primera tarea', (s) => s.doneTasks >= 1],
  ['✅', 'Tachador', 'Completa 10 tareas', (s) => s.doneTasks >= 10],
  ['🏅', 'Productivo', 'Completa 50 tareas', (s) => s.doneTasks >= 50],
  ['👑', 'Centenario', 'Completa 100 tareas', (s) => s.doneTasks >= 100],
  ['📝', 'Superviviente', 'Marca un examen como hecho', (s) => s.examsDone >= 1],
  ['🔥', 'En racha', 'Racha de 3 días en una rutina', (s) => s.maxStreak >= 3],
  ['⚡', 'Una semana', 'Racha de 7 días en una rutina', (s) => s.maxStreak >= 7],
  ['💎', 'Hábito de hierro', 'Racha de 30 días en una rutina', (s) => s.maxStreak >= 30],
  ['⏱️', 'Primer pomodoro', 'Registra una sesión de estudio', (s) => s.sessions >= 1],
  ['📚', 'Estudioso', '10 horas de estudio', (s) => s.studyMin >= 600],
  ['🧠', 'Cerebrito', '50 horas de estudio', (s) => s.studyMin >= 3000],
  ['🌅', 'Madrugador', 'Estudia antes de las 8:00', (s) => s.early],
  ['🦉', 'Búho', 'Estudia después de las 23:00', (s) => s.late],
  ['⭐', 'Notable alto', 'Saca un 9 o más', (s) => s.bestGrade >= 9],
  ['🏆', 'Matrícula', 'Saca un 10', (s) => s.bestGrade >= 10],
  ['🎓', 'Aprobado general', 'Media de 5 o más con notas en 3 asignaturas', (s) => s.avg != null && s.avg >= 5 && state.subjects.filter((x) => subjectAverage(x.id) != null).length >= 3],
  ['🗓️', 'Horario completo', 'Mete 10 clases en el horario', (s) => s.classes >= 10],
  ['📅', 'Planificador', 'Crea 5 eventos', (s) => s.events >= 5],
  ['📔', 'Querido diario', 'Escribe 7 días en el diario', (s) => s.journal >= 7],
  ['💧', 'Hidratado', 'Bebe 8 vasos de agua en un día', (s) => s.maxWater >= 8],
  ['🗒️', 'Apuntador', 'Guarda 5 apuntes', (s) => s.notes >= 5],
  ['🛒', 'Lista terminada', 'Completa una lista de 3 o más cosas', (s) => s.lists],
  ['🐷', 'Ahorrador', 'Termina el mes con más ingresos que gastos', (s) => s.saver],
  ['⏳', 'Cuenta atrás', 'Crea una cuenta atrás', (s) => s.countdowns >= 1],
];

/* =========================================================
   Pomodoro
   ========================================================= */
const POMO_KEY = 'agenda-pomo';
let pomo = (() => { try { return JSON.parse(localStorage.getItem(POMO_KEY)); } catch { return null; } })()
  || { mode: 'focus', running: false, endsAt: 0, left: prefs.focus * 60000, subject_id: '' };
let completing = false;
const pomoTotal = () => (pomo.mode === 'focus' ? prefs.focus : prefs.pause) * 60000;
const pomoLeft = () => (pomo.running ? Math.max(0, pomo.endsAt - Date.now()) : pomo.left);
const savePomo = () => { try { localStorage.setItem(POMO_KEY, JSON.stringify(pomo)); } catch { /* nada */ } };
const mmss = (ms) => { const s = Math.ceil(ms / 1000); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
const pomoActive = () => pomo.running || pomo.left < pomoTotal();

async function pomoComplete() {
  if (completing) return;
  completing = true;
  const wasFocus = pomo.mode === 'focus';
  pomo.running = false;
  beep(3);
  navigator.vibrate?.([200, 100, 200]);
  try {
    if (wasFocus) {
      await save('study_sessions', null, { subject_id: pomo.subject_id || null, minutes: prefs.focus, day: todayStr() });
      confetti();
      toast(`+${prefs.focus} min de estudio 💪 ¡Ahora descansa!`);
      pomo.mode = 'break';
    } else {
      toast('¡Descanso terminado! A por otra 💪');
      pomo.mode = 'focus';
    }
  } catch (err) {
    toast(errMsg(err));
  }
  pomo.left = pomoTotal();
  savePomo();
  completing = false;
  document.title = 'Agenda';
  rerender();
}

function pomoTick() {
  if (!pomo.running) return;
  const left = pomoLeft();
  if (left <= 0) { pomoComplete(); return; }
  updatePomoDom();
}

function updatePomoDom() {
  const left = pomoLeft();
  const t = mmss(left);
  const el = $('#pomo-time');
  if (el) el.textContent = t;
  const ring = $('#pomo-ring');
  if (ring) ring.style.strokeDashoffset = String(603.2 * (1 - left / pomoTotal()));
  const h = $('#hoy-pomo-time');
  if (h) h.textContent = t;
  document.title = pomo.running ? `⏱ ${t} · Agenda` : 'Agenda';
}

function viewEstudio() {
  const left = pomoLeft();
  const total = pomoTotal();
  const focus = pomo.mode === 'focus';
  const subs = sortedSubjects();
  const today = todayStr();
  const todays = state.study_sessions.filter((s) => s.day === today);

  let html = demoBanner();
  html += segButtons('pomo-mode', { focus: '🎯 Enfoque', break: '☕ Descanso' }, pomo.mode, pomo.running ? 'disabled' : '');
  html += `<div class="pomo ${focus ? '' : 'is-break'}">
    <svg class="pomo-svg" viewBox="0 0 220 220" aria-hidden="true">
      <circle cx="110" cy="110" r="96" class="pomo-track"/>
      <circle cx="110" cy="110" r="78" class="pomo-ticks"/>
      <circle cx="110" cy="110" r="96" class="pomo-ring" id="pomo-ring" style="stroke-dashoffset:${603.2 * (1 - left / total)}"/>
    </svg>
    <div class="pomo-center">
      <div class="pomo-time" id="pomo-time">${mmss(left)}</div>
      <div class="pomo-label">${focus ? 'Concentración' : 'Descanso'}</div>
    </div>
  </div>`;
  html += `<div class="pomo-controls">
    <button class="btn secondary" data-action="pomo-reset" aria-label="Reiniciar">↺</button>
    <button class="btn pomo-main" data-action="pomo-toggle">${pomo.running ? '⏸ Pausar' : left < total ? '▶ Seguir' : '▶ Empezar'}</button>
    <button class="btn secondary" data-action="pomo-skip" aria-label="Saltar">⏭</button>
  </div>`;
  html += `<div class="card" style="margin-top:14px;display:grid;gap:12px">
    <label class="field"><span>¿Qué vas a estudiar?</span>
      <select data-live="pomo-subject" ${pomo.running ? 'disabled' : ''}><option value="">Sin asignatura</option>${subjectOptions(pomo.subject_id)}</select></label>
    <div class="field"><span>Minutos de ${focus ? 'enfoque' : 'descanso'}</span>
      <div class="pills" style="margin:0">${(focus ? [15, 25, 45, 50, 90] : [5, 10, 15, 20]).map((m) =>
        `<button class="pill ${(focus ? prefs.focus : prefs.pause) === m ? 'active' : ''}" data-action="pomo-dur" data-value="${m}" ${pomo.running ? 'disabled' : ''}>${m}</button>`).join('')}</div></div>
    <p class="hint" style="margin:0">Al acabar suena un aviso y la sesión se guarda sola. Si sales de la app, al volver se cuenta igual.</p>
  </div>`;

  html += `<section class="section"><div class="card ruleta">
    <div><b>🎲 ¿Qué estudio ahora?</b><div class="hint" id="ruleta-result">Te elijo una asignatura según tus exámenes y tareas.</div></div>
    <button class="btn secondary" data-action="ruleta" ${subs.length ? '' : 'disabled'}>Girar</button>
  </div></section>`;

  html += section('Hoy', (todays.length ? list(todays.map((s) => `<li class="row" data-action="edit-study" data-id="${esc(s.id)}">
      <span class="emoji">⏱️</span>
      <div class="row-main"><div class="row-title">${esc(minutesText(s.minutes))}</div><div class="row-sub">${subjTag(subj(s.subject_id)) || 'Sin asignatura'}</div></div>${ICON_CHEV}</li>`))
    : empty('Aún no has estudiado hoy. ¡Dale al play!'))
    + '<button class="btn secondary block" style="margin-top:10px" data-action="add-study">＋ Añadir sesión a mano</button>',
  `<span class="meta">${esc(minutesText(studyToday()))}</span>`);
  return html;
}

function studyForm(s = null) {
  const v = s || { day: todayStr(), minutes: 30, subject_id: pomo.subject_id };
  openSheet({
    title: s ? 'Editar sesión' : 'Sesión de estudio',
    body: `
      <label class="field"><span>Asignatura</span><select name="subject_id"><option value="">Sin asignatura</option>${subjectOptions(v.subject_id)}</select></label>
      <div class="two">
        <label class="field"><span>Minutos</span><input type="number" name="minutes" min="1" max="600" required value="${esc(v.minutes)}" inputmode="numeric" data-msg="Pon entre 1 y 600 minutos."></label>
        <label class="field"><span>Día</span><input type="date" name="day" required value="${esc(v.day)}"></label>
      </div>`,
    onSubmit: async (fd) => {
      const minutes = Math.round(Number(fd.get('minutes')));
      if (!(minutes >= 1 && minutes <= 600)) throw new Error('Pon entre 1 y 600 minutos.');
      await save('study_sessions', s?.id, { subject_id: fd.get('subject_id') || null, minutes, day: fd.get('day') });
      toast(s ? 'Guardado' : `+${minutes} min de estudio`);
    },
    onDelete: s ? () => destroy('study_sessions', s.id) : null,
  });
}

function ruleta() {
  const subs = sortedSubjects();
  if (!subs.length) return;
  const today = todayStr();
  const weights = subs.map((s) => {
    let w = 1;
    const reasons = [];
    state.tasks.filter((t) => t.subject_id === s.id && !t.done && t.due_date && t.due_date >= today).forEach((t) => {
      const d = diffDays(today, t.due_date);
      if (t.kind === 'examen') { w += 12 / (d + 1); reasons.push(`examen ${relDay(t.due_date).toLowerCase()}`); }
      else w += 2 / (d + 1);
    });
    const recent = sum(state.study_sessions.filter((x) => x.subject_id === s.id && diffDays(x.day, today) <= 3), (x) => x.minutes);
    if (recent === 0) w += 0.5;
    return { s, w, reason: reasons[0] };
  });
  const total = weights.reduce((a, x) => a + x.w, 0);
  let r = Math.random() * total;
  const pick = weights.find((x) => (r -= x.w) <= 0) || weights[0];
  const out = $('#ruleta-result');
  let i = 0;
  const spin = setInterval(() => {
    if (out) out.innerHTML = `<b style="color:var(--text)">${esc(subs[i++ % subs.length].name)}</b>`;
  }, 80);
  setTimeout(() => {
    clearInterval(spin);
    pomo.subject_id = pick.s.id;
    savePomo();
    if (out) out.innerHTML = `Te toca: <b style="color:${safeColor(pick.s.color)}">${esc(pick.s.name)}</b>${pick.reason ? ` (${esc(pick.reason)})` : ''}`;
    const sel = document.querySelector('[data-live="pomo-subject"]');
    if (sel) sel.value = pick.s.id;
  }, 1400);
}

/* =========================================================
   Notas (calificaciones)
   ========================================================= */
const gradeClass = (n) => (n == null ? '' : n >= 5 ? 'pass' : 'fail');

function viewNotas() {
  const subs = sortedSubjects();
  let html = demoBanner();
  if (!subs.length) return html + empty('Primero crea tus asignaturas (en Horario).', '<button class="btn" data-action="goto" data-tab="horario">Ir al horario</button>');
  const avg = overallAverage();
  const withGrades = subs.filter((s) => subjectAverage(s.id) != null);
  const passed = withGrades.filter((s) => subjectAverage(s.id) >= 5).length;
  html += `<div class="card big-stat">
    <div><div class="field-title">Media general</div><div class="big ${gradeClass(avg)}">${avg == null ? '–' : `<span data-count="${avg.toFixed(2)}" data-dec="2">${fmtNum(avg, 2)}</span>`}</div></div>
    <div style="text-align:right"><div class="field-title">Aprobadas</div><div class="big">${passed}<small>/${withGrades.length}</small></div></div>
  </div>
  <button class="btn secondary block" style="margin-top:10px" data-action="grade-calc">🧮 ¿Qué necesito sacar?</button>`;

  subs.forEach((s) => {
    const gs = state.grades.filter((g) => g.subject_id === s.id).sort((a, b) => (a.date || '').localeCompare(b.date || ''));
    const a = subjectAverage(s.id);
    const rows = gs.map((g) => `<li class="row" data-action="edit-grade" data-id="${esc(g.id)}">
      <div class="row-main"><div class="row-title">${esc(g.name)}</div>
        <div class="row-sub">${g.date ? esc(fmtDay(g.date)) : ''}${Number(g.weight) !== 1 ? `<span>peso ×${fmtNum(g.weight)}</span>` : ''}</div></div>
      <span class="grade ${gradeClass(normGrade(g))}">${fmtNum(g.grade)}<small>/${fmtNum(g.max_grade)}</small></span></li>`);
    rows.push(`<li class="row" data-action="add-grade" data-subject="${esc(s.id)}"><div class="row-main" style="color:var(--accent);font-weight:600">＋ Añadir nota</div></li>`);
    html += section(s.name, list(rows), a == null ? '' : `<span class="meta grade-meta ${gradeClass(a)}">Media ${fmtNum(a, 2)}</span>`);
  });
  return html;
}

function gradeForm(g = null, subjectId = null) {
  const v = g || { subject_id: subjectId || sortedSubjects()[0]?.id, max_grade: 10, weight: 1, date: todayStr() };
  openSheet({
    title: g ? 'Editar nota' : 'Nueva nota',
    body: `
      <label class="field"><span>Asignatura</span><select name="subject_id" required>${subjectOptions(v.subject_id)}</select></label>
      <label class="field"><span>¿De qué es?</span><input name="name" required maxlength="80" value="${esc(v.name)}" placeholder="Ej: Examen tema 2" data-msg="Escribe de qué es la nota."></label>
      <div class="two">
        <label class="field"><span>Nota</span><input name="grade" required inputmode="decimal" value="${v.grade != null ? esc(fmtNum(v.grade)) : ''}" placeholder="7,5" data-msg="Pon la nota."></label>
        <label class="field"><span>Sobre</span><input name="max_grade" required inputmode="decimal" value="${esc(fmtNum(v.max_grade))}"></label>
      </div>
      <div class="two">
        <label class="field"><span>Peso <small>(cuánto cuenta)</small></span><input name="weight" required inputmode="decimal" value="${esc(fmtNum(v.weight))}"></label>
        <label class="field"><span>Fecha</span><input type="date" name="date" value="${esc(v.date || '')}"></label>
      </div>
      <p class="hint">El peso sirve para que un examen cuente más que un ejercicio: por ejemplo, examen ×2 y ejercicios ×1.</p>`,
    onSubmit: async (fd) => {
      const grade = parseNumber(fd.get('grade'));
      const max = parseNumber(fd.get('max_grade'));
      const weight = parseNumber(fd.get('weight'));
      if (!(max > 0)) throw new Error('El «sobre» tiene que ser mayor que 0.');
      if (!(grade >= 0 && grade <= max)) throw new Error(`La nota tiene que estar entre 0 y ${fmtNum(max)}.`);
      if (!(weight > 0)) throw new Error('El peso tiene que ser mayor que 0.');
      const row = await save('grades', g?.id, {
        subject_id: fd.get('subject_id'), name: fd.get('name').trim(), grade, max_grade: max, weight, date: fd.get('date') || null,
      });
      if ((grade / max) * 10 >= 9 && !g) confetti();
      toast(g ? 'Guardado' : `Nota añadida${(row.grade / row.max_grade) * 10 >= 9 ? ' ¡Crack! 🌟' : ''}`);
    },
    onDelete: g ? () => destroy('grades', g.id) : null,
  });
}

function gradeCalc() {
  const subs = sortedSubjects();
  const form = openSheet({
    title: '¿Qué necesito?',
    submitLabel: 'Calcular',
    body: `
      <label class="field"><span>Asignatura</span><select name="subject_id">${subjectOptions(subs[0]?.id)}</select></label>
      <div class="two">
        <label class="field"><span>Quiero una media de</span><input name="target" inputmode="decimal" value="5"></label>
        <label class="field"><span>Peso del próximo examen</span><input name="weight" inputmode="decimal" value="2"></label>
      </div>
      <div class="calc-result" id="calc-result"></div>`,
    onSubmit: async (fd) => {
      const sid = fd.get('subject_id');
      const target = parseNumber(fd.get('target'));
      const w = parseNumber(fd.get('weight'));
      if (!(target >= 0 && target <= 10)) throw new Error('La media tiene que estar entre 0 y 10.');
      if (!(w > 0)) throw new Error('El peso tiene que ser mayor que 0.');
      const gs = state.grades.filter((g) => g.subject_id === sid);
      const W = sum(gs, (g) => g.weight);
      const S = sum(gs, (g) => normGrade(g) * Number(g.weight));
      const x = (target * (W + w) - S) / w;
      const out = $('#calc-result', form);
      const cur = W ? S / W : null;
      let msg;
      if (x <= 0) msg = `<b>¡Ya lo tienes!</b> Aunque saques un 0 tendrías un ${fmtNum(S / (W + w), 2)} 😎`;
      else if (x > 10) msg = `<b>Necesitarías un ${fmtNum(x, 2)}</b>: con un solo examen no llega 😬. Habla con el profe o busca más notas.`;
      else msg = `<b>Necesitas sacar un ${fmtNum(Math.ceil(x * 100) / 100, 2)}</b> en el próximo examen.${x >= 8 ? ' Toca apretar 💪' : x <= 4 ? ' Vas bien 🙂' : ''}`;
      out.innerHTML = `${cur == null ? '<p class="hint">Aún no hay notas en esta asignatura.</p>' : `<p class="hint">Media actual: ${fmtNum(cur, 2)} (${plural(gs.length, 'nota', 'notas')})</p>`}<p>${msg}</p>`;
      return true; // dejar la hoja abierta
    },
  });
  return form;
}

/* =========================================================
   Estadísticas
   ========================================================= */
function barChart(items, fmt = (v) => v) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return `<div class="bars">${items.map((i) => `<div class="bar-col" title="${esc(i.title || `${i.label}: ${fmt(i.value)}`)}">
    <span class="bar-val">${i.value ? esc(fmt(i.value)) : ''}</span>
    <div class="bar-fill ${i.hl ? 'hl' : ''}" style="height:${(i.value / max) * 100}%;${i.color ? `--c:${safeColor(i.color)}` : ''}"></div>
    <span class="bar-label">${esc(i.label)}</span></div>`).join('')}</div>`;
}

function hbars(items, fmt = (v) => v) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return `<div class="hbars">${items.map((i) => `<div class="hbar">
    <span class="hbar-label">${esc(i.label)}</span>
    <div class="hbar-track"><div class="hbar-fill" style="width:${(i.value / max) * 100}%;--c:${safeColor(i.color || COLORS[0])}"></div></div>
    <span class="hbar-val">${esc(fmt(i.value))}</span></div>`).join('')}</div>`;
}

function viewEstadisticas() {
  const today = todayStr();
  const days = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
  const label = (d) => DAYS_SHORT[weekdayOf(parseDate(d)) - 1];
  let html = demoBanner();

  const studyWeek = days.map((d) => ({ label: label(d), value: studyOn(d), hl: d === today, title: `${fmtShort(d)}: ${minutesText(studyOn(d))}` }));
  const weekTotal = sum(studyWeek, (x) => x.value);
  html += section('Estudio · últimos 7 días', `<div class="card">${barChart(studyWeek, (v) => (v >= 60 ? `${fmtNum(v / 60, 1)}h` : `${v}′`))}</div>`,
    `<span class="meta">${esc(minutesText(weekTotal))}</span>`);

  const month = state.study_sessions.filter((s) => diffDays(s.day, today) < 30);
  const bySubject = sortedSubjects().map((s) => ({ label: s.name, value: sum(month.filter((x) => x.subject_id === s.id), (x) => x.minutes), color: s.color }))
    .filter((x) => x.value).sort((a, b) => b.value - a.value);
  const noSubj = sum(month.filter((x) => !x.subject_id), (x) => x.minutes);
  if (noSubj) bySubject.push({ label: 'Sin asignatura', value: noSubj, color: '#64748b' });
  html += section('Estudio por asignatura · 30 días', bySubject.length ? `<div class="card">${hbars(bySubject, minutesText)}</div>` : empty('Usa el Pomodoro para ver aquí tus horas de estudio.'));

  const doneWeek = days.map((d) => ({ label: label(d), value: state.tasks.filter((t) => t.done && t.done_at && dateStr(new Date(t.done_at)) === d).length, hl: d === today }));
  html += section('Tareas completadas · 7 días', `<div class="card">${barChart(doneWeek)}</div>`, `<span class="meta">${sum(doneWeek, (x) => x.value)}</span>`);

  if (state.routines.length) {
    const rows = state.routines.map((r) => {
      let sched = 0;
      let done = 0;
      const from = r.created_at ? dateStr(new Date(r.created_at)) : addDays(today, -29);
      for (let i = 0; i < 30; i++) {
        const d = addDays(today, -i);
        if (d < from) break;
        if (r.days.includes(weekdayOf(parseDate(d)))) { sched++; if (findLog(r.id, d)) done++; }
      }
      return { label: `${r.emoji} ${r.name}`, value: sched ? Math.round((done / sched) * 100) : 0, color: '#10b981' };
    });
    html += section('Cumplimiento de rutinas · 30 días', `<div class="card">${hbars(rows, (v) => `${v}%`)}</div>`);
  }

  const j14 = Array.from({ length: 14 }, (_, i) => addDays(today, i - 13)).map((d) => journalOf(d));
  const moods = j14.filter((j) => j?.mood);
  const sleeps = j14.filter((j) => j?.sleep != null);
  if (moods.length || sleeps.length) {
    html += section('Ánimo y sueño · 14 días', `<div class="card">
      <div class="mood-strip">${j14.map((j, i) => `<span title="${esc(fmtShort(addDays(today, i - 13)))}">${j?.mood ? MOODS[j.mood - 1] : '·'}</span>`).join('')}</div>
      <div class="mini-stats">
        <div><b>${moods.length ? MOODS[Math.round(sum(moods, (j) => j.mood) / moods.length) - 1] : '–'}</b><span>ánimo medio</span></div>
        <div><b>${sleeps.length ? `${fmtNum(sum(sleeps, (j) => j.sleep) / sleeps.length, 1)} h` : '–'}</b><span>sueño medio</span></div>
      </div></div>`);
  }

  const m = monthTotals(today.slice(0, 7));
  const s = stats();
  html += section('Resumen', `<div class="mini-grid">
    <div class="card mini"><b>${s.doneTasks}</b><span>tareas hechas</span></div>
    <div class="card mini"><b>${esc(minutesText(s.studyMin))}</b><span>estudiado en total</span></div>
    <div class="card mini"><b>${s.maxStreak} 🔥</b><span>mejor racha actual</span></div>
    <div class="card mini"><b>${s.avg == null ? '–' : fmtNum(s.avg, 2)}</b><span>media de notas</span></div>
    <div class="card mini"><b>${esc(fmtMoney(m.spent))}</b><span>gastado este mes</span></div>
    <div class="card mini"><b>${state.events.filter((e) => e.date >= today).length}</b><span>eventos por venir</span></div>
  </div>`);
  return html;
}

/* =========================================================
   Apuntes
   ========================================================= */
function viewApuntes() {
  return `${demoBanner()}<div class="search" style="margin-top:0"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>
    <input type="search" data-live="notes" placeholder="Buscar en apuntes…" value="${esc(state.notesQuery)}" autocomplete="off"></div>
    <div id="notes-results">${notesResults()}</div>`;
}

function notesResults() {
  const q = state.notesQuery.trim().toLowerCase();
  const notes = state.notes
    .filter((n) => !q || n.title.toLowerCase().includes(q) || (n.body || '').toLowerCase().includes(q) || (subj(n.subject_id)?.name || '').toLowerCase().includes(q))
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || (b.updated_at || '').localeCompare(a.updated_at || ''));
  if (!notes.length) return `<section class="section">${empty(q ? 'Ningún apunte coincide.' : 'Guarda aquí fórmulas, ideas, resúmenes… lo que quieras tener a mano.', q ? '' : '<button class="btn" data-action="add-note">＋ Nuevo apunte</button>')}</section>`;
  return `<div class="notes-grid">${notes.map((n) => {
    const s = subj(n.subject_id);
    return `<button class="note-card" data-action="edit-note" data-id="${esc(n.id)}" style="--c:${safeColor(s?.color || '#94a3b8')}">
      <div class="note-title">${n.pinned ? '📌 ' : ''}${esc(n.title)}</div>
      <div class="note-body">${esc((n.body || '').slice(0, 160))}</div>
      <div class="note-meta">${subjTag(s)}<span>${esc(fmtDay(dateStr(new Date(n.updated_at || n.created_at))))}</span></div>
    </button>`;
  }).join('')}</div>`;
}

function noteForm(n = null) {
  const v = n || { pinned: false };
  openSheet({
    title: n ? 'Apunte' : 'Nuevo apunte',
    body: `
      <label class="field"><span>Título</span><input name="title" required maxlength="120" value="${esc(v.title)}" placeholder="Ej: Fórmulas tema 3" data-msg="Escribe un título."></label>
      <label class="field"><span>Asignatura</span><select name="subject_id"><option value="">Ninguna</option>${subjectOptions(v.subject_id)}</select></label>
      <label class="field"><span>Contenido</span><textarea name="body" rows="10" maxlength="20000" placeholder="Escribe aquí…">${esc(v.body)}</textarea></label>
      <label class="switch-row"><span>📌 Fijar arriba</span><input type="checkbox" name="pinned" class="switch" ${v.pinned ? 'checked' : ''}></label>`,
    onSubmit: async (fd) => {
      const title = fd.get('title').trim();
      if (!title) throw new Error('Escribe un título.');
      await save('notes', n?.id, {
        title, subject_id: fd.get('subject_id') || null, body: fd.get('body') || null, pinned: fd.get('pinned') === 'on', updated_at: new Date().toISOString(),
      });
      toast(n ? 'Guardado' : 'Apunte guardado');
    },
    onDelete: n ? () => destroy('notes', n.id) : null,
  });
}

/* =========================================================
   Diario (ánimo, sueño, agua)
   ========================================================= */
async function upsertJournal(day, patch) {
  const j = journalOf(day);
  return save('journal', j?.id, j ? patch : { day, ...patch });
}

function moodPicker(day, current, action = 'mood-set') {
  return `<div class="moods">${MOODS.map((m, i) => `<button class="mood ${current === i + 1 ? 'active' : ''}" data-action="${action}" data-day="${day}" data-value="${i + 1}" aria-label="${MOOD_NAMES[i]}">${m}</button>`).join('')}</div>`;
}

function waterWidget(day, n) {
  return `<div class="water">
    <button class="icon-btn" data-action="water" data-day="${day}" data-value="-1" aria-label="Un vaso menos">−</button>
    <div class="water-glasses">${Array.from({ length: 8 }, (_, i) => `<span class="${i < n ? 'on' : ''}">💧</span>`).join('')}${n > 8 ? `<b>+${n - 8}</b>` : ''}</div>
    <button class="icon-btn" data-action="water" data-day="${day}" data-value="1" aria-label="Un vaso más">+</button>
  </div>`;
}

function viewDiario() {
  const today = todayStr();
  const j = journalOf(today) || {};
  let html = demoBanner();
  html += `<div class="card" style="display:grid;gap:14px">
    <div><div class="field-title">¿Cómo te sientes hoy?</div>${moodPicker(today, j.mood)}</div>
    <div><div class="field-title">Agua <small>(${j.water || 0} vasos)</small></div>${waterWidget(today, j.water || 0)}</div>
    <form data-submit="diario" style="display:grid;gap:12px">
      <label class="field"><span>Horas de sueño</span><input name="sleep" inputmode="decimal" value="${j.sleep != null ? esc(fmtNum(j.sleep, 1)) : ''}" placeholder="Ej: 7,5"></label>
      <label class="field"><span>¿Qué tal el día?</span><textarea name="text" rows="4" maxlength="5000" placeholder="Algo que haya pasado, algo que quieras recordar…">${esc(j.text)}</textarea></label>
      <button class="btn block" type="submit">Guardar</button>
    </form>
  </div>`;

  const days = Array.from({ length: 35 }, (_, i) => addDays(today, i - 34));
  html += section('Últimas 5 semanas', `<div class="card"><div class="mood-cal">${DAYS_SHORT.map((l) => `<span class="mc-h">${l}</span>`).join('')}${
    Array.from({ length: weekdayOf(parseDate(days[0])) - 1 }, () => '<span></span>').join('')}${days.map((d) => {
    const e = journalOf(d);
    return `<button class="mc-d ${d === today ? 'today' : ''}" data-action="edit-journal" data-day="${d}" title="${esc(fmtShort(d))}">${e?.mood ? MOODS[e.mood - 1] : `<i>${parseDate(d).getDate()}</i>`}</button>`;
  }).join('')}</div></div>`);

  const entries = [...state.journal].filter((e) => e.day !== today).sort((a, b) => b.day.localeCompare(a.day)).slice(0, 30);
  if (entries.length) {
    html += section('Entradas anteriores', list(entries.map((e) => `<li class="row" data-action="edit-journal" data-day="${esc(e.day)}">
      <span class="emoji">${e.mood ? MOODS[e.mood - 1] : '📔'}</span>
      <div class="row-main"><div class="row-title">${esc(cap(fmtLong(e.day)))}</div>
        <div class="row-sub">${[e.sleep != null ? `😴 ${fmtNum(e.sleep, 1)} h` : '', e.water ? `💧 ${e.water}` : '', e.text ? esc(e.text.slice(0, 60)) : ''].filter(Boolean).join(' · ')}</div></div>
      ${ICON_CHEV}</li>`)));
  }
  return html;
}

function journalForm(day) {
  const j = journalOf(day) || {};
  const form = openSheet({
    title: cap(fmtShort(day)),
    body: `
      <div><div class="field-title">Ánimo</div>
        <div class="moods">${MOODS.map((m, i) => `<label class="mood"><input type="radio" name="mood" value="${i + 1}" ${j.mood === i + 1 ? 'checked' : ''}><span>${m}</span></label>`).join('')}</div></div>
      <div class="two">
        <label class="field"><span>Horas de sueño</span><input name="sleep" inputmode="decimal" value="${j.sleep != null ? esc(fmtNum(j.sleep, 1)) : ''}"></label>
        <label class="field"><span>Vasos de agua</span><input name="water" type="number" min="0" max="30" inputmode="numeric" value="${esc(j.water || 0)}"></label>
      </div>
      <label class="field"><span>Notas del día</span><textarea name="text" rows="5" maxlength="5000">${esc(j.text)}</textarea></label>`,
    onSubmit: async (fd) => {
      const sleepRaw = fd.get('sleep').trim();
      const sleep = sleepRaw ? parseNumber(sleepRaw) : null;
      if (sleep != null && !(sleep >= 0 && sleep <= 24)) throw new Error('Las horas de sueño tienen que estar entre 0 y 24.');
      await upsertJournal(day, {
        mood: fd.get('mood') ? Number(fd.get('mood')) : null, sleep,
        water: clamp(Math.round(Number(fd.get('water')) || 0), 0, 30), text: fd.get('text').trim() || null,
      });
      toast('Guardado');
    },
    onDelete: j.id ? () => destroy('journal', j.id) : null,
    deleteLabel: 'Borrar este día',
  });
  return form;
}

/* =========================================================
   Gastos
   ========================================================= */
const CATS = { comida: '🍔 Comida', transporte: '🚌 Transporte', ocio: '🎮 Ocio', material: '📚 Material', ropa: '👕 Ropa', otros: '📦 Otros' };
const CAT_COLORS = { comida: '#f59e0b', transporte: '#0ea5e9', ocio: '#ec4899', material: '#6366f1', ropa: '#8b5cf6', otros: '#64748b' };
const catEmoji = (c) => (CATS[c] || CATS.otros).split(' ')[0];

function viewGastos() {
  const month = state.gastosMonth;
  const { items, spent, income, balance } = monthTotals(month);
  const budget = Number(profile().budget) || 0;
  let html = demoBanner();
  html += `<div class="cal-head">
    <h2>${esc(fmtMonth(month))}</h2>
    <button class="icon-btn" data-action="gastos-move" data-dir="-1" aria-label="Mes anterior"><svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg></button>
    <button class="icon-btn" data-action="gastos-move" data-dir="1" aria-label="Mes siguiente"><svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg></button>
  </div>
  <div class="mini-grid three">
    <div class="card mini"><b class="neg">${esc(fmtMoney(spent))}</b><span>gastado</span></div>
    <div class="card mini"><b class="pos">${esc(fmtMoney(income))}</b><span>ingresos</span></div>
    <div class="card mini"><b class="${balance >= 0 ? 'pos' : 'neg'}">${esc(fmtMoney(balance))}</b><span>balance</span></div>
  </div>`;
  if (budget) {
    const pct = Math.min(100, (spent / budget) * 100);
    html += `<div class="card" style="margin-top:10px">
      <div class="row-sub" style="justify-content:space-between;margin:0 0 6px"><span>Presupuesto del mes</span><b>${esc(fmtMoney(spent))} / ${esc(fmtMoney(budget))}</b></div>
      <div class="progress" style="margin:0"><div style="width:${pct}%;background:${spent > budget ? 'var(--danger)' : pct > 80 ? 'var(--warn)' : 'var(--ok)'}"></div></div>
      <div class="hint" style="margin-top:6px">${spent > budget ? `Te has pasado ${esc(fmtMoney(spent - budget))} 😬` : `Te quedan ${esc(fmtMoney(budget - spent))}`}</div>
    </div>`;
  }
  const byCat = Object.keys(CATS).map((c) => ({ label: CATS[c], value: sum(items.filter((e) => !e.is_income && e.category === c), (e) => e.amount), color: CAT_COLORS[c] }))
    .filter((x) => x.value).sort((a, b) => b.value - a.value);
  if (byCat.length) html += section('En qué se va', `<div class="card">${hbars(byCat, fmtMoney)}</div>`);

  const days = [...new Set(items.map((e) => e.day))].sort().reverse();
  if (!days.length) {
    html += `<section class="section">${empty('No hay movimientos este mes.', '<button class="btn" data-action="add-expense">＋ Añadir gasto</button>')}</section>`;
  }
  days.forEach((d) => {
    const rows = items.filter((e) => e.day === d).map((e) => `<li class="row" data-action="edit-expense" data-id="${esc(e.id)}">
      <span class="emoji">${e.is_income ? '💰' : catEmoji(e.category)}</span>
      <div class="row-main"><div class="row-title">${esc(e.concept)}</div><div class="row-sub">${esc(e.is_income ? 'Ingreso' : (CATS[e.category] || CATS.otros).slice(3))}</div></div>
      <b class="${e.is_income ? 'pos' : 'neg'}">${e.is_income ? '+' : '−'}${esc(fmtMoney(e.amount))}</b></li>`);
    html += section(cap(fmtLong(d)), list(rows));
  });
  if (!budget) html += '<p class="hint" style="margin:12px 4px">Puedes ponerte un presupuesto mensual en Ajustes.</p>';
  return html;
}

function expenseForm(e = null) {
  const v = e || { is_income: false, category: 'comida', day: todayStr() };
  const form = openSheet({
    title: e ? 'Editar movimiento' : 'Nuevo movimiento',
    body: `
      <div class="field"><span>Tipo</span>${seg('type', { gasto: '💸 Gasto', ingreso: '💰 Ingreso' }, v.is_income ? 'ingreso' : 'gasto')}</div>
      <div class="two">
        <label class="field"><span>Importe (€)</span><input name="amount" required inputmode="decimal" value="${v.amount != null ? esc(fmtNum(v.amount)) : ''}" placeholder="0,00" data-msg="Pon el importe."></label>
        <label class="field"><span>Día</span><input type="date" name="day" required value="${esc(v.day)}"></label>
      </div>
      <label class="field"><span>Concepto</span><input name="concept" required maxlength="100" value="${esc(v.concept)}" placeholder="Ej: Bocadillo, paga…" data-msg="Escribe el concepto."></label>
      <div class="field cat-field" ${v.is_income ? 'hidden' : ''}><span>Categoría</span>
        <div class="pills" style="margin:0">${Object.entries(CATS).map(([k, l]) => `<label class="pill"><input type="radio" name="category" value="${k}" ${v.category === k ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div></div>`,
    onSubmit: async (fd) => {
      const amount = parseNumber(fd.get('amount'));
      if (!(amount > 0)) throw new Error('El importe tiene que ser mayor que 0.');
      const concept = fd.get('concept').trim();
      if (!concept) throw new Error('Escribe el concepto.');
      const isIncome = fd.get('type') === 'ingreso';
      await save('expenses', e?.id, {
        amount: Math.round(amount * 100) / 100, concept, is_income: isIncome, category: isIncome ? 'otros' : fd.get('category') || 'otros', day: fd.get('day'),
      });
      state.gastosMonth = fd.get('day').slice(0, 7);
      toast(e ? 'Guardado' : 'Apuntado');
    },
    onDelete: e ? () => destroy('expenses', e.id) : null,
  });
  form.addEventListener('change', (ev) => {
    if (ev.target.name === 'type') $('.cat-field', form).hidden = ev.target.value === 'ingreso';
  });
}

/* =========================================================
   Listas
   ========================================================= */
function viewListas() {
  let html = demoBanner();
  const open = state.listOpen && find('lists', state.listOpen);
  if (!open) {
    state.listOpen = null;
    if (!state.lists.length) return html + empty('Haz listas de lo que quieras: la compra, pelis por ver, cosas para el viaje…', '<button class="btn" data-action="add-list">＋ Nueva lista</button>');
    return html + list(state.lists.map((l) => {
      const items = state.list_items.filter((i) => i.list_id === l.id);
      const done = items.filter((i) => i.done).length;
      return `<li class="row" data-action="open-list" data-id="${esc(l.id)}">
        <span class="emoji">${esc(l.emoji)}</span>
        <div class="row-main"><div class="row-title">${esc(l.name)}</div><div class="row-sub">${items.length ? `${done}/${items.length} hechas` : 'Vacía'}</div></div>
        ${ICON_CHEV}</li>`;
    }));
  }
  const items = state.list_items.filter((i) => i.list_id === open.id).sort((a, b) => Number(a.done) - Number(b.done) || (a.created_at || '').localeCompare(b.created_at || ''));
  const done = items.filter((i) => i.done).length;
  html += `<form class="add-item" data-submit="list-item">
    <input name="text" maxlength="200" placeholder="Añadir a ${esc(open.name)}…" autocomplete="off" enterkeyhint="done" id="list-input">
    <button class="btn" type="submit" aria-label="Añadir">＋</button>
  </form>`;
  html += items.length ? list(items.map((i) => `<li class="row task ${i.done ? 'done' : ''}">
    <button class="check ${i.done ? 'on' : ''}" data-action="toggle-item" data-id="${esc(i.id)}" aria-label="Marcar"></button>
    <div class="row-main" data-action="toggle-item" data-id="${esc(i.id)}"><div class="row-title">${esc(i.text)}</div></div>
    <button class="del-btn" data-action="del-item" data-id="${esc(i.id)}" aria-label="Quitar">×</button></li>`))
    : empty('Lista vacía. Escribe arriba para añadir.');
  html += `<div style="display:grid;gap:8px;margin-top:14px">
    ${done ? `<button class="btn secondary block" data-action="clear-done">Quitar las hechas (${done})</button>` : ''}
    <button class="btn secondary block" data-action="edit-list" data-id="${esc(open.id)}">Editar lista</button></div>`;
  return html;
}

function listForm(l = null) {
  const v = l || { emoji: '📝' };
  openSheet({
    title: l ? 'Editar lista' : 'Nueva lista',
    body: `
      <div class="two" style="grid-template-columns:72px 1fr">
        <label class="field"><span>Icono</span><input name="emoji" maxlength="8" value="${esc(v.emoji)}" style="text-align:center;font-size:22px"></label>
        <label class="field"><span>Nombre</span><input name="name" required maxlength="60" value="${esc(v.name)}" placeholder="Ej: Compra" data-msg="Escribe un nombre."></label>
      </div>
      <div class="emojis">${['📝', '🛒', '🎬', '📖', '🎁', '✈️', '🎮', '🍕', '💡', '🎵'].map((e) => `<button type="button" onclick="this.form.emoji.value='${e}'">${e}</button>`).join('')}</div>`,
    onSubmit: async (fd) => {
      const name = fd.get('name').trim();
      if (!name) throw new Error('Escribe un nombre.');
      const row = await save('lists', l?.id, { name, emoji: fd.get('emoji').trim() || '📝' });
      state.listOpen = row.id;
      toast(l ? 'Guardado' : 'Lista creada');
    },
    onDelete: l ? async () => { await destroy('lists', l.id); state.listOpen = null; } : null,
    deleteLabel: 'Eliminar lista',
    deleteConfirm: '¿Eliminar la lista y todo lo que tiene?',
  });
}

/* =========================================================
   Cuenta atrás
   ========================================================= */
const nextCountdown = () => state.countdowns.filter((c) => c.date >= todayStr()).sort((a, b) => a.date.localeCompare(b.date))[0];

function viewCuentas() {
  const today = todayStr();
  const future = state.countdowns.filter((c) => c.date >= today).sort((a, b) => a.date.localeCompare(b.date));
  const past = state.countdowns.filter((c) => c.date < today).sort((a, b) => b.date.localeCompare(a.date));
  let html = demoBanner();
  if (!state.countdowns.length) return html + empty('Apunta fechas que esperas con ganas: vacaciones, un viaje, un concierto…', '<button class="btn" data-action="add-countdown">＋ Nueva cuenta atrás</button>');
  html += `<div class="countdowns">${future.map((c) => {
    const d = diffDays(today, c.date);
    const weeks = d >= 14 ? `≈ ${Math.round(d / 7)} semanas` : '';
    return `<button class="countdown" data-action="edit-countdown" data-id="${esc(c.id)}">
      <span class="cd-emoji">${esc(c.emoji)}</span>
      <span class="cd-num" ${d ? `data-count="${d}"` : ''}>${d === 0 ? '¡Hoy!' : d}</span>
      <span class="cd-unit">${d === 0 ? '' : d === 1 ? 'día' : 'días'}</span>
      <span class="cd-title">${esc(c.title)}</span>
      <span class="cd-date">${esc(fmtShort(c.date))}${weeks ? ` · ${weeks}` : ''}</span>
    </button>`;
  }).join('')}</div>`;
  if (past.length) {
    html += section('Ya pasaron', list(past.map((c) => `<li class="row past" data-action="edit-countdown" data-id="${esc(c.id)}">
      <span class="emoji">${esc(c.emoji)}</span><div class="row-main"><div class="row-title">${esc(c.title)}</div><div class="row-sub">${esc(relDay(c.date))}</div></div></li>`)));
  }
  return html;
}

function countdownForm(c = null) {
  const v = c || { emoji: '🎉', date: addDays(todayStr(), 30) };
  openSheet({
    title: c ? 'Editar cuenta atrás' : 'Nueva cuenta atrás',
    body: `
      <div class="two" style="grid-template-columns:72px 1fr">
        <label class="field"><span>Icono</span><input name="emoji" maxlength="8" value="${esc(v.emoji)}" style="text-align:center;font-size:22px"></label>
        <label class="field"><span>¿Qué esperas?</span><input name="title" required maxlength="80" value="${esc(v.title)}" placeholder="Ej: Viaje a Londres" data-msg="Escribe un título."></label>
      </div>
      <div class="emojis">${['🎉', '🎄', '☀️', '✈️', '🎂', '🎤', '🏖️', '⚽', '🎓', '❤️'].map((e) => `<button type="button" onclick="this.form.emoji.value='${e}'">${e}</button>`).join('')}</div>
      <label class="field"><span>Fecha</span><input type="date" name="date" required value="${esc(v.date)}" data-msg="Elige la fecha."></label>`,
    onSubmit: async (fd) => {
      const title = fd.get('title').trim();
      if (!title) throw new Error('Escribe un título.');
      await save('countdowns', c?.id, { title, date: fd.get('date'), emoji: fd.get('emoji').trim() || '🎉' });
      toast(c ? 'Guardado' : 'Cuenta atrás creada ⏳');
    },
    onDelete: c ? () => destroy('countdowns', c.id) : null,
  });
}

/* =========================================================
   Logros
   ========================================================= */
function levelCard(s) {
  const x = xpInfo(s);
  return `<button class="card level-card" data-action="goto" data-tab="logros">
    <div class="level-ring">
      <svg viewBox="0 0 58 58"><circle cx="29" cy="29" r="24" class="lr-track"/><circle cx="29" cy="29" r="24" class="lr-fill" style="stroke-dashoffset:${150.8 * (1 - x.pct / 100)}"/></svg>
      <b>${x.level}</b>
    </div>
    <div style="flex:1;min-width:0">
      <div class="level-title">${esc(levelName(x.level))}</div>
      <div class="hint"><span data-count="${x.xp}">${x.xp}</span> XP · faltan ${x.toNext} para el nivel ${x.level + 1}</div>
    </div>
    ${ICON_CHEV}
  </button>`;
}

// Iconos de línea para los módulos (en vez de emojis).
const ICONS = {
  rutinas: '<path d="M17 2l4 4-4 4"/><path d="M3 11V9a3 3 0 0 1 3-3h15"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v2a3 3 0 0 1-3 3H3"/>',
  estudio: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2.5M9 2h6M12 2v3"/>',
  notas: '<circle cx="12" cy="9" r="6"/><path d="M8.5 14 7 22l5-3 5 3-1.5-8"/>',
  estadisticas: '<path d="M3 20h18M6 16v-5M11 16V6M16 16v-8M21 16v-3"/>',
  apuntes: '<path d="M5 3h10l4 4v14H5z"/><path d="M15 3v4h4M8 11h8M8 15h8M8 19h5"/>',
  diario: '<path d="M5 4a1 1 0 0 1 1-1h13v18H6a1 1 0 0 1-1-1z"/><path d="M9 3v18M12 8h4"/>',
  gastos: '<rect x="3" y="6" width="18" height="14" rx="2"/><path d="M3 10h18M7 3h10"/><circle cx="16" cy="15" r="1.3"/>',
  listas: '<path d="M10 6h10M10 12h10M10 18h10"/><path d="M3.5 6l1.2 1.2L7 5M3.5 12l1.2 1.2L7 11M3.5 18l1.2 1.2L7 17"/>',
  cuentas: '<path d="M6 3h12M6 21h12M7 3c0 4.5 4.5 6 5 9-.5 3-5 4.5-5 9M17 3c0 4.5-4.5 6-5 9 .5 3 5 4.5 5 9"/>',
  logros: '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M7 6H4.5a2.5 2.5 0 0 0 3 3.6M17 6h2.5a2.5 2.5 0 0 1-3 3.6"/>',
  ajustes: '<path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/>',
};
const ICON_COLORS = {
  rutinas: '#2f7d5b', estudio: '#e0532f', notas: '#2b59c3', estadisticas: '#6b5ca5', apuntes: '#c98a12', diario: '#d0687f',
  gastos: '#2f8c99', listas: '#2f7d5b', cuentas: '#8e4585', logros: '#c98a12', ajustes: '#5f6b73',
};

function viewLogros() {
  const s = stats();
  const unlocked = ACHIEVEMENTS.filter((a) => a[3](s)).length;
  let html = demoBanner() + levelCard(s);
  html += `<div class="card" style="margin-top:10px"><div class="hint" style="line-height:1.7">
    Cómo se gana XP: tarea hecha <b>+10</b> · rutina marcada <b>+5</b> · diario <b>+5</b> · nota apuntada <b>+3</b> · evento <b>+2</b> · cada 2 min de estudio <b>+1</b>
  </div></div>`;
  html += section('Logros', `<div class="badges">${ACHIEVEMENTS.map(([e, name, desc, test]) => {
    const ok = test(s);
    return `<div class="badge-card ${ok ? 'ok' : ''}"><span class="b-emoji">${e}</span><b>${esc(name)}</b><small>${esc(desc)}</small></div>`;
  }).join('')}</div>`, `<span class="meta">${unlocked}/${ACHIEVEMENTS.length}</span>`);
  return html;
}

/* =========================================================
   Ajustes
   ========================================================= */
function viewAjustes() {
  const p = profile();
  const email = DEMO ? 'Modo demo' : state.user?.email;
  let html = demoBanner();
  html += section('Tú', `<form class="card" data-submit="perfil" style="display:grid;gap:12px">
    <label class="field"><span>¿Cómo te llamas?</span><input name="name" maxlength="40" value="${esc(p.name)}" placeholder="Para saludarte en Hoy"></label>
    <label class="field"><span>Ciudad <small>(para el tiempo)</small></span><input name="city" maxlength="80" value="${esc(p.city)}" placeholder="Ej: Granada"></label>
    <label class="field"><span>Presupuesto mensual <small>(€, opcional)</small></span><input name="budget" inputmode="decimal" value="${p.budget != null ? esc(fmtNum(p.budget)) : ''}" placeholder="Ej: 100"></label>
    <button class="btn block" type="submit">Guardar</button>
  </form>`);

  html += section('Apariencia (este dispositivo)', `<div class="card" style="display:grid;gap:14px">
    <div class="field"><span>Tema</span>${segButtons('theme', { auto: 'Automático', claro: 'Claro', oscuro: 'Oscuro' }, prefs.theme)}</div>
    <div class="field"><span>Color principal</span><div class="swatches">${COLORS.map((c) =>
      `<button class="swatch-btn ${prefs.accent === c ? 'active' : ''}" style="--c:${c}" data-action="accent" data-value="${c}" aria-label="Color ${c}"></button>`).join('')}</div></div>
    <label class="switch-row"><span>🎉 Confeti al completar cosas</span><input type="checkbox" class="switch" data-action="pref" data-key="confetti" ${prefs.confetti ? 'checked' : ''}></label>
    <label class="switch-row"><span>🔔 Sonido del Pomodoro</span><input type="checkbox" class="switch" data-action="pref" data-key="sound" ${prefs.sound ? 'checked' : ''}></label>
  </div>`);

  html += section('Tus datos', `<div style="display:grid;gap:8px">
    <button class="btn secondary block" data-action="export-ics">📅 Pasar exámenes y eventos al calendario del móvil</button>
    <p class="hint" style="margin:0 4px 6px">Crea un archivo .ics con tus eventos, exámenes, entregas y clases. Ábrelo en el iPhone para añadirlos a su Calendario, con aviso el día antes de cada examen.</p>
    <button class="btn secondary block" data-action="export-json">💾 Descargar copia de seguridad</button>
    <button class="btn secondary block" data-action="refresh">🔄 Actualizar datos</button>
  </div>`);

  html += section('Atajos de teclado (ordenador)', `<div class="card"><div class="kbd-list">
    <span><kbd>1</kbd>…<kbd>5</kbd></span><span>Cambiar de pestaña</span>
    <span><kbd>N</kbd></span><span>Añadir (como el botón +)</span>
    <span><kbd>/</kbd></span><span>Buscar tareas</span>
    <span><kbd>←</kbd> <kbd>→</kbd></span><span>Mes o semana en el calendario</span>
    <span><kbd>T</kbd></span><span>Ir a hoy en el calendario</span>
    <span><kbd>Esc</kbd></span><span>Volver / cerrar</span>
  </div></div>`);

  html += section('Cuenta', `<div class="card" style="display:grid;gap:10px">
    <div><div class="hint">Sesión iniciada como</div><div class="row-title">${esc(email)}</div></div>
    ${DEMO ? '<button class="btn danger block" data-action="demo-reset">Reiniciar datos de ejemplo</button>' : '<button class="btn danger block" data-action="logout">Cerrar sesión</button>'}
  </div>`);
  html += '<p class="hint" style="text-align:center;margin:18px 0 0">Agenda · versión de prueba 🧪<br>En el iPhone: Safari → Compartir → «Añadir a pantalla de inicio».</p>';
  return html;
}

/* ---------- Exportar ---------- */
function icsEscape(s) { return String(s ?? '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n'); }
const d8 = (s) => s.replace(/-/g, '');
const dtLocal = (date, time) => `${d8(date)}T${hm(time).replace(':', '')}00`;

function buildIcs() {
  const stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Agenda//ES', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:Agenda'];
  const ev = (uidv, summary, startLines, extraLines = []) => {
    L.push('BEGIN:VEVENT', `UID:${uidv}@agenda`, `DTSTAMP:${stamp}`, `SUMMARY:${icsEscape(summary)}`, ...startLines, ...extraLines, 'END:VEVENT');
  };
  state.events.forEach((e) => {
    if (e.start_time && !(e.end_date && e.end_date !== e.date)) {
      const end = e.end_time || `${String(Math.min(23, Number(hm(e.start_time).slice(0, 2)) + 1)).padStart(2, '0')}:${hm(e.start_time).slice(3)}`;
      ev(e.id, e.title, [`DTSTART:${dtLocal(e.date, e.start_time)}`, `DTEND:${dtLocal(e.end_date || e.date, end)}`], e.notes ? [`DESCRIPTION:${icsEscape(e.notes)}`] : []);
    } else {
      ev(e.id, e.title, [`DTSTART;VALUE=DATE:${d8(e.date)}`, `DTEND;VALUE=DATE:${d8(addDays(e.end_date || e.date, 1))}`], e.notes ? [`DESCRIPTION:${icsEscape(e.notes)}`] : []);
    }
  });
  const icons = { examen: '📝', entrega: '📤', tarea: '✏️', otro: '📌' };
  state.tasks.filter((t) => !t.done && t.due_date && t.due_date >= todayStr()).forEach((t) => {
    const s = subj(t.subject_id);
    const alarm = t.kind === 'examen' || t.kind === 'entrega'
      ? ['BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsEscape(`${KINDS[t.kind]} mañana: ${t.title}`)}`, 'TRIGGER:-PT15H', 'END:VALARM'] : [];
    ev(t.id, `${icons[t.kind] || ''} ${KINDS[t.kind]}: ${t.title}${s ? ` (${s.name})` : ''}`,
      [`DTSTART;VALUE=DATE:${d8(t.due_date)}`, `DTEND;VALUE=DATE:${d8(addDays(t.due_date, 1))}`], alarm);
  });
  // Clases: se repiten cada semana hasta el 30 de junio.
  const now = new Date();
  const until = `${now.getMonth() >= 7 ? now.getFullYear() + 1 : now.getFullYear()}0630T235959`;
  const BYDAY = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];
  state.class_sessions.forEach((c) => {
    const s = subj(c.subject_id);
    let first = todayStr();
    while (weekdayOf(parseDate(first)) !== c.weekday) first = addDays(first, 1);
    ev(c.id, `🏫 ${s?.name || 'Clase'}`, [`DTSTART:${dtLocal(first, c.start_time)}`, `DTEND:${dtLocal(first, c.end_time)}`],
      [`RRULE:FREQ=WEEKLY;BYDAY=${BYDAY[c.weekday - 1]};UNTIL=${until}`, ...(c.room ? [`LOCATION:${icsEscape(c.room)}`] : [])]);
  });
  L.push('END:VCALENDAR');
  return L.join('\r\n');
}

/* =========================================================
   Pantalla "Más"
   ========================================================= */
function viewMas() {
  const s = stats();
  const today = todayStr();
  const j = journalOf(today);
  const next = nextCountdown();
  const avg = s.avg;
  const studied = studyToday();
  const tiles = [
    ['estudio', 'Pomodoro', pomo.running ? 'En marcha' : studied ? 'Estudiado hoy' : 'Empieza una sesión', pomo.running ? mmss(pomoLeft()) : minutesText(studied), true],
    ['rutinas', 'Rutinas', plural(state.routines.length, 'rutina', 'rutinas')],
    ['notas', 'Notas', avg == null ? 'Tus calificaciones' : `Media ${fmtNum(avg, 2)}`],
    ['diario', 'Diario', j?.mood ? `Hoy: ${MOODS[j.mood - 1]}` : '¿Qué tal hoy?'],
    ['estadisticas', 'Estadísticas', 'Tu semana en números'],
    ['apuntes', 'Apuntes', plural(state.notes.length, 'apunte', 'apuntes')],
    ['gastos', 'Gastos', `${fmtMoney(monthTotals(today.slice(0, 7)).spent)} este mes`],
    ['listas', 'Listas', plural(state.lists.length, 'lista', 'listas')],
    ['cuentas', 'Cuenta atrás', next ? `${next.emoji} ${diffDays(today, next.date)} días` : 'Fechas que esperas'],
    ['logros', 'Logros', `${ACHIEVEMENTS.filter((a) => a[3](s)).length}/${ACHIEVEMENTS.length} conseguidos`],
    ['ajustes', 'Ajustes', 'Tema, datos, cuenta', null, true],
  ];
  return `${demoBanner()}${levelCard(s)}<div class="tiles">${tiles.map(([k, n, sub, big, wide]) =>
    `<button class="tile ${wide ? 'wide' : ''}" data-action="goto" data-tab="${k}" style="--c:${ICON_COLORS[k]}">
      <span class="tile-icon"><svg viewBox="0 0 24 24">${ICONS[k]}</svg></span>
      <span><b>${esc(n)}</b><br><small>${esc(sub)}</small></span>
      ${big ? `<span class="tile-big">${esc(big)}</span>` : ''}
    </button>`).join('')}</div>`;
}

/* =========================================================
   Trozos para la pantalla Hoy y Rutinas
   ========================================================= */
function hoyTop(summary = '') {
  const today = todayStr();
  const h = new Date().getHours();
  const saludo = h < 6 ? 'Buenas noches' : h < 13 ? 'Buenos días' : h < 21 ? 'Buenas tardes' : 'Buenas noches';
  const name = profile().name;
  const x = xpInfo();
  const next = nextCountdown();
  const cd = next ? `<button class="pill-info" data-action="goto" data-tab="cuentas">${esc(next.emoji)} ${diffDays(today, next.date) === 0 ? '¡Hoy!' : `${diffDays(today, next.date)} días`}</button>` : '';
  return `<div class="hero">
    <div class="hero-kicker">${esc(fmtLong(today))}</div>
    <div class="hero-greet">${saludo}${name ? `, <em>${esc(name)}</em>` : ''}.</div>
    ${summary ? `<div class="hero-sub">${esc(summary)}</div>` : ''}
    <div class="hero-pills">${weatherPill()}<button class="pill-info" data-action="goto" data-tab="logros">
      <svg viewBox="0 0 24 24"><path d="M12 3l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.4 6.8 19.1l1-5.8L3.5 9.2l5.9-.9z"/></svg>Nivel ${x.level}</button>${cd}</div>
    <blockquote class="quote">${esc(quoteOfDay())}</blockquote>
  </div>`;
}

function hoyPomodoro() {
  if (!pomoActive()) return '';
  const s = subj(pomo.subject_id);
  return `<button class="card pomo-mini" data-action="goto" data-tab="estudio">
    <span class="emoji">${pomo.mode === 'focus' ? '⏱️' : '☕'}</span>
    <div class="row-main" style="text-align:left"><div class="row-title">${pomo.mode === 'focus' ? 'Estudiando' : 'Descanso'}${s ? ` · ${esc(s.name)}` : ''}</div>
      <div class="row-sub">${pomo.running ? 'En marcha' : 'En pausa'}</div></div>
    <b class="pomo-mini-time" id="hoy-pomo-time">${mmss(pomoLeft())}</b>
  </button>`;
}

function hoyDiario() {
  const today = todayStr();
  const j = journalOf(today) || {};
  return section('Tu día', `<div class="card" style="display:grid;gap:12px">
    ${moodPicker(today, j.mood)}
    ${waterWidget(today, j.water || 0)}
  </div>`, '<button class="linkbtn" data-action="goto" data-tab="diario" style="padding:0">Diario ›</button>');
}

function hoyBottom() {
  const m = studyToday();
  return m ? `<p class="hint" style="text-align:center;margin:18px 0 0">Hoy llevas ${esc(minutesText(m))} de estudio. ¡Bien! 📚</p>` : '';
}

function routineHeatmap() {
  if (!state.routines.length) return '';
  const today = todayStr();
  const start = addDays(mondayOf(today), -7 * 11);
  const cells = [];
  for (let d = start; d <= today; d = addDays(d, 1)) {
    const wd = weekdayOf(parseDate(d));
    const sched = state.routines.filter((r) => r.days.includes(wd) && (!r.created_at || dateStr(new Date(r.created_at)) <= d));
    const done = sched.filter((r) => findLog(r.id, d)).length;
    const ratio = sched.length ? done / sched.length : 0;
    cells.push(`<span class="hm" style="--a:${sched.length ? 0.12 + ratio * 0.88 : 0.05}" title="${esc(fmtShort(d))}: ${done}/${sched.length}"></span>`);
  }
  return section('Últimas 12 semanas', `<div class="card"><div class="heatmap">${cells.join('')}</div>
    <div class="hint" style="margin-top:8px">Cuanto más oscuro, más rutinas cumpliste ese día.</div></div>`);
}

/* =========================================================
   Acciones
   ========================================================= */
const actions = {
  'pomo-toggle': () => {
    if (pomo.running) { pomo.left = pomoLeft(); pomo.running = false; } else { pomo.running = true; pomo.endsAt = Date.now() + pomo.left; beep(0); }
    savePomo(); ctx.render();
  },
  'pomo-reset': () => { pomo.running = false; pomo.left = pomoTotal(); savePomo(); document.title = 'Agenda'; ctx.render(); },
  'pomo-skip': () => {
    pomo.running = false;
    pomo.mode = pomo.mode === 'focus' ? 'break' : 'focus';
    pomo.left = pomoTotal(); savePomo(); document.title = 'Agenda'; ctx.render();
  },
  'pomo-mode': (el) => { if (pomo.running) return; pomo.mode = el.dataset.value; pomo.left = pomoTotal(); savePomo(); ctx.render(); },
  'pomo-dur': (el) => {
    if (pomo.running) return;
    savePrefs(pomo.mode === 'focus' ? { focus: Number(el.dataset.value) } : { pause: Number(el.dataset.value) });
    pomo.left = pomoTotal(); savePomo(); ctx.render();
  },
  ruleta,
  'add-study': () => studyForm(),
  'edit-study': (el) => studyForm(find('study_sessions', el.dataset.id)),
  'add-grade': (el) => gradeForm(null, el?.dataset?.subject),
  'edit-grade': (el) => gradeForm(find('grades', el.dataset.id)),
  'grade-calc': () => gradeCalc(),
  'add-note': () => noteForm(),
  'edit-note': (el) => noteForm(find('notes', el.dataset.id)),
  'mood-set': async (el) => {
    const v = Number(el.dataset.value);
    const j = journalOf(el.dataset.day);
    await upsertJournal(el.dataset.day, { mood: j?.mood === v ? null : v });
    ctx.render();
    if (j?.mood !== v) toast(`${MOODS[v - 1]} ${MOOD_NAMES[v - 1]}${v <= 2 ? '. Ánimo, mañana será mejor 💙' : ''}`);
  },
  water: async (el) => {
    const j = journalOf(el.dataset.day);
    const n = clamp((j?.water || 0) + Number(el.dataset.value), 0, 30);
    await upsertJournal(el.dataset.day, { water: n });
    ctx.render();
    if (n === 8 && Number(el.dataset.value) > 0) { confetti(); toast('¡8 vasos! Bien hidratado 💧'); }
  },
  'edit-journal': (el) => journalForm(el.dataset.day),
  'add-expense': () => expenseForm(),
  'edit-expense': (el) => expenseForm(find('expenses', el.dataset.id)),
  'gastos-move': (el) => {
    const d = parseDate(state.gastosMonth + '-01');
    state.gastosMonth = dateStr(new Date(d.getFullYear(), d.getMonth() + Number(el.dataset.dir), 1)).slice(0, 7);
    ctx.render();
  },
  'add-list': () => listForm(),
  'edit-list': (el) => listForm(find('lists', el.dataset.id)),
  'open-list': (el) => { state.listOpen = el.dataset.id; ctx.render(); window.scrollTo(0, 0); },
  'list-fab': () => { if (state.listOpen) $('#list-input')?.focus(); else listForm(); },
  'toggle-item': async (el) => {
    const it = find('list_items', el.dataset.id);
    if (!it) return;
    await save('list_items', it.id, { done: !it.done });
    ctx.render();
    const items = state.list_items.filter((i) => i.list_id === it.list_id);
    if (!it.done && items.length >= 3 && items.every((i) => i.done)) { confetti(); toast('¡Lista completada! 🎉'); }
  },
  'del-item': async (el) => { await destroy('list_items', el.dataset.id); ctx.render(); },
  'clear-done': async () => {
    const done = state.list_items.filter((i) => i.list_id === state.listOpen && i.done);
    for (const i of done) await destroy('list_items', i.id);
    ctx.render(); toast(`${plural(done.length, 'quitada', 'quitadas')}`);
  },
  'add-countdown': () => countdownForm(),
  'edit-countdown': (el) => countdownForm(find('countdowns', el.dataset.id)),
  theme: (el) => { savePrefs({ theme: el.dataset.value }); ctx.render(); },
  accent: (el) => { savePrefs({ accent: el.dataset.value }); ctx.render(); },
  pref: (el) => { savePrefs({ [el.dataset.key]: el.checked }); },
  'export-ics': async () => { await shareFile('agenda.ics', buildIcs(), 'text/calendar'); },
  'export-json': async () => {
    const data = { exportado: new Date().toISOString(), ...Object.fromEntries(TABLES.map((t) => [t, state[t]])) };
    await shareFile(`agenda-copia-${todayStr()}.json`, JSON.stringify(data, null, 2), 'application/json');
  },
  refresh: async () => { await ctx.refresh(true); toast('Datos actualizados'); },
  'demo-reset': () => {
    if (!confirm('¿Volver a los datos de ejemplo del principio?')) return;
    db.reset(); location.reload();
  },
  logout: async () => { await sb.auth.signOut(); extra.showLogin(); },
};

const submits = {
  diario: async (form) => {
    const fd = new FormData(form);
    const raw = fd.get('sleep').trim();
    const sleep = raw ? parseNumber(raw) : null;
    if (sleep != null && !(sleep >= 0 && sleep <= 24)) throw new Error('Las horas de sueño tienen que estar entre 0 y 24.');
    await upsertJournal(todayStr(), { sleep, text: fd.get('text').trim() || null });
    toast('Diario guardado 📔');
    ctx.render();
  },
  'list-item': async (form) => {
    const text = form.elements.text.value.trim();
    if (!text || !state.listOpen) return;
    await save('list_items', null, { list_id: state.listOpen, text, done: false });
    ctx.render();
    $('#list-input')?.focus();
  },
  perfil: async (form) => {
    const fd = new FormData(form);
    const p = profile();
    const city = fd.get('city').trim();
    const budgetRaw = fd.get('budget').trim();
    const budget = budgetRaw ? parseNumber(budgetRaw) : null;
    if (budget != null && !(budget >= 0)) throw new Error('El presupuesto tiene que ser un número.');
    const patch = { name: fd.get('name').trim() || null, budget };
    if (!city) Object.assign(patch, { city: null, lat: null, lon: null });
    else if (city !== p.city || p.lat == null) Object.assign(patch, await geocode(city));
    await saveProfile(patch);
    toast(`Guardado${patch.city ? ` · ${patch.city}` : ''}`);
    fetchWeather(true);
    ctx.render();
  },
};

const live = {
  notes: (input) => { state.notesQuery = input.value; $('#notes-results').innerHTML = notesResults(); },
  'pomo-subject': (sel) => { pomo.subject_id = sel.value; savePomo(); },
};

/* =========================================================
   Exportación
   ========================================================= */
let ticker = null;
export const extra = {
  views: {
    mas: viewMas, estudio: viewEstudio, notas: viewNotas, estadisticas: viewEstadisticas, apuntes: viewApuntes,
    diario: viewDiario, gastos: viewGastos, listas: viewListas, cuentas: viewCuentas, logros: viewLogros, ajustes: viewAjustes,
  },
  titles: {
    mas: 'Más', estudio: 'Pomodoro', notas: 'Notas', estadisticas: 'Estadísticas', apuntes: 'Apuntes', diario: 'Diario',
    gastos: 'Gastos', cuentas: 'Cuenta atrás', logros: 'Logros', ajustes: 'Ajustes',
    listas: () => { const l = state.listOpen && find('lists', state.listOpen); return l ? `${l.emoji} ${l.name}` : 'Listas'; },
  },
  fab: { notas: 'add-grade', apuntes: 'add-note', gastos: 'add-expense', listas: 'list-fab', cuentas: 'add-countdown', estudio: 'add-study' },
  actions,
  submits,
  live,
  hoyTop,
  hoyPomodoro,
  hoyDiario,
  hoyBottom,
  routineHeatmap,
  showLogin: () => {},
  setup(c) { ctx = c; },
  back() {
    if (state.tab === 'listas' && state.listOpen) { state.listOpen = null; ctx.render(); return true; }
    return false;
  },
  afterRender() { if (pomoActive()) updatePomoDom(); },
  onStart() {
    fetchWeather();
    if (!ticker) ticker = setInterval(pomoTick, 1000);
    pomoTick();
  },
  onVisible() { pomoTick(); fetchWeather(); },
};
