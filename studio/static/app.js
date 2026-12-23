// RGB Studio. The PC only changes through "Put on PC", "Try on PC", "Go back", and the fan tools.
const $ = (s, el = document) => el.querySelector(s);
const clone = o => JSON.parse(JSON.stringify(o));
const rgb = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16));
const base = p => (p || '').split('/').pop();
const media = p => `/media?path=${encodeURIComponent(p)}`, thumb = (p, w = 400) => `/thumb?w=${w}&path=${encodeURIComponent(p)}`;
const isVideo = p => /\.(mp4|webm)$/i.test(p || '');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
function h(tag, at = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(at)) {
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'cls') e.className = v;
    else if (k === 'value' || k === 'muted' || k === 'checked') e[k] = v;
    else if (v !== false && v != null) e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...kids.flat(9).filter(x => x != null && x !== false));
  return e;
}
async function api(path, method = 'GET', body) {
  const form = body instanceof FormData;
  let r;
  try { r = await fetch(path, { method, headers: { 'X-RGB-Studio': '1', ...(body && !form ? { 'Content-Type': 'application/json' } : {}) }, body: body && !form ? JSON.stringify(body) : body }); }
  catch { throw new Error("RGB Studio isn't running right now. Try again in a moment."); }
  const d = await r.json().catch(() => null);
  if (!r.ok) throw Object.assign(new Error(typeof d?.detail === 'string' ? d.detail : 'Something went wrong. Try again.'), { code: r.status });
  return d;
}
function toast(text, { bad, action, onclick, ms = 7000 } = {}) {
  const t = h('div', { cls: 'toast' + (bad ? ' bad' : '') }, h('span', {}, text), action && h('button', { onclick: () => { t.remove(); onclick(); } }, action), h('button', { cls: 'quiet', 'aria-label': 'Close', onclick: () => t.remove() }, '✕'));
  $('#toasts').append(t); setTimeout(() => t.remove(), bad ? 12000 : ms);
}
const run = fn => async (...a) => { try { await fn(...a); } catch (e) { toast(e.message, { bad: true }); console.error(e); } };

const S = { hw: null, st: null, themes: [], name: null, theme: null, hash: null, saved: null, edit: false, sel: null, paused: calm, ai: null, kept: {} };
const T = n => S.themes.find(t => t.name === n);
const titleOf = n => T(n)?.title || n;
const dirty = () => !!S.theme && JSON.stringify(S.theme) !== S.saved;
const busy = () => S.st?.job.running;

// ---------------------------------------------------------------- reading a theme
const G = id => S.hw.groups.find(g => g.id === id);
const dev = (t, id) => t.lianli.rgb_devices.find(d => d.device_id === id);
const zoneFx = (t, ctrl, scope) => dev(t, ctrl)?.regions?.find(r => r.effect.scope === scope)?.effect;
const whole = (t, id) => { const d = dev(t, id); return d?.zones?.[0]?.effect || d?.regions?.[0]?.effect; };
const place = id => S.st.fan_map.groups[id];                                   // position -> screen / color index
const fanLcd = (t, g, pos) => t.lianli.lcds[g.lcds[place(g.id).lcd[pos]]];
const fanName = (g, pos) => `${g.label.replace(' fans', ' fan')}, ${g.positions[pos]}`;
const ZONES = [['Center', 'Blades'], ['Inner', 'Border lines'], ['Outer', 'Edge lights']];
const params = (id, scope, mode) => { const e = S.hw.effects[id] || {}; return (e[scope] || e.All || []).find(p => p.mode === mode); };
const modes = (id, scope) => { const e = S.hw.effects[id] || {}; return e[scope] || e.All || []; };
function caseModel(t) {
  const m = { fans: {}, sel: S.sel, selGroup: S.edit && S.sel?.startsWith('fan:') ? S.sel.split(':').slice(0, 2).join(':') + ':' : null };
  for (const g of S.hw.groups) m.fans[g.id] = g.positions.map((_, pos) => {
    const i = place(g.id).led[pos], z = s => light(zoneFx(t, g.controller, s), i, pos), l = fanLcd(t, g, pos);
    return { label: fanName(g, pos), blades: z('Center'), border: z('Inner'), edge: z('Outer'), thumb: l?.path ? thumb(l.path, 160) : null };
  });
  for (const s of S.hw.screens) m[s.id + 'Ring'] = light(whole(t, s.ring));
  const st = whole(t, S.hw.strimer);
  m.strimer = Array.from({ length: 6 }, (_, k) => light(st, k, k / 2));
  const ram = t.openrgb?.ram || ['000000'];
  m.ram = Array.from({ length: 8 }, (_, i) => '#' + (ram[i] || ram.at(-1)));
  return m;
}
function spotMedia(t) {
  const out = {};
  for (const g of S.hw.groups) g.positions.forEach((_, p) => { out[`fan:${g.id}:${p}`] = fanLcd(t, g, p)?.path; });
  for (const s of S.hw.screens) out[s.id] = t.lianli.lcds[s.lcd]?.path;
  return out;
}
function palette(t) {
  const n = new Map();
  const add = (e, w) => e && e.mode !== 'Off' && !isRainbow(e.mode) && (e.colors || []).forEach(c => n.set(hex(c), (n.get(hex(c)) || 0) + w));
  for (const g of S.hw.groups) ZONES.forEach(([z], i) => add(zoneFx(t, g.controller, z), 3 - i));
  for (const s of S.hw.screens) add(whole(t, s.ring), 1);
  add(whole(t, S.hw.strimer), .5);
  (t.openrgb?.ram || []).forEach(c => n.set('#' + c.toLowerCase(), (n.get('#' + c.toLowerCase()) || 0) + .2));
  return [...n].sort((a, b) => b[1] - a[1]).map(x => x[0]);
}

// ---------------------------------------------------------------- header: what is the PC doing
let shownJob = null;
function renderNow() {
  const { job, active, trying, previous, identify, fan_map } = S.st, now = $('#now'), act = $('#now-actions');
  if (job.running) {
    const s = job.steps.at(-1)?.label || 'Starting';
    now.replaceChildren(h('i', { cls: 'dot busy' }), h('span', {}, h('b', {}, { apply: `Putting ${job.title} on your PC`, try: `Trying ${job.title}`, untry: 'Putting your PC back', restart: 'Restarting screens', identify: 'Setting up the fan check', 'identify-end': 'Bringing your theme back' }[job.kind]), h('span', { cls: 'muted' }, ` · ${s}…`)));
    act.replaceChildren();
  } else {
    now.replaceChildren(h('i', { cls: 'dot' + (trying || identify ? ' try' : '') }), h('span', {}, identify ? 'Fan check in progress' : trying ? [h('b', {}, `Trying ${titleOf(trying.name)}`), h('span', { cls: 'muted' }, ' · not saved as your theme')] : active ? [h('b', {}, titleOf(active)), h('span', { cls: 'muted' }, ' was last put on your PC')] : 'No theme chosen yet'));
    act.replaceChildren(...[
      identify && h('button', { cls: 'primary', onclick: fanCheck }, 'Continue fan check'),
      !identify && trying && h('button', { cls: 'primary', onclick: run(() => start('/api/try/stop')) }, 'Stop trying'),
      !identify && !trying && previous && h('button', { onclick: run(() => start(`/api/themes/${previous}/apply`)) }, `Go back to ${titleOf(previous)}`),
      !identify && h('button', { onclick: stuck }, 'Screen stuck?'),
      !identify && h('button', { cls: fan_map.verified_at ? 'quiet' : '', onclick: fanCheck }, fan_map.verified_at ? 'Fan check' : 'Check fan positions')].filter(Boolean));
  }
  document.querySelectorAll('[data-hw]').forEach(b => { b.disabled = busy() || identify || b.dataset.hw === 'off'; });
}
let polling = null;
async function refreshState() {
  const was = S.st?.job.running, old = S.st?.active;
  S.st = await api('/api/state');
  const { job } = S.st;
  if (was && !job.running && job.id !== shownJob) {
    shownJob = job.id;
    if (job.error) toast(job.error, { bad: true });
    else if (job.warnings.length) toast(job.warnings.join(' '), { bad: true });
    else if (job.kind === 'apply') toast(`${job.title} was sent to your PC. Do all the screens look right?`, { action: "One's stuck", onclick: stuck, ms: 20000 });
    else if (job.kind === 'restart') toast('The fan screens restarted.');
    if (job.kind === 'identify-end') { await loadThemes(); if (S.theme && !dirty()) open(S.name, S.edit); else if (S.theme) renderOne(); }
  }
  renderNow();
  if (old !== S.st.active && !S.theme) renderGallery();
  clearTimeout(polling);
  polling = setTimeout(() => refreshState().catch(() => { $('#now').textContent = "RGB Studio isn't answering. Retrying…"; polling = setTimeout(() => refreshState().catch(() => {}), 3000); }), job.running ? 700 : 5000);
}
async function start(path, body) { await api(path, 'POST', body); await refreshState(); }
async function loadThemes() { S.themes = await api('/api/themes'); }

// ---------------------------------------------------------------- gallery
function renderGallery() {
  S.theme = S.name = S.sel = null; S.edit = false;
  const others = S.themes.filter(t => t.name !== S.st.active);
  $('#main').replaceChildren(h('div', { cls: 'gal' },
    h('div', { cls: 'gal-head' }, h('h1', {}, 'Pick a theme'),
      others.length ? h('button', { 'data-hw': '', onclick: run(() => start(`/api/themes/${others[Math.random() * others.length | 0].name}/apply`)) }, '🎲 Surprise me') : null,
      h('button', { onclick: makeTheme }, '✨ Make a new one')),
    h('div', { id: 'making' }), h('div', { cls: 'grid' }, S.themes.map(card))));
  renderMaking(); renderNow();
}
function card(t) {
  const m = spotMedia(t.theme), on = t.name === S.st.active, hero = h('div', { cls: 'hero' }, m.aio && h('img', { src: thumb(m.aio, 900), alt: '', loading: 'lazy' }));
  const el = h('article', { cls: 'card' + (on ? ' on' : '') },
    h('button', { cls: 'poster', 'aria-label': `Look at ${t.title}`, onclick: () => open(t.name) }, hero,
      h('div', { cls: 'fans' }, Object.entries(m).filter(([k]) => k.startsWith('fan')).map(([, p]) => h('img', { src: p ? thumb(p, 160) : '', alt: '', loading: 'lazy' })))),
    h('div', { cls: 'bar' }, palette(t.theme).slice(0, 5).map(c => h('i', { style: `background:${c}` }))),
    on && h('span', { cls: 'tag' }, 'On your PC'),
    h('div', { cls: 'body' }, h('h2', {}, t.title), h('p', { cls: 'muted' }, t.theme.tagline || ''),
      h('div', { cls: 'row' }, h('button', { cls: on ? 'grow' : 'primary grow', 'data-hw': '', onclick: run(() => start(`/api/themes/${t.name}/apply`)) }, on ? 'Put on again' : 'Put on PC'), h('button', { onclick: () => open(t.name) }, 'Look'))));
  if (isVideo(m.aio) && !calm) {
    let v;
    el.addEventListener('mouseenter', () => { v = h('video', { src: media(m.aio), muted: true, loop: true, autoplay: true, playsinline: true }); hero.append(v); });
    el.addEventListener('mouseleave', () => { v?.remove(); });
  }
  return el;
}
let aiTimer = null;
async function renderMaking() {
  clearTimeout(aiTimer);
  const was = S.ai?.status; S.ai = await api('/api/ai').catch(() => S.ai);
  const a = S.ai;
  if (was === 'running' && a?.status === 'done') { await loadThemes(); toast(`${titleOf(a.name)} is ready.`, { action: 'Look at it', onclick: () => open(a.name), ms: 20000 }); if (!S.theme) return renderGallery(); }
  if (a?.status === 'running') aiTimer = setTimeout(renderMaking, 2500);
  const box = $('#making'); if (!box) return;
  const drop = run(async () => { await api('/api/ai/dismiss', 'POST'); renderMaking(); });
  if (!a || !a.status || a.status === 'cancelled') return box.replaceChildren();
  box.replaceChildren(h('div', { cls: 'making' + (a.status === 'failed' ? ' bad' : '') }, h('div', { cls: 'grow' },
    h('h3', {}, a.status === 'running' ? `Making your new theme: ${a.stage}` : a.status === 'done' ? `${titleOf(a.name)} is ready` : "That theme didn't work out"),
    h('p', { cls: 'muted small' }, a.status === 'running' ? (a.detail ? a.detail + '. ' : '') + 'You can keep using the app.' : a.status === 'done' ? a.summary || '' : a.error)),
    a.status === 'running' ? h('button', { onclick: run(async () => { await api('/api/ai/cancel', 'POST'); renderMaking(); }) }, 'Stop')
      : [a.status === 'done' ? h('button', { cls: 'primary', onclick: () => open(a.name) }, 'Look at it') : h('button', { cls: 'primary', onclick: () => makeTheme(a.prompt) }, 'Try again'), h('button', { cls: 'quiet', onclick: drop }, 'Dismiss')]));
}

// ---------------------------------------------------------------- one theme
const leaveOk = () => !dirty() || confirm(`Throw away your changes to ${S.theme.title || S.name}?`);
function fit(id, e, fanN) {                                                     // right number of colors for the effect
  const p = params(id, e.scope, e.mode); if (!p) return;
  const cs = e.colors || [], n = Math.min(Math.max(cs.length, p.min_colors), p.max_colors);
  e.colors = Array.from({ length: n }, (_, i) => clone(cs[i] ?? cs[i % (cs.length || 1)] ?? [255, 255, 255]));
}
function open(name, edit = false) {
  if (S.theme && S.name !== name && !leaveOk()) return;
  const t = T(name); if (!t) return renderGallery();
  S.name = name; S.theme = clone(t.theme); S.hash = t.hash; S.sel = null; S.edit = edit; S.kept = {};
  S.theme.title ??= t.title; S.theme.tagline ??= '';
  for (const d of S.theme.lianli.rgb_devices) for (const x of [...d.zones, ...(d.regions || [])]) fit(d.device_id, x.effect);
  S.saved = JSON.stringify(S.theme);
  renderOne();
}
function renderOne() {
  $('#main').replaceChildren(h('div', { cls: 'one' + (S.edit ? ' editing' : '') }, h('div', { cls: 'one-bar', id: 'bar' }),
    h('div', { cls: 'work' }, h('div', { cls: 'stage' + (S.paused ? ' paused' : ''), id: 'stage' }, h('div', { cls: 'case' }, h('div', { id: 'svg' }), h('div', { cls: 'pics', id: 'pics' }))), S.edit && h('aside', { id: 'editor' }))));
  renderBar(); drawCase(); if (S.edit) renderEditor();
}
function renderBar() {
  const d = dirty(), trying = S.st.trying;
  $('#bar').replaceChildren(...[
    h('button', { cls: 'quiet', onclick: () => { if (leaveOk()) renderGallery(); } }, '← All themes'),
    h('div', { cls: 'ttl' }, h('h2', {}, S.theme.title, S.edit && d ? h('span', { cls: 'muted small' }, '  unsaved changes') : null), h('p', { cls: 'muted small' }, S.theme.tagline)),
    h('button', { cls: 'quiet', onclick: () => { S.paused = !S.paused; $('#stage').classList.toggle('paused', S.paused); document.querySelectorAll('#pics video').forEach(v => S.paused ? v.pause() : v.play()); renderBar(); } }, S.paused ? '▶ Play' : '⏸ Pause'),
    h('button', { cls: 'quiet', onclick: () => document.fullscreenElement ? document.exitFullscreen() : $('#stage').requestFullscreen() }, '⛶ Full screen'),
    ...(S.edit ? [
      h('button', { 'data-hw': '', onclick: run(() => start('/api/try', { name: S.name, theme: S.theme })) }, trying ? 'Try again on PC' : 'Try on PC'),
      h('button', { onclick: () => { if (leaveOk()) open2(); } }, d ? 'Discard' : 'Done'),
      d && h('button', { cls: 'primary', onclick: run(save) }, 'Save'), moreMenu()]
      : [h('button', { onclick: () => { S.edit = true; renderOne(); } }, 'Edit'), h('button', { cls: 'primary', 'data-hw': '', onclick: run(() => start(`/api/themes/${S.name}/apply`)) }, S.name === S.st.active ? 'Put on again' : 'Put on PC')])].filter(Boolean));
  renderNow();
}
const open2 = () => { S.saved = JSON.stringify(S.theme); open(S.name); };
function moreMenu() {
  const box = h('div', { hidden: true }, h('button', { onclick: saveCopy }, 'Save as a copy…'), h('button', { cls: 'danger', onclick: run(remove) }, 'Delete this theme'));
  return h('div', { cls: 'menu' }, h('button', { 'aria-label': 'More', onclick: () => { box.hidden = !box.hidden; } }, '⋯'), box);
}
function drawCase() {
  const host = $('#svg'); if (!host) return;
  const focus = document.activeElement?.dataset?.part;
  host.innerHTML = caseSVG(caseModel(S.theme));
  if (focus) host.querySelector(`[data-part="${focus}"]`)?.focus({ preventScroll: true });
  drawPortrait();
  const pics = $('#pics'), want = spotMedia(S.theme);
  for (const [k, p] of Object.entries(want)) {
    const old = pics.querySelector(`[data-k="${k}"]`);
    if (old?.dataset.p === p) continue;
    old?.remove(); if (!p) continue;
    const [x, y, w, hh, r] = SPOTS[k];
    const style = `left:${(x - VB.x) / VB.w * 100}%;top:${(y - VB.y) / VB.h * 100}%;width:${w / VB.w * 100}%;height:${hh / VB.h * 100}%;border-radius:${r > 20 ? '50%' : r + 'px'}`;
    pics.append(isVideo(p) ? h('video', { 'data-k': k, 'data-p': p, style, src: media(p), poster: thumb(p), muted: true, loop: true, autoplay: !S.paused, playsinline: true, preload: 'auto' }) : h('img', { 'data-k': k, 'data-p': p, style, src: media(p), alt: '' }));
  }
}
document.addEventListener('click', e => { const p = e.target.closest?.('[data-part]'); if (p) pick(p.dataset.part); });
document.addEventListener('keydown', e => { const p = e.target.closest?.('[data-part]'); if (p && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); pick(p.dataset.part); } });
function pick(part) { S.sel = part; if (!S.edit) { S.edit = true; renderOne(); } else { drawCase(); renderEditor(); } }
function changed(full) { drawCase(); renderBar(); if (full) renderEditor(); }
async function save() {
  try { S.hash = (await api(`/api/themes/${S.name}`, 'PUT', { theme: S.theme, base: S.hash })).hash; }
  catch (e) { if (e.code === 409) return toast(e.message, { bad: true, action: 'Save as a copy', onclick: saveCopy }); throw e; }
  S.saved = JSON.stringify(S.theme); await loadThemes(); renderBar();
  toast(S.name === S.st.active || S.st.trying ? 'Saved. Put it on your PC to use this version.' : 'Saved.', { action: 'Put on PC', onclick: run(() => start(`/api/themes/${S.name}/apply`)) });
}
function saveCopy() {
  const name = h('input', { type: 'text', value: `${S.theme.title} 2`, required: true, 'aria-label': 'Name' }), err = h('p', { cls: 'err' });
  dialog(h('form', { cls: 'dlg', onsubmit: async e => {
    e.preventDefault();
    const slug = name.value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
    if (!slug) { err.textContent = 'Give it a name with some letters in it.'; return; }
    if (T(slug)) { err.textContent = 'You already have a theme with that name.'; return; }
    try { const t = { ...S.theme, title: name.value.trim() }; await api(`/api/themes/${slug}`, 'PUT', { theme: t }); await loadThemes(); $('#dlg').close(); S.saved = JSON.stringify(S.theme); open(slug, true); toast('Saved as a new theme.'); } catch (x) { err.textContent = x.message; }
  } }, h('h2', {}, 'Save as a copy'), name, err, h('div', { cls: 'row end' }, h('button', { type: 'button', onclick: () => $('#dlg').close() }, 'Cancel'), h('button', { cls: 'primary' }, 'Save copy'))));
  name.select();
}
async function remove() {
  const n = S.name, ttl = S.theme.title, r = await api(`/api/themes/${n}`, 'DELETE');
  S.saved = JSON.stringify(S.theme); await loadThemes(); renderGallery();
  toast(`${ttl} was deleted.`, { action: 'Undo', ms: 15000, onclick: run(async () => { await api('/api/undelete', 'POST', { undo: r.undo }); await loadThemes(); if (!S.theme) renderGallery(); }) });
}

// ---------------------------------------------------------------- editor
const FEATURED = { Static: 'Steady', Breathing: 'Breathing', Rainbow: 'Rainbow', RainbowWave: 'Rainbow wave', Twinkle: 'Twinkle', Tide: 'Tide', River: 'River', Meteor: 'Meteor', Runway: 'Runway', Off: 'Off' };
const fxName = m => FEATURED[m] || m.replace(/([a-z])([A-Z])/g, (_, a, b) => `${a} ${b.toLowerCase()}`);
const fld = (label, ...x) => h('label', { cls: 'fld' }, h('span', {}, label), ...x);
const colorIn = (c, label, fn) => h('input', { type: 'color', value: hex(c), 'aria-label': label, oninput: e => fn(rgb(e.target.value)) });
function slider(label, v, names, fn) {
  const out = h('span', { cls: 'small muted' }, names[v]);
  return fld(label, h('span', { cls: 'row' }, h('input', { cls: 'grow', type: 'range', min: 0, max: 4, value: v, style: 'width:auto', oninput: e => { out.textContent = names[+e.target.value]; fn(+e.target.value); } }), out));
}
const BRIGHT = ['Off', '1', '2', '3', 'Max'], SPEED = ['Slowest', 'Slow', 'Medium', 'Fast', 'Fastest'];
function fxEditor(id, e, put, fans) {                                           // put(): copy the effect where it also lives
  const p = params(id, e.scope, e.mode), all = modes(id, e.scope), k = m => `${id}|${e.scope}|${m}`;
  const opt = m => h('option', { value: m.mode, selected: m.mode === e.mode }, fxName(m.mode));
  const f = all.filter(m => FEATURED[m.mode]), o = all.filter(m => !FEATURED[m.mode]);
  const sel = h('select', { onchange: ev => {
    S.kept[k(e.mode)] = clone(e.colors); const from = e.colors.length ? e.colors : S.kept.last || [];
    if (e.colors.length) S.kept.last = clone(e.colors);
    e.mode = ev.target.value; e.disabled = false; e.colors = clone(S.kept[k(e.mode)] || from); fit(id, e);
    const q = params(id, e.scope, e.mode); if (q?.directions?.length && !q.directions.includes(e.direction)) e.direction = q.directions[0];
    put(); changed(true); } }, f.map(opt), o.length ? h('optgroup', { label: 'More' }, o.map(opt)) : null);
  const free = p && p.max_colors > p.min_colors;
  return [fld('Effect', sel),
    !(fans && p?.per_fan_colors) && e.colors.length ? h('div', { cls: 'fld' }, h('span', {}, 'Colors'), h('div', { cls: 'sw' }, e.colors.map((c, i) => colorIn(c, `Color ${i + 1}`, v => { e.colors[i] = v; put(); changed(); })),
      free && e.colors.length < p.max_colors ? h('button', { 'aria-label': 'Add a color', onclick: () => { e.colors.push(clone(e.colors.at(-1))); put(); changed(true); } }, '+') : null,
      free && e.colors.length > Math.max(1, p.min_colors) ? h('button', { 'aria-label': 'Remove the last color', onclick: () => { e.colors.pop(); put(); changed(true); } }, '−') : null)) : null,
    e.mode !== 'Off' && slider('Brightness', e.brightness ?? 4, BRIGHT, v => { e.brightness = v; put(); changed(); }),
    p?.supports_speed && slider('Speed', e.speed ?? 2, SPEED, v => { e.speed = v; put(); changed(); }),
    p?.directions?.length ? fld('Direction', h('select', { onchange: ev => { e.direction = ev.target.value; put(); changed(); } }, p.directions.map(d => h('option', { value: d, selected: d === e.direction }, fxName(d))))) : null];
}
function syncFan(ctrl) {                                                        // the controller's fallback zones mirror the edge glow
  const o = zoneFx(S.theme, ctrl, 'Outer'); if (!o || !params(ctrl, 'All', o.mode)) return;
  for (const z of dev(S.theme, ctrl).zones) z.effect = { ...clone(o), scope: 'All' };
}
function syncAll(id, e) { const d = dev(S.theme, id); for (const x of [...d.zones, ...(d.regions || [])]) if (x.effect !== e) x.effect = { ...clone(e), scope: x.effect.scope }; }
function picEditor(lcd, kind) {
  if (!lcd) return null;
  return h('div', { cls: 'picrow' + (kind === 'fan' ? '' : ' wide') }, kind !== 'fan' && lcd.path ? h('img', { cls: 'pic', src: thumb(lcd.path, 400), alt: '', title: lcd.path }) : null,
    h('div', { cls: 'grow' }, h('button', { onclick: run(() => pickMedia(kind, lcd.path, p => { lcd.path = p; lcd.type = isVideo(p) ? 'video' : /\.gif$/i.test(p) ? 'gif' : 'image'; changed(true); })) }, 'Change picture')));
}
function renderEditor() {
  const ed = $('#editor'); if (!ed) return;
  const t = S.theme, [kind, gid, ps] = (S.sel || '').split(':'), out = [];
  if (!S.sel) {
    out.push(h('div', {}, h('h2', {}, 'Whole theme'), h('p', { cls: 'muted small' }, 'Click any part of the PC to change just that part.')),
      fld('Name', h('input', { type: 'text', value: t.title, oninput: e => { t.title = e.target.value; renderBar(); } })), fld('One-liner', h('input', { type: 'text', value: t.tagline, oninput: e => { t.tagline = e.target.value; renderBar(); } })),
      h('div', { cls: 'sec' }, h('h3', {}, 'Main colors'), h('p', { cls: 'muted small' }, 'Change a color here and it changes everywhere it is used.'), h('div', { cls: 'sw' }, palette(t).slice(0, 10).map(c => { let cur = c; return colorIn(rgb(c), `Replace ${c}`, v => { swapColor(cur, hex(v)); cur = hex(v); changed(); }); }))),
      h('div', { cls: 'sec' }, h('h3', {}, 'All fans'), ...ZONES.map(([z, l]) => slider(l, zoneFx(t, S.hw.groups[0].controller, z)?.brightness ?? 4, BRIGHT, v => { for (const g of S.hw.groups) { const e = zoneFx(t, g.controller, z); if (e) e.brightness = v; syncFan(g.controller); } changed(); }))));
  } else if (kind === 'fan') {
    const g = G(gid), pos = +ps, i = place(gid).led[pos];
    out.push(h('div', { cls: 'row' }, h('h2', { cls: 'grow' }, fanName(g, pos)), back()), h('div', { id: 'portrait' }), picEditor(fanLcd(t, g, pos), 'fan'));
    if (!S.st.fan_map.verified_at) out.push(h('p', { cls: 'small muted' }, 'Not sure this is the right fan? ', h('button', { onclick: fanCheck }, 'Check fan positions')));
    const own = ZONES.filter(([z]) => params(g.controller, z, zoneFx(t, g.controller, z)?.mode)?.per_fan_colors);
    if (own.length) out.push(h('div', { cls: 'sec' }, h('h3', {}, 'This fan'), ...own.map(([z, l]) => {
      const e = zoneFx(t, g.controller, z);
      return h('div', { cls: 'fld' }, h('span', {}, l), h('div', { cls: 'sw' }, colorIn(e.colors[i], l, v => { e.colors[i] = v; syncFan(g.controller); changed(); }),
        h('button', { cls: 'small', onclick: () => { const c = e.colors[i]; for (const q of S.hw.groups) { const x = zoneFx(t, q.controller, z); if (params(q.controller, z, x?.mode)?.per_fan_colors) x.colors = x.colors.map(() => clone(c)); syncFan(q.controller); } changed(true); } }, 'Use on all fans')));
    })));
    out.push(h('div', { cls: 'sec' }, h('h3', {}, `All ${g.positions.length} ${g.label.toLowerCase()}`), h('p', { cls: 'muted small' }, 'These always change together.'), ...ZONES.map(([z, l]) => {
      const e = zoneFx(t, g.controller, z); if (!e) return null;
      const id = `${gid}${z}`;
      return h('details', { open: S.openZone === id, ontoggle: ev => { if (ev.target.open) S.openZone = id; else if (S.openZone === id) S.openZone = null; } }, h('summary', {}, `${l}: `, h('span', { cls: 'muted' }, `${fxName(e.mode)}, brightness ${BRIGHT[e.brightness ?? 4]}`)), ...fxEditor(g.controller, e, () => syncFan(g.controller), true).filter(Boolean));
    })));
  } else if (S.sel === 'ram') {
    const o = t.openrgb; while (o.ram.length < 8) o.ram.push(o.ram.at(-1) || 'FFFFFF');
    const ends = [colorIn(rgb('#' + o.ram[0]), 'Top', () => {}), colorIn(rgb('#' + o.ram[7]), 'Bottom', () => {})];
    out.push(h('div', { cls: 'row' }, h('h2', { cls: 'grow' }, 'Memory lights'), back()), h('p', { cls: 'muted small' }, 'Eight lights, the same on both sticks.'), h('div', { cls: 'sw' }, o.ram.map((c, i) => colorIn(rgb('#' + c), `Light ${i + 1}`, v => { o.ram[i] = hex(v).slice(1).toUpperCase(); changed(); }))),
      h('div', { cls: 'sec' }, h('h3', {}, 'Fade from one color to another'), h('div', { cls: 'sw' }, ends[0], '→', ends[1], h('button', { onclick: () => { const [a, b] = ends.map(x => rgb(x.value)); o.ram = o.ram.map((_, k) => hex(a.map((v, j) => Math.round(v + (b[j] - v) * k / 7))).slice(1).toUpperCase()); changed(true); } }, 'Fade'))));
  } else if (S.sel === 'strimer') {
    const e = whole(t, S.hw.strimer);
    out.push(h('div', { cls: 'row' }, h('h2', { cls: 'grow' }, 'Light cable'), back()), ...fxEditor(S.hw.strimer, e, () => syncAll(S.hw.strimer, e)));
  } else {
    const s = S.hw.screens.find(x => x.id === S.sel), e = whole(t, s.ring);
    out.push(h('div', { cls: 'row' }, h('h2', { cls: 'grow' }, s.label), back()), picEditor(t.lianli.lcds[s.lcd], s.id), h('div', { cls: 'sec' }, h('h3', {}, 'Light around it'), ...fxEditor(s.ring, e, () => syncAll(s.ring, e)).filter(Boolean)));
  }
  ed.replaceChildren(...out.filter(Boolean)); drawPortrait();
}
function drawPortrait() {
  const el = $('#portrait'), [k, g, p] = (S.sel || '').split(':');
  if (el && k === 'fan') el.innerHTML = fanPortrait(caseModel(S.theme).fans[g][+p]);
}
const back = () => h('button', { cls: 'quiet', onclick: () => { S.sel = null; drawCase(); renderEditor(); } }, 'Whole theme');
function swapColor(a, b) {
  const B = rgb(b);
  for (const d of S.theme.lianli.rgb_devices) for (const x of [...d.zones, ...(d.regions || [])]) x.effect.colors = (x.effect.colors || []).map(c => hex(c) === a ? clone(B) : c);
  S.theme.openrgb.ram = S.theme.openrgb.ram.map(c => '#' + c.toLowerCase() === a ? b.slice(1).toUpperCase() : c);
}

// ---------------------------------------------------------------- dialogs
function dialog(content, big) { const d = $('#dlg'); d.className = big ? 'big' : ''; d.replaceChildren(content); if (!d.open) d.showModal(); return d; }
async function pickMedia(kind, cur, done) {
  const folders = await api('/api/media'), shape = kind === 'fan' ? 'the round fan screen' : kind === 'aio' ? 'the pump screen' : 'the wide screen';
  let tab = folders.some(f => f.folder === S.name) ? 'mine' : 'all', list = h('div', { cls: 'dlg' });
  const fits = p => base(p).startsWith(kind === 'fan' ? 'fan' : kind + '-');
  const choose = p => { $('#dlg').close(); done(p); };
  const draw = () => {
    chips.replaceChildren(...[['mine', 'This theme'], ['all', 'Everything'], ['up', 'Add my own…']].map(([k, l]) => h('button', { cls: tab === k ? 'on' : '', onclick: () => { tab = k; draw(); } }, l)));
    if (tab === 'up') return list.replaceChildren(uploader(kind, choose));
    const fs = tab === 'mine' ? folders.filter(f => f.folder === S.name) : folders;
    list.replaceChildren(...(fs.length ? fs : [{ title: 'Nothing here yet', files: [] }]).map(f => {
      const files = [...f.files].sort((a, b) => fits(b) - fits(a)).filter(p => tab === 'mine' || fits(p) || !/^(fan|aio-|screen-)/.test(base(p)));
      return files.length || !f.files.length ? h('section', {}, h('h3', { style: 'margin-bottom:8px' }, f.title), h('div', { cls: 'tiles ' + kind }, files.map(p => tile(p, p === cur, () => choose(p))))) : null;
    }).filter(Boolean));
  };
  const chips = h('div', { cls: 'chips' });
  dialog(h('div', { cls: 'dlg' }, h('div', { cls: 'row' }, h('h2', { cls: 'grow' }, `Pick a picture for ${shape}`), chips, h('button', { onclick: () => $('#dlg').close() }, 'Close')), list), true); draw();
}
function tile(p, cur, onclick) {
  const im = h('img', { cls: 'im', src: thumb(p), alt: base(p), loading: 'lazy' }), b = h('button', { cls: 'tile' + (cur ? ' cur' : ''), title: base(p), onclick }, im);
  if (isVideo(p) && !calm) { let v; b.onmouseenter = () => { v = h('video', { cls: 'im', src: media(p), muted: true, loop: true, autoplay: true }); im.hidden = true; b.append(v); }; b.onmouseleave = () => { v?.remove(); im.hidden = false; }; }
  return b;
}
function uploader(kind, done) {
  const ar = { fan: 1, aio: 2288 / 1080, screen: 4 }[kind], err = h('p', { cls: 'err' }), view = h('div', { cls: `crop ${kind}`, hidden: true, style: `aspect-ratio:${ar}` });
  const zoom = h('input', { type: 'range', min: 1, max: 5, step: .02, value: 1, 'aria-label': 'Zoom' }), go = h('button', { cls: 'primary', disabled: true }, 'Use this'), file = h('input', { type: 'file', accept: 'image/*,video/*' });
  let el, nat, c = [.5, .5], url;
  const lay = () => {
    if (!nat) return; const W = view.clientWidth, H = view.clientHeight, k = Math.max(W / nat[0], H / nat[1]) * zoom.value, w = nat[0] * k, hh = nat[1] * k;
    c = [Math.min(Math.max(c[0], W / 2 / w), 1 - W / 2 / w), Math.min(Math.max(c[1], H / 2 / hh), 1 - H / 2 / hh)];
    el.style.cssText = `width:${w}px;height:${hh}px;left:${W / 2 - c[0] * w}px;top:${H / 2 - c[1] * hh}px`;
  };
  file.onchange = () => {
    const f = file.files[0]; if (!f) return; if (url) URL.revokeObjectURL(url); url = URL.createObjectURL(f); c = [.5, .5]; zoom.value = 1; nat = null; err.textContent = '';
    const vid = f.type.startsWith('video'); el = vid ? h('video', { src: url, muted: true, loop: true, autoplay: true }) : h('img', { src: url, alt: '' });
    el.addEventListener(vid ? 'loadedmetadata' : 'load', () => { nat = vid ? [el.videoWidth, el.videoHeight] : [el.naturalWidth, el.naturalHeight]; view.hidden = false; go.disabled = false; lay(); });
    el.addEventListener('error', () => { err.textContent = "This browser can't show that file. Try an mp4, gif, png or jpg."; }); view.replaceChildren(el);
  };
  zoom.oninput = lay;
  view.onpointerdown = e => { view.setPointerCapture(e.pointerId); let x = e.clientX, y = e.clientY; view.onpointermove = m => { c = [c[0] - (m.clientX - x) / el.offsetWidth, c[1] - (m.clientY - y) / el.offsetHeight]; x = m.clientX; y = m.clientY; lay(); }; view.onpointerup = view.onpointercancel = () => { view.onpointermove = null; }; };
  go.onclick = async () => {
    go.disabled = true; go.textContent = 'Getting it ready…'; err.textContent = '';
    const fd = new FormData(); fd.append('file', file.files[0]); fd.append('folder', S.name); fd.append('kind', kind); fd.append('cx', c[0]); fd.append('cy', c[1]); fd.append('zoom', zoom.value);
    try { done((await api('/api/media/upload', 'POST', fd)).path); } catch (e) { err.textContent = e.message; go.disabled = false; go.textContent = 'Use this'; }
  };
  return h('div', { cls: 'dlg' }, h('p', { cls: 'muted' }, 'Choose a picture or video, then drag it into place. Videos use the first 20 seconds.'), file, view, fld('Zoom', zoom), err, h('div', { cls: 'row end' }, go));
}
function makeTheme(text) {
  const box = h('textarea', { rows: 4, required: true, placeholder: 'Spirited Away: the bathhouse at night, red and gold lanterns, teal water' }), err = h('p', { cls: 'err' }); if (typeof text === 'string') box.value = text;
  dialog(h('form', { cls: 'dlg', onsubmit: async e => { e.preventDefault(); try { await api('/api/ai', 'POST', { prompt: box.value }); $('#dlg').close(); if (S.theme && leaveOk() || !S.theme) renderGallery(); } catch (x) { err.textContent = x.message; } } },
    h('h2', {}, 'What should your PC look like?'), box, h('p', { cls: 'muted small' }, 'Claude finds the pictures and picks the colors. It uses your Claude account. Nothing changes on your PC until you put the theme on.'), err,
    h('div', { cls: 'row end' }, h('button', { type: 'button', onclick: () => $('#dlg').close() }, 'Cancel'), h('button', { cls: 'primary' }, 'Make it'))));
}
function stuck() {
  const go = c => run(async () => { $('#dlg').close(); await start('/api/screens/restart', { chains: c }); });
  dialog(h('div', { cls: 'dlg' }, h('h2', {}, 'Which screen is stuck?'), h('p', { cls: 'muted' }, 'Restarting takes about 15 seconds. The other screens go blank for a moment too.'),
    h('div', { cls: 'row' }, S.hw.groups.map(g => h('button', { onclick: go([g.chain]) }, g.label)), h('button', { cls: 'primary', onclick: go(['A', 'B', 'C']) }, 'Restart all fan screens')),
    h('p', { cls: 'muted small' }, "This can't restart the pump screen or the wide screen. If one of those is stuck, put the theme on again."), h('div', { cls: 'row end' }, h('button', { onclick: () => $('#dlg').close() }, 'Close'))));
}

// ---------------------------------------------------------------- fan check
const CN = ['Red', 'Green', 'Blue'], CC = ['#ff2020', '#18d43c', '#2a55ff'];
function fanCheck() {
  if (S.st.identify && !busy()) return fanAnswers();
  dialog(h('div', { cls: 'dlg' }, h('h2', {}, 'Check fan positions'), h('p', {}, 'Every fan will show a big number, and its blades will turn red, green or blue. Then you tell me what you see where, so this picture matches your real PC.'), h('p', { cls: 'muted' }, 'Your theme comes back when you finish or cancel.'),
    h('div', { cls: 'row end' }, h('button', { onclick: () => $('#dlg').close() }, 'Not now'), h('button', { cls: 'primary', 'data-hw': '', onclick: run(async () => {
      await start('/api/identify/start'); dialog(h('div', { cls: 'dlg' }, h('h2', {}, 'Putting numbers on your fans…'), h('p', { cls: 'muted' }, 'About 30 seconds.')));
      const t = setInterval(() => { if (!busy()) { clearInterval(t); if (S.st.identify && !S.st.job.error) fanAnswers(); else $('#dlg').close(); } }, 400); }) }, 'Start'))));
}
function fanAnswers() {
  let n = 0; const first = {}; for (const g of S.hw.groups) { first[g.id] = n + 1; n += g.positions.length; }
  const A = Object.fromEntries(S.hw.groups.map(g => [g.id, { numbers: g.positions.map(() => null), colors: g.positions.map(() => null) }]));
  const body = h('div', { cls: 'check' }), err = h('p', { cls: 'err' }), move = h('input', { type: 'checkbox', checked: true }), moveRow = h('label', { hidden: true }, move, ' Move pictures and colors in my themes so every fan gets the one meant for it (a backup is kept)');
  const done = h('button', { cls: 'primary', disabled: true }, 'Finish');
  const set = (arr, pos, v, all) => { const o = arr.indexOf(v); if (o >= 0) arr[o] = null; arr[pos] = v; const left = all.filter(x => !arr.includes(x)), gap = arr.flatMap((x, i) => x == null ? [i] : []); if (left.length === 1 && gap.length === 1) arr[gap[0]] = left[0]; draw(); };
  const draw = () => {
    body.replaceChildren(...['rear', 'side', 'bottom'].map(id => { const g = G(id), a = A[id], nums = g.positions.map((_, i) => first[id] + i), cols = g.positions.map((_, i) => i);
      return h('section', { cls: id === 'bottom' ? 'wide' : '' }, h('h3', {}, g.label, h('span', { cls: 'muted small' }, { rear: '  on the left, by the cables', side: '  on the right', bottom: '  left to right' }[id])),
        g.positions.map((p, pos) => h('div', { cls: 'fan' }, h('b', {}, p[0].toUpperCase() + p.slice(1)), nums.map(x => h('button', { cls: a.numbers[pos] === x ? 'on' : '', 'aria-pressed': String(a.numbers[pos] === x), onclick: () => set(a.numbers, pos, x, nums) }, x)), h('i', { cls: 'sepr' }),
          cols.map(x => h('button', { cls: a.colors[pos] === x ? 'on' : '', style: `background:${CC[x]}`, 'aria-label': CN[x], 'aria-pressed': String(a.colors[pos] === x), onclick: () => set(a.colors, pos, x, cols) }))))); }));
    const full = Object.values(A).every(a => [...a.numbers, ...a.colors].every(x => x != null));
    const same = full && S.hw.groups.every(g => g.positions.every((_, i) => A[g.id].numbers[i] === first[g.id] + i && A[g.id].colors[i] === i));
    done.disabled = !full; moveRow.hidden = !full || same || S.st.fan_map.themes_aligned;
  };
  done.onclick = async () => { try { await start('/api/identify/finish', { groups: A, realign: move.checked && !S.st.fan_map.themes_aligned }); $('#dlg').close(); toast('Thanks! Your fan positions are saved.'); } catch (e) { err.textContent = e.message; } };
  draw();
  const d = dialog(h('div', { cls: 'dlg' }, h('h2', {}, 'What do you see on each fan?'), h('p', { cls: 'muted' }, 'Look through the side glass. For each fan, click the number on its screen and the color of its blades.'), body, moveRow, err,
    h('div', { cls: 'row' }, h('button', { onclick: run(async () => { await start('/api/screens/restart', { chains: ['A', 'B', 'C'] }); toast("Restarting the fan screens. The numbers will be back in about 15 seconds."); }) }, "A number's missing"), h('span', { cls: 'grow' }),
      h('button', { onclick: run(async () => { await start('/api/identify/cancel'); $('#dlg').close(); }) }, 'Cancel'), done))); d.style.width = 'min(820px, 95vw)'; d.addEventListener('close', () => { d.style.width = ''; }, { once: true });
}

// ---------------------------------------------------------------- start
$('#home').onclick = () => { if (S.theme ? leaveOk() : true) renderGallery(); };
addEventListener('beforeunload', e => { if (dirty()) e.preventDefault(); });
addEventListener('focus', async () => { try { await loadThemes(); if (!S.theme) renderGallery(); else if (!dirty() && T(S.name) && T(S.name).hash !== S.hash) open(S.name, S.edit); } catch { /* the header shows it */ } });
(async function boot() {
  try { S.hw = await api('/api/hardware'); await loadThemes(); await refreshState(); renderGallery(); }
  catch (e) { $('#now').textContent = e.message; setTimeout(boot, 2500); }
})();
