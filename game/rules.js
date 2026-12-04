// Game rules only: no rendering, no DOM. One cell = one unit, cell centres sit on integers.

export const LAYOUT = [
  '#bk#QQN#D##',
  'p.........S',
  '#.........#',
  'o...C#C...W',
  '#.........W',
  'f.........T',
];
export const COLS = LAYOUT[0].length;
export const ROWS = LAYOUT.length;

const CRATES = { b: 'beet', k: 'cabbage', p: 'potato', o: 'onion', f: 'dough' };
const KINDS = { '#': 'counter', Q: 'pot', N: 'pan', D: 'plates', S: 'smetana', W: 'window', T: 'bin', C: 'board' };

export const RECIPES = {
  borscht: { name: 'Borscht', vessel: 'pot', needs: ['beet', 'cabbage', 'potato'], cook: 9, price: 90 },
  varenyky: { name: 'Varenyky', vessel: 'pot', needs: ['dough', 'potato'], cook: 7, price: 70 },
  deruny: { name: 'Deruny', vessel: 'pan', needs: ['potato', 'onion'], cook: 6, price: 60 },
};

export const ROUND = 150;
export const STARS = { 1: [200, 420, 650], 2: [350, 700, 1050] };

const CHOP = 1.5;
const BURN = 13;
const SPEED = 4.7;
const RADIUS = 0.31;
const DISHES = Object.keys(RECIPES);
const OPENING = ['deruny', 'varenyky', 'borscht'];

const subtract = (needs, have) => {
  const left = [...needs];
  for (const h of have) {
    const i = left.indexOf(h);
    if (i < 0) return null;
    left.splice(i, 1);
  }
  return left;
};

export class Game {
  constructor({ players = 1, random = Math.random, endless = false } = {}) {
    this.random = random;
    this.players = players;
    this.endless = endless;
    this.time = ROUND;
    this.score = 0;
    this.streak = 0;
    this.bestStreak = 0;
    this.served = 0;
    this.missed = 0;
    this.over = false;
    this.orders = [];
    this.orderCount = 0;
    this.nextOrder = 0;
    this.events = [];
    this.stations = [];
    this.grid = LAYOUT.map((row, z) => [...row].map((ch, x) => {
      if (ch === '.') return null;
      const st = { x, z, kind: KINDS[ch] || 'crate', crate: CRATES[ch], item: null, progress: 0 };
      if (st.kind === 'pot' || st.kind === 'pan') Object.assign(st, { vessel: true, contents: [], dish: null, state: 'idle', timer: 0 });
      this.stations.push(st);
      return st;
    }));
    const starts = players === 2 ? [[3, 2], [7, 2]] : [[5, 2]];
    this.chefs = starts.map(([x, z], id) => ({ id, x, z, vx: 0, vz: 0, fx: 0, fz: 1, hold: null, target: null, chopping: false, dash: 0 }));
  }

  emit(type, data = {}) { this.events.push({ type, ...data }); }
  takeEvents() { const e = this.events; this.events = []; return e; }

  // inputs: [{ x, z, act, dash }] with act and dash true only on the frame of the press
  update(dt, inputs) {
    if (this.over) return;
    this.chefs.forEach((chef, i) => {
      const input = inputs[i] || { x: 0, z: 0 };
      this.move(chef, input, dt);
      chef.target = this.findTarget(chef);
      if (input.act) this.interact(chef);
    });
    this.cook(dt);
    this.runOrders(dt);
    if (!this.endless) {
      this.time = Math.max(0, this.time - dt);
      if (this.time === 0) { this.over = true; this.emit('over'); }
    }
  }

  move(chef, input, dt) {
    let { x, z } = input;
    const len = Math.hypot(x, z);
    if (len > 1) { x /= len; z /= len; }
    if (len > 0.15) { const l = Math.hypot(x, z); chef.fx = x / l; chef.fz = z / l; }
    chef.dash = Math.max(0, chef.dash - dt);
    if (input.dash && chef.dash === 0) { chef.dash = 0.55; this.emit('dash', { x: chef.x, z: chef.z }); }
    const boost = chef.dash > 0.37;
    const tx = boost ? chef.fx * 11 : x * SPEED;
    const tz = boost ? chef.fz * 11 : z * SPEED;
    const k = 1 - Math.exp(-18 * dt);
    chef.vx += (tx - chef.vx) * k;
    chef.vz += (tz - chef.vz) * k;
    chef.x += chef.vx * dt;
    chef.z += chef.vz * dt;
    for (const other of this.chefs) {
      if (other === chef) continue;
      const dx = chef.x - other.x, dz = chef.z - other.z, d = Math.hypot(dx, dz) || 0.01;
      if (d < RADIUS * 2) { const push = (RADIUS * 2 - d) / 2; chef.x += dx / d * push; chef.z += dz / d * push; }
    }
    for (const st of this.stations) {
      const px = Math.max(st.x - 0.5, Math.min(chef.x, st.x + 0.5));
      const pz = Math.max(st.z - 0.5, Math.min(chef.z, st.z + 0.5));
      const dx = chef.x - px, dz = chef.z - pz, d = Math.hypot(dx, dz);
      if (d > 0 && d < RADIUS) { chef.x = px + dx / d * RADIUS; chef.z = pz + dz / d * RADIUS; }
    }
    chef.x = Math.max(0.5 + RADIUS, Math.min(chef.x, COLS - 1.5 - RADIUS));
    chef.z = Math.max(0.5 + RADIUS, Math.min(chef.z, ROWS - 0.5 - RADIUS));
  }

  findTarget(chef) {
    const px = chef.x + chef.fx * 0.55, pz = chef.z + chef.fz * 0.55;
    let best = null, bestD = 0.92;
    for (const st of this.stations) {
      const d = Math.hypot(st.x - px, st.z - pz);
      if (d < bestD) { best = st; bestD = d; }
    }
    return best;
  }

  interact(chef) {
    const st = chef.target;
    if (!st) return;
    const at = { x: st.x, z: st.z };
    const hold = chef.hold;
    const take = (item) => { chef.hold = item; this.emit('pick', at); };
    const drop = () => { chef.hold = null; this.emit('drop', at); };
    const no = (why) => this.emit('no', { ...at, why });

    if (!hold) {
      if (st.kind === 'crate') return take({ kind: 'ing', type: st.crate, prepped: false });
      if (st.kind === 'plates') return take({ kind: 'plate', dish: null, smetana: false });
      if (st.item) { const item = st.item; st.item = null; st.progress = 0; return take(item); }
      if (st.vessel) {
        if (st.state === 'burnt') { this.emptyVessel(st); return take({ kind: 'ash' }); }
        if (st.state === 'done') return no('Grab a plate first');
        if (st.state === 'idle' && st.contents.length) return take({ kind: 'ing', type: st.contents.pop(), prepped: true });
      }
      return;
    }

    if (st.kind === 'bin') { chef.hold = null; this.emit('bin', at); return; }
    if ((st.kind === 'counter' || st.kind === 'board') && st.item) return no('No room here');
    if (st.kind === 'counter') { st.item = hold; return drop(); }

    if (hold.kind === 'ing') {
      if (st.kind === 'board') { st.item = hold; st.progress = hold.prepped ? 1 : 0; return drop(); }
      if (st.kind === 'crate' && st.crate === hold.type && !hold.prepped) return drop();
      if (st.vessel) {
        if (!hold.prepped) return no('Chop it first');
        if (st.state !== 'idle') return no('Already full');
        const next = [...st.contents, hold.type];
        const fits = DISHES.filter((d) => RECIPES[d].vessel === st.kind && subtract(RECIPES[d].needs, next));
        if (!fits.length) return no('That does not go in here');
        st.contents = next;
        const dish = fits.find((d) => RECIPES[d].needs.length === next.length);
        if (dish) { st.dish = dish; st.state = 'cooking'; st.timer = 0; }
        chef.hold = null;
        this.emit('splash', at);
      }
      return;
    }

    if (hold.kind === 'plate') {
      if (st.kind === 'plates' && !hold.dish) return drop();
      if (st.vessel && st.state === 'done' && !hold.dish) {
        hold.dish = st.dish;
        this.emptyVessel(st);
        this.emit('plate', at);
      } else if (st.vessel && st.state === 'cooking') no('Not ready yet');
      else if (st.kind === 'smetana') {
        if (!hold.dish) no('Put some food on it first');
        else if (!hold.smetana) { hold.smetana = true; this.emit('smetana', at); }
      } else if (st.kind === 'window') this.serve(chef, at, no);
    }
  }

  serve(chef, at, no) {
    const { dish, smetana } = chef.hold;
    if (!dish) return no('The plate is empty');
    const order = this.orders.find((o) => o.dish === dish);
    if (!order) return no('Nobody ordered this');
    if (!smetana) return no('Where is the smetana?!');
    this.orders.splice(this.orders.indexOf(order), 1);
    this.streak = Math.min(this.streak + 1, 99);
    this.bestStreak = Math.max(this.bestStreak, this.streak);
    const tip = Math.round(order.left / order.patience * 10) * Math.min(this.streak, 4);
    const earned = RECIPES[dish].price + tip;
    this.score += earned;
    this.served++;
    chef.hold = null;
    this.emit('serve', { ...at, earned, streak: this.streak });
    if (!this.orders.length) this.nextOrder = Math.min(this.nextOrder, 1.2);
  }

  emptyVessel(st) { st.contents = []; st.dish = null; st.state = 'idle'; st.timer = 0; }

  cook(dt) {
    for (const chef of this.chefs) chef.chopping = false;
    for (const st of this.stations) {
      if (st.kind === 'board' && st.item && !st.item.prepped) {
        const chef = this.chefs.find((c) => c.target === st && !c.hold);
        if (!chef) continue;
        chef.chopping = true;
        const before = Math.floor(st.progress * 6);
        st.progress = Math.min(1, st.progress + dt / CHOP);
        if (Math.floor(st.progress * 6) > before) this.emit('chop', { x: st.x, z: st.z, item: st.item.type });
        if (st.progress === 1) { st.item.prepped = true; this.emit('chopped', { x: st.x, z: st.z }); }
      }
      if (st.state === 'cooking') {
        st.timer += dt / RECIPES[st.dish].cook;
        if (st.timer >= 1) { st.state = 'done'; st.timer = 0; this.emit('ready', { x: st.x, z: st.z }); }
      } else if (st.state === 'done') {
        st.timer += dt / BURN;
        if (st.timer >= 1) { st.state = 'burnt'; this.emit('burnt', { x: st.x, z: st.z }); }
      }
    }
  }

  runOrders(dt) {
    for (const o of [...this.orders]) {
      o.left -= dt;
      if (o.left > 0) continue;
      this.orders.splice(this.orders.indexOf(o), 1);
      this.missed++;
      this.streak = 0;
      this.score = Math.max(0, this.score - 20);
      this.emit('missed');
    }
    this.nextOrder -= dt;
    if (this.nextOrder > 0 || this.orders.length >= 4) return;
    const recent = this.orders.slice(-2).map((o) => o.dish);
    const pool = DISHES.filter((d) => !(recent.length === 2 && recent.every((r) => r === d)));
    const dish = OPENING[this.orderCount] || pool[Math.floor(this.random() * pool.length)];
    const patience = this.orderCount === 0 ? 80 : 65;
    this.orders.push({ id: this.orderCount++, dish, left: patience, patience });
    this.nextOrder = this.orderCount === 1 ? 10 : this.players === 2 ? 11 : 16;
    this.emit('order');
  }

  // What should this chef do next? Drives the tutorial arrow and the title-screen bot.
  nextStep(chef) {
    const h = chef.hold;
    const near = (list) => list.sort((a, b) => Math.hypot(a.x - chef.x, a.z - chef.z) - Math.hypot(b.x - chef.x, b.z - chef.z))[0];
    const find = (test) => near(this.stations.filter(test));
    const kind = (k) => find((s) => s.kind === k);
    const go = (st, text, wait = false) => (st ? { st, text, wait } : null);
    const toBin = () => go(kind('bin'), 'Throw it in the bin');

    if (h?.kind === 'ash') return toBin();
    if (h?.kind === 'plate' && h.dish) {
      if (!this.orders.some((o) => o.dish === h.dish)) return toBin();
      return h.smetana ? go(kind('window'), 'Serve it at the window') : go(kind('smetana'), 'Add smetana. Always.');
    }
    const ready = find((s) => s.state === 'done');
    const cooking = find((s) => s.state === 'cooking');
    if (h?.kind === 'plate') {
      if (ready) return go(ready, 'Dish it up');
      if (cooking) return go(cooking, 'Wait until it is cooked', true);
      return go(kind('plates'), 'Put the plate back');
    }
    if (!h) {
      const burnt = find((s) => s.state === 'burnt');
      if (burnt) return go(burnt, 'Scrape out the burnt food');
      if (ready) return go(kind('plates'), 'Take a plate');
    }

    const supply = this.stations.filter((s) => s.dish).map((s) => s.dish);
    for (const s of [...this.stations.map((s) => s.item), ...this.chefs.map((c) => c.hold)]) if (s?.dish) supply.push(s.dish);
    const plans = [];
    for (const o of this.orders) {
      const i = supply.indexOf(o.dish);
      if (i >= 0) { supply.splice(i, 1); continue; }
      const r = RECIPES[o.dish];
      const options = this.stations
        .filter((s) => s.kind === r.vessel && s.state === 'idle')
        .map((st) => ({ st, needed: subtract(r.needs, st.contents) }))
        .filter((p) => p.needed)
        .sort((a, b) => a.needed.length - b.needed.length);
      if (options[0]) plans.push(options[0]);
    }

    if (h) {
      const plan = plans.find((p) => p.needed.includes(h.type));
      if (!plan) return toBin();
      if (h.prepped) return go(plan.st, plan.st.kind === 'pan' ? 'Put it in the pan' : 'Put it in the pot');
      return go(find((s) => s.kind === 'board' && !s.item), 'Put it on the chopping board') || go(find((s) => s.kind === 'counter' && !s.item), 'Put it down');
    }
    const plan = plans[0];
    if (!plan) return cooking ? go(kind('plates'), 'Take a plate') : null;
    const lying = find((s) => s.item?.kind === 'ing' && plan.needed.includes(s.item.type));
    if (lying) {
      if (lying.kind === 'board' && !lying.item.prepped) return go(lying, 'Stand here to chop', true);
      return go(lying, 'Pick it up');
    }
    if (!find((s) => s.kind === 'board' && !s.item)) return go(kind('board'), 'Clear the board');
    const type = plan.needed[0];
    return go(find((s) => s.crate === type), `Take ${type === 'dough' ? 'some dough' : type === 'onion' ? 'an onion' : `a ${type}`}`);
  }
}
