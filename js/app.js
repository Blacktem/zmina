import * as C from './core.js';
import { state, save, replace, snapshot, onExternalChange } from './store.js';
import { I, esc, sheet, ask, toast, hideToast, sheetsOpen } from './ui.js';

const VERSION = '1.3.0';
const MONTHS = ['Січень', 'Лютий', 'Березень', 'Квітень', 'Травень', 'Червень', 'Липень', 'Серпень', 'Вересень', 'Жовтень', 'Листопад', 'Грудень'];
const MONTHS_G = ['січня', 'лютого', 'березня', 'квітня', 'травня', 'червня', 'липня', 'серпня', 'вересня', 'жовтня', 'листопада', 'грудня'];
const MONTHS_S = ['Січ', 'Лют', 'Бер', 'Кві', 'Тра', 'Чер', 'Лип', 'Сер', 'Вер', 'Жов', 'Лис', 'Гру'];
const WD = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Нд'];
const COLORS = ['синій', 'помаранчевий', 'бірюзовий', 'жовтий', 'рожевий', 'зелений', 'фіолетовий', 'червоний'];
const $app = document.getElementById('app');

/* ---------- дрібниці ---------- */
const today = () => C.toISO(new Date());
const nf0 = new Intl.NumberFormat('uk-UA', { maximumFractionDigits: 0 });
const nf2 = new Intl.NumberFormat('uk-UA', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const n0 = n => nf0.format(Math.round(n));
const amt = n => `${n0(n)}\u00a0₴`;
const exact = n => `${(Number.isInteger(n) ? nf0 : nf2).format(n)}\u00a0₴`;
const val = n => (n == null ? '' : String(n).replace('.', ','));
const shiftsN = n => `${n} ${C.plural(n, 'зміна', 'зміни', 'змін')}`;
const hookN = n => `${n} ${C.plural(n, 'кальян', 'кальяни', 'кальянів')}`;
const hrs = h => { const r = Math.round(h * 10) / 10; return `${String(r).replace('.', ',')} год`; };
const dateText = s => { const d = C.fromISO(s); return `${WD[C.weekday(s)]}, ${d.getDate()} ${MONTHS_G[d.getMonth()]}`; };
const range = s => `${s.start}–${s.end}`;
const placeOf = id => state.places.find(p => p.id === id);
const active = () => state.places.filter(p => !p.archived);
const byTime = (a, b) => (a.date + a.start).localeCompare(b.date + b.start);
const col = p => `style="--c:var(--c${p?.color || 1})"`;
const spendsN = n => `${n} ${C.plural(n, 'витрата', 'витрати', 'витрат')}`;
const catOf = id => C.CATS.find(c => c.id === id);
const dye = c => `style="--c:var(--${c.color ? `c${c.color}` : 'mid'})"`;
const rateText = s => `${exact(s.rate)} ${s.pay === 'shift' ? 'за зміну' : 'за годину'}`;

const ui = { tab: 'calendar', y: 0, m: 0, day: today(), filter: null, cat: null, put: null, anim: '' };
const goto = iso => { const d = C.fromISO(iso); ui.y = d.getFullYear(); ui.m = d.getMonth(); };
goto(ui.day);

function commit(msg, before) {
  hideToast();
  if (!save()) toast('Не вдалося зберегти: сховище недоступне або заповнене', null, null, 8000);
  else if (msg) toast(msg, before && 'Повернути', () => { replace(JSON.parse(before)); render(); });
  navigator.storage?.persist?.().catch(() => {});
  render();
}

/* ---------- тема ---------- */
const media = matchMedia('(prefers-color-scheme: dark)');
const theme = () => (state.settings.theme === 'system' ? (media.matches ? 'dark' : 'light') : state.settings.theme);
function applyTheme() {
  document.documentElement.dataset.theme = theme();
  document.querySelector('meta[name=theme-color]').content = theme() === 'dark' ? '#09090b' : '#ffffff';
}
media.addEventListener('change', () => { applyTheme(); render(); });

/* ---------- календар ---------- */
const inMonth = (y, m, from = state.shifts) => { const k = `${y}-${String(m + 1).padStart(2, '0')}`; return from.filter(s => s.date.startsWith(k)); };
const monthHTML = sub => `<div class="month"><button data-act="prev" aria-label="Попередній місяць">${I.left}</button>
    <div><h1>${MONTHS[ui.m]}</h1><p class="num">${ui.y}${sub}</p></div>
    <button data-act="next" aria-label="Наступний місяць">${I.right}</button></div>`;

const onDay = iso => state.shifts.filter(s => s.date === iso).sort(byTime);

function cellHTML(iso, list, now) {
  const done = list.length && list.every(s => C.isDone(s, now));
  const cls = ['cell', list.length ? (done ? 'done' : 'plan') : 'off', iso === ui.day && 'today', list.length > 1 && 'two'].filter(Boolean).join(' ');
  let evs = '';
  if (list.length && state.settings.cells === 'money') {
    evs = `<span class="ev m">${n0(list.reduce((a, s) => a + C.money(s).total, 0))}</span><span class="bars">${list.map(s => `<i ${col(placeOf(s.placeId))}></i>`).join('')}</span>`;
  } else {
    evs = list.slice(0, 2).map(s => `<span class="ev" ${col(placeOf(s.placeId))}><i></i>${esc(placeOf(s.placeId).name)}</span><span class="ev t">${s.start}</span>`).join('');
    if (list.length === 1) evs += `<span class="ev e">–${list[0].end}</span>`;
  }
  const miss = list.some(s => C.isDone(s, now) && !C.hasTips(s)) ? '<span class="miss"></span>' : '';
  const label = `${dateText(iso)}, ${list.length ? list.map(s => `${esc(placeOf(s.placeId).name)} ${range(s)}`).join(', ') : 'вихідний'}${miss ? ', чайові не внесено' : ''}`;
  return `<button class="${cls}" data-act="day" data-day="${iso}" aria-label="${label}"><b>${+iso.slice(8)}</b>${miss}${evs ? `<span class="evs">${evs}</span>` : ''}</button>`;
}

// Години для нової зміни: як востаннє в цьому закладі.
function lastTimes(placeId) {
  const s = state.shifts.findLast(x => x.placeId === placeId) || state.shifts.at(-1);
  return { start: s?.start || '12:00', end: s?.end || '23:00' };
}
const draft = (p, date, t) => ({ id: C.uid(), placeId: p.id, date, start: t.start, end: t.end, pay: p.pay, rate: p.rate, steps: structuredClone(p.steps), hookahs: null, tipsCash: null, tipsCard: null, paid: false });

function putPanel() {
  return `<section class="put"><p>Торкнись дня, щоб поставити зміну або прибрати</p>
    <div class="chips">${active().map(p => `<button class="chip ${ui.put.placeId === p.id ? 'on' : ''}" data-act="put-place" data-id="${p.id}" aria-pressed="${ui.put.placeId === p.id}" ${col(p)}><i class="dot"></i>${esc(p.name)}</button>`).join('')}</div>
    <div class="line"><input type="time" data-k="start" value="${ui.put.start}" aria-label="Початок"><u>–</u><input type="time" data-k="end" value="${ui.put.end}" aria-label="Кінець"><button class="cta" data-act="put-off">Готово</button></div></section>`;
}

const tabs = () => `<div class="tabs" role="tablist">${[['calendar', I.cal, 'Календар'], ['spend', I.wallet, 'Витрати']].map(([id, icon, name]) =>
  `<button role="tab" class="${ui.tab === id ? 'on' : ''}" data-act="tab" data-id="${id}" aria-selected="${ui.tab === id}" aria-label="${name}">${icon}</button>`).join('')}</div>`;
const themeBtn = () => `<button class="round" data-act="theme" aria-label="${theme() === 'dark' ? 'Світла тема' : 'Темна тема'}">${theme() === 'dark' ? I.sun : I.moon}</button>`;
const gearBtn = () => `<button class="round" data-act="settings" aria-label="Налаштування">${I.gear}</button>`;

function calendarHTML(now) {
  const all = inMonth(ui.y, ui.m), list = ui.filter ? all.filter(s => s.placeId === ui.filter) : all;
  const { done, plan } = C.summary(list, now);
  const map = new Map();
  for (const s of [...list].sort(byTime)) map.set(s.date, [...(map.get(s.date) || []), s]);
  const first = `${ui.y}-${String(ui.m + 1).padStart(2, '0')}-01`, days = +C.monthEnd(ui.y, ui.m).slice(8);
  const cells = Array.from({ length: days }, (_, i) => { const iso = first.slice(0, 8) + String(i + 1).padStart(2, '0'); return cellHTML(iso, map.get(iso) || [], now); }).join('');
  const usedIds = new Set(all.map(s => s.placeId));
  const chips = state.places.filter(p => !p.archived || usedIds.has(p.id));
  const isNow = ui.day.startsWith(first.slice(0, 7)), money = state.settings.cells === 'money', f = ui.filter && placeOf(ui.filter);
  const cellsBtn = `data-act="cells" aria-label="У клітинках: ${money ? 'дохід' : 'зміни'}. Перемкнути">${money ? I.coin : I.grid}`;
  return `<header class="top"><div class="logo">зміна.</div>
    ${isNow ? `<button class="pill" ${cellsBtn}<span>${money ? 'Дохід' : 'Зміни'}</span></button>` : `<button class="pill" data-act="today">Сьогодні</button><button class="round" ${cellsBtn}</button>`}
    ${themeBtn()}${gearBtn()}</header>
  ${monthHTML(list.length ? ` · ${shiftsN(list.length)} · ${hrs(done.hours + plan.hours)}` : '')}
  <div class="wd" aria-hidden="true">${WD.map(d => `<span>${d}</span>`).join('')}</div>
  <div class="grid ${C.weekday(first) + days > 35 ? 'w6' : ''} ${ui.anim}" style="--first:${C.weekday(first) + 1}">${cells}</div>
  ${ui.put ? putPanel() : `${chips.length > 1 ? `<div class="chips"><button class="chip ${f ? '' : 'on'}" data-act="filter" data-id="">Усі <span class="num">${all.length}</span></button>${chips.map(p =>
    `<button class="chip ${ui.filter === p.id ? 'on' : ''}" data-act="filter" data-id="${p.id}" ${col(p)}><i class="dot"></i>${esc(p.name)} <span class="num">${all.filter(s => s.placeId === p.id).length}</span></button>`).join('')}</div>` : '<div class="gap"></div>'}
  <nav class="bar">${tabs()}${state.places.length ? `<button class="income" data-act="stats"><div><small>${f ? esc(f.name) : 'Зароблено'}</small>${amt(done.total)}</div>${I.go}</button>
    <button class="round solid" data-act="put-on" aria-label="Розставити зміни">${I.plus}</button>` : '<button class="cta first" data-act="put-on">Додати заклад</button>'}</nav>`}`;
}

function spendHTML() {
  const all = inMonth(ui.y, ui.m, state.spends), cats = C.spentByCat(all);
  if (!cats.some(c => c.id === ui.cat)) ui.cat = null;
  const list = (ui.cat ? all.filter(x => x.cat === ui.cat) : all).map((x, i) => ({ x, i })).sort((a, b) => b.x.date.localeCompare(a.x.date) || b.i - a.i).map(o => o.x);
  const isNow = ui.day.startsWith(`${ui.y}-${String(ui.m + 1).padStart(2, '0')}`);
  const days = [...new Set(list.map(x => x.date))].map(date => {
    const its = list.filter(x => x.date === date);
    return `<section class="sec"><h3>${dateText(date)}${its.length > 1 ? `<span class="num">${exact(C.spent(its))}</span>` : ''}</h3><div class="group">${its.map(x =>
      `<button class="f" data-act="spend" data-id="${x.id}" ${dye(catOf(x.cat))}><i class="dot"></i><span class="lab">${catOf(x.cat).name}${x.note ? `<small>${esc(x.note)}</small>` : ''}</span><b class="num">${exact(x.sum)}</b></button>`).join('')}</div></section>`;
  }).join('');
  return `<header class="top"><div class="logo">витрати.</div>${isNow ? '' : '<button class="pill" data-act="today">Сьогодні</button>'}${themeBtn()}${gearBtn()}</header>
  ${monthHTML(all.length ? ` · ${spendsN(all.length)}` : '')}
  ${all.length ? `<div class="hero"><strong>${exact(C.spent(list))}</strong></div>
  ${cats.length > 1 ? `<div class="chips"><button class="chip ${ui.cat ? '' : 'on'}" data-act="cat" data-id="">Усі</button>${cats.map(c =>
    `<button class="chip ${ui.cat === c.id ? 'on' : ''}" data-act="cat" data-id="${c.id}" ${dye(c)}><i class="dot"></i>${c.name} <span class="num">${n0(c.sum)}</span></button>`).join('')}</div>` : '<div class="gap"></div>'}
  <div class="spends ${ui.anim}">${days}</div>` : `<div class="blank">${I.wallet}<p>Витрат за цей місяць немає</p></div>`}
  <nav class="bar">${tabs()}<button class="round solid end" data-act="spend-add" aria-label="Додати витрату">${I.plus}</button></nav>`;
}

function render() {
  if (ui.filter && !placeOf(ui.filter)) ui.filter = null;
  const keep = document.activeElement?.dataset?.act ? { ...document.activeElement.dataset } : null;
  const scroll = $app.querySelector('.chips')?.scrollLeft || 0, top = ui.anim ? 0 : $app.querySelector('.spends')?.scrollTop || 0;
  $app.innerHTML = ui.tab === 'spend' ? spendHTML() : calendarHTML(new Date());
  const $list = $app.querySelector('.spends'); if ($list) $list.scrollTop = top;
  const $chips = $app.querySelector('.chips'); if ($chips) $chips.scrollLeft = scroll;
  if (keep && !sheetsOpen()) [...$app.querySelectorAll(`[data-act="${keep.act}"]`)].find(b => ['day', 'id'].every(k => b.dataset[k] === keep[k]))?.focus({ preventScroll: true });
  ui.anim = '';
}

function shiftMonth(n) {
  const d = new Date(ui.y, ui.m + n, 1, 12);
  ui.y = d.getFullYear(); ui.m = d.getMonth();
  ui.anim = n > 0 ? 'next' : 'prev';
  render();
}

function putDay(date) {
  const p = placeOf(ui.put.placeId), hit = state.shifts.find(s => s.date === date && s.placeId === p.id);
  if (hit && (C.hasTips(hit) || hit.hookahs != null || hit.paid)) return toast('У цій зміні вже є записи. Затисни день, щоб її видалити.');
  if (hit) state.shifts.splice(state.shifts.indexOf(hit), 1); else state.shifts.push(draft(p, date, ui.put));
  commit();
}

// Якщо в день кілька змін, спершу питаємо, яка саме.
function choose(list, fn) {
  if (list.length === 1) return fn(list[0]);
  const s = sheet({
    title: dateText(list[0].date),
    body: () => `<div class="group">${list.map(x => `<button class="f" data-act="pick" data-id="${x.id}" ${col(placeOf(x.placeId))}><i class="dot"></i><span class="lab">${esc(placeOf(x.placeId).name)}<small>${range(x)}</small></span>${I.go}</button>`).join('')}</div>`,
    act: { pick({ id }) { s.close(); fn(list.find(x => x.id === id)); } },
  });
}

function holdDay(day) {
  const list = onDay(day);
  if (list.length) choose(list, shiftSheet);
  else if (active().length) shiftSheet(null, day);
  else placeSheet(null, () => shiftSheet(null, day));
}

const acts = {
  tab({ id }) { if (ui.tab !== id) { ui.tab = id; ui.put = null; render(); } },
  prev: () => shiftMonth(-1), next: () => shiftMonth(1),
  today() { const back = `${ui.y}-${String(ui.m + 1).padStart(2, '0')}` > ui.day.slice(0, 7); goto(ui.day); ui.anim = back ? 'prev' : 'next'; render(); },
  day({ day }) {
    if (ui.put) return putDay(day);
    const now = new Date(), list = onDay(day), begun = list.filter(s => C.startsAt(s) <= now);
    if (begun.length) return choose(begun, tipsSheet);
    toast(list.length ? 'Затисни день, щоб змінити зміну' : 'Затисни день, щоб додати зміну', null, null, 2500);
  },
  cells() { state.settings.cells = state.settings.cells === 'money' ? 'shifts' : 'money'; commit(); },
  theme() { state.settings.theme = theme() === 'dark' ? 'light' : 'dark'; applyTheme(); commit(); },
  filter({ id }) { ui.filter = id && id !== ui.filter ? id : null; render(); },
  cat({ id }) { ui.cat = id && id !== ui.cat ? id : null; render(); },
  spend: ({ id }) => spendSheet(state.spends.find(x => x.id === id)), 'spend-add': () => spendSheet(),
  stats: () => statsSheet(), settings: () => settingsSheet(),
  'put-on'() {
    const last = state.shifts.at(-1), p = active().find(x => x.id === (ui.filter || last?.placeId)) || active()[0];
    if (!p) return placeSheet(null, () => acts['put-on']());
    ui.filter = null; ui.put = { placeId: p.id, ...lastTimes(p.id) }; render();
  },
  'put-off'() { ui.put = null; hideToast(); render(); },
  'put-place'({ id }) { ui.put = { placeId: id, ...lastTimes(id) }; render(); },
};
$app.addEventListener('input', e => { if (ui.put && e.target.value) ui.put[e.target.dataset.k] = e.target.value.slice(0, 5); });

/* ---------- дотики: звичайний, затискання, свайп ---------- */
let press = null, held = false, swiped = false, touch = null;
const release = () => { if (press) { clearTimeout(press.t); press.c.classList.remove('press'); press = null; } };
$app.addEventListener('pointerdown', e => {
  release(); held = false;
  const c = e.target.closest('.cell');
  if (!c || e.button) return;
  c.classList.add('press');
  press = { c, x: e.clientX, y: e.clientY, t: setTimeout(() => { release(); held = true; holdDay(c.dataset.day); }, 420) };
});
$app.addEventListener('pointermove', e => { if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 10) release(); });
for (const t of ['pointerup', 'pointercancel']) addEventListener(t, release);
$app.addEventListener('contextmenu', e => { if (e.target.closest('.cell')) e.preventDefault(); });
$app.addEventListener('click', e => {
  if (swiped || held) { swiped = held = false; return; }
  const b = e.target.closest('[data-act]');
  if (b) acts[b.dataset.act]?.(b.dataset);
});
$app.addEventListener('touchstart', e => { swiped = false; touch = e.touches.length === 1 && e.target.closest('.grid, .month, .spends, .blank') ? [e.touches[0].clientX, e.touches[0].clientY] : null; }, { passive: true });
$app.addEventListener('touchend', e => {
  // Після затискання палець ще на екрані: не даємо відпусканню натиснути щось у відкритому аркуші.
  if (held) { if (e.cancelable) e.preventDefault(); touch = null; return; }
  if (!touch) return;
  const dx = e.changedTouches[0].clientX - touch[0], dy = e.changedTouches[0].clientY - touch[1];
  touch = null;
  if (Math.abs(dx) > 48 && Math.abs(dx) > 1.5 * Math.abs(dy)) { swiped = true; setTimeout(() => { swiped = false; }, 60); shiftMonth(dx < 0 ? 1 : -1); }
}, { passive: false });

/* ---------- поля ---------- */
const numField = (label, key, value, unit, sub = '') => `<label class="f"><span class="lab">${label}${sub ? `<small>${sub}</small>` : ''}</span>
  <input class="n" inputmode="decimal" autocomplete="off" data-k="${key}" value="${val(value)}" placeholder="0"><u>${unit}</u></label>`;
const chipRow = (items, on, act) => `<div class="wrap">${items.map(x => `<button class="chip ${on(x) ? 'on' : ''}" data-act="${act}" data-id="${x.id}" aria-pressed="${on(x)}" ${x.color ? col(x) : ''}>${x.color ? '<i class="dot"></i>' : ''}${esc(x.label || x.name)}</button>`).join('')}</div>`;
const seg = (items, on, act) => `<div class="seg">${items.map(([id, t]) => `<button class="${id === on ? 'on' : ''}" data-act="${act}" data-id="${id}" aria-pressed="${id === on}">${t}</button>`).join('')}</div>`;
const hookSub = steps => steps.map(x => `від\u00a0${x.from}:\u00a0${amt(x.rate)}`).join(', ');
const afterFields = d => `<div class="group">${numField('Чайові готівкою', 'tipsCash', d.tipsCash, '₴')}${numField('Чайові на картку', 'tipsCard', d.tipsCard, '₴')}
  ${d.steps.length ? numField('Кальяни', 'hookahs', d.hookahs, 'шт', hookSub(d.steps)) : ''}</div>`;
function sumFoot(d, label) {
  const m = C.money(d), step = C.stepFor(d);
  const wage = `${step ? `від ${step.from} шт: ` : ''}${d.pay === 'shift' ? `ставка ${amt(m.wage)}` : `${C.hoursText(m.hours)} × ${exact(C.rateOf(d))}`}`;
  return `<div class="sum">${exact(m.total)}<small>${wage}${m.tips ? ` + ${amt(m.tips)} чай` : ''}</small></div><button class="cta" data-act="save">${label}</button>`;
}

/* ---------- зміна ---------- */
function shiftSheet(existing, date) {
  const isNew = !existing;
  const first = active().find(x => x.id === (ui.filter || state.shifts.at(-1)?.placeId)) || active()[0];
  const d = existing ? structuredClone(existing) : draft(first, date, lastTimes(first.id));
  // Поріг за кальянами могли додати до закладу вже після цієї зміни.
  const p0 = placeOf(d.placeId);
  if (!d.steps.length && d.hookahs == null) d.steps = structuredClone(p0.steps);
  const start = JSON.stringify(d), begun = () => C.startsAt(d) <= new Date();
  const clash = () => { const c = C.overlapping(d, state.shifts)[0]; return c ? `Перетинається зі зміною: ${esc(placeOf(c.placeId).name)}, ${dateText(c.date)}, ${range(c)}` : ''; };
  let shown = begun();

  const s = sheet({
    title: dateText(d.date),
    guard: () => JSON.stringify(d) !== start,
    body() {
      const places = state.places.filter(x => !x.archived || x.id === d.placeId);
      return `${places.length > 1 || !isNew ? chipRow(places, x => x.id === d.placeId, 'place') : ''}
      <div class="stack"><div class="times"><label><small>Початок</small><input type="time" data-k="start" value="${d.start}"></label>${I.arrow}
          <label><small data-hint="end">${C.overnight(d) ? 'Кінець, наступний день' : 'Кінець'}</small><input type="time" data-k="end" value="${d.end}"></label></div>
        <div class="warn" data-hint="clash" ${clash() ? '' : 'hidden'}>${clash()}</div></div>
      ${begun() ? afterFields(d) : ''}
      <div class="group">${numField('Ставка', 'rate', d.rate, '₴', d.pay === 'shift' ? 'за зміну' : 'за годину')}</div>
      ${isNew ? '' : '<button class="cta wide danger" data-act="del">Видалити зміну</button>'}`;
    },
    foot: () => sumFoot(d, isNew ? 'Додати' : 'Зберегти'),
    act: {
      place({ id }) {
        const p = placeOf(id);
        Object.assign(d, { placeId: id, pay: p.pay, rate: p.rate, steps: structuredClone(p.steps) }, isNew ? lastTimes(id) : {});
        if (!p.steps.length) d.hookahs = null;
        s.paint();
      },
      del() {
        const before = snapshot();
        state.shifts.splice(state.shifts.indexOf(existing), 1);
        s.close(); commit('Зміну видалено', before);
      },
      save() {
        if (isNew) state.shifts.push(d); else Object.assign(existing, d);
        s.close(); commit();
      },
    },
    input(t) {
      const k = t.dataset.k;
      if (k === 'start' || k === 'end') {
        if (!t.value) return;
        d[k] = t.value.slice(0, 5);
        s.el.querySelector('[data-hint=end]').textContent = C.overnight(d) ? 'Кінець, наступний день' : 'Кінець';
        const w = s.el.querySelector('[data-hint=clash]'), c = clash(); w.hidden = !c; w.innerHTML = c;
      } else { const n = C.parseNum(t.value); d[k] = k === 'rate' ? n ?? 0 : n; }
      s.foot();
    },
  });
  // Поля після зміни з'являються лише тоді, коли вона вже почалася.
  s.el.addEventListener('change', () => { if (begun() !== shown) { shown = begun(); s.paint(); } });
}

function tipsSheet(shift) {
  const d = structuredClone(shift);
  if (!d.steps.length && d.hookahs == null) d.steps = structuredClone(placeOf(d.placeId).steps);
  const label = () => (d.tipsCash == null && d.tipsCard == null && d.hookahs == null ? 'Без чайових' : 'Зберегти');
  const s = sheet({
    title: dateText(d.date),
    body: () => `<p class="note" style="margin:0 2px">${esc(placeOf(d.placeId).name)}, ${range(d)}</p>${afterFields(d)}`,
    foot: () => sumFoot(d, label()),
    input(t) { d[t.dataset.k] = C.parseNum(t.value); s.foot(); },
    act: { save() { if (!C.hasTips(d)) d.tipsCash = 0; Object.assign(shift, d); s.close(); commit(); } },
  });
  s.el.querySelector('input').focus();
}

/* ---------- витрата ---------- */
function spendSheet(existing) {
  const month = `${ui.y}-${String(ui.m + 1).padStart(2, '0')}`;
  const d = existing ? { ...existing } : { id: C.uid(), date: ui.day.startsWith(month) ? ui.day : `${month}-01`, cat: ui.cat || state.spends.at(-1)?.cat || 'food', sum: null, note: '' };
  const start = JSON.stringify(d), wide = v => `${Math.max(1, v.length) + .2}ch`;
  const s = sheet({
    title: existing ? 'Витрата' : 'Нова витрата',
    guard: () => JSON.stringify(d) !== start,
    body: () => `<label class="money"><input data-k="sum" inputmode="decimal" autocomplete="off" style="width:${wide(val(d.sum))}" value="${val(d.sum)}" placeholder="0" aria-label="Сума"><u>₴</u></label>
      <div class="wrap">${C.CATS.map(c => `<button class="chip ${c.id === d.cat ? 'on' : ''}" data-act="cat" data-id="${c.id}" aria-pressed="${c.id === d.cat}" ${dye(c)}><i class="dot"></i>${c.name}</button>`).join('')}</div>
      <div class="group"><label class="f"><span>Дата</span><input type="date" data-k="date" value="${d.date}"></label>
        <label class="f"><span>Нотатка</span><input class="w" data-k="note" maxlength="80" autocomplete="off" enterkeyhint="done" value="${esc(d.note)}" placeholder="за бажанням"></label></div>
      ${existing ? '<button class="cta wide danger" data-act="del">Видалити витрату</button>' : ''}`,
    foot: () => `<button class="cta wide" data-act="save" ${d.sum > 0 ? '' : 'disabled'}>${existing ? 'Зберегти' : 'Додати'}</button>`,
    input(t) { if (t.dataset.k === 'date') { if (t.value) d.date = t.value; } else if (t.dataset.k === 'note') d.note = t.value; else { d.sum = C.parseNum(t.value); t.style.width = wide(t.value); } s.foot(); },
    act: {
      // Без перемальовування, щоб клавіатура не ховалася.
      cat({ id }) { d.cat = id; for (const b of s.el.querySelectorAll('[data-act=cat]')) { const on = b.dataset.id === id; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); } },
      del() { const before = snapshot(); state.spends.splice(state.spends.indexOf(existing), 1); s.close(); commit('Витрату видалено', before); },
      save() { d.note = d.note.trim(); if (existing) Object.assign(existing, d); else state.spends.push(d); ui.cat = null; goto(d.date); s.close(); commit(); },
    },
  });
  if (!existing) s.el.querySelector('input').focus();
}

/* ---------- заклад ---------- */
function placeSheet(existing, after) {
  const free = [1, 2, 3, 4, 5, 6, 7, 8].find(c => !state.places.some(p => p.color === c)) || (state.places.length % 8) + 1;
  const d = existing ? structuredClone(existing) : { id: C.uid(), name: '', color: free, pay: 'shift', rate: 0, steps: [], archived: false };
  const start = JSON.stringify(d);
  const used = existing ? state.shifts.filter(s => s.placeId === d.id).length : 0;
  const s = sheet({
    title: existing ? 'Заклад' : 'Новий заклад',
    guard: () => JSON.stringify(d) !== start,
    body: () => `<div class="group"><label class="f"><span>Назва</span><input class="w" data-k="name" maxlength="40" autocomplete="off" enterkeyhint="done" value="${esc(d.name)}" placeholder="Лаунж, бар…"></label></div>
      <div class="sw" role="group" aria-label="Колір">${COLORS.map((c, i) => `<button class="${d.color === i + 1 ? 'on' : ''}" data-act="color" data-id="${i + 1}" aria-label="${c}" aria-pressed="${d.color === i + 1}" style="--c:var(--c${i + 1})"></button>`).join('')}</div>
      <div class="stack">${seg([['shift', 'За зміну'], ['hour', 'За годину']], d.pay, 'pay')}
        <div class="group">${numField('Ставка', 'rate', d.rate || null, '₴')}
          ${d.steps.map((x, i) => `<div class="f step-row"><span>Від</span><input inputmode="numeric" autocomplete="off" data-i="${i}" data-k="from" value="${x.from || ''}" placeholder="15" aria-label="Кількість кальянів"><u>кальянів</u><input inputmode="decimal" autocomplete="off" data-i="${i}" data-k="rate" value="${val(x.rate || null)}" placeholder="0" aria-label="Ставка від цієї кількості"><u>₴</u><button data-act="step-del" data-id="${i}" aria-label="Прибрати">${I.x}</button></div>`).join('')}
          ${d.steps.length < 6 ? `<button class="f" data-act="step-add">${I.plus}<span class="lab">${d.steps.length ? 'Ще один поріг' : 'Інша ставка від кількості кальянів'}</span></button>` : ''}</div></div>
      ${existing ? `<div>${d.archived ? '<button class="cta wide ghost" data-act="restore">Повернути в список</button>' : `<button class="cta wide danger" data-act="remove">${used ? 'Прибрати зі списку' : 'Видалити заклад'}</button>${used ? `<p class="note">${shiftsN(used)} і зароблене залишаться в календарі та статистиці.</p>` : ''}`}</div>` : ''}`,
    foot: () => `<div class="sum">${exact(d.rate)}<small>${d.pay === 'shift' ? 'за зміну' : 'за годину'}</small></div><button class="cta" data-act="save" ${d.name.trim() ? '' : 'disabled'}>Зберегти</button>`,
    input(t) {
      const { k, i } = t.dataset;
      if (i != null) d.steps[i][k] = k === 'from' ? Math.round(C.parseNum(t.value) ?? 0) : C.parseNum(t.value) ?? 0;
      else if (k === 'name') d.name = t.value;
      else d[k] = C.parseNum(t.value) ?? 0;
      s.foot();
    },
    act: {
      color({ id }) { d.color = +id; s.paint(); }, pay({ id }) { d.pay = id; s.paint(); },
      'step-add'() { const last = d.steps.at(-1); d.steps.push({ from: last ? last.from + 10 : 15, rate: 0 }); s.paint(); s.el.querySelector(`[data-i="${d.steps.length - 1}"][data-k=rate]`).focus(); },
      'step-del'({ id }) { d.steps.splice(+id, 1); s.paint(); },
      restore() { existing.archived = false; s.close(); commit(); after?.(); },
      remove() {
        const before = snapshot();
        if (used) existing.archived = true; else state.places.splice(state.places.indexOf(existing), 1);
        if (ui.filter === d.id) ui.filter = null;
        s.close(); commit(used ? 'Заклад прибрано зі списку' : 'Заклад видалено', before); after?.();
      },
      async save() {
        d.name = d.name.trim();
        d.steps = d.steps.filter(x => x.from >= 1 && x.rate > 0).sort((a, b) => a.from - b.from);
        const terms = x => JSON.stringify([x.pay, x.rate, x.steps]), changed = existing && terms(existing) !== terms(d);
        if (existing) Object.assign(existing, d); else state.places.push(d);
        const ahead = changed ? state.shifts.filter(x => x.placeId === d.id && !C.isDone(x, new Date())) : [];
        s.close(); commit();
        if (ahead.length && await ask({ title: 'Оновити заплановані зміни?', text: `Попереду ${shiftsN(ahead.length)} зі старими умовами. Відпрацьовані зміни не зміняться.`, ok: 'Оновити', cancel: 'Лишити як є' })) {
          for (const x of ahead) Object.assign(x, { rate: d.rate, pay: d.pay, steps: structuredClone(d.steps) });
          commit();
        }
        after?.(d);
      },
    },
  });
}

/* ---------- дохід ---------- */
function statsSheet() {
  const v = { mode: 'month', y: ui.y, m: ui.m, pick: null };
  const list = () => (v.mode === 'month' ? inMonth(v.y, v.m) : state.shifts.filter(x => x.date.startsWith(v.y + '-')));
  const colChart = (items, max, act) => `<div class="cols">${items.map((x, i) => {
    const tag = act ? 'button' : 'div';
    return `<${tag} class="${x.on ? 'on' : ''}" ${act ? `data-act="${act}" data-id="${i}"` : ''} aria-label="${x.aria}"><em>${x.label}</em><div class="c">${x.v > 0 ? `<i style="height:${Math.max(3, x.v / max * 100)}%"></i>` : ''}</div><span>${x.name}</span></${tag}>`;
  }).join('')}</div>`;

  const s = sheet({
    title: 'Дохід', full: true,
    body() {
      const now = new Date(), shifts = list(), { done, plan } = C.summary(shifts, now), month = v.mode === 'month';
      const parts = [['Ставка', done.wage, 'var(--inv)'], ['Чайові', done.tips, 'var(--faint)']].filter(x => x[1] > 0);
      const places = state.places.map(p => ({ p, ...C.summary(shifts.filter(x => x.placeId === p.id), now).done })).filter(x => x.n).sort((a, b) => b.total - a.total);
      const maxP = Math.max(1, ...places.map(x => x.total));
      const wd = C.tipsByWeekday(shifts), maxW = Math.max(...wd.map(x => x.avg));
      const owed = state.places.map(p => { const l = state.shifts.filter(x => x.placeId === p.id && !x.paid && C.isDone(x, now)); return { p, n: l.length, sum: l.reduce((a, x) => a + C.money(x).wage, 0) }; }).filter(x => x.sum > 0);
      let year = '';
      if (!month) {
        const ms = MONTHS_S.map((name, m) => ({ name, m, ...C.summary(inMonth(v.y, m), now).done })), max = Math.max(1, ...ms.map(x => x.total));
        const best = ms.reduce((a, x) => (x.total > a.total ? x : a), ms[0]), pick = v.pick ?? best.m;
        if (done.total) year = `<section class="sec"><h3>За місяцями</h3>${colChart(ms.map(x => ({ name: x.name, v: x.total, on: x.m === pick, label: '', aria: `${MONTHS[x.m]}: ${amt(x.total)}` })), max, 'pick')}
          <div class="group" style="margin-top:12px"><button class="f" data-act="open" data-id="${pick}"><span class="lab">${MONTHS[pick]}<small>${shiftsN(ms[pick].n)}</small></span><b class="num">${amt(ms[pick].total)}</b>${I.go}</button></div></section>`;
      }
      return `${seg([['month', 'Місяць'], ['year', 'Рік']], v.mode, 'mode')}
      <div class="pnav"><button data-act="nav" data-n="-1" aria-label="Раніше">${I.left}</button><span>${month ? `${MONTHS[v.m]} ${v.y}` : v.y}</span><button data-act="nav" data-n="1" aria-label="Пізніше">${I.right}</button></div>
      <div class="hero"><strong>${amt(done.total)}</strong><p>${done.n ? `${shiftsN(done.n)}, ${hrs(done.hours)}` : 'Відпрацьованих змін ще немає'}</p>${plan.n ? `<p>Попереду ${shiftsN(plan.n)}: ще ≈ ${amt(plan.wage)} без чайових</p>` : ''}</div>
      ${done.n ? `<section><div class="split">${parts.map(x => `<i style="flex:${x[1]};background:${x[2]}"></i>`).join('')}</div><div class="legend">${parts.map(x => `<div><i style="background:${x[2]}"></i>${x[0]}<span>${amt(x[1])}</span></div>`).join('')}</div></section>
      <div class="tiles"><div class="tile"><small>За годину з чаєм</small><b>${done.hours ? amt(done.total / done.hours) : '–'}</b></div><div class="tile"><small>Чайові за зміну</small><b>${done.tipN ? amt(done.tips / done.tipN) : '–'}</b></div></div>` : ''}
      ${year}
      ${places.length ? `<section class="sec"><h3>За закладами</h3><div class="group">${places.map(x => `<div class="place" ${col(x.p)}><div><i class="dot"></i>${esc(x.p.name)}<span>${amt(x.total)}</span></div><span class="track"><i style="width:${x.total / maxP * 100}%"></i></span>
        <p>${shiftsN(x.n)} · ${hrs(x.hours)} · ${x.hours ? amt(x.total / x.hours) : '–'}/год · чай ${amt(x.tips)}${x.hookahs ? ` · ${hookN(x.hookahs)}` : ''}</p></div>`).join('')}</div></section>` : ''}
      ${done.tipN >= 3 && maxW > 0 ? `<section class="sec"><h3>Середні чайові за зміну, ₴</h3>${colChart(wd.map((x, i) => ({ name: WD[i], v: x.avg, on: x.avg === maxW, label: x.n ? n0(x.avg) : '', aria: `${WD[i]}: ${x.n ? amt(x.avg) : 'немає даних'}` })), maxW)}</section>` : ''}
      ${owed.length ? `<section class="sec"><h3>Ще не виплатили, за весь час</h3><div class="group">${owed.map(x => `<div class="f" ${col(x.p)}><i class="dot"></i><span class="lab">${esc(x.p.name)}<small>${amt(x.sum)} за ${shiftsN(x.n)}</small></span><button class="mini" data-act="paid" data-id="${x.p.id}">Виплачено</button></div>`).join('')}</div><p class="note">Лише ставка, без чайових.</p></section>` : ''}`;
    },
    act: {
      mode({ id }) { v.mode = id; v.pick = null; s.paint(); s.el.querySelector('.body').scrollTop = 0; },
      nav({ n }) { if (v.mode === 'year') v.y += +n; else { const x = new Date(v.y, v.m + +n, 1); v.y = x.getFullYear(); v.m = x.getMonth(); } v.pick = null; s.paint(); },
      pick({ id }) { v.pick = +id; s.paint(); },
      open({ id }) { v.mode = 'month'; v.m = +id; s.paint(); s.el.querySelector('.body').scrollTop = 0; },
      paid({ id }) {
        const before = snapshot(), now = new Date();
        for (const x of state.shifts) if (x.placeId === id && C.isDone(x, now)) x.paid = true;
        commit();
        s.paint();
        toast('Позначено як виплачене', 'Повернути', () => { replace(JSON.parse(before)); render(); s.paint(); });
      },
    },
  });
}

/* ---------- налаштування ---------- */
async function shareFile(name, text, type) {
  const file = new File([text], name, { type });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return true; } catch (e) { if (e.name === 'AbortError') return false; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  return true;
}

function settingsSheet() {
  const again = () => s.paint();
  const s = sheet({
    title: 'Налаштування', full: true,
    body() {
      const st = state.settings, gone = state.places.filter(p => p.archived);
      const row = p => `<button class="f" data-act="place" data-id="${p.id}" ${col(p)}><i class="dot"></i><span class="lab">${esc(p.name)}<small>${rateText(p)}${p.steps.length ? `, ${hookSub(p.steps)}` : ''}</small></span>${I.go}</button>`;
      return `<section class="sec"><h3>Заклади</h3><div class="group">${active().map(row).join('')}<button class="f" data-act="place-add">${I.plus}<span class="lab">Додати заклад</span></button></div></section>
      ${gone.length ? `<section class="sec"><h3>Колишні заклади</h3><div class="group">${gone.map(row).join('')}</div></section>` : ''}
      <section class="sec"><h3>Тема</h3>${seg([['system', 'Як у системі'], ['light', 'Світла'], ['dark', 'Темна']], st.theme, 'theme')}</section>
      <section class="sec"><h3>Дані</h3><div class="group">
        <button class="f" data-act="backup"><span class="lab">Зберегти копію<small>${st.lastBackup ? `Остання: ${dateText(st.lastBackup)}` : 'Копій ще не було'}</small></span>${I.go}</button>
        <button class="f" data-act="restore"><span class="lab">Відновити з копії</span>${I.go}</button>
        <button class="f" data-act="csv"><span class="lab">Зміни таблицею для Excel або Numbers</span>${I.go}</button></div>
        <input type="file" accept=".json,application/json" hidden>
        <p class="note">Дані є лише на цьому пристрої. Якщо видалити програму з екрана, вони зникнуть, тому час від часу зберігай копію у «Файли».</p></section>
      <p class="note" style="text-align:center">зміна. ${VERSION}</p>`;
    },
    act: {
      place: ({ id }) => placeSheet(placeOf(id), again), 'place-add': () => placeSheet(null, again),
      theme({ id }) { state.settings.theme = id; applyTheme(); commit(); again(); },
      async backup() { if (await shareFile(`zmina-${today()}.json`, JSON.stringify(state, null, 1), 'application/json')) { state.settings.lastBackup = today(); commit(); again(); } },
      csv: () => shareFile(`zmina-${today()}.csv`, C.toCSV(state, new Date()), 'text/csv'),
      restore: () => s.el.querySelector('input[type=file]').click(),
    },
  });
  s.el.addEventListener('change', async e => {
    if (e.target.type !== 'file' || !e.target.files[0]) return;
    let data = null;
    try { data = JSON.parse(await e.target.files[0].text()); } catch { /* нижче */ }
    e.target.value = '';
    if (!data || !Array.isArray(data.places) || !Array.isArray(data.shifts)) return toast('Це не копія «зміна.»');
    const next = C.normalize(data);
    if (!(await ask({ title: 'Відновити з копії?', text: `У копії: ${shiftsN(next.shifts.length)}, закладів: ${next.places.length}, ${spendsN(next.spends.length)}. Вона замінить усе, що зараз у програмі (${shiftsN(state.shifts.length)}, ${spendsN(state.spends.length)}).`, ok: 'Замінити', danger: true }))) return;
    const before = snapshot();
    replace(next); applyTheme(); ui.filter = null; commit(); again();
    toast('Дані відновлено', 'Скасувати', () => { replace(JSON.parse(before)); applyTheme(); render(); again(); });
  });
}

/* ---------- запуск ---------- */
applyTheme(); render();
onExternalChange(() => { applyTheme(); if (!sheetsOpen()) render(); });

const refresh = () => {
  if (document.hidden || sheetsOpen() || press || document.activeElement?.matches('input')) return;
  const t = today();
  if (t !== ui.day) { const d = C.fromISO(ui.day); if (ui.y === d.getFullYear() && ui.m === d.getMonth()) goto(t); ui.day = t; }
  render();
};
document.addEventListener('visibilitychange', refresh);
setInterval(refresh, 60000);

const iOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const standalone = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
if (iOS && !standalone && !state.settings.installSeen) {
  const s = sheet({
    title: 'Додай на початковий екран',
    body: () => `<ol class="steps"><li>Натисни «Поділитися» в Safari ${I.share}</li><li>Обери «На початковий екран» ${I.add}</li><li>Відкрий «зміна.» з іконки</li></ol>
      <p class="note" style="margin:0 2px">Зроби це до першого запису: у Safari та в програмі з іконки дані окремі.</p>
      <button class="cta wide ghost" data-act="ok">Поки що в Safari</button>`,
    act: { ok() { state.settings.installSeen = true; s.close(); commit(); } },
  });
}

if ('serviceWorker' in navigator) {
  const had = !!navigator.serviceWorker.controller;
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had && !reloading) { reloading = true; location.reload(); } });
  navigator.serviceWorker.register('./sw.js').then(reg => {
    const offer = w => toast('Є нова версія', 'Оновити', () => w.postMessage('activate'), 0);
    if (reg.waiting && had) offer(reg.waiting);
    reg.addEventListener('updatefound', () => { const w = reg.installing; w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) offer(w); }); });
  }).catch(() => { /* без service worker програма працює, але потребує мережі */ });
}
