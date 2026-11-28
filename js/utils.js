// Utilidades sin estado: fechas, formato, constantes.

export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];
export const esc = (v) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const pad = (n) => String(n).padStart(2, '0');
export const dateStr = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const todayStr = () => dateStr(new Date());
export const parseDate = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (s, n) => { const d = parseDate(s); d.setDate(d.getDate() + n); return dateStr(d); };
export const diffDays = (from, to) => Math.round((parseDate(to) - parseDate(from)) / 86400000);
export const weekdayOf = (d) => ((d.getDay() + 6) % 7) + 1; // 1 = lunes … 7 = domingo
export const mondayOf = (s) => addDays(s, -(weekdayOf(parseDate(s)) - 1));
export const hm = (t) => (t || '').slice(0, 5);
export const toMin = (t) => { const [h, m] = hm(t).split(':').map(Number); return h * 60 + m; };
export const nowHM = () => { const d = new Date(); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
export const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
export const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
export const uid = () => (crypto.randomUUID ? crypto.randomUUID() : `id-${Date.now()}-${Math.random().toString(36).slice(2)}`);
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const sum = (arr, f = (x) => x) => arr.reduce((a, x) => a + Number(f(x) || 0), 0);

export const DAYS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
export const DAYS_SHORT = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
// Paleta de "tintas": cálida y con carácter, legible con texto blanco encima.
export const COLORS = ['#e0532f', '#2b59c3', '#2f7d5b', '#c98a12', '#8e4585', '#d0687f', '#2f8c99', '#6b5ca5', '#b0632a', '#5f6b73'];
export const KINDS = { tarea: 'Tarea', examen: 'Examen', entrega: 'Entrega', otro: 'Otro' };
export const PRIORITIES = ['Normal', 'Importante', 'Urgente'];
export const EMOJIS = ['✅', '💪', '📚', '🏃', '💧', '🧘', '😴', '🍎', '🎸', '🧹', '💊', '✍️'];
export const MOODS = ['😫', '😕', '😐', '🙂', '😄'];
export const MOOD_NAMES = ['Fatal', 'Regular', 'Normal', 'Bien', 'Genial'];
export const safeColor = (c) => (/^#[0-9a-f]{6}$/i.test(c || '') ? c : COLORS[0]);

export const fmtLong = (s) => parseDate(s).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
export const fmtShort = (s) => parseDate(s).toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' });
export const fmtDay = (s) => parseDate(s).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
export const fmtMonth = (s) => cap(parseDate(s.slice(0, 7) + '-01').toLocaleDateString('es-ES', { month: 'long', year: 'numeric' }));
export const fmtMoney = (n) => Number(n || 0).toLocaleString('es-ES', { style: 'currency', currency: 'EUR' });
export const fmtNum = (n, d = 2) => Number(n || 0).toLocaleString('es-ES', { maximumFractionDigits: d });
export const minutesText = (m) => {
  m = Math.round(m);
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`;
};
export const parseNumber = (v) => {
  const n = Number(String(v ?? '').replace(/\s/g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : NaN;
};
export function relDay(day) {
  const d = diffDays(todayStr(), day);
  if (d === 0) return 'Hoy';
  if (d === 1) return 'Mañana';
  if (d === -1) return 'Ayer';
  return d > 0 ? `En ${d} días` : `Hace ${-d} días`;
}
