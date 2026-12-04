import { COLS, Game, RECIPES, ROWS, STARS } from './rules.js';
import { Bot, steer } from './bot.js';
import { View } from './view.js';
import { Sound } from './sound.js';
import { starCells } from './models.js';

const $ = (id) => document.getElementById(id);
const body = document.body;
const sound = new Sound();
const bot = new Bot(0.35);
const isTouch = matchMedia('(pointer: coarse)').matches;
body.classList.toggle('is-touch', isTouch);

let view, game, mode = 'title', players = 1, hint = null, last = 0, goal = null, clicking = false;

// ---------- Input ----------
const held = new Set(), pressed = new Set();
const stick = { id: null, x: 0, z: 0, ox: 0, oy: 0 };
const PADS = {
  solo: [{ up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'], act: ['Space', 'Enter', 'KeyE', 'touch'], dash: ['ShiftLeft', 'ShiftRight'] }],
  duo: [
    { up: ['KeyW'], down: ['KeyS'], left: ['KeyA'], right: ['KeyD'], act: ['Space', 'KeyE'], dash: ['ShiftLeft'] },
    { up: ['ArrowUp'], down: ['ArrowDown'], left: ['ArrowLeft'], right: ['ArrowRight'], act: ['Enter'], dash: ['ShiftRight'] },
  ],
};
function readInputs() {
  const on = (keys) => keys.some((k) => held.has(k)), hit = (keys) => keys.some((k) => pressed.has(k));
  const inputs = PADS[players === 2 ? 'duo' : 'solo'].map((p) => ({
    x: on(p.right) - on(p.left), z: on(p.down) - on(p.up), act: hit(p.act), dash: hit(p.dash),
  }));
  if (stick.id !== null) Object.assign(inputs[0], { x: stick.x, z: stick.z });
  pressed.clear();
  if (inputs[0].x || inputs[0].z || inputs[0].act) { goal = null; clicking = false; }
  if (goal) Object.assign(inputs[0], followClick(game.chefs[0]));
  return inputs;
}
// Click or tap with a mouse or trackpad: walk there, then use whatever is there.
function followClick(chef) {
  const st = goal, stop = { x: 0, z: 0 };
  if (st.floor ? Math.hypot(st.x - chef.x, st.z - chef.z) < 0.15 : chef.target === st) {
    const chop = st.kind === 'board' && st.item && !st.item.prepped && !chef.hold;
    const wait = st.state === 'cooking' && chef.hold?.kind === 'plate' && !chef.hold.dish;
    if (!wait) goal = null;
    return { ...stop, act: !st.floor && !chop && !wait };
  }
  const way = steer(game, chef, st);
  if (!way) goal = null;
  return way || stop;
}
$('stage').addEventListener('pointerdown', (e) => {
  if (mode !== 'play' || e.pointerType === 'touch' || e.button !== 0) return;
  goal = view.pick(e.clientX, e.clientY);
  if (goal.floor) {
    goal.x = Math.max(0.85, Math.min(COLS - 1.85, goal.x));
    goal.z = Math.max(0.85, Math.min(ROWS - 0.85, goal.z));
  }
  clicking = true;
});

addEventListener('keydown', (e) => {
  if (e.code === 'Escape' && !e.repeat) { if (mode === 'play') setMode('paused'); else if (mode === 'paused') setMode('play'); return; }
  if (mode !== 'play' || e.metaKey || e.ctrlKey || e.altKey) return;
  if (/^(Arrow|Space|Enter)/.test(e.code)) e.preventDefault();
  if (!e.repeat) pressed.add(e.code);
  held.add(e.code);
});
addEventListener('keyup', (e) => held.delete(e.code));
addEventListener('blur', () => { if (mode === 'play') setMode('paused'); });
document.addEventListener('visibilitychange', () => { if (document.hidden && mode === 'play') setMode('paused'); });

const moveStick = (e) => {
  const dx = e.clientX - stick.ox, dy = e.clientY - stick.oy, d = Math.hypot(dx, dy), k = Math.min(1, 42 / (d || 1));
  stick.x = dx * k / 42; stick.z = dy * k / 42;
  $('stick').firstElementChild.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
};
$('stage').addEventListener('pointerdown', (e) => {
  if (mode !== 'play' || e.pointerType !== 'touch' || stick.id !== null) return;
  $('stage').setPointerCapture(e.pointerId);
  Object.assign(stick, { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: 0, z: 0 });
});
$('stage').addEventListener('pointermove', (e) => { if (e.pointerId === stick.id) moveStick(e); });
const dropStick = (e) => { if (e.pointerId === stick.id) { stick.id = null; stick.x = stick.z = 0; $('stick').firstElementChild.style.transform = ''; } };
$('stage').addEventListener('pointerup', dropStick);
$('stage').addEventListener('pointercancel', dropStick);
$('touchAct').addEventListener('pointerdown', (e) => { e.preventDefault(); pressed.add('touch'); });

// ---------- Screens ----------
function layout(snap) {
  const portrait = innerWidth < 820 && innerHeight > innerWidth;
  if (mode === 'play') {
    const top = $('hud').getBoundingClientRect().bottom + 6;
    const short = isTouch && !portrait && innerHeight < 520;
    view.insets = short ? { l: 130, r: 130, t: 14, b: 14 } : { l: 10, r: 10, t: top, b: isTouch ? (portrait ? 220 : 10) : 68 };
  } else if (portrait) {
    const panel = document.querySelector('.panel:not([hidden])').getBoundingClientRect();
    view.insets = { l: 10, r: 10, t: 24, b: Math.min(innerHeight * 0.65, innerHeight - panel.top + 16) };
  } else {
    const panel = document.querySelector('.panel:not([hidden])').getBoundingClientRect();
    view.insets = { l: panel.right + 8, r: 16, t: 40, b: 80 };
  }
  view.wide = mode !== 'play';
  view.fit(snap);
}

function setMode(next) {
  mode = next;
  body.dataset.mode = next;
  $('title').hidden = next !== 'title';
  $('paused').hidden = next !== 'paused';
  $('end').hidden = next !== 'end';
  held.clear(); pressed.clear();
  goal = null;
  stick.id = null; stick.x = stick.z = 0;
  $('stick').firstElementChild.style.transform = '';
  sound.playing = next === 'play';
  layout();
  if (next === 'play') document.activeElement?.blur();
  else document.querySelector('.panel:not([hidden]) .gold').focus({ preventScroll: true, focusVisible: false });
}

function play(count) {
  players = count;
  sound.start();
  sound.fast = false; sound.step = 0;
  game = new Game({ players });
  view.setGame(game);
  $('orders').replaceChildren();
  $('pops').replaceChildren();
  setMode('play');
}

function attract() {
  game = new Game({ endless: true });
  view.setGame(game);
  hint = null;
  setMode('title');
}

function finish() {
  const marks = STARS[players], stars = marks.filter((m) => game.score >= m).length;
  const key = `smachnoho-best-${players}`, best = Math.max(game.score, +localStorage.getItem(key) || 0);
  localStorage.setItem(key, best);
  const d = starCells(4).map(([x, y]) => `M${x} ${y}h.9v.9h-.9z`).join('');
  $('stars').innerHTML = [0, 1, 2].map((i) => `<svg viewBox="-8.2 -8.2 17.3 17.3" class="${i < stars ? 'on' : ''}"><path d="${d}"/></svg>`).join('');
  $('stars').setAttribute('aria-label', `${stars} of 3 stars`);
  $('verdict').textContent = ['The guests went home hungry', 'Babusia ate it, politely', 'Babusia asked for seconds', 'Babusia wants your recipe'][stars];
  $('sScore').textContent = `₴${game.score}`;
  $('sServed').textContent = game.served;
  $('sMissed').textContent = game.missed;
  $('sBest').textContent = `₴${best}`;
  $('nextStar').textContent = stars < 3 ? `₴${marks[stars] - game.score} more for the next star.` : 'All three stars. Nothing left to prove.';
  setMode('end');
}

document.querySelectorAll('[data-play]').forEach((b) => b.addEventListener('click', () => play(+b.dataset.play)));
document.querySelectorAll('[data-quit]').forEach((b) => b.addEventListener('click', attract));
$('again').addEventListener('click', () => play(players));
$('resume').addEventListener('click', () => setMode('play'));
$('pause').addEventListener('click', () => setMode('paused'));
const showMute = () => { $('mute').textContent = sound.muted ? 'Sound off' : 'Sound on'; $('mute').setAttribute('aria-pressed', sound.muted); };
$('mute').addEventListener('click', () => { sound.toggle(); showMute(); $('mute').blur(); });
showMute();

// ---------- HUD ----------
const tickets = new Map();
function ticket(order) {
  const r = RECIPES[order.dish], el = document.createElement('li');
  const img = (name) => `<img src="${view.thumbs[name].url}" alt="${name}">`;
  el.className = 'order';
  el.innerHTML = `<div class="order__time"><i></i></div><div class="order__dish"><img src="${view.thumbs[order.dish].url}" alt="">${r.name}</div><div class="order__needs">${r.needs.map(img).join('')}<b>→</b>${img(r.vessel)}</div>`;
  $('orders').append(el);
  return el;
}
function drawHud() {
  for (const [id, el] of tickets) if (!el.isConnected || !game.orders.some((o) => o.id === id)) { el.remove(); tickets.delete(id); }
  for (const o of game.orders) {
    if (!tickets.has(o.id)) tickets.set(o.id, ticket(o));
    const el = tickets.get(o.id), f = o.left / o.patience, bar = el.querySelector('i');
    bar.style.transform = `scaleX(${f})`;
    bar.style.background = f > 0.5 ? '#4f8d3b' : f > 0.25 ? '#e09a12' : '#c5302a';
    el.classList.toggle('late', f < 0.2);
  }
  const s = Math.ceil(game.time);
  $('clock').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  $('clock').classList.toggle('low', s <= 30);
  $('score').textContent = game.score;
  sound.fast = s <= 30;
}

// Guide the first dish step by step, then get out of the way.
function drawHint() {
  const step = game.served ? null : game.nextStep(game.chefs[0]);
  hint = step?.st || null;
  const text = step ? step.text : '';
  const html = text && !isTouch && !step.wait ? `<kbd>${clicking ? 'Click' : 'Space'}</kbd>${text}` : text;
  if ($('hint').dataset.html === html) return;
  $('hint').dataset.html = html;
  $('hint').innerHTML = html;
}

function pop(text, x, z, money) {
  const el = document.createElement('span'), [px, py] = view.project(x, 1.7, z);
  el.className = money ? 'pop money' : 'pop';
  el.textContent = text;
  el.style.left = `${Math.max(90, Math.min(innerWidth - 90, px))}px`;
  el.style.top = `${py}px`;
  el.addEventListener('animationend', () => el.remove());
  $('pops').append(el);
}

// ---------- Loop ----------
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000 || 0);
  last = now;
  if (mode === 'play' || mode === 'title') {
    const inputs = mode === 'play' ? readInputs() : null;
    const steps = Math.max(1, Math.ceil(dt * 60));
    for (let i = 0; i < steps; i++) {
      game.update(dt / steps, inputs || [bot.input(game, game.chefs[0], dt / steps)]);
      inputs?.forEach((p) => { p.act = p.dash = false; });
    }
    for (const e of game.takeEvents()) {
      view.handle(e);
      if (mode !== 'play') continue;
      sound.play(e.type);
      if (e.type === 'no') pop(e.why, e.x, e.z);
      if (e.type === 'serve') pop(`+₴${e.earned}`, e.x, e.z, true);
      if (e.type === 'burnt') pop('Burnt!', e.x, e.z);
      if (e.type === 'over') { finish(); break; }
    }
    if (mode === 'play') { drawHud(); drawHint(); } else hint = null;
  }
  sound.music();
  view.render(mode === 'paused' ? 0 : dt, mode === 'play' ? hint : null);
  requestAnimationFrame(frame);
}

// For trying things out from the console.
export const current = () => ({ game, view, mode, players });

try {
  view = new View($('stage'));
  attract();
  layout(true);
  addEventListener('resize', () => layout(true));
  document.fonts.ready.then(() => layout(true));
  requestAnimationFrame(frame);
} catch (err) {
  console.error(err);
  $('title').querySelector('p').textContent = 'This game needs WebGL, which is turned off or missing in this browser.';
  document.querySelector('#title .actions').hidden = true;
}
