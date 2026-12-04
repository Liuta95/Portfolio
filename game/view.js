// Draws a Game. Reads its state every frame and never changes it.
import * as T from './vendor/three.js';
import { COLS, RECIPES } from './rules.js';
import { C, build, character, contentsGeometry, itemGeometry, itemKey, kitchenGeometry, mesh, storkGeometry } from './models.js';

const AMBER = '#eab308';
const PUFFS = 180;
const CORNERS = [[-0.7, 0, 5.9], [10.7, 0, 5.9], [-0.9, 2.5, -1.5], [10.9, 2.5, -1.5], [12.3, 0.6, 4]].map((p) => new T.Vector3(...p));
const ISLAND = [[-3.8, -0.3, 2.6], [13.8, -0.3, 2.6], [-2.6, -0.3, 6], [12.6, -0.3, 6]].map((p) => new T.Vector3(...p));
const DIR = new T.Vector3(0, 0.82, 0.62).normalize();
const CENTRE = new T.Vector3((COLS - 1) / 2, 0, 2.4);
const calm = matchMedia('(prefers-reduced-motion: reduce)');

// A holder that swaps its model when the thing inside changes.
class Slot {
  constructor(parent, x, y, z) { this.group = new T.Group(); this.group.position.set(x, y, z); parent.add(this.group); this.key = ''; this.pop = 0; }
  set(key, geometry) {
    if (key === this.key) return;
    this.key = key;
    if (!key) { if (this.mesh) this.mesh.visible = false; return; }
    if (!this.mesh) { this.mesh = mesh(geometry()); this.group.add(this.mesh); } else this.mesh.geometry = geometry();
    this.mesh.visible = true;
    this.pop = 1;
  }
  tick(dt) { this.pop = Math.max(0, this.pop - dt * 6); this.group.scale.setScalar(1 + Math.sin(this.pop * Math.PI) * 0.22); }
}

export class View {
  constructor(canvas) {
    this.renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.toneMapping = T.NeutralToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.setClearColor(0, 0);
    this.camera = new T.PerspectiveCamera(28, 1, 1, 120);
    this.scene = new T.Scene();
    this.time = 0;
    this.shake = 0;
    this.insets = { l: 0, t: 0, r: 0, b: 0 };
    this.thumbs = {};
    this.lights(this.scene);
    this.makeThumbs();
    this.makePuffs();
  }

  lights(scene) {
    scene.add(new T.HemisphereLight('#fff3dc', '#7a5a48', 1.7));
    const sun = new T.DirectionalLight('#ffe2b0', 2.6);
    sun.position.set(0, 14, 8);
    sun.target.position.copy(CENTRE);
    sun.position.x = -1;
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 8, bottom: -8, near: 1, far: 32 });
    sun.shadow.normalBias = 0.03;
    sun.shadow.radius = 4;
    scene.add(sun, sun.target);
  }

  // Order tickets and pot labels use small renders of the real models.
  makeThumbs() {
    const keys = { ...Object.fromEntries(Object.keys(RECIPES).map((d) => [d, `plate:${d}:1`])), pot: 'pot', pan: 'pan' };
    for (const i of ['beet', 'cabbage', 'potato', 'onion', 'dough']) keys[i] = `${i}:0`;
    const scene = new T.Scene(), cam = new T.PerspectiveCamera(24, 1, 0.1, 20);
    this.lights(scene);
    const m = mesh(itemGeometry('plate::0'));
    m.castShadow = m.receiveShadow = false;
    scene.add(m);
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(192, 192, false);
    for (const [name, key] of Object.entries(keys)) {
      m.geometry = itemGeometry(key);
      m.geometry.computeBoundingSphere();
      const { center, radius } = m.geometry.boundingSphere;
      cam.position.set(0, 0.75, 1).normalize().multiplyScalar(radius * 4.4).add(center);
      cam.lookAt(center);
      this.renderer.render(scene, cam);
      const c = document.createElement('canvas');
      c.width = c.height = 192;
      c.getContext('2d').drawImage(this.renderer.domElement, 0, 0);
      this.thumbs[name] = { canvas: c, url: c.toDataURL() };
    }
    this.sprites = {};
    const badge = (draw, bg) => {
      const c = document.createElement('canvas');
      c.width = c.height = 128;
      const g = c.getContext('2d');
      g.fillStyle = bg; g.beginPath(); g.arc(64, 64, 60, 0, 7); g.fill();
      draw(g);
      const map = new T.CanvasTexture(c);
      map.colorSpace = T.SRGBColorSpace;
      return new T.SpriteMaterial({ map, depthTest: false, toneMapped: false });
    };
    for (const i of ['beet', 'cabbage', 'potato', 'onion', 'dough']) this.sprites[i] = badge((g) => g.drawImage(this.thumbs[i].canvas, 8, 8, 112, 112), '#fff8ea');
    const line = (g, pts) => { g.lineWidth = 15; g.lineCap = g.lineJoin = 'round'; g.strokeStyle = '#fff8ea'; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); };
    this.sprites.done = badge((g) => line(g, [[36, 66], [56, 86], [93, 44]]), '#3f8a3c');
    this.sprites.warn = badge((g) => { line(g, [[64, 30], [64, 72]]); line(g, [[64, 97], [64, 97.5]]); }, '#c5302a');
  }

  makePuffs() {
    const g = new T.IcosahedronGeometry(1, 1);
    this.puffMesh = new T.InstancedMesh(g, new T.MeshStandardMaterial({ roughness: 1 }), PUFFS);
    this.puffMesh.frustumCulled = false;
    this.puffs = Array.from({ length: PUFFS }, () => ({ life: 0, max: 1, p: new T.Vector3(), v: new T.Vector3(), size: 0, g: 0 }));
    this.nextPuff = 0;
    for (let i = 0; i < PUFFS; i++) this.puffMesh.setColorAt(i, new T.Color('#fff'));
    this.scene.add(this.puffMesh);
  }

  puff(x, y, z, { n = 6, color = '#fff6e6', speed = 1, up = 1, size = 0.1, life = 0.6, gravity = 0 } = {}) {
    for (let i = 0; i < n; i++) {
      const id = this.nextPuff = (this.nextPuff + 1) % PUFFS, q = this.puffs[id], a = Math.random() * 6.28;
      q.p.set(x + Math.cos(a) * 0.1, y, z + Math.sin(a) * 0.1);
      q.v.set(Math.cos(a) * speed * Math.random(), up * (0.5 + Math.random()), Math.sin(a) * speed * Math.random());
      Object.assign(q, { life, max: life, size: size * (0.6 + Math.random() * 0.7), g: gravity });
      this.puffMesh.setColorAt(id, new T.Color(Array.isArray(color) ? color[i % color.length] : color));
    }
    this.puffMesh.instanceColor.needsUpdate = true;
  }

  setGame(game) {
    this.game = game;
    if (!this.world) this.makeWorld(game);
    for (const rig of this.rigs || []) this.scene.remove(rig.root, rig.ring, rig.frame);
    this.rigs = game.chefs.map((chef, i) => {
      const rig = character(i ? 'kozak' : 'cook');
      rig.slot = new Slot(rig.inner, 0, 0.5, 0.42);
      rig.angle = 0; rig.walk = 0;
      const color = i ? '#fff8ea' : AMBER;
      rig.ring = new T.Mesh(new T.RingGeometry(0.36, 0.43, 28), new T.MeshBasicMaterial({ color, transparent: true, opacity: 0.85 }));
      rig.ring.rotation.x = -Math.PI / 2;
      const bar = new T.BoxGeometry(1.04, 0.05, 0.06), side = new T.BoxGeometry(0.06, 0.05, 1.04);
      rig.frame = new T.Mesh(build([[bar, color, 0, 0, 0.5], [bar, color, 0, 0, -0.5], [side, color, 0.5, 0, 0], [side, color, -0.5, 0, 0]]), new T.MeshBasicMaterial({ color }));
      this.scene.add(rig.root, rig.ring, rig.frame);
      return rig;
    });
  }

  makeWorld(game) {
    this.world = mesh(kitchenGeometry(game.stations, COLS));
    this.scene.add(this.world);
    this.stork = mesh(storkGeometry());
    this.stork.position.set(9.4, 2.95, -1.6);
    this.scene.add(this.stork);
    this.guest = character('babusia');
    this.guest.root.position.set(11.35, -0.2, 3.5);
    this.guest.root.rotation.y = -1.1;
    this.guest.hop = 0;
    this.scene.add(this.guest.root);

    this.fires = [4, 5, 6].map((x) => {
      const f = new T.Mesh(new T.ConeGeometry(0.17, 0.2, 6), new T.MeshBasicMaterial({ color: '#e2601c' }));
      f.position.set(x, 1.3, -0.36);
      this.scene.add(f);
      return f;
    });
    this.glow = new T.PointLight('#ff9a4a', 3, 5, 1.6);
    this.glow.position.set(5, 1.5, 0.3);
    this.scene.add(this.glow);

    this.arrow = new T.Mesh(new T.ConeGeometry(0.22, 0.42, 18), new T.MeshBasicMaterial({ color: '#fff8ea', depthTest: false, transparent: true, toneMapped: false }));
    const edge = new T.Mesh(new T.ConeGeometry(0.33, 0.64, 18), new T.MeshBasicMaterial({ color: C.red, depthTest: false, transparent: true, toneMapped: false }));
    edge.renderOrder = 7;
    edge.position.y = 0.02;
    this.arrow.add(edge);
    this.arrow.rotation.x = Math.PI;
    this.arrow.renderOrder = 8;
    this.scene.add(this.arrow);

    const plane = new T.PlaneGeometry(1, 1);
    const flat = (color) => new T.MeshBasicMaterial({ color, depthTest: false, transparent: true, toneMapped: false });
    this.slots = game.stations.map((st) => {
      const s = { slot: new Slot(this.scene, st.x, st.kind === 'board' ? 0.87 : 0.82, st.z) };
      if (st.vessel) {
        s.vessel = mesh(itemGeometry(st.kind));
        s.vessel.position.set(st.x, 0.84, st.z);
        s.inside = new Slot(this.scene, st.x, 0.84, st.z);
        this.scene.add(s.vessel);
        s.labels = [0, 1, 2].map(() => { const sp = new T.Sprite(this.sprites.beet); sp.scale.setScalar(0.5); sp.renderOrder = 6; sp.visible = false; this.scene.add(sp); return sp; });
      }
      if (st.vessel || st.kind === 'board') {
        s.bar = new T.Group();
        const back = new T.Mesh(plane, flat('#1b1416')), fill = new T.Mesh(plane, flat(AMBER));
        back.scale.set(0.84, 0.17, 1); back.renderOrder = 5; fill.renderOrder = 6;
        s.fill = fill;
        s.bar.add(back, fill);
        s.bar.position.set(st.x, 1.5, st.z);
        s.bar.visible = false;
        this.scene.add(s.bar);
      }
      return s;
    });
  }

  handle(e) {
    const { x, z } = e;
    const bits = { beet: C.beet, cabbage: C.cabbage, potato: '#f1d584', onion: '#f7ecdf', dough: C.dough };
    if (e.type === 'chop') this.puff(x, 1, z, { n: 4, color: bits[e.item], up: 2, speed: 1.4, size: 0.05, gravity: 8 });
    if (e.type === 'splash') this.puff(x, 1.2, z, { n: 7, up: 1.6, size: 0.07, gravity: 5 });
    if (e.type === 'smetana') this.puff(x, 1.4, z, { n: 8, color: C.cream, up: 2, speed: 1.5, size: 0.06, gravity: 8 });
    if (e.type === 'dash') this.puff(x, 0.08, z, { n: 7, color: '#e8cfa6', up: 0.4, speed: 1.2, size: 0.12, life: 0.4 });
    if (e.type === 'bin') this.puff(x, 0.8, z, { n: 5, color: '#8d7a68', size: 0.08 });
    if (e.type === 'burnt') { this.shake = 1; this.puff(x, 1.2, z, { n: 14, color: '#2c2629', up: 1.8, size: 0.2, life: 1.1 }); }
    if (e.type === 'serve') { this.guest.hop = 1; this.puff(x, 1.2, z, { n: 26, color: [C.sun, C.red, C.cream, C.leaf], up: 4.5, speed: 3, size: 0.07, life: 1.1, gravity: 9 }); }
    if (e.type === 'missed') this.shake = 0.6;
  }

  // Keep the whole kitchen inside the free part of the screen, between the HUD elements.
  fit(snap) {
    const w = innerWidth, h = innerHeight, { l, t, r, b } = this.insets, cam = this.camera;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.setSize(w, h, false);
    cam.aspect = w / h;
    cam.clearViewOffset();
    const v = new T.Vector3();
    const measure = (d) => {
      cam.position.copy(DIR).multiplyScalar(d).add(CENTRE);
      cam.lookAt(CENTRE);
      cam.updateMatrixWorld();
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
      for (const c of this.wide ? [...CORNERS, ...ISLAND] : CORNERS) {
        v.copy(c).project(cam);
        const x = (v.x + 1) / 2 * w, y = (1 - v.y) / 2 * h;
        x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      }
      return { x0, x1, y0, y1 };
    };
    let near = 12, far = 110;
    for (let i = 0; i < 24; i++) {
      const d = (near + far) / 2, m = measure(d);
      if (m.x1 - m.x0 > w - l - r || m.y1 - m.y0 > h - t - b) near = d; else far = d;
    }
    const m = measure(far);
    this.goal = { d: far, x: (m.x0 + m.x1) / 2 - (l + (w - l - r) / 2), y: (m.y0 + m.y1) / 2 - (t + (h - t - b) / 2) };
    if (snap || !this.shot || calm.matches) this.shot = { ...this.goal };
  }

  // What was clicked: a station, or a spot on the floor.
  pick(px, py) {
    const from = this.camera.position;
    const ray = new T.Vector3(px / innerWidth * 2 - 1, 1 - py / innerHeight * 2, 0.5).unproject(this.camera).sub(from);
    const at = (y) => { const k = (y - from.y) / ray.y; return { x: from.x + ray.x * k, z: from.z + ray.z * k }; };
    const station = ({ x, z }) => this.game.grid[Math.round(z)]?.[Math.round(x)];
    const floor = at(0);
    return station(at(0.9)) || station(floor) || { ...floor, floor: true };
  }

  project(x, y, z) {
    const v = new T.Vector3(x, y, z).project(this.camera);
    return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight];
  }

  render(dt, hint) {
    const { game, camera: cam } = this;
    this.time += dt;
    const t = this.time, ease = 1 - Math.exp(-dt * 4);
    for (const k of ['d', 'x', 'y']) this.shot[k] += (this.goal[k] - this.shot[k]) * ease;
    this.shake = Math.max(0, this.shake - dt * 2.5);
    const jolt = calm.matches ? 0 : this.shake * this.shake * 7;
    cam.position.copy(DIR).multiplyScalar(this.shot.d).add(CENTRE);
    cam.lookAt(CENTRE);
    cam.setViewOffset(innerWidth, innerHeight, this.shot.x + Math.sin(t * 70) * jolt, this.shot.y + Math.cos(t * 83) * jolt, innerWidth, innerHeight);
    cam.updateMatrixWorld();

    game.chefs.forEach((chef, i) => this.drawChef(chef, this.rigs[i], dt));
    game.stations.forEach((st, i) => this.drawStation(st, this.slots[i], dt));

    const g = this.guest;
    g.hop = Math.max(0, g.hop - dt * 0.9);
    g.inner.position.y = Math.abs(Math.sin(g.hop * 12)) * g.hop * 0.6 + Math.sin(t * 2) * 0.01;
    g.hands.forEach((h) => { h.position.y = 0.48 + (g.hop > 0 ? 0.45 * Math.min(1, g.hop * 3) : 0); });
    g.head.rotation.z = Math.sin(t * 1.4) * 0.06;
    this.stork.rotation.y = Math.sin(t * 0.5) * 0.5 + 2.6;
    this.fires.forEach((f, i) => f.scale.set(1 + Math.sin(t * 11 + i) * 0.12, 1 + Math.sin(t * 14 + i * 2) * 0.22, 1));
    this.glow.intensity = 3 + Math.sin(t * 13) * 0.5;

    this.arrow.visible = !!hint;
    if (hint) { this.arrow.position.set(hint.x, 1.85 + Math.sin(t * 6) * 0.12, hint.z); this.arrow.rotation.y = t * 2; }

    const m4 = new T.Matrix4(), q4 = new T.Quaternion(), s3 = new T.Vector3();
    this.puffs.forEach((q, i) => {
      if (q.life > 0) { q.life -= dt; q.v.y -= q.g * dt; q.p.addScaledVector(q.v, dt); }
      s3.setScalar(q.life > 0 ? q.size * Math.sin(Math.min(1, q.life / q.max * 1.1) * Math.PI * 0.75 + 0.1) : 0);
      this.puffMesh.setMatrixAt(i, m4.compose(q.p, q4, s3));
    });
    this.puffMesh.instanceMatrix.needsUpdate = true;
    this.renderer.render(this.scene, cam);
  }

  drawChef(chef, rig, dt) {
    const speed = Math.hypot(chef.vx, chef.vz);
    rig.root.position.set(chef.x, 0, chef.z);
    rig.ring.position.set(chef.x, 0.035, chef.z);
    const turn = Math.atan2(chef.fx, chef.fz) - rig.angle;
    rig.angle += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-dt * 16));
    rig.root.rotation.y = rig.angle;
    rig.walk += dt * speed * 3.2;
    const w = Math.min(1, speed / 3), swing = Math.sin(rig.walk) * w;
    rig.inner.position.y = Math.abs(swing) * 0.07;
    rig.inner.rotation.x = Math.min(0.3, speed * 0.025);
    rig.inner.rotation.z = swing * 0.06;
    rig.feet[0].position.set(0.11, 0.07 + Math.max(0, swing) * 0.1, swing * 0.16);
    rig.feet[1].position.set(-0.11, 0.07 + Math.max(0, -swing) * 0.1, -swing * 0.16);
    rig.head.position.y = 0.89 + Math.sin(this.time * 2.5) * 0.008;
    rig.hands.forEach((hand, i) => {
      const s = i ? -1 : 1;
      if (chef.hold) hand.position.set(s * 0.25, 0.54, 0.36);
      else if (chef.chopping) hand.position.set(s * 0.14, i ? 0.6 : 0.68 + Math.abs(Math.sin(this.time * 13)) * 0.22, 0.4);
      else hand.position.set(s * 0.28, 0.48, 0.06 - s * swing * 0.15);
    });
    rig.slot.set(itemKey(chef.hold), () => itemGeometry(itemKey(chef.hold)));
    rig.slot.tick(dt);
    const st = chef.target;
    rig.frame.visible = !!st;
    if (st) rig.frame.position.set(st.x, st.kind === 'bin' ? 0.7 : st.kind === 'crate' ? 1.05 : 0.84, st.z);
  }

  drawStation(st, s, dt) {
    s.slot.set(itemKey(st.item), () => itemGeometry(itemKey(st.item)));
    s.slot.tick(dt);
    let progress = null, color = AMBER;
    if (st.kind === 'board' && st.item && !st.item.prepped && st.progress > 0) progress = st.progress;
    if (st.vessel) {
      const key = st.state === 'burnt' ? 'burnt' : st.dish || st.contents.join();
      s.inside.set(key, () => contentsGeometry(st));
      s.inside.tick(dt);
      if (st.state === 'cooking') progress = st.timer;
      const hot = st.state === 'done' && st.timer > 0.45;
      if (hot) { progress = (st.timer - 0.45) / 0.55; color = '#e0392f'; }
      const boil = st.state === 'cooking' || st.state === 'done';
      s.vessel.rotation.z = boil ? Math.sin(this.time * 22 + st.x) * 0.018 : 0;
      if (boil && Math.random() < dt * (hot ? 12 : 5)) this.puff(st.x, 1.25, st.z, { n: 1, color: hot ? '#6b6262' : '#fffaf2', speed: 0.2, up: 0.8, size: 0.13, life: 1 });
      if (st.state === 'burnt' && Math.random() < dt * 9) this.puff(st.x, 1.2, st.z, { n: 1, color: '#2c2629', speed: 0.2, up: 1, size: 0.17, life: 1.2 });
      const icons = st.state === 'idle' ? st.contents : st.state === 'done' ? [hot && Math.sin(this.time * 14) > 0 ? 'warn' : 'done'] : [];
      s.labels.forEach((sp, i) => {
        sp.visible = i < icons.length;
        if (!sp.visible) return;
        sp.material = this.sprites[icons[i]];
        sp.position.set(st.x + (i - (icons.length - 1) / 2) * 0.46, (hot ? 1.95 : 1.6) + (icons[i] === 'done' ? Math.sin(this.time * 5) * 0.05 : 0), st.z);
      });
    }
    if (!s.bar) return;
    s.bar.visible = progress !== null;
    if (progress === null) return;
    s.bar.quaternion.copy(this.camera.quaternion);
    s.fill.scale.set(Math.max(0.001, 0.78 * progress), 0.11, 1);
    s.fill.position.x = -0.39 + 0.39 * progress;
    s.fill.material.color.set(color);
  }
}
