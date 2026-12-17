// Pathfinding and flight model. No graphics here, so it can be tested with Node.
(function (root) {
  "use strict";
  const SIZE = 24, LEVELS = 8, CELL = 20;       // grid cells, altitude levels, metres per cell
  const AIRSPEED = 12, POWER = 180, CLIMB = 20; // m/s, W, extra W per m/s of climb

  const makeWorld = () => ({ height: new Array(SIZE * SIZE).fill(0) });
  const inside = (x, y, z) => x >= 0 && x < SIZE && y >= 0 && y < LEVELS && z >= 0 && z < SIZE;
  const blocked = (w, x, y, z) => y < w.height[x + z * SIZE];
  const id = (p) => p.x + SIZE * (p.z + SIZE * p.y);

  // A diagonal step is allowed only if every cell it could clip is free.
  function canStep(w, a, b) {
    for (const x of [a.x, b.x]) for (const y of [a.y, b.y]) for (const z of [a.z, b.z]) {
      if ((x !== b.x || y !== b.y || z !== b.z) && x === a.x && y === a.y && z === a.z) continue;
      if (!inside(x, y, z) || blocked(w, x, y, z)) return false;
    }
    return true;
  }

  // Time and energy for a straight leg, with the drone crabbing to cancel crosswind.
  function segment(a, b, wind) {
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
    const len = Math.hypot(dx, dy, dz);
    if (len === 0) return { m: 0, gs: 0, sec: 0, wh: 0, crab: 0 };
    const rad = wind.dir * Math.PI / 180;
    const wx = wind.speed * Math.cos(rad), wz = wind.speed * Math.sin(rad);
    const along = (dx * wx + dz * wz) / len;
    const cross = Math.sqrt(Math.max(0, wind.speed ** 2 - along ** 2));
    const gs = along + Math.sqrt(AIRSPEED ** 2 - cross ** 2);
    const m = len * CELL, sec = m / gs;
    const power = POWER + CLIMB * Math.max(0, (dy / len) * gs);
    return { m, gs, sec, wh: power * sec / 3600, crab: Math.asin(cross / AIRSPEED) * 180 / Math.PI };
  }

  // A* over 26 neighbours. Cost is battery energy, so the route responds to wind.
  function findPath(w, start, goal, wind) {
    const h = (p) => Math.hypot(p.x - goal.x, p.y - goal.y, p.z - goal.z) * CELL *
      POWER / ((AIRSPEED + wind.speed) * 3600);
    const heap = [], cost = new Map([[id(start), 0]]), from = new Map(), done = new Set();
    const push = (n) => {
      let i = heap.push(n) - 1;
      while (i > 0) {
        const up = (i - 1) >> 1;
        if (heap[up].f <= n.f) break;
        heap[i] = heap[up]; i = up;
      }
      heap[i] = n;
    };
    const pop = () => {
      const top = heap[0], last = heap.pop();
      if (heap.length) {
        let i = 0;
        for (;;) {
          let c = 2 * i + 1;
          if (c >= heap.length) break;
          if (c + 1 < heap.length && heap[c + 1].f < heap[c].f) c++;
          if (heap[c].f >= last.f) break;
          heap[i] = heap[c]; i = c;
        }
        heap[i] = last;
      }
      return top;
    };
    push({ p: start, f: h(start) });
    while (heap.length) {
      const p = pop().p, key = id(p);
      if (done.has(key)) continue;
      done.add(key);
      if (key === id(goal)) {
        const path = [p];
        for (let k = key; from.has(k); k = id(from.get(k))) path.unshift(from.get(k));
        return path;
      }
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
        if (!dx && !dy && !dz) continue;
        const n = { x: p.x + dx, y: p.y + dy, z: p.z + dz };
        if (!inside(n.x, n.y, n.z) || done.has(id(n)) || !canStep(w, p, n)) continue;
        const g = cost.get(key) + segment(p, n, wind).wh;
        if (g < (cost.has(id(n)) ? cost.get(id(n)) : Infinity)) {
          cost.set(id(n), g); from.set(id(n), p);
          push({ p: n, f: g + h(n) });
        }
      }
    }
    return null; // no route exists
  }

  const api = { SIZE, LEVELS, CELL, makeWorld, blocked, canStep, segment, findPath };
  if (typeof module !== "undefined") module.exports = api;
  else root.Sim = api;
})(this);
