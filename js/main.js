import * as THREE from 'three';
import { createPicker } from './picker.js';
import { createLeviathan } from './leviathan.js';
import { aenima, secrets, apollo } from './worlds-c.js';
import { skye, lateralus, bluerecord } from './worlds-e.js';
import { deloused, blackwater } from './worlds-d.js';

// Each disc's world: how to build it, the colour the screen fades through, and its caption.
const WORLDS = {
  lateralus: { make: lateralus, fade: '#020102', note: 'A 3D scene after Alex Grey\u2019s cover art.' },
  aenima: { make: aenima, fade: '#010204', note: 'A 3D scene after Cam de Leon\u2019s cover art.' },
  secrets: { make: secrets, fade: '#030303', note: 'A 3D scene after the album cover.' },
  apollo: { make: apollo, fade: '#000000', note: 'A 3D scene after the album cover.' },
  leviathan: { make: createLeviathan, fade: '#0a0304', note: 'A 3D scene after Paul Romano\u2019s cover painting.' },
  skye: { make: skye, fade: '#020204', note: 'A 3D scene after Paul Romano\u2019s cover painting.' },
  deloused: { make: deloused, fade: '#0a0907', note: 'A 3D scene after Storm Thorgerson\u2019s cover.' },
  blackwater: { make: blackwater, fade: '#1c1e1f', note: 'A 3D scene after Travis Smith\u2019s cover art.' },
  bluerecord: { make: bluerecord, fade: '#041225', note: 'A 3D scene after John Dyer Baizley\u2019s cover painting.' },
};
const built = {};

const $ = id => document.getElementById(id);
const canvas = $('gl'), pickerUI = $('picker'), worldUI = $('world'), fade = $('fade');
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
} catch (e) {
  $('fail').hidden = false;
  pickerUI.classList.add('off');
  throw e;
}
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

let mode = 'picker'; // picker | opening | world | closing
const picker = createPicker(renderer, canvas, { onOpen: open, reduced });
let world = null;

function size() {
  const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
  renderer.setSize(w, h, false);
  picker.resize(w, h);
  for (const k in built) built[k].resize(w, h);
}
const ro = new ResizeObserver(size);
ro.observe(canvas);
size();

function build(id) {
  if (!built[id]) {
    const w = WORLDS[id].make(renderer, canvas, { reduced });
    w.resize(canvas.clientWidth || innerWidth, canvas.clientHeight || innerHeight);
    w.warm();
    built[id] = w;
  }
  return built[id];
}
// Build the first world after the shelf is on screen, so the first paint is quick.
setTimeout(() => build('leviathan'), 250);

const wait = ms => new Promise(r => setTimeout(r, ms));
async function open(item) {
  if (mode !== 'picker') return;
  mode = 'opening';
  pickerUI.classList.add('off');
  fade.style.background = WORLDS[item.id].fade;
  $('w-name').textContent = item.name;
  $('w-by').textContent = `${item.artist}, ${item.year}`;
  $('w-note').textContent = WORLDS[item.id].note;
  const dur = reduced ? 500 : 1900;
  picker.startOpen(dur / 1000);
  await wait(dur - 850);
  fade.style.transitionDuration = '.8s';
  fade.classList.add('on');
  await wait(870);
  world = build(item.id);
  await wait(30);
  mode = 'world';
  picker.setActive(false);
  picker.resetOpen();
  world.enter();
  worldUI.classList.remove('off');
  worldUI.setAttribute('aria-hidden', 'false');
  pickerUI.setAttribute('aria-hidden', 'true');
  fade.style.transitionDuration = '1.8s';
  fade.classList.remove('on');
  $('back').focus({ preventScroll: true });
}
async function close() {
  if (mode !== 'world') return;
  mode = 'closing';
  worldUI.classList.add('off');
  fade.style.background = '#e7e7e4';
  fade.style.transitionDuration = '.55s';
  fade.classList.add('on');
  await wait(600);
  world.leave();
  picker.setActive(true);
  mode = 'picker';
  worldUI.setAttribute('aria-hidden', 'true');
  pickerUI.setAttribute('aria-hidden', 'false');
  pickerUI.classList.remove('off');
  fade.style.transitionDuration = '.7s';
  fade.classList.remove('on');
  canvas.focus({ preventScroll: true });
}
$('back').addEventListener('click', close);
addEventListener('keydown', e => { if (e.key === 'Escape') close(); });

const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05);
  if (mode === 'picker' || mode === 'opening') { picker.update(dt); picker.render(); }
  else if (world) { world.update(dt); world.render(); }
});

// A link ending in #<album id> opens straight into that world.
const want = location.hash.slice(1);
if (WORLDS[want]) setTimeout(() => { const it = picker.select(want); if (it) open(it); }, 600);
