// Datos de ejemplo para el modo demo (?demo).
import { uid, todayStr, addDays, parseDate, weekdayOf } from './utils.js';

export function demoSeed() {
  const id = uid;
  const now = new Date().toISOString();
  const t = todayStr();
  const y = new Date().getFullYear();

  const subjects = [
    { id: id(), name: 'Matemáticas', color: '#2b59c3', teacher: 'Ana Ruiz' },
    { id: id(), name: 'Física', color: '#2f8c99', teacher: 'Luis Gómez' },
    { id: id(), name: 'Inglés', color: '#2f7d5b', teacher: null },
    { id: id(), name: 'Historia', color: '#c98a12', teacher: null },
  ].map((x) => ({ ...x, created_at: now }));
  const S = (i) => subjects[i].id;

  const cls = (si, wd, a, b, room) => ({ id: id(), subject_id: S(si), weekday: wd, start_time: a + ':00', end_time: b + ':00', room, created_at: now });
  const class_sessions = [
    cls(0, 1, '09:00', '10:00', 'A-12'), cls(1, 1, '10:00', '11:00', 'Lab 3'), cls(2, 1, '11:30', '12:30', 'B-04'),
    cls(3, 2, '09:00', '11:00', 'A-08'), cls(0, 2, '11:30', '12:30', 'A-12'),
    cls(1, 3, '09:00', '10:00', 'Lab 3'), cls(2, 3, '10:00', '11:00', 'B-04'), cls(0, 3, '12:00', '13:00', 'A-12'),
    cls(3, 4, '09:00', '10:00', 'A-08'), cls(1, 4, '10:00', '12:00', 'Lab 3'),
    cls(0, 5, '09:00', '10:00', 'A-12'), cls(2, 5, '10:00', '11:00', 'B-04'),
  ];

  const task = (si, title, kind, due, extra = {}) => ({
    id: id(), subject_id: si == null ? null : S(si), title, kind, due_date: due, notes: null,
    done: false, done_at: null, priority: 0, created_at: now, ...extra,
  });
  const tasks = [
    task(0, 'Examen tema 4: derivadas', 'examen', addDays(t, 5), { priority: 2 }),
    task(3, 'Examen Edad Media', 'examen', addDays(t, 12)),
    task(1, 'Práctica del péndulo', 'entrega', addDays(t, 1), { priority: 1 }),
    task(2, 'Redacción: my last holidays', 'tarea', t),
    task(3, 'Resumen capítulo 6', 'tarea', addDays(t, -1)),
    task(null, 'Comprar calculadora', 'otro', null),
  ];
  for (let i = 1; i <= 6; i++) {
    tasks.push(task(i % 4, `Ejercicios ${i}`, 'tarea', addDays(t, -i), { done: true, done_at: new Date(Date.now() - i * 86400000).toISOString() }));
  }

  const routines = [
    { id: id(), name: 'Gimnasio', emoji: '💪', days: [1, 3, 5], active: true, created_at: now },
    { id: id(), name: 'Leer 20 minutos', emoji: '📚', days: [1, 2, 3, 4, 5, 6, 7], active: true, created_at: now },
    { id: id(), name: 'Repasar apuntes', emoji: '✍️', days: [1, 2, 3, 4, 5], active: true, created_at: now },
  ];
  const routine_logs = [];
  for (let i = 1; i <= 20; i++) {
    const day = addDays(t, -i);
    const wd = weekdayOf(parseDate(day));
    routines.forEach((r, ri) => {
      if (r.days.includes(wd) && !(ri === 2 && i === 4) && !(ri === 0 && i > 12)) {
        routine_logs.push({ id: id(), routine_id: r.id, day, created_at: now });
      }
    });
  }

  const ev = (title, date, extra = {}) => ({
    id: id(), title, date, end_date: null, start_time: null, end_time: null, color: '#d0687f', notes: null, created_at: now, ...extra,
  });
  const events = [
    ev('Cumpleaños de Marta', addDays(t, 3)),
    ev('Dentista', addDays(t, 1), { start_time: '17:30:00', end_time: '18:00:00', color: '#2f8c99' }),
    ev('Excursión al museo', addDays(t, 8), { end_date: addDays(t, 9), color: '#2f7d5b' }),
    ev('Partido de fútbol', t, { start_time: '19:00:00', end_time: '20:30:00', color: '#e0532f' }),
    ev('Clase de guitarra', addDays(t, 2), { start_time: '18:00:00', end_time: '19:00:00', color: '#8e4585' }),
  ];

  const g = (si, name, grade, weight = 1, daysAgo = 10) => ({
    id: id(), subject_id: S(si), name, grade, max_grade: 10, weight, date: addDays(t, -daysAgo), created_at: now,
  });
  const grades = [
    g(0, 'Examen tema 1', 7.5, 2, 40), g(0, 'Examen tema 2', 6, 2, 20), g(0, 'Ejercicios', 9, 1, 5),
    g(1, 'Práctica 1', 8, 1, 30), g(1, 'Examen parcial', 5.5, 3, 15),
    g(2, 'Speaking', 8.5, 1, 25), g(2, 'Writing', 7, 1, 12),
    g(3, 'Trabajo Romanos', 9, 1, 18), g(3, 'Examen tema 3', 4.5, 2, 8),
  ];

  const minutesPlan = [[50, 0], [25, 1], [75, 0], [0, 0], [25, 2], [100, 3], [50, 1], [25, 0], [50, 2]];
  const study_sessions = minutesPlan.flatMap(([m, si], i) =>
    (m ? [{ id: id(), subject_id: S(si), minutes: m, day: addDays(t, -i), created_at: now }] : []));

  const notes = [
    { id: id(), subject_id: S(0), title: 'Fórmulas de derivadas', body: "(xⁿ)' = n·xⁿ⁻¹\n(sen x)' = cos x\n(cos x)' = −sen x\n(eˣ)' = eˣ\n(ln x)' = 1/x\nRegla de la cadena: (f∘g)' = f'(g)·g'", pinned: true, updated_at: now, created_at: now },
    { id: id(), subject_id: S(3), title: 'Ideas para el trabajo', body: 'Comparar la vida en un castillo y en una aldea. Buscar fotos en la biblioteca.', pinned: false, updated_at: now, created_at: now },
    { id: id(), subject_id: null, title: 'Contraseña del wifi de la biblioteca', body: 'Preguntar en recepción 😅', pinned: false, updated_at: now, created_at: now },
  ];

  const moods = [4, 3, 5, 4, 2, 4, 3, 4, 5];
  const sleeps = [7.5, 6, 8, 7, 5.5, 7, 6.5, 8, 7.5];
  const journal = moods.map((mood, i) => ({
    id: id(), day: addDays(t, -i - 1), mood, sleep: sleeps[i], water: 4 + (i % 5),
    text: i === 0 ? 'Buen día, el examen de inglés salió bien.' : null, created_at: now,
  }));

  const exp = (amount, concept, category, daysAgo, is_income = false) => ({
    id: id(), amount, concept, category, is_income, day: addDays(t, -daysAgo), created_at: now,
  });
  const expenses = [
    exp(30, 'Paga', 'otros', 6, true), exp(3.5, 'Bocadillo', 'comida', 0), exp(20, 'Bono transporte', 'transporte', 3),
    exp(18.9, 'Libro de lectura', 'material', 5), exp(8, 'Cine', 'ocio', 2), exp(2.2, 'Café', 'comida', 1),
  ];

  const l1 = id();
  const l2 = id();
  const lists = [
    { id: l1, name: 'Compra', emoji: '🛒', created_at: now },
    { id: l2, name: 'Películas por ver', emoji: '🎬', created_at: now },
  ];
  const li = (list_id, text, done = false) => ({ id: id(), list_id, text, done, created_at: now });
  const list_items = [li(l1, 'Leche'), li(l1, 'Pan'), li(l1, 'Fruta', true), li(l2, 'Interstellar'), li(l2, 'El viaje de Chihiro')];

  let xmas = `${y}-12-22`;
  if (xmas < t) xmas = `${y + 1}-12-22`;
  let summer = `${y}-06-20`;
  if (summer < t) summer = `${y + 1}-06-20`;
  const countdowns = [
    { id: id(), title: 'Vacaciones de Navidad', date: xmas, emoji: '🎄', created_at: now },
    { id: id(), title: 'Fin de curso', date: summer, emoji: '☀️', created_at: now },
  ];

  const profile = [{ id: id(), name: 'Álvaro', city: 'Madrid', lat: 40.4168, lon: -3.7038, budget: 100, created_at: now }];

  return {
    subjects, class_sessions, tasks, routines, routine_logs, events, grades, study_sessions,
    notes, journal, expenses, lists, list_items, countdowns, profile,
  };
}
