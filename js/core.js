// Чиста логіка без DOM: дати, години, гроші, перевірка даних.

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const pad = n => String(n).padStart(2, '0');

/* ---------- дати ---------- */
export const toISO = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
// Полудень, щоб перехід на літній час ніколи не зсунув день.
export const fromISO = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); };
export const addDays = (s, n) => { const d = fromISO(s); d.setDate(d.getDate() + n); return toISO(d); };
export const weekday = s => (fromISO(s).getDay() + 6) % 7; // 0 = понеділок
export const monthEnd = (y, m) => toISO(new Date(y, m + 1, 0, 12));
const dayNo = s => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d) / 864e5; };

/* ---------- час ---------- */
export const mins = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
// Кінець не пізніший за початок означає наступний день; 08:00–08:00 — це доба.
export const span = (start, end) => { const d = mins(end) - mins(start); return d > 0 ? d : d + 1440; };
export const overnight = s => mins(s.end) <= mins(s.start);
export const workedMins = s => span(s.start, s.end);
export const endsAt = s => { const d = fromISO(s.date); d.setHours(0, mins(s.start) + span(s.start, s.end), 0, 0); return d; };
export const startsAt = s => { const d = fromISO(s.date); d.setHours(0, mins(s.start), 0, 0); return d; };

/* ---------- гроші ---------- */
const cents = n => Math.round((n + Number.EPSILON) * 100) / 100;
export const hasTips = s => s.tipsCash != null || s.tipsCard != null;
export const isDone = (s, now) => endsAt(s) <= now || hasTips(s);
// Ставка залежить від кількості кальянів: діє найвищий досягнутий поріг.
export const stepFor = s => (s.hookahs == null ? null : (s.steps || []).reduce((best, x) => (s.hookahs >= x.from && (!best || x.from > best.from) ? x : best), null));
export const rateOf = s => stepFor(s)?.rate ?? s.rate;
export function money(s) {
  const hours = workedMins(s) / 60;
  const wage = cents(s.pay === 'shift' ? rateOf(s) : rateOf(s) * hours);
  const tips = cents((s.tipsCash || 0) + (s.tipsCard || 0));
  return { hours, wage, tips, total: cents(wage + tips) };
}

export function summary(shifts, now) {
  const done = { n: 0, hours: 0, wage: 0, tips: 0, total: 0, tipN: 0, hookahs: 0 };
  const plan = { n: 0, hours: 0, wage: 0 };
  for (const s of shifts) {
    const m = money(s);
    if (isDone(s, now)) {
      done.n++; done.hours += m.hours; done.wage += m.wage; done.tips += m.tips; done.total += m.total;
      done.hookahs += s.hookahs || 0;
      if (hasTips(s)) done.tipN++;
    } else { plan.n++; plan.hours += m.hours; plan.wage += m.wage; }
  }
  for (const k of ['wage', 'tips', 'total']) done[k] = cents(done[k]);
  plan.wage = cents(plan.wage);
  return { done, plan };
}

export function tipsByWeekday(shifts) {
  const days = Array.from({ length: 7 }, () => ({ n: 0, sum: 0, avg: 0 }));
  for (const s of shifts) if (hasTips(s)) { const d = days[weekday(s.date)]; d.n++; d.sum += money(s).tips; }
  for (const d of days) d.avg = d.n ? d.sum / d.n : 0;
  return days;
}

export function overlapping(a, shifts) {
  const at = s => { const b = dayNo(s.date) * 1440 + mins(s.start); return [b, b + span(s.start, s.end)]; };
  const [a0, a1] = at(a);
  return shifts.filter(s => { if (s.id === a.id) return false; const [b0, b1] = at(s); return a0 < b1 && b0 < a1; });
}

/* ---------- витрати ---------- */
export const CATS = [
  { id: 'food', name: 'Продукти', color: 1 }, { id: 'cafe', name: 'Ресторани', color: 2 }, { id: 'move', name: 'Транспорт', color: 3 }, { id: 'gift', name: 'Подарунки', color: 4 },
  { id: 'shop', name: 'Покупки', color: 5 }, { id: 'health', name: 'Здоровʼя', color: 6 }, { id: 'fun', name: 'Розваги', color: 7 }, { id: 'other', name: 'Інше', color: 0 },
];
export const spent = list => cents(list.reduce((a, x) => a + x.sum, 0));
// Лише категорії, на які щось витрачено, від найбільшої.
export const spentByCat = list => CATS.map(c => ({ ...c, sum: spent(list.filter(x => x.cat === c.id)) })).filter(c => c.sum > 0).sort((a, b) => b.sum - a.sum);

/* ---------- формат ---------- */
export const parseNum = v => {
  const t = String(v ?? '').replace(/[\s\u00a0\u202f]/g, '').replace(',', '.');
  if (t === '') return null;
  const n = Number(t);
  return Number.isFinite(n) && n >= 0 ? n : null;
};
export const plural = (n, one, few, many) => {
  const a = Math.abs(n) % 100, b = a % 10;
  if (!Number.isInteger(n)) return few;
  if (a > 10 && a < 20) return many;
  return b === 1 ? one : b > 1 && b < 5 ? few : many;
};
export const hoursText = h => {
  const m = Math.round(h * 60), hh = Math.floor(m / 60), mm = m % 60;
  return mm ? (hh ? `${hh} год ${mm} хв` : `${mm} хв`) : `${hh} год`;
};

/* ---------- перевірка даних (завантаження й відновлення з копії) ---------- */
const isDate = v => typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v) && toISO(fromISO(v)) === v;
const isTime = v => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
const num = (v, def = 0) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : def);
const str = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');
const id = v => (typeof v === 'string' && /^[\w-]{1,64}$/.test(v) ? v : uid());
const arr = v => (Array.isArray(v) ? v : []);

const steps = v => arr(v).filter(x => x && num(x.from) >= 1).map(x => ({ from: Math.round(x.from), rate: num(x.rate) })).sort((a, b) => a.from - b.from).slice(0, 6);

// Приймає і старі копії (v1): перерви, нотатки, відсоток і типові зміни просто відкидаються.
export function normalize(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const st = r.settings && typeof r.settings === 'object' ? r.settings : {};
  const places = arr(r.places).filter(p => p && typeof p === 'object').map(p => ({
    id: id(p.id), name: str(p.name, 40).trim() || 'Без назви',
    color: Number.isInteger(p.color) && p.color >= 1 && p.color <= 8 ? p.color : 1,
    pay: p.pay === 'hour' ? 'hour' : 'shift', rate: num(p.rate), steps: steps(p.steps), archived: p.archived === true,
  }));
  const known = new Set(places.map(p => p.id));
  const shifts = arr(r.shifts)
    .filter(s => s && known.has(s.placeId) && isDate(s.date) && isTime(s.start) && isTime(s.end))
    .map(s => ({
      id: id(s.id), placeId: s.placeId, date: s.date, start: s.start, end: s.end,
      pay: s.pay === 'hour' ? 'hour' : 'shift', rate: num(s.rate), steps: steps(s.steps),
      hookahs: num(s.hookahs, null), tipsCash: num(s.tipsCash, null), tipsCard: num(s.tipsCard, null), paid: s.paid === true,
    }));
  const spends = arr(r.spends).filter(x => x && isDate(x.date) && num(x.sum) > 0)
    .map(x => ({ id: id(x.id), date: x.date, cat: CATS.some(c => c.id === x.cat) ? x.cat : 'other', sum: cents(x.sum),
      // Категорії «Дім» більше немає: такі витрати стають «Інше» з цією назвою в нотатці.
      note: str(x.note, 80).trim() || (x.cat === 'home' ? 'Дім' : '') }));
  return {
    v: 2, places, shifts, spends,
    settings: {
      theme: ['light', 'dark'].includes(st.theme) ? st.theme : 'system', cells: st.cells === 'money' ? 'money' : 'shifts',
      lastBackup: isDate(st.lastBackup) ? st.lastBackup : null, installSeen: st.installSeen === true,
    },
  };
}

export function toCSV(state, now) {
  const name = new Map(state.places.map(p => [p.id, p.name]));
  // Апостроф не дає таблиці сприйняти текст як формулу.
  const text = v => `"${(/^[=+\-@\t]/.test(v) ? "'" + v : v).replace(/"/g, '""')}"`;
  const n = v => (v == null ? '' : String(cents(v)).replace('.', ','));
  const head = ['Дата', 'Заклад', 'Початок', 'Кінець', 'Години', 'Кальяни', 'Ставка', 'Тип ставки', 'За ставкою', 'Чайові готівка', 'Чайові картка', 'Разом', 'Статус', 'Виплачено'];
  const rows = [...state.shifts].sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start)).map(s => {
    const m = money(s);
    return [s.date, text(name.get(s.placeId) || ''), s.start, s.end, n(m.hours), n(s.hookahs), n(rateOf(s)), s.pay === 'shift' ? 'за зміну' : 'за годину',
      n(m.wage), n(s.tipsCash), n(s.tipsCard), n(m.total), isDone(s, now) ? 'відпрацьовано' : 'заплановано', s.paid ? 'так' : 'ні'].join(';');
  });
  return '\ufeff' + [head.join(';'), ...rows].join('\r\n');
}
