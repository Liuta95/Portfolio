// Every model is built in code: simple shapes with a colour per vertex, merged into one mesh each.
import * as T from './vendor/three.js';

export const C = {
  lime: '#f6ecd9', wood: '#a9713f', woodDark: '#70452a', woodLight: '#dba96b', plank: ['#b98150', '#b07848', '#c08a58'],
  red: '#c5302a', ink: '#2b1b1d', sun: '#f4b41c', leaf: '#5f8f3b', clay: '#b9603a', iron: '#35313a', straw: ['#dcae55', '#cf9e45', '#e6bd68'],
  beet: '#8c1d4e', cabbage: '#9dc65b', potato: '#b5834a', onion: '#d9862a', dough: '#f3e0b8', cream: '#fffaf0', borscht: '#b01f2c', skin: '#f2c29b',
};

const box = (w, h, d) => new T.BoxGeometry(w, h, d);
const cyl = (top, bottom, h, n = 10) => new T.CylinderGeometry(top, bottom, h, n);
const ball = (r, detail = 1) => new T.IcosahedronGeometry(r, detail);
const ring = (r, t) => new T.TorusGeometry(r, t, 5, 12);

// parts: [geometry, colour (null keeps its own), x, y, z, { r: [x,y,z], s: scale }]
export function build(parts) {
  const pos = [], col = [];
  const m = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), c = new T.Color();
  for (const [geo, color, x = 0, y = 0, z = 0, { r = [0, 0, 0], s = 1 } = {}] of parts) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    const scale = Array.isArray(s) ? new T.Vector3(...s) : new T.Vector3(s, s, s);
    g.applyMatrix4(m.compose(new T.Vector3(x, y, z), q.setFromEuler(e.set(...r)), scale));
    const p = g.attributes.position.array;
    for (let i = 0; i < p.length; i++) pos.push(p[i]);
    if (color) {
      c.set(color);
      for (let i = 0; i < p.length; i += 3) col.push(c.r, c.g, c.b);
    } else for (const v of g.attributes.color.array) col.push(v);
  }
  const out = new T.BufferGeometry();
  out.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  out.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  out.computeVertexNormals();
  return out;
}

export const material = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.86 });
export function mesh(geometry) {
  const m = new T.Mesh(geometry, material);
  m.castShadow = m.receiveShadow = true;
  return m;
}

// The eight-pointed star from Ukrainian embroidery, as cross-stitch cells around 0,0.
export function starCells(size = 4) {
  const cells = [];
  for (let x = -size * 2; x <= size * 2; x++) for (let y = -size * 2; y <= size * 2; y++) {
    const a = Math.min(Math.abs(x), Math.abs(y)), b = Math.max(Math.abs(x), Math.abs(y));
    if (a >= 1 && a <= size && b > a && b <= a + size) cells.push([x, y]);
  }
  return cells;
}

function stitch(cells, color, size, x, y, z) {
  const g = new T.PlaneGeometry(size * 0.92, size * 0.92);
  return cells.map(([cx, cz]) => [g, color, x + cx * size, y, z + cz * size, { r: [-Math.PI / 2, 0, 0] }]);
}

let seed = 7;
const rnd = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
const pick = (list) => list[Math.floor(rnd() * list.length)];

function pile(geo, color, n, spread = 0.15) {
  return Array.from({ length: n }, (_, i) => {
    const a = i * 2.4, d = spread * Math.sqrt(i / n);
    return [geo, Array.isArray(color) ? color[i % color.length] : color, Math.cos(a) * d, 0.05 + (1 - i / n) * 0.09, Math.sin(a) * d, { r: [rnd(), rnd() * 3, rnd()] }];
  });
}

const plate = [[cyl(0.3, 0.2, 0.06, 16), C.cream, 0, 0.03, 0], [ring(0.28, 0.018), C.red, 0, 0.06, 0, { r: [Math.PI / 2, 0, 0] }]];
const dollop = (y) => [[ball(0.1), C.cream, 0, y, 0, { s: [1, 0.6, 1] }], [ball(0.055), C.cream, 0.01, y + 0.06, 0]];
const halfMoon = new T.CylinderGeometry(0.12, 0.12, 0.07, 8, 1, false, 0, Math.PI);

const FOOD = {
  borscht: (s) => [
    [cyl(0.3, 0.17, 0.2, 16), C.clay, 0, 0.1, 0], [cyl(0.265, 0.265, 0.02, 16), C.borscht, 0, 0.195, 0],
    [box(0.07, 0.04, 0.07), C.potato, 0.14, 0.21, 0.08], [box(0.07, 0.04, 0.07), C.beet, -0.14, 0.21, 0.07], [box(0.1, 0.02, 0.03), C.leaf, -0.03, 0.22, 0.17, { r: [0, 0.5, 0] }],
    ...(s ? dollop(0.22) : []),
  ],
  varenyky: (s) => [
    ...plate, ...[0, 1, 2, 3, 4].map((i) => [halfMoon, i % 2 ? C.dough : '#f9ebcb', Math.sin(i * 1.257) * 0.12, 0.1, Math.cos(i * 1.257) * 0.12, { r: [0, i * 1.257 - Math.PI / 2, 0] }]),
    ...(s ? dollop(0.15) : []),
  ],
  deruny: (s) => [
    ...plate, ...[[-0.08, 0.08, 0.05], [0.09, 0.09, 0.04], [0, 0.13, -0.07]].map(([x, y, z], i) => [cyl(0.135, 0.145, 0.05, 9), i === 1 ? '#c97f28' : '#dd9a3a', x, y, z, { r: [0, i, 0.06] }]),
    ...(s ? dollop(0.18) : []),
  ],
};

const ITEMS = {
  beet: () => [[ball(0.19), C.beet, 0, 0.17, 0], [cyl(0.02, 0.03, 0.2, 5), '#b8406f', 0, 0.4, 0], [ball(0.09), C.leaf, 0.06, 0.48, 0, { s: [0.7, 1.4, 0.4], r: [0, 0, -0.5] }], [ball(0.09), C.leaf, -0.07, 0.47, 0.02, { s: [0.7, 1.4, 0.4], r: [0, 0, 0.6] }]],
  cabbage: () => [[ball(0.22), C.cabbage, 0, 0.2, 0], [ball(0.2), '#b9d97e', 0.03, 0.25, 0.04], [ball(0.17, 0), '#86b048', -0.1, 0.15, 0.07]],
  potato: () => [[ball(0.17), C.potato, -0.05, 0.14, 0, { s: [1.2, 0.9, 0.9] }], [ball(0.12), '#a3713a', 0.14, 0.1, 0.1, { s: [1.1, 0.9, 0.9] }]],
  onion: () => [[ball(0.18), '#f0b73e', 0, 0.16, 0, { s: [1, 0.9, 1] }], [cyl(0.02, 0.06, 0.12, 6), '#f7e2a8', 0, 0.35, 0], [cyl(0.015, 0.03, 0.26, 5), '#6fa83f', 0.05, 0.5, 0, { r: [0, 0, -0.35] }], [cyl(0.015, 0.03, 0.26, 5), '#8cc152', -0.05, 0.5, 0, { r: [0, 0, 0.35] }]],
  dough: () => [[ball(0.22), C.dough, 0, 0.12, 0, { s: [1, 0.62, 1] }]],
};
const CHOPPED = {
  beet: () => pile(box(0.09, 0.09, 0.09), [C.beet, '#a52a60'], 14),
  cabbage: () => pile(box(0.2, 0.03, 0.04), [C.cabbage, '#c6e191'], 16),
  potato: () => pile(box(0.1, 0.1, 0.1), ['#f1d584', '#e8c86f'], 13),
  onion: () => pile(ring(0.07, 0.018), ['#f7ecdf', '#e3b9c4'], 12),
  dough: () => [0, 1, 2].map((i) => [cyl(0.15, 0.15, 0.025, 12), C.dough, (i - 1) * 0.1, 0.02 + i * 0.025, (i % 2) * 0.09]),
};

const cache = new Map();
export function itemKey(item) {
  if (!item) return '';
  if (item.kind === 'plate') return `plate:${item.dish || ''}:${item.smetana ? 1 : 0}`;
  return item.kind === 'ash' ? 'ash' : `${item.type}:${item.prepped ? 1 : 0}`;
}
export function itemGeometry(key) {
  if (cache.has(key)) return cache.get(key);
  const [a, b, c] = key.split(':');
  let parts;
  if (a === 'plate') parts = b ? FOOD[b](c === '1') : plate;
  else if (a === 'ash') parts = pile(ball(0.08, 0), ['#1d191c', '#37302f'], 9);
  else if (a === 'pot') parts = potParts;
  else if (a === 'pan') parts = panParts;
  else parts = (b === '1' ? CHOPPED : ITEMS)[a]();
  const g = build(parts);
  cache.set(key, g);
  return g;
}

const potParts = [
  [new T.CylinderGeometry(0.36, 0.28, 0.32, 14, 1, true), C.iron, 0, 0.17, 0], [cyl(0.31, 0.28, 0.06, 14), '#1f1c22', 0, 0.05, 0],
  [ring(0.36, 0.03), '#57525e', 0, 0.33, 0, { r: [Math.PI / 2, 0, 0] }], [box(0.12, 0.05, 0.14), '#57525e', 0.42, 0.28, 0], [box(0.12, 0.05, 0.14), '#57525e', -0.42, 0.28, 0],
];
const panParts = [
  [cyl(0.37, 0.31, 0.08, 14), C.iron, 0, 0.05, 0], [ring(0.36, 0.025), '#57525e', 0, 0.1, 0, { r: [Math.PI / 2, 0, 0] }], [box(0.09, 0.05, 0.36), C.woodDark, 0.12, 0.11, 0.48, { r: [0, 0.25, 0] }],
];

// What is visible inside a pot or pan.
export function contentsGeometry(st) {
  const key = `in:${st.kind}:${st.state === 'burnt' ? 'burnt' : st.dish || st.contents.join()}`;
  if (cache.has(key)) return cache.get(key);
  const pot = st.kind === 'pot', y = pot ? 0.25 : 0.1, parts = [];
  if (st.state === 'burnt') parts.push([cyl(0.3, 0.3, 0.03, 12), '#161315', 0, y, 0], [itemGeometry('ash'), null, 0, y, 0]);
  else {
    if (pot) parts.push([cyl(0.32, 0.32, 0.03, 14), st.dish === 'borscht' ? C.borscht : '#d9dcc0', 0, y, 0]);
    if (st.dish === 'varenyky') for (let i = 0; i < 5; i++) parts.push([halfMoon, C.dough, Math.sin(i * 1.257) * 0.16, y + 0.03, Math.cos(i * 1.257) * 0.16, { r: [0, i * 2, 0] }]);
    else if (st.dish === 'deruny') for (let i = 0; i < 3; i++) parts.push([cyl(0.14, 0.14, 0.05, 9), '#dd9a3a', Math.sin(i * 2.1) * 0.17, y + 0.03, Math.cos(i * 2.1) * 0.17]);
    else st.contents.forEach((type, i) => parts.push([itemGeometry(`${type}:1`), null, Math.sin(i * 2.1) * 0.13, y, Math.cos(i * 2.1) * 0.13, { s: 0.6 }]));
  }
  const g = build(parts);
  cache.set(key, g);
  return g;
}

function flower(x, y, z, color, s = 1, r = [0, 0, 0]) {
  const parts = [[ball(0.05 * s, 0), C.sun, 0, 0.02 * s, 0]];
  for (let i = 0; i < 5; i++) parts.push([ball(0.055 * s, 0), color, Math.sin(i * 1.257) * 0.075 * s, 0, Math.cos(i * 1.257) * 0.075 * s]);
  return [build(parts), null, x, y, z, { r }];
}

function sunflower(x, z, h) {
  const tilt = 0.75;
  return [
    [cyl(0.035, 0.05, h, 5), C.leaf, x, h / 2 - 0.2, z],
    [ball(0.16, 0), '#6fa045', x + 0.14, h * 0.45 - 0.2, z, { s: [1.3, 0.3, 0.7], r: [0, 0, 0.4] }], [ball(0.16, 0), '#547f33', x - 0.14, h * 0.6 - 0.2, z, { s: [1.3, 0.3, 0.7], r: [0, 0, -0.4] }],
    [cyl(0.32, 0.3, 0.05, 11), C.sun, x, h - 0.2, z + 0.06, { r: [tilt, 0, 0] }], [cyl(0.17, 0.17, 0.09, 9), '#5b3418', x, h - 0.17, z + 0.085, { r: [tilt, 0, 0] }],
  ];
}

export function kitchenGeometry(stations, cols) {
  const p = [], mid = (cols - 1) / 2;
  // Island
  p.push([cyl(8.7, 8.4, 0.5, 22), '#5d8a3c', mid, -0.5, 2.6, { s: [1, 1, 0.66] }], [cyl(8.4, 4, 2.4, 22), '#6a4630', mid, -1.95, 2.6, { s: [1, 1, 0.66] }], [cyl(4, 1, 1.4, 12), '#52351f', mid, -3.8, 2.5, { s: [1, 1, 0.66] }]);
  // Floor
  for (let i = 0; i < 14; i++) {
    const z = -0.5 + (i + 0.5) * 0.45;
    const split = 2.5 + rnd() * 6;
    p.push([box(split - 0.03, 0.3, 0.43), pick(C.plank), -0.6 + split / 2, -0.15, z], [box(11.2 - split, 0.3, 0.43), pick(C.plank), -0.6 + split + (11.2 - split) / 2, -0.15, z]);
  }
  // Rug
  p.push([box(5.4, 0.02, 1.36), C.lime, mid, 0.005, 4.6], [box(5.6, 0.015, 0.06), C.red, mid, 0.012, 4.0], [box(5.6, 0.015, 0.06), C.red, mid, 0.012, 5.2]);
  [-1.7, 0, 1.7].forEach((dx, i) => p.push(...stitch(starCells(4), i === 1 ? C.red : C.ink, 0.06, mid + dx, 0.022, 4.6)));
  [-0.85, 0.85].forEach((dx) => p.push(...stitch(starCells(1), C.red, 0.06, mid + dx, 0.022, 4.6)));
  // Back wall, thatched roof
  p.push([box(11.2, 1.75, 0.3), C.lime, mid, 0.87, -0.7], [box(11.24, 0.22, 0.32), C.clay, mid, 0.95, -0.69]);
  for (let i = 0; i < 47; i++) {
    const x = -0.9 + i * 0.257;
    p.push([box(0.25, 0.2, 1.5 + rnd() * 0.16), pick(C.straw), x, 2.15 + rnd() * 0.05, -1.05, { r: [0.62, 0, 0] }]);
  }
  p.push([box(12.2, 0.2, 0.3), C.woodDark, mid, 2.68, -1.68]);
  // Windows with shutters
  for (const x of [1.5, 8.6]) {
    p.push([box(0.9, 0.62, 0.08), C.woodDark, x, 1.36, -0.53], [box(0.74, 0.46, 0.1), '#ffd98a', x, 1.36, -0.52], [box(0.05, 0.5, 0.12), C.woodDark, x, 1.36, -0.51]);
    for (const side of [-1, 1]) p.push([box(0.34, 0.66, 0.07), '#3f7f7a', x + side * 0.65, 1.36, -0.53], flower(x + side * 0.65, 1.36, -0.48, C.cream, 0.9, [Math.PI / 2, 0, 0]));
  }
  // The pich: a whitewashed clay stove
  p.push([box(3.3, 1.75, 0.7), '#fffaf0', 5, 0.87, -0.75], [box(3.5, 0.12, 0.8), C.red, 5, 1.72, -0.73], [box(1, 1.5, 0.8), '#fffaf0', 5, 2.75, -1.15], [box(1.2, 0.16, 1), C.red, 5, 3.5, -1.15]);
  for (const x of [4, 5, 6]) p.push([cyl(0.36, 0.36, 0.06, 14), C.clay, x, 1.4, -0.39, { r: [Math.PI / 2, 0, 0] }], [cyl(0.29, 0.29, 0.07, 14), '#24120d', x, 1.4, -0.385, { r: [Math.PI / 2, 0, 0] }]);
  for (const x of [3.6, 4.5, 5.5, 6.4]) p.push(flower(x, 1.35, -0.39, C.red, 1, [Math.PI / 2, 0, 0]));
  // Stork on the roof
  p.push([cyl(0.5, 0.36, 0.2, 9), C.woodDark, 9.4, 2.95, -1.6]);
  // Garden
  for (const [x, z, h] of [[-1.5, 0.2, 1.7], [-2.1, 1.1, 1.4], [-1.4, 1.9, 1.2], [-2.4, 2.4, 1.6], [12.2, 0.2, 1.8], [12.9, 1, 1.4], [-1.7, 3.6, 1.1], [13.1, 4.1, 1.2], [12.4, 5, 1]]) p.push(...sunflower(x, z, h));
  for (let i = 0; i < 9; i++) {
    const x = 0.2 + i * 1.2;
    p.push([cyl(0.05, 0.06, 0.7, 6), C.woodDark, x, 0, 7.1 + Math.sin(i / 8 * Math.PI) * 0.6]);
    if (i % 2 === 0) p.push([cyl(0.09, 0.16, 0.26, 9), C.clay, x, 0.4, 7.1 + Math.sin(i / 8 * Math.PI) * 0.6]);
    if (i < 8) for (const y of [0, 0.16]) p.push([box(1.24, 0.07, 0.05), C.wood, x + 0.6, y, 7.1 + Math.sin((i + 0.5) / 8 * Math.PI) * 0.6, { r: [0, -Math.cos((i + 0.5) / 8 * Math.PI) * 0.19, 0] }]);
  }
  for (const [x, z] of [[11.6, 2.2], [11.4, 5.4], [-1.2, 5.2], [1, 6.5], [8.5, 6.5], [4.7, 6.6], [-2.6, 3.4]]) p.push(flower(x, -0.18, z, pick([C.red, C.cream, '#e98aa0']), 1.1));

  // Stations
  for (const st of stations) {
    const { x, z, kind } = st;
    const stove = kind === 'pot' || kind === 'pan';
    if (stove) {
      p.push([box(1, 0.8, 1), '#fffaf0', x, 0.4, z], [box(1.01, 0.1, 1.01), C.clay, x, 0.79, z]);
      p.push(flower(x, 0.42, z + 0.51, C.red, 1.2, [Math.PI / 2, 0, 0]));
      continue;
    }
    if (kind === 'bin') {
      p.push([cyl(0.42, 0.32, 0.66, 11), C.woodDark, x, 0.33, z], [cyl(0.36, 0.36, 0.02, 11), '#1d1412', x, 0.665, z], [ring(0.41, 0.04), C.iron, x, 0.64, z, { r: [Math.PI / 2, 0, 0] }], [ring(0.37, 0.03), C.iron, x, 0.2, z, { r: [Math.PI / 2, 0, 0] }]);
      continue;
    }
    p.push([box(0.98, 0.72, 0.98), C.wood, x, 0.36, z], [box(1, 0.1, 1), C.woodLight, x, 0.77, z], [box(0.7, 0.4, 1), '#94602f', x, 0.36, z]);
    if (kind === 'board') p.push([box(0.78, 0.05, 0.6), '#f0cf98', x, 0.845, z], [box(0.05, 0.03, 0.3), '#dfe3e6', x + 0.32, 0.88, z - 0.06], [box(0.06, 0.05, 0.16), C.red, x + 0.32, 0.885, z + 0.16]);
    if (kind === 'crate') {
      for (const [dx, dz, w, d] of [[0, 0.43, 0.94, 0.07], [0, -0.43, 0.94, 0.07], [0.43, 0, 0.07, 0.94], [-0.43, 0, 0.07, 0.94]]) p.push([box(w, 0.24, d), C.woodDark, x + dx, 0.92, z + dz]);
      const g = itemGeometry(`${st.crate}:0`);
      for (const [dx, dz] of [[-0.18, -0.17], [0.19, -0.16], [-0.17, 0.18], [0.18, 0.19]]) p.push([g, null, x + dx, 0.82, z + dz, { r: [0, dx * 9 + dz, 0], s: 0.82 }]);
      p.push([g, null, x, 0.98, z, { s: 0.85 }]);
    }
    if (kind === 'plates') for (let i = 0; i < 5; i++) p.push([itemGeometry('plate::0'), null, x, 0.82 + i * 0.055, z, { s: 1.1 }]);
    if (kind === 'smetana') p.push([cyl(0.27, 0.36, 0.2, 12), C.clay, x, 0.92, z], [cyl(0.3, 0.27, 0.2, 12), C.clay, x, 1.12, z], [ring(0.3, 0.035), '#f0d9b0', x, 1.2, z, { r: [Math.PI / 2, 0, 0] }], [ball(0.27), C.cream, x, 1.2, z, { s: [1, 0.45, 1] }], [cyl(0.025, 0.025, 0.5, 5), C.woodLight, x + 0.1, 1.45, z, { r: [0, 0, -0.35] }]);
    if (kind === 'window') {
      p.push([box(1.02, 0.02, 0.8), C.cream, x, 0.83, z], ...stitch(starCells(3), C.red, 0.055, x, 0.845, z));
      for (const side of [-1, 1]) p.push([box(1.02, 0.02, 0.06), C.red, x, 0.835, z + side * 0.4]);
    }
  }
  // Awning over the guests
  for (const z of [2.45, 4.55]) p.push([cyl(0.05, 0.05, 2.3, 6), C.woodDark, 12.1, 0.95, z]);
  for (let i = 0; i < 7; i++) p.push([box(0.95, 0.06, 0.34), i % 2 ? C.cream : C.red, 11.95, 2.1, 2.48 + i * 0.34, { r: [0, 0, 0.3] }]);
  return build(p);
}

export function storkGeometry() {
  return build([
    [ball(0.24), C.cream, 0, 0.62, 0, { s: [1.35, 0.85, 0.8] }], [ball(0.17, 0), '#26212a', -0.24, 0.62, 0, { s: [1.3, 0.6, 1.3] }], [cyl(0.05, 0.08, 0.4, 6), C.cream, 0.27, 0.88, 0, { r: [0, 0, -0.2] }],
    [ball(0.11), C.cream, 0.32, 1.1, 0], [cyl(0.005, 0.04, 0.34, 5), C.red, 0.54, 1.06, 0, { r: [0, 0, -1.7] }], [cyl(0.02, 0.02, 0.45, 5), C.red, 0, 0.25, 0.06],
    [ball(0.022, 0), C.ink, 0.38, 1.13, 0.09],
  ]);
}

export function character(type) {
  const look = { cook: [C.red, '#6b3d20'], kozak: [C.sun, '#3a2418'], babusia: ['#3f7f7a', '#cfc7c0'] }[type];
  const body = [
    [cyl(0.2, 0.33, 0.36, 12), look[0], 0, 0.28, 0], [cyl(0.325, 0.335, 0.05, 12), C.ink, 0, 0.13, 0], [cyl(0.17, 0.22, 0.28, 12), C.cream, 0, 0.55, 0],
    [box(0.1, 0.22, 0.03), C.red, 0, 0.56, 0.195, { r: [-0.15, 0, 0] }], [cyl(0.215, 0.22, 0.05, 12), type === 'cook' ? C.sun : C.red, 0, 0.45, 0],
  ];
  const head = [
    [ball(0.27, 2), C.skin, 0, 0, 0], [ball(0.035), C.ink, 0.1, 0.02, 0.25], [ball(0.035), C.ink, -0.1, 0.02, 0.25], [ball(0.045), '#ee9c86', 0.17, -0.07, 0.19], [ball(0.045), '#ee9c86', -0.17, -0.07, 0.19], [ball(0.035), '#e5a67e', 0, -0.04, 0.27],
  ];
  if (type === 'cook') {
    head.push([ball(0.285, 2), look[1], 0, 0.045, -0.045]);
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) head.push([ball(0.075), look[1], s * 0.24, -0.12 - i * 0.1, -0.06]);
    for (let i = 0; i < 11; i++) { const a = i / 11 * Math.PI * 2; head.push(flower(Math.sin(a) * 0.25, 0.17, Math.cos(a) * 0.25 - 0.02, [C.red, C.sun, C.cream][i % 3], 0.85, [Math.cos(a) * 0.7, 0, -Math.sin(a) * 0.7])); }
    for (const s of [-1, 1]) head.push([box(0.05, 0.4, 0.02), s > 0 ? C.sun : C.red, s * 0.09, -0.1, -0.33, { r: [0.15, 0, s * 0.1] }]);
  } else if (type === 'kozak') {
    for (const s of [-1, 1]) head.push([ball(0.07), look[1], s * 0.08, -0.1, 0.25, { s: [1.5, 0.6, 0.7] }], [ball(0.05), look[1], s * 0.18, -0.16, 0.22, { s: [0.7, 1.5, 0.7] }], [box(0.09, 0.025, 0.03), look[1], s * 0.1, 0.1, 0.24]);
    head.push([ball(0.1), look[1], 0, 0.27, 0, { s: [1, 0.7, 1.2] }], [ball(0.07), look[1], 0.1, 0.27, 0.08, { s: [1.3, 0.7, 1] }], [ball(0.06), look[1], 0.21, 0.19, 0.1, { s: [0.8, 1.4, 0.8] }]);
  } else {
    head.push([ball(0.31, 2), C.red, 0, 0.05, -0.06], [cyl(0.02, 0.1, 0.14, 5), C.red, 0, -0.26, 0.17], [ball(0.07), look[1], 0, 0.17, 0.2, { s: [2, 0.6, 0.8] }]);
    for (let i = 0; i < 5; i++) head.push(flower(Math.sin(i * 1.257) * 0.16, 0.32 - (i % 2) * 0.03, Math.cos(i * 1.257) * 0.16 - 0.06, C.sun, 0.5));
  }
  const root = new T.Group(), inner = new T.Group();
  const part = (g, x, y, z) => { const m = mesh(g); m.position.set(x, y, z); inner.add(m); return m; };
  const hand = build([[ball(0.085), C.skin], [cyl(0.085, 0.07, 0.09, 8), C.cream, 0, 0.08, 0], [cyl(0.09, 0.09, 0.03, 8), C.red, 0, 0.05, 0]]);
  const foot = build([[ball(0.1), type === 'babusia' ? C.woodDark : C.red, 0, 0, 0.03, { s: [0.9, 0.8, 1.3] }]]);
  const rig = {
    root, inner, body: part(build(body), 0, 0, 0), head: part(build(head), 0, 0.89, 0),
    hands: [part(hand, 0.27, 0.48, 0.06), part(hand, -0.27, 0.48, 0.06)], feet: [part(foot, 0.11, 0.07, 0), part(foot, -0.11, 0.07, 0)],
  };
  root.add(inner);
  return rig;
}
