"use strict";
const $ = (i) => document.getElementById(i);
const { SIZE, LEVELS, CELL, makeWorld, blocked, canStep, segment, findPath } = Sim;
const HALF = (SIZE - 1) / 2;
const v3 = (p) => new THREE.Vector3(p.x - HALF, p.y, p.z - HALF);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 500);
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
$("view").appendChild(renderer.domElement);
scene.add(new THREE.HemisphereLight(0xffffff, 0x446688, 1));
const sun = new THREE.DirectionalLight(0xffffff, 0.5);
sun.position.set(10, 20, 5);
scene.add(sun);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(SIZE, SIZE), new THREE.MeshLambertMaterial({ color: 0xb9cdd9 }));
ground.rotation.x = -Math.PI / 2;
scene.add(ground, new THREE.GridHelper(SIZE, SIZE, 0x6f8ca3, 0x8fa8ba));

const cube = new THREE.BoxGeometry(1, 1, 1);
const mat = (color, opacity = 1) => new THREE.MeshLambertMaterial({ color, opacity, transparent: opacity < 1 });
const buildingMat = mat(0x49688a), noflyMat = mat(0xd0237a, 0.4), moverMat = mat(0x8a3ffc);
function box(x, z, h, m, w = 1) {
  const b = new THREE.Mesh(cube, m);
  b.scale.set(w * 0.95, h, w * 0.95);
  b.position.set(x - HALF + (w - 1) / 2, h / 2, z - HALF + (w - 1) / 2);
  return b;
}

const world = makeWorld();
const buildings = new THREE.Group();
scene.add(buildings);
function drawWorld() {
  buildings.clear();
  world.height.forEach((h, i) => {
    const x = i % SIZE, z = Math.floor(i / SIZE);
    const isMover = mover.on && x >= mover.x && x < mover.x + 2 && z >= mover.z && z < mover.z + 2;
    if (h && !isMover) buildings.add(box(x, z, h, h === LEVELS ? noflyMat : buildingMat));
  });
  if (mover.on) buildings.add(box(mover.x, mover.z, 5, moverMat, 2));
}

const drone = new THREE.Group();
const orange = mat(0xff7a1a), dark = mat(0x10263f);
const body = new THREE.Mesh(cube, orange);
body.scale.set(0.3, 0.2, 0.6);
drone.add(body);
for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
  const rotor = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.05, 12), dark);
  rotor.position.set(x * 0.35, 0.12, z * 0.35);
  drone.add(rotor);
}
scene.add(drone);
const startMark = new THREE.Mesh(new THREE.SphereGeometry(0.4), mat(0x16a36a));
const goalMark = new THREE.Mesh(new THREE.SphereGeometry(0.4), mat(0xe63946));
const line = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xe8590c }));
const arrow = new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 9, -HALF), 3, 0x10263f, 1, 0.7);
scene.add(startMark, goalMark, line, arrow);

let start = { x: 2, y: 1, z: 2 }, goal = { x: 21, y: 1, z: 21 };
let pos, last, route, used, flying, noPath;
const mover = { on: false, x: 2, z: 11, step: 1, timer: 0 };
const wind = () => ({ speed: +$("ws").value, dir: +$("wd").value });

// Keep the current leg when it is still safe, otherwise turn back to the previous point.
function replan() {
  let next = route[0] || last;
  if (!canStep(world, last, next)) [last, next] = [next, last];
  const path = findPath(world, next, goal, wind());
  noPath = !path;
  route = path || [next];
  line.geometry.dispose();
  line.geometry = new THREE.BufferGeometry().setFromPoints([v3(pos), ...route.map(v3)]);
}

function reset() {
  pos = { ...start }; last = { ...start }; route = []; used = 0; flying = false;
  drone.rotation.set(0, 0, 0);
  startMark.position.copy(v3(start)); goalMark.position.copy(v3(goal));
  replan();
}

// True if the cell column is in use by the drone's current leg, the start or the target.
function reserved(x, z) {
  const b = route[0] || last;
  const inLeg = x >= Math.min(last.x, b.x) && x <= Math.max(last.x, b.x) &&
    z >= Math.min(last.z, b.z) && z <= Math.max(last.z, b.z);
  return inLeg || [start, goal].some((p) => p.x === x && p.z === z);
}

const moverCells = (x, z) => [[x, z], [x + 1, z], [x, z + 1], [x + 1, z + 1]];
let underMover = [];
function liftMover() {
  underMover.forEach(([x, z, h]) => { world.height[x + z * SIZE] = h; });
  underMover = [];
}
function placeMover(x, z) {
  liftMover();
  mover.x = x; mover.z = z;
  underMover = moverCells(x, z).map(([a, b]) => [a, b, world.height[a + b * SIZE]]);
  underMover.forEach(([a, b, h]) => { world.height[a + b * SIZE] = Math.max(h, 5); });
}
function moveObstacle(dt) {
  mover.timer += dt;
  if (!mover.on || mover.timer < 0.8) return;
  mover.timer = 0;
  if (mover.x + mover.step < 0 || mover.x + mover.step > SIZE - 2) mover.step *= -1;
  const x = mover.x + mover.step;
  if (moverCells(x, mover.z).some(([a, b]) => reserved(a, b))) return; // wait for the drone to pass
  placeMover(x, mover.z); drawWorld(); replan();
}

function edit(x, z) {
  if (x < 0 || x >= SIZE || z < 0 || z >= SIZE) return;
  const mode = $("mode").value, i = x + z * SIZE;
  if (underMover.some(([a, b]) => a === x && b === z)) return;
  if (mode === "start" || mode === "goal") {
    if (world.height[i]) return;
    if (mode === "start") { start = { x, y: 1, z }; reset(); }
    else { goal = { x, y: 1, z }; goalMark.position.copy(v3(goal)); replan(); }
  } else {
    if (!world.height[i] && reserved(x, z)) return;
    world.height[i] = world.height[i] ? 0 : mode === "nofly" ? LEVELS : 2 + ((x * 7 + z * 3) % 5);
    drawWorld(); replan();
  }
}

// Camera orbit, zoom and map clicks.
let yaw = 0.6, tilt = 0.85, radius = 36, drag = null;
const ray = new THREE.Raycaster(), mouse = new THREE.Vector2();
const el = renderer.domElement;
el.addEventListener("pointerdown", (e) => { drag = { x: e.clientX, y: e.clientY, moved: 0 }; el.setPointerCapture(e.pointerId); });
el.addEventListener("pointermove", (e) => {
  if (!drag) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  drag.x = e.clientX; drag.y = e.clientY; drag.moved += Math.abs(dx) + Math.abs(dy);
  yaw -= dx * 0.008;
  tilt = Math.min(1.5, Math.max(0.2, tilt + dy * 0.008));
});
el.addEventListener("pointercancel", () => { drag = null; });
el.addEventListener("pointerup", (e) => {
  const click = drag && drag.moved < 6;
  drag = null;
  if (!click) return;
  const r = el.getBoundingClientRect();
  mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(mouse, camera);
  const hit = ray.intersectObjects([ground, ...buildings.children])[0];
  if (!hit) return;
  const p = hit.point.clone();
  if (hit.object !== ground) p.addScaledVector(hit.face.normal, -0.05);
  edit(Math.round(p.x + HALF), Math.round(p.z + HALF));
});
el.addEventListener("wheel", (e) => { e.preventDefault(); radius = Math.min(70, Math.max(12, radius + e.deltaY * 0.03)); }, { passive: false });

$("fly").onclick = () => {
  if (used >= +$("bat").value || (!route.length && pos.x === goal.x && pos.y === goal.y && pos.z === goal.z)) reset();
  flying = !flying;
};
$("reset").onclick = reset;
$("ws").oninput = $("wd").oninput = replan;
$("moving").onchange = (e) => {
  if (e.target.checked) {
    if (moverCells(mover.x, mover.z).some(([a, b]) => reserved(a, b))) { e.target.checked = false; return; }
    mover.on = true; placeMover(mover.x, mover.z);
  } else { mover.on = false; liftMover(); }
  drawWorld(); replan();
};

function fly(dt) {
  let time = dt * 3; // playback speed
  while (flying && time > 0 && route.length) {
    const target = route[0], leg = segment(pos, target, wind());
    const t = leg.sec > 0 ? Math.min(1, time / leg.sec) : 1;
    used += leg.wh * t;
    time -= leg.sec * t;
    for (const k of ["x", "y", "z"]) pos[k] += (target[k] - pos[k]) * t;
    if (t === 1) { pos = { ...target }; last = target; route.shift(); }
  }
  if (flying && noPath && !route.length) used += 180 * time / 3600; // hovering
  if (used >= +$("bat").value) { used = +$("bat").value; flying = false; }
  if (!route.length && !noPath) flying = false;
}

function telemetry() {
  const w = wind(), cap = +$("bat").value;
  let from = pos, metres = 0, need = 0;
  for (const p of route) { const s = segment(from, p, w); metres += s.m; need += s.wh; from = p; }
  const next = route[0], s = next ? segment(pos, next, w) : { gs: 0, crab: 0 };
  const dx = next ? next.x - pos.x : 0, dy = next ? next.y - pos.y : 0, dz = next ? next.z - pos.z : 0;
  if (dx || dz) drone.rotation.y = Math.atan2(dx, dz);
  const set = (i, t) => { $(i).textContent = t; };
  set("wsv", w.speed); set("wdv", w.dir); set("batv", cap);
  set("alt", (pos.y * CELL).toFixed(0) + " m");
  set("spd", (flying ? s.gs : 0).toFixed(1) + " m/s");
  set("hdg", ((Math.atan2(dx, -dz) * 180 / Math.PI + 360) % 360).toFixed(0) + "°");
  set("pit", (Math.atan2(dy, Math.hypot(dx, dz)) * 180 / Math.PI).toFixed(0) + "°");
  set("crab", s.crab.toFixed(0) + "°");
  set("dist", noPath ? "no route" : metres.toFixed(0) + " m");
  set("left", (cap - used).toFixed(2) + " Wh (" + (100 * (cap - used) / cap).toFixed(0) + "%)");
  set("need", noPath ? "no route" : need.toFixed(2) + " Wh");
  set("status", noPath ? "No safe route. Remove an obstacle or move the target."
    : used >= cap ? "Battery empty. Reset the flight or add capacity."
    : need > cap - used ? "Warning: not enough battery to reach the target."
    : !route.length ? "Target reached."
    : flying ? "Flying. Add an obstacle to force a new route." : "Route ready.");
  $("fly").textContent = flying ? "Pause" : "Launch drone";
  const a = w.dir * Math.PI / 180;
  arrow.setDirection(new THREE.Vector3(Math.cos(a), 0, Math.sin(a)));
  arrow.visible = w.speed > 0;
}

// A small city to start with.
[[6,6,5],[7,6,5],[6,7,4],[11,9,7],[12,9,7],[11,10,7],[15,14,6],[16,14,6],[9,16,4],[10,16,4],[17,7,3],[18,17,5]]
  .forEach(([x, z, h]) => { world.height[x + z * SIZE] = h; });
[[13,13],[13,14],[14,13]].forEach(([x, z]) => { world.height[x + z * SIZE] = LEVELS; });
drawWorld();
reset();

function resize() {
  const w = $("view").clientWidth, h = $("view").clientHeight;
  renderer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener("resize", resize);
resize();

let before = performance.now();
function frame(now) {
  const dt = Math.min(0.05, Math.max(0, (now - before) / 1000));
  before = now;
  moveObstacle(dt);
  fly(dt);
  drone.position.copy(v3(pos));
  camera.position.set(radius * Math.cos(tilt) * Math.sin(yaw), radius * Math.sin(tilt), radius * Math.cos(tilt) * Math.cos(yaw));
  camera.lookAt(0, 1, 0);
  telemetry();
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
