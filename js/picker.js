import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// The shelf. Every disc opens into its own world.
const ITEMS = [
  { id: 'lateralus', cover: './art/lateralus.jpg', name: 'Lateralus', artist: 'Tool', year: 2001, color: '#6d7078' },
  { id: 'aenima', cover: './art/aenima.jpg', name: '\u00c6nima', artist: 'Tool', year: 1996, color: '#f4f6f8', frosted: true },
  { id: 'secrets', cover: './art/secrets.jpg', name: 'In Keeping Secrets', artist: 'Coheed and Cambria', year: 2003, color: '#3d3bd6' },
  { id: 'apollo', cover: './art/apollo.jpg', name: 'Good Apollo IV', artist: 'Coheed and Cambria', year: 2005, color: '#e8342a' },
  { id: 'leviathan', cover: './art/leviathan.jpg', name: 'Leviathan', artist: 'Mastodon', year: 2004, color: '#ff6a13' },
  { id: 'skye', cover: './art/skye.jpg', name: 'Crack the Skye', artist: 'Mastodon', year: 2009, color: '#7b4dff' },
  { id: 'deloused', cover: './art/deloused.jpg', name: 'De-Loused', artist: 'The Mars Volta', year: 2003, color: '#ffd21f' },
  { id: 'blackwater', cover: './art/blackwater.jpg', name: 'Blackwater Park', artist: 'Opeth', year: 2001, color: '#1fb56c' },
  { id: 'bluerecord', cover: './art/bluerecord.jpg', name: 'Blue Record', artist: 'Baroness', year: 2009, color: '#1a9fe0' },
];
const START = ITEMS.findIndex(i => i.id === 'leviathan');
const HAND = '"Reenie Beanie","Segoe Script","Bradley Hand","Comic Sans MS",cursive';
const W = 1.42, H = 1.25, D = 0.1, R = 0.56;
const WHITE = new THREE.Color('#ffffff');
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const ease = t => t * t * (3 - 2 * t);
const easeIO = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

function rng(seed) { let s = seed; return () => (s = s * 16807 % 2147483647) / 2147483647; }

function drawLabel(cv, item, idx) {
  const g = cv.getContext('2d'), S = cv.width, c = S / 2, r = rng(idx * 97 + 13);
  g.clearRect(0, 0, S, S);
  if (item.img) {
    // the album's own cover, printed across the disc
    const iw = item.img.width, ih = item.img.height, m = Math.min(iw, ih);
    g.drawImage(item.img, (iw - m) / 2, (ih - m) / 2, m, m, 0, 0, S, S);
  } else if (item.cover) {
    // A painted label: amber sky, pale sun, a fluke going under, rows of swell.
    const sky = g.createLinearGradient(0, 0, 0, S);
    sky.addColorStop(0, '#f3a43a'); sky.addColorStop(.5, '#e2702a'); sky.addColorStop(1, '#7a2a14');
    g.fillStyle = sky; g.fillRect(0, 0, S, S);
    g.fillStyle = '#fbe9bf'; g.beginPath(); g.arc(c, S * .3, S * .2, 0, 7); g.fill();
    g.fillStyle = '#0c3236';
    g.beginPath();
    g.moveTo(c - 16, S * .52); g.bezierCurveTo(c - 14, S * .36, c - 60, S * .25, c - 128, S * .2);
    g.bezierCurveTo(c - 80, S * .17, c - 26, S * .2, c, S * .27);
    g.bezierCurveTo(c + 26, S * .2, c + 80, S * .17, c + 128, S * .2);
    g.bezierCurveTo(c + 60, S * .25, c + 14, S * .36, c + 16, S * .52); g.fill();
    const tones = ['#14575a', '#0f4649', '#0b3639', '#08282b'];
    for (let row = 0; row < 4; row++) {
      const y = S * (.5 + row * .13), w = 74 - row * 4, off = row % 2 ? w / 2 : 0;
      g.fillStyle = tones[row]; g.strokeStyle = '#f3e6c8'; g.lineWidth = 3.5;
      g.beginPath(); g.moveTo(0, S);
      for (let x = -w + off; x < S + w; x += w) { g.lineTo(x, y); g.quadraticCurveTo(x + w / 2, y - w * .62, x + w, y); }
      g.lineTo(S, S); g.closePath(); g.fill();
      g.beginPath();
      for (let x = -w + off; x < S + w; x += w) { g.moveTo(x, y); g.quadraticCurveTo(x + w / 2, y - w * .62, x + w, y); }
      g.stroke();
    }
    g.save(); g.translate(c, S * .835); g.rotate(-.05);
    g.font = `${S * .2}px ${HAND}`; g.textAlign = 'center'; g.fillStyle = '#fbf0d6';
    g.fillText('Leviathan', 0, 0); g.restore();
  } else {
    // A blank CD-R: brushed silver with a marker scrawl.
    const base = g.createRadialGradient(c, c, S * .1, c, c, S * .5);
    base.addColorStop(0, '#f1f2f4'); base.addColorStop(.6, '#d9dbe0'); base.addColorStop(1, '#c3c6cd');
    g.fillStyle = base; g.fillRect(0, 0, S, S);
    g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 1;
    for (let i = 0; i < 46; i++) { g.beginPath(); g.arc(c, c, S * (.13 + i * .008), 0, 7); g.globalAlpha = .25 + r() * .5; g.stroke(); }
    g.globalAlpha = 1;
    g.save(); g.translate(c + (r() - .5) * 20, S * .31); g.rotate((r() - .5) * .28);
    g.textAlign = 'center'; g.fillStyle = '#17171c';
    let fs = S * .2; g.font = `${fs}px ${HAND}`;
    const mw = g.measureText(item.name).width; if (mw > S * .62) { fs *= S * .62 / mw; g.font = `${fs}px ${HAND}`; }
    g.fillText(item.name, 0, 0);
    const tw = Math.min(g.measureText(item.name).width, S * .6);
    g.strokeStyle = '#17171c'; g.lineWidth = 5; g.lineCap = 'round';
    g.beginPath(); g.moveTo(-tw / 2, 22); g.quadraticCurveTo(0, 30 + r() * 14, tw / 2 + 12, 16); g.stroke();
    g.restore();
    g.save(); g.translate(c, S * .8); g.rotate((r() - .5) * .12);
    g.font = `${S * .105}px ${HAND}`; g.textAlign = 'center'; g.fillStyle = '#17171c';
    g.fillText(item.artist, 0, 0); g.restore();
  }
  // Hub: stacking ring and clear centre.
  g.fillStyle = item.cover ? 'rgba(20,10,5,.82)' : 'rgba(150,154,162,.9)';
  g.beginPath(); g.arc(c, c, S * .122, 0, 7); g.fill();
  g.fillStyle = 'rgba(235,238,242,.92)'; g.beginPath(); g.arc(c, c, S * .1, 0, 7); g.fill();
  g.strokeStyle = 'rgba(120,124,132,.8)'; g.lineWidth = 2;
  g.beginPath(); g.arc(c, c, S * .1, 0, 7); g.stroke();
  g.beginPath(); g.arc(c, c, S * .078, 0, 7); g.stroke();
}

export function createPicker(renderer, canvas, { onOpen, reduced }) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#e7e7e4');
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.03).texture;
  scene.environmentIntensity = 0.95;
  pmrem.dispose();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  const key = new THREE.DirectionalLight(0xffffff, 1.6); key.position.set(-3, 6, 7); scene.add(key);
  const rim = new THREE.DirectionalLight(0xffffff, .6); rim.position.set(5, 2, -4); scene.add(rim);

  // Soft contact shadow, one texture shared by every case.
  const sc = document.createElement('canvas'); sc.width = sc.height = 128;
  { const g = sc.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(20,20,24,.55)'); gr.addColorStop(.5, 'rgba(20,20,24,.2)'); gr.addColorStop(1, 'rgba(20,20,24,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128); }
  const shadowTex = new THREE.CanvasTexture(sc);
  const shadowGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);

  const shellGeo = new RoundedBoxGeometry(W, H, D, 4, 0.022);
  const hingeGeo = new RoundedBoxGeometry(0.115, H * .985, D * 1.04, 3, 0.02);
  const trayGeo = new RoundedBoxGeometry(W - .17, H - .05, 0.014, 2, 0.006);
  const discShape = new THREE.Shape(); discShape.absarc(0, 0, R, 0, Math.PI * 2, false);
  const hole = new THREE.Path(); hole.absarc(0, 0, 0.07, 0, Math.PI * 2, true); discShape.holes.push(hole);
  const discGeo = new THREE.ExtrudeGeometry(discShape, { depth: 0.012, bevelEnabled: false, curveSegments: 72 }).translate(0, 0, -0.006);
  const rimMat = new THREE.MeshPhysicalMaterial({ color: 0xdfe3ea, metalness: 1, roughness: .2, transmission: 0 });

  // Reflections only, added over the tinted shell, so the plastic keeps its shine at any opacity.
  const glossMat = new THREE.MeshPhysicalMaterial({ color: 0x000000, roughness: .04, metalness: 0, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, envMapIntensity: 1.5 });
  const root = new THREE.Group(); scene.add(root);
  const cases = ITEMS.map((item, i) => {
    const tint = new THREE.Color(item.color);
    const slot = new THREE.Group(), tilt = new THREE.Group(); slot.add(tilt); root.add(slot);
    const shell = new THREE.Mesh(shellGeo, new THREE.MeshPhysicalMaterial({
      color: item.frosted ? new THREE.Color('#f6f8fa') : tint, transparent: true, opacity: .8, depthWrite: false,
      roughness: item.frosted ? .7 : .12, metalness: 0, envMapIntensity: item.frosted ? .6 : 1,
    }));
    shell.renderOrder = 2;
    const gloss = new THREE.Mesh(shellGeo, glossMat); gloss.scale.setScalar(1.002); gloss.renderOrder = 3; tilt.add(gloss);
    shell.userData.index = i; tilt.add(shell);
    const hinge = new THREE.Mesh(hingeGeo, new THREE.MeshPhysicalMaterial({
      color: tint.clone().multiplyScalar(item.frosted ? .92 : .78), roughness: .4, transparent: true, opacity: .8, depthWrite: false }));
    hinge.renderOrder = 1;
    hinge.position.x = -W / 2 + .058; tilt.add(hinge);
    const tray = new THREE.Mesh(trayGeo, new THREE.MeshStandardMaterial({
      color: item.frosted ? new THREE.Color('#dfe3e8') : tint.clone().lerp(new THREE.Color('#101014'), .18), roughness: .45, metalness: .05 }));
    tray.position.set(.075, 0, -D / 2 + .016); tilt.add(tray);

    const cv = document.createElement('canvas'); cv.width = cv.height = 512;
    drawLabel(cv, item, i);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    tex.repeat.set(1 / (2 * R), 1 / (2 * R)); tex.offset.set(.5, .5);
    const face = new THREE.MeshPhysicalMaterial(item.cover
      ? { map: tex, metalness: .15, roughness: .38, clearcoat: 1, clearcoatRoughness: .12, iridescence: .35, iridescenceIOR: 1.5 }
      : { map: tex, metalness: .9, roughness: .26, iridescence: 1, iridescenceIOR: 1.7, iridescenceThicknessRange: [180, 760] });
    const disc = new THREE.Mesh(discGeo, [face, rimMat]);
    disc.position.set(.075, 0, 0); tilt.add(disc);

    if (item.cover) { const im = new Image(); im.onload = () => { item.img = im; drawLabel(cv, item, i); tex.needsUpdate = true; }; im.src = item.cover; }
    if (item.cover) new THREE.TextureLoader().load(item.cover, t => {
      t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
      const insert = new THREE.Mesh(new THREE.PlaneGeometry(1.225, 1.205), new THREE.MeshStandardMaterial({ map: t, roughness: .55, metalness: 0 }));
      insert.position.set(.078, 0, D / 2 - .012); tilt.add(insert);
    });
    const shadow = new THREE.Mesh(shadowGeo, new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, toneMapped: false }));
    shadow.position.y = -H / 2 - .012; slot.add(shadow);
    return { item, slot, tilt, shell, disc, shadow, tex, cv, tint, lift: 0, shake: 0 };
  });
  const redraw = () => cases.forEach((c, i) => { drawLabel(c.cv, c.item, i); c.tex.needsUpdate = true; });
  if (document.fonts?.load) Promise.all([document.fonts.load(`80px "Reenie Beanie"`), document.fonts.ready]).then(redraw, () => {});

  // ---- DOM: names row, ticks, hint ----
  const namesEl = document.getElementById('names'), ticksEl = document.getElementById('ticks');
  const hintEl = document.getElementById('hint'), openEl = document.getElementById('open'), dot = ticksEl.querySelector('i');
  const nameBtns = ITEMS.map((it, i) => {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = it.name;
    b.addEventListener('click', () => go(i)); namesEl.append(b); return b;
  });
  const tickBtns = ITEMS.map((it, i) => {
    const b = document.createElement('button'); b.type = 'button'; b.setAttribute('aria-label', it.name);
    b.addEventListener('click', () => go(i)); ticksEl.append(b); return b;
  });
  let centers = [], tickW = 34;
  function measure() {
    centers = nameBtns.map(b => b.offsetLeft + b.offsetWidth / 2);
    tickW = tickBtns[0].offsetWidth || 34;
  }

  // ---- state ----
  let pos = START, target = START, shown = -1, active = true;
  let drag = null, hover = -1, px = 0, py = 0, time = 0;
  let openIdx = START, opening = 0, openDur = 1.9, openT = 0, lookY = .5;
  const go = i => { target = clamp(Math.round(i), 0, ITEMS.length - 1); };
  function tryOpen() {
    const c = cases[Math.round(pos)];
    openIdx = Math.round(pos); target = openIdx; onOpen(c.item);
  }
  openEl.addEventListener('click', tryOpen);

  function showSelected(i) {
    shown = i;
    nameBtns.forEach((b, k) => { b.classList.toggle('on', k === i); if (k === i) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
    const it = ITEMS[i];
    hintEl.textContent = `${it.artist}, ${it.year}. Pick a disc to open it.`;
    openEl.textContent = `Open ${it.name}`;
    openEl.setAttribute('aria-disabled', 'false');
  }

  // ---- pointer ----
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const shells = cases.map(c => c.shell);
  function pick(e) {
    const r = canvas.getBoundingClientRect();
    ndc.set((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(shells, false)[0];
    return hit ? hit.object.userData.index : -1;
  }
  canvas.addEventListener('pointerdown', e => {
    if (!active || opening) return;
    drag = { x: e.clientX, start: pos, moved: 0, last: e.clientX, v: 0, t: performance.now() };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', e => {
    if (!active) return;
    const r = canvas.getBoundingClientRect();
    px = (e.clientX - r.left) / r.width * 2 - 1; py = (e.clientY - r.top) / r.height * 2 - 1;
    if (drag) {
      const per = clamp(r.width * .13, 70, 170), now = performance.now();
      drag.moved = Math.max(drag.moved, Math.abs(e.clientX - drag.x));
      drag.v = (e.clientX - drag.last) / Math.max(now - drag.t, 1); drag.last = e.clientX; drag.t = now;
      pos = clamp(drag.start - (e.clientX - drag.x) / per, -.35, ITEMS.length - .65); target = pos;
    } else if (e.pointerType === 'mouse') {
      hover = opening ? -1 : pick(e); canvas.style.cursor = hover >= 0 ? 'pointer' : 'grab';
    }
  });
  const up = e => {
    if (!drag) return;
    const d = drag; drag = null;
    if (d.moved < 6) {
      const i = pick(e);
      if (i < 0) return go(Math.round(pos));
      if (i === Math.round(pos)) tryOpen(); else go(i);
    } else go(pos - d.v * .25);
  };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', () => { if (drag) { drag = null; go(pos); } });
  canvas.addEventListener('pointerleave', () => { hover = -1; });
  let wheelAcc = 0, wheelT = 0;
  canvas.addEventListener('wheel', e => {
    if (!active || opening) return;
    e.preventDefault();
    const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    const now = performance.now(); if (now - wheelT > 300) wheelAcc = 0; wheelT = now;
    wheelAcc += d;
    if (Math.abs(wheelAcc) > 60) { go(target + Math.sign(wheelAcc)); wheelAcc = 0; }
  }, { passive: false });
  addEventListener('keydown', e => {
    if (!active || opening) return;
    if (e.key === 'ArrowRight') { go(target + 1); e.preventDefault(); }
    else if (e.key === 'ArrowLeft') { go(target - 1); e.preventDefault(); }
    else if (e.key === 'Enter' && (document.activeElement === canvas || document.activeElement === document.body)) tryOpen();
  });

  const camPoint = new THREE.Vector3(), tmp = new THREE.Vector3(), fwd = new THREE.Vector3();
  let camDist = 8.8;
  function resize(w, h) {
    const a = w / h;
    camera.aspect = a;
    camDist = Math.max(8.8, 1.75 / (a * Math.tan(THREE.MathUtils.degToRad(15))));
    lookY = h < 620 ? .42 : .5;
    camera.position.set(0, 1.0, camDist);
    camera.lookAt(0, lookY, 0);
    camera.updateProjectionMatrix();
    measure();
  }

  function update(dt) {
    time += dt;
    if (!drag) pos += (target - pos) * (1 - Math.exp(-dt * 9));
    const sel = clamp(Math.round(pos), 0, ITEMS.length - 1);
    if (sel !== shown) showSelected(sel);
    if (!centers.length || !centers[centers.length - 1]) measure();
    const p = clamp(pos, 0, ITEMS.length - 1), i0 = Math.floor(p), i1 = Math.min(i0 + 1, ITEMS.length - 1);
    const cx = centers[i0] + (centers[i1] - centers[i0]) * (p - i0);
    namesEl.style.transform = `translateX(${(namesEl.parentElement.clientWidth / 2 - cx).toFixed(1)}px)`;
    dot.style.transform = `translateX(${((p + .5) * tickW).toFixed(1)}px)`;

    if (opening) openT = Math.min(openT + dt / openDur, 1);
    const flyOut = opening ? easeIO(clamp(openT / .5, 0, 1)) : 0;

    cases.forEach((c, i) => {
      const d = i - pos, ad = Math.abs(d), s = Math.sign(d), f = ease(clamp(ad, 0, 1));
      const scale = 1.36 - .36 * f;
      c.lift += ((hover === i && ad > .5 ? 1 : 0) - c.lift) * (1 - Math.exp(-dt * 12));
      c.shake *= Math.exp(-dt * 4.5);
      const bob = reduced ? 0 : Math.sin(time * 1.1) * .018 * (1 - f);
      c.slot.position.set(s * (f * 1.34 + Math.max(ad - 1, 0) * .3) + s * flyOut * (5 + ad), 0, (1 - f) * .55 - Math.max(ad - 1, 0) * .06);
      c.tilt.position.y = (scale - 1) * H / 2 + (1 - f) * .09 + bob + c.lift * .07;
      c.tilt.scale.setScalar(scale);
      c.shell.material.opacity = c.item.frosted ? .86 - .4 * (1 - f) : .84 - (c.item.cover ? .74 : .6) * (1 - f);
      if (c.item.cover) c.shell.material.color.copy(c.tint).lerp(WHITE, (1 - f) * .8);
      c.tilt.rotation.set(
        (1 - f) * (py * -.1 + .02),
        -s * f * 1.37 + (1 - f) * (px * .24 + Math.sin(time * .7) * (reduced ? 0 : .035)) + Math.sin(time * 34) * c.shake * .09,
        0);
      const foot = Math.abs(Math.cos(c.tilt.rotation.y)) * W * scale;
      c.shadow.scale.set(foot + .34, 1, .62 + .2 * (1 - f));
      c.shadow.material.opacity = (.62 - .2 * (1 - f)) * (1 - flyOut);
    });

    // Opening: the disc lifts out of its case, turns to the camera and spins towards it.
    const c = cases[openIdx];
    if (opening) {
      const a = easeIO(clamp(openT / .34, 0, 1)), b = easeIO(clamp((openT - .26) / .74, 0, 1));
      camera.getWorldDirection(fwd);
      camPoint.copy(camera.position).addScaledVector(fwd, 1.25);
      c.tilt.updateWorldMatrix(true, false);
      tmp.copy(camPoint); c.tilt.worldToLocal(tmp);
      c.disc.position.set(.075 + (tmp.x - .075) * b, 1.36 * a + (tmp.y - 1.36 * a) * b, tmp.z * b);
      c.disc.rotation.z = -b * b * 9;
    }
  }

  return {
    update, resize,
    render() { renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1; renderer.render(scene, camera); },
    startOpen(d) { opening = 1; openT = 0; openDur = d; hover = -1; canvas.style.cursor = 'default'; },
    resetOpen() { opening = 0; openT = 0; const c = cases[openIdx]; c.disc.position.set(.075, 0, 0); c.disc.rotation.z = 0; },
    select(id) { const i = ITEMS.findIndex(x => x.id === id); if (i < 0) return null; pos = target = openIdx = i; return ITEMS[i]; },
    setActive(v) { active = v; drag = null; canvas.style.cursor = v ? 'grab' : 'default'; },
  };
}
