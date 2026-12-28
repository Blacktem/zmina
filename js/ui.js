// Спільні цеглинки інтерфейсу: іконки, екранування, аркуші, підказки.
const svg = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
export const I = {
  grid: svg('<rect x="4" y="4" width="6.5" height="6.5" rx="1.8"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.8"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.8"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.8"/>'),
  coin: svg('<circle cx="12" cy="12" r="8.5"/><path d="M9.3 9.6c.5-1.2 1.500-1.700 2.700-1.700 1.500 0 2.700.9 2.700 2.200 0 2.600-5.400 1.900-5.400 4.200 0 1.200 1.200 1.900 2.700 1.900 1.300 0 2.300-.6 2.700-1.700"/>'),
  sun: svg('<circle cx="12" cy="12" r="3.8"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.600 5.600l1.400 1.400M17 17l1.400 1.400M5.600 18.400 7 17M17 7l1.400-1.400"/>'),
  moon: svg('<path d="M19.500 14.200A8 8 0 0 1 9.800 4.500a8 8 0 1 0 9.700 9.700Z"/>'),
  gear: svg('<path d="M4 8h9M18 8h2M4 16h2M11 16h9"/><circle cx="15.500" cy="8" r="2.500"/><circle cx="8.500" cy="16" r="2.500"/>'),
  left: svg('<path d="m14.500 6-6 6 6 6"/>'), right: svg('<path d="m9.500 6 6 6-6 6"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>'), x: svg('<path d="m6.500 6.500 11 11M17.500 6.500l-11 11"/>'),
  cal: svg('<rect x="3.500" y="5" width="17" height="15.500" rx="4"/><path d="M8 3v4M16 3v4M3.500 10.500h17"/>'),
  wallet: svg('<path d="M17.500 7.500V6A2.500 2.500 0 0 0 15 3.500H6A2.500 2.500 0 0 0 3.500 6v11.500a3 3 0 0 0 3 3h11a3 3 0 0 0 3-3v-7a3 3 0 0 0-3-3H6"/><path d="M16 14h.01" stroke-width="2.600"/>'),
  go: svg('<path d="m9.500 6 6 6-6 6"/>').replace('<svg', '<svg class="go"'),
  arrow: svg('<path d="M4 12h15M14 7l5 5-5 5"/>'),
  share: svg('<path d="M12 15V3.500M8 7l4-3.500L16 7M7 11H5.500v9.500h13V11H17"/>'),
  add: svg('<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8.500v7M8.500 12h7"/>'),
};

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const stack = [];
export const sheetsOpen = () => stack.length;

export function sheet({ title, full = false, body, foot, act = {}, input, guard }) {
  const el = document.createElement('dialog');
  if (full) el.className = 'full';
  el.setAttribute('aria-label', title);
  el.innerHTML = `<div class="grab"><div><h2 tabindex="-1" autofocus>${esc(title)}</h2>
    <button class="round" data-act="close" aria-label="Закрити">${I.x}</button></div></div>
    <div class="body"></div><div class="foot" hidden></div>`;
  const $b = el.querySelector('.body'), $f = el.querySelector('.foot'), $g = el.querySelector('.grab');
  const opened = performance.now();
  const api = {
    el,
    paint() { const y = $b.scrollTop; $b.innerHTML = body(); $b.scrollTop = y; api.foot(); },
    foot() { const h = foot ? foot() : ''; $f.hidden = !h; $f.innerHTML = h; },
    close() {
      const i = stack.indexOf(api);
      if (i < 0) return;
      stack.splice(i, 1);
      document.activeElement?.blur?.();
      el.classList.add('closing');
      setTimeout(() => { el.close(); el.remove(); }, 230);
    },
    async dismiss() {
      if (guard?.() && !(await ask({ title: 'Закрити без збереження?', text: 'Внесені зміни не збережуться.', ok: 'Закрити', cancel: 'Продовжити редагування', danger: true }))) return;
      api.close();
    },
  };
  el.addEventListener('click', e => {
    if (e.target === el) return performance.now() - opened > 500 && api.dismiss();
    const b = e.target.closest('[data-act]');
    if (!b || b.disabled) return;
    if (b.dataset.act === 'close') return api.dismiss();
    act[b.dataset.act]?.(b.dataset, b);
  });
  if (input) { el.addEventListener('input', e => input(e.target)); }
  el.addEventListener('cancel', e => { e.preventDefault(); api.dismiss(); });
  el.addEventListener('focusin', e => { if (e.target.matches('input') && !e.target.closest('.money')) setTimeout(() => e.target.scrollIntoView({ block: 'center', behavior: 'smooth' }), 320); });

  // Потягнути вниз, щоб закрити.
  let y0 = null, dy = 0;
  $g.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; y0 = e.clientY; dy = 0; $g.setPointerCapture(e.pointerId); });
  $g.addEventListener('pointermove', e => { if (y0 == null) return; dy = Math.max(0, e.clientY - y0); el.style.transform = `translateY(${dy}px)`; });
  const drop = () => { if (y0 == null) return; y0 = null; el.style.transform = ''; if (dy > 90) api.dismiss(); };
  $g.addEventListener('pointerup', drop); $g.addEventListener('pointercancel', drop);

  document.body.append(el);
  api.paint();
  stack.push(api);
  el.showModal();
  return api;
}

export function ask({ title, text, ok, cancel = 'Скасувати', danger = false }) {
  return new Promise(res => {
    let done = false;
    const end = v => { if (!done) { done = true; res(v); } };
    const s = sheet({
      title,
      body: () => `<p>${esc(text)}</p><div class="stack"><button class="cta wide ${danger ? 'danger' : ''}" data-act="ok">${esc(ok)}</button>
        <button class="cta wide ghost" data-act="no">${esc(cancel)}</button></div>`,
      act: { ok() { s.close(); end(true); }, no() { s.close(); end(false); } },
    });
    s.el.addEventListener('close', () => end(false));
  });
}

let $toast, timer;
export function hideToast() { clearTimeout(timer); $toast?.remove(); $toast = null; }
export function toast(text, label, fn, ms = 5000) {
  hideToast();
  $toast = document.createElement('div');
  $toast.className = 'toast';
  $toast.setAttribute('role', 'status');
  $toast.innerHTML = `<span>${esc(text)}</span>${label ? `<button>${esc(label)}</button>` : ''}`;
  $toast.querySelector('button')?.addEventListener('click', () => { hideToast(); fn(); });
  (stack.at(-1)?.el || document.body).append($toast);
  if (ms) timer = setTimeout(hideToast, ms);
}

// Клавіатура iPhone накриває сторінку, а не зменшує її, тому піднімаємо аркуш самі.
const vv = window.visualViewport;
if (vv) {
  const fit = () => {
    const h = vv.scale > 1.01 ? 0 : Math.max(0, Math.round(innerHeight - vv.height - vv.offsetTop));
    document.documentElement.style.setProperty('--kb', (h > 60 ? h : 0) + 'px');
    document.documentElement.classList.toggle('kb', h > 60);
  };
  vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit);
}
