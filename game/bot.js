// Walks a chef around the kitchen: for click-to-move, and for the bot that cooks on the title screen.
import { COLS, ROWS } from './rules.js';

const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]];

function route(game, from, st) {
  const open = (x, z) => x > 0 && x < COLS - 1 && z > 0 && z < ROWS && !game.grid[z][x];
  const reach = st.floor ? 0 : 1;
  const isGoal = ([x, z]) => Math.abs(x - Math.round(st.x)) + Math.abs(z - Math.round(st.z)) === reach;
  const queue = [[from]], seen = new Set([from.join()]);
  while (queue.length) {
    const path = queue.shift(), [x, z] = path.at(-1);
    if (isGoal([x, z])) return path;
    for (const [dx, dz] of SIDES) {
      const key = [x + dx, z + dz].join();
      if (open(x + dx, z + dz) && !seen.has(key)) { seen.add(key); queue.push([...path, [x + dx, z + dz]]); }
    }
  }
  return null;
}

// Direction to walk in to reach a station, or a spot on the floor ({ x, z, floor: true }). Null if unreachable.
export function steer(game, chef, st) {
  const path = route(game, [Math.round(chef.x), Math.round(chef.z)], st);
  if (!path) return null;
  const here = path[0], next = path[1];
  const centred = st.floor || Math.hypot(chef.x - here[0], chef.z - here[1]) < 0.3;
  const [tx, tz] = next || (centred ? [st.x, st.z] : here);
  const dx = tx - chef.x, dz = tz - chef.z, d = Math.hypot(dx, dz) || 1;
  return { x: dx / d, z: dz / d };
}

export class Bot {
  constructor(pace = 0.3) { this.pace = pace; this.pause = 0; }

  input(game, chef, dt) {
    this.pause -= dt;
    const still = { x: 0, z: 0, act: false };
    const step = game.nextStep(chef);
    if (!step || this.pause > 0) return still;
    if (chef.target === step.st) {
      if (step.wait) return still;
      this.pause = this.pace;
      return { ...still, act: true };
    }
    return { ...still, ...steer(game, chef, step.st) };
  }
}
