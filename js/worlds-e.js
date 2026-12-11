import * as THREE from 'three';
import { makeKit, NOISE, TAU, rng, glow, points } from './kit.js';

const ADD = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false };
const loader = new THREE.TextureLoader();
const tex = (url, srgb = true) => { const t = loader.load(url); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };

// A figure lifted off the cover as a sculpted relief: the painting itself, cut to its outline and
// pushed out into depth, so it catches light and shifts against what is behind it.
export function relief(name, w, h, depth, seg = 180) {
  const map = tex(`./art/${name}.webp`), hm = tex(`./art/${name}-h.png`, false);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h, seg, Math.round(seg * h / w)), new THREE.MeshStandardMaterial({
    map, alphaTest: .5, displacementMap: hm, displacementScale: depth, bumpMap: hm, bumpScale: 2.5, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: .62,
    roughness: .55, metalness: .1, side: THREE.DoubleSide }));
  return m;
}

// ---------- Crack the Skye ----------
// The cover: a disc of pale concentric rings around a black triskelion sphere, a robed, crowned
// figure mirrored on each side holding a green orb, and a bear's head over a globe below, on black
// threaded with rainbow contour lines.
export function skye(renderer, canvas, o) {
  const k = makeKit(renderer, canvas, { ...o, bg: 0x020204, look: [0, -1.5, 0], radius: 27.5, el: .0, fov: 40, portrait: 1.6, yawRange: .7, pitchMin: -.3, pitchMax: .3,
    bloom: [.22, .6, .97], vignette: .5, exposure: 1, drift: .12, tone: THREE.NoToneMapping });
  const { scene } = k;
  scene.add(new THREE.AmbientLight(0xffffff, .5));
  const front = new THREE.DirectionalLight(0xfff2dd, 1.5); front.position.set(3, 6, 12); scene.add(front);
  // black ground of drifting rainbow contour lines
  const bu = { uTime: { value: 0 } };
  const back = new THREE.Mesh(new THREE.PlaneGeometry(120, 80), new THREE.ShaderMaterial({ uniforms: bu, fog: false,
    vertexShader: `varying vec2 vP; void main(){ vP=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `varying vec2 vP; uniform float uTime;${NOISE}
    void main(){ vec2 p=vP*.11; float v=fbm(p+vec2(uTime*.01,0.))+.35*fbm(p*2.3-vec2(0.,uTime*.013));
      float l=abs(fract(v*16.)-.5); float line=smoothstep(.09,.02,l);
      vec3 hue=.5+.5*cos(6.2831*(v*1.6+vP.x*.03+vec3(0.,.33,.67)));
      vec3 c=vec3(.006,.006,.012)+hue*line*.13*smoothstep(60.,8.,length(vP)); gl_FragColor=vec4(c,1.); }` }));
  back.position.z = -6; scene.add(back);
  // the disc: rings stepping back into a shallow well, coloured straight from the cover
  const strip = tex('./art/skye-rings.png'); strip.minFilter = strip.magFilter = THREE.LinearFilter;
  const R0 = 1.02, R1 = 3.78, NR = 11, rings = [];
  for (let i = 0; i < NR; i++) { const a = R0 + (R1 - R0) * i / NR, b = R0 + (R1 - R0) * (i + 1) / NR, u = { uTime: { value: 0 }, uStrip: { value: strip }, uR: { value: R1 }, uSeed: { value: i * 3.7 } };
    const m = new THREE.Mesh(new THREE.RingGeometry(a - .02, b + .25, 96, 1), new THREE.ShaderMaterial({ uniforms: u, fog: false,
      vertexShader: `varying vec2 vP; void main(){ vP=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `varying vec2 vP; uniform float uTime, uR, uSeed; uniform sampler2D uStrip;${NOISE}
      void main(){ float r=length(vP), a=atan(vP.y,vP.x); vec3 c=texture2D(uStrip, vec2(clamp(r/uR,0.,1.)*.985+.005,.5)).rgb;
        vec2 q=vec2(cos(a),sin(a))*r*1.6+uSeed; float sw=fbm(q+vec2(uTime*.03,0.)); float curl=smoothstep(.5,.56,sw)-smoothstep(.6,.66,sw);
        c=c*(.74+.14*sw)+vec3(.07)*curl; c*=.8+.18*smoothstep(${a.toFixed(3)},${(a + .12).toFixed(3)},r); gl_FragColor=vec4(c,1.); }` }));
    m.position.z = -(NR - 1 - i) * .3; m.userData.u = u; scene.add(m); rings.push(m); }
  const rim = new THREE.Mesh(new THREE.TorusGeometry(R1 + .04, .07, 12, 140), new THREE.MeshStandardMaterial({ color: 0xd8a836, metalness: .9, roughness: .3, emissive: 0x6a4a10 })); scene.add(rim);
  const well = new THREE.Mesh(new THREE.CircleGeometry(R0 + .3, 48), new THREE.MeshBasicMaterial({ color: 0x05040a })); well.position.z = -NR * .3; scene.add(well);
  // the sphere and its three turning arms
  const su = { uTime: { value: 0 } };
  const orb = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 48), new THREE.ShaderMaterial({ uniforms: su, fog: false,
    vertexShader: `varying vec3 vN; varying vec3 vL; void main(){ vL=normalize(position); vN=normalize(normalMatrix*normal); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `varying vec3 vN; varying vec3 vL; uniform float uTime;
    void main(){ vec2 p=vL.xy; float r=length(p), a=atan(p.y,p.x);
      float s=sin(3.*(a+uTime*.35)+r*8.5-pow(r,2.)*2.); float arm=smoothstep(-.1,.35,s)*smoothstep(1.02,.86,r)*smoothstep(.05,.2,r);
      float edge=smoothstep(.35,.0,abs(s-.1))*arm;
      vec3 c=mix(vec3(.012,.012,.03), vec3(.09,.10,.19), arm)+vec3(.42,.46,.66)*edge*.5;
      float f=pow(1.-max(vN.z,0.),2.5); c+=vec3(.35,.3,.7)*f*.5; gl_FragColor=vec4(c,1.); }` }));
  orb.position.z = -1.3; scene.add(orb);
  const halo = glow(0x8f7dff, 5.2, .3); halo.position.z = -2.2; scene.add(halo);
  // the two figures and the bear, lifted from the painting
  const figs = [-1, 1].map(s => { const f = relief('skye-fig', 6.45, 14.18, 1.0); f.position.set(s * 4.78, -.74, .9); f.scale.x = s < 0 ? 1 : -1; f.rotation.y = -s * .2; scene.add(f); return f; });
  const bear = relief('skye-bear', 5.7, 4.95, 1.2, 140); bear.position.set(.15, -5.78, 2.0); bear.rotation.x = -.08; scene.add(bear);
  const orbs = [-1, 1].map(s => { const g = glow(0x40ff70, 1.1, .3); g.position.set(s * 5.3, -3.03, 2.2); scene.add(g); const l = new THREE.PointLight(0x40ff70, 2.5, 6); l.position.copy(g.position); scene.add(l);
    const mg = glow(0xfff2c0, .7, .45); mg.position.set(s * 4.15, 2.63, 2.2); scene.add(mg); return g; });
  // gold dust in spirals, as in the corners of the painting
  const gd = (cx, cy, dir) => points(260, i => { const t = i / 260, a = t * 9 * dir, r = .4 + t * 4.2; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r * .8, 1 + Math.sin(i) * .6, 1, .78, .3]; }, { size: .13, opacity: .9 });
  const dust = [gd(-7.2, -6.2, 1), gd(7.2, -6.2, -1), gd(-4.9, 7.2, -1), gd(4.9, 7.2, 1)]; dust.forEach(d => scene.add(d));
  const stars = points(500, i => { const q = rng(i + 5); return [(q() - .5) * 50, (q() - .5) * 32, -4 + q() * 8, 1, .85, .5]; }, { size: .06, opacity: .5 }); scene.add(stars);
  k.onTick((t) => { bu.uTime.value = su.uTime.value = t;
    rings.forEach((r, i) => { r.userData.u.uTime.value = t; r.rotation.z = t * .02 * (i % 2 ? 1 : -1) * (1 + i * .1); });
    orb.position.y = Math.sin(t * .6) * .08; halo.material.opacity = .26 + .08 * Math.sin(t * .9);
    orbs.forEach((g, i) => g.scale.setScalar(1.1 + .2 * Math.sin(t * 1.7 + i)));
    figs.forEach((f, i) => { f.position.y = -.74 + Math.sin(t * .4 + i * 1.3) * .06; }); bear.position.y = -5.78 + Math.sin(t * .5) * .05;
    dust.forEach((d, i) => { d.rotation.z = Math.sin(t * .15 + i) * .06; }); });
  return k.api;
}

// ---------- Lateralus ----------
// The cover: Alex Grey's flayed head and shoulders in profile with a raised hand, a white-violet
// glow behind, rings of red beads on black, flame-wrapped eyes around the border and a rainbow cord
// rising through the crown.
export function lateralus(renderer, canvas, o) {
  const k = makeKit(renderer, canvas, { ...o, bg: 0x020102, look: [0, -.5, 0], radius: 23, el: .0, fov: 40, portrait: 1.8, yawRange: .75, pitchMin: -.3, pitchMax: .3,
    bloom: [.3, .7, .9], vignette: .55, exposure: 1, drift: .12, tone: THREE.NoToneMapping });
  const { scene } = k;
  scene.add(new THREE.AmbientLight(0xffffff, .55));
  const front = new THREE.DirectionalLight(0xfff0e6, 1.6); front.position.set(-4, 6, 12); scene.add(front);
  const C = new THREE.Vector3(.25, -.25, -1.6);
  // rings of beads, dished back from the centre
  const ringMat = new THREE.MeshStandardMaterial({ color: 0xb8483e, roughness: .5, emissive: 0x4a100c });
  const beadMat = new THREE.MeshStandardMaterial({ color: 0xa82a22, roughness: .28, metalness: .15, emissive: 0x3a0806 });
  const field = new THREE.Group(); field.position.copy(C); scene.add(field);
  const mats = [], m4 = new THREE.Matrix4();
  for (let n = 0; n < 20; n++) { const r = 2.6 + n * .56, z = -r * r * .012;
    const t = new THREE.Mesh(new THREE.TorusGeometry(r, .035, 6, 160), ringMat); t.position.z = z; field.add(t);
    const rb = r + .28, cnt = Math.floor(TAU * rb / .64);
    for (let i = 0; i < cnt; i++) { const a = (i + (n % 2) * .5) / cnt * TAU; mats.push(m4.makeTranslation(Math.cos(a) * rb, Math.sin(a) * rb, -rb * rb * .012).clone()); } }
  const beads = new THREE.InstancedMesh(new THREE.SphereGeometry(.15, 14, 10), beadMat, mats.length); mats.forEach((m, i) => beads.setMatrixAt(i, m)); beads.frustumCulled = false; field.add(beads);
  // the glow behind the head, crackling white on violet
  const gu = { uTime: { value: 0 } };
  const aura = new THREE.Mesh(new THREE.PlaneGeometry(15, 13), new THREE.ShaderMaterial({ uniforms: gu, transparent: true, depthWrite: false, fog: false,
    vertexShader: `varying vec2 vP; void main(){ vP=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `varying vec2 vP; uniform float uTime;${NOISE}
    void main(){ float r=length(vP*vec2(1.,1.1)), a=atan(vP.y,vP.x); float fall=smoothstep(5.6,1.2,r);
      float w=fbm(vec2(a*5.+sin(r*3.)*.6, r*1.4-uTime*.25)); float bolt=smoothstep(.06,.0,abs(fract(r*2.2+w*2.4)-.5)-.03);
      vec3 c=mix(vec3(.55,.45,.85), vec3(.95,.93,1.), fall)+vec3(.3)*bolt; float al=fall*(.82+.18*bolt); al*=smoothstep(.0,.25,al);
      gl_FragColor=vec4(c*(.75+.25*fall), al*.95); }` }));
  aura.position.set(.9, .4, -1.2); scene.add(aura);
  // the figure, lifted from the painting
  const bust = relief('lat-bust', 16, 8.75, 1.5, 220); bust.position.set(0, -1.375, .6); scene.add(bust);
  // the crown of the skull, which the band's logo hides on the cover
  { const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d'), r = rng(12); g.fillStyle = '#8e2f2b'; g.fillRect(0, 0, 512, 256);
    for (let i = 0; i < 260; i++) { const x = r() * 512; g.strokeStyle = r() < .3 ? 'rgba(240,210,200,.5)' : `rgba(${90 + r() * 90},${20 + r() * 30},${24 + r() * 30},.6)`; g.lineWidth = 1 + r() * 3; g.beginPath(); g.moveTo(x, 256); g.quadraticCurveTo(x + (256 - x) * .2, 120, 256 + (x - 256) * .55, 0); g.stroke(); }
    for (let i = 0; i < 5; i++) { g.strokeStyle = 'rgba(90,70,170,.8)'; g.lineWidth = 3; g.beginPath(); let x = 60 + r() * 400, y = 256; g.moveTo(x, y); for (let s = 0; s < 8; s++) { x += (r() - .5) * 50; y -= 20 + r() * 20; g.lineTo(x, y); } g.stroke(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const cap = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), new THREE.MeshStandardMaterial({ map: t, roughness: .6, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: .5 }));
    cap.scale.set(2.28, 1.25, 1.1); cap.position.set(.42, 1.75, .35); scene.add(cap); }
  { const c = document.createElement('canvas'); c.width = 4; c.height = 64; const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 64); gr.addColorStop(0, 'rgba(2,1,2,0)'); gr.addColorStop(.7, 'rgba(2,1,2,1)'); gr.addColorStop(1, 'rgba(2,1,2,1)'); g.fillStyle = gr; g.fillRect(0, 0, 4, 64);
    const veil = new THREE.Mesh(new THREE.PlaneGeometry(40, 4.8), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, fog: false })); veil.position.set(0, -5.1, 2.6); veil.renderOrder = 5; scene.add(veil); }
  // flame-wrapped eyes around the border
  const fc = document.createElement('canvas'); fc.width = 384; fc.height = 640; { const g = fc.getContext('2d'), r = rng(19);
    g.lineJoin = g.lineCap = 'round';
    // the flame: an S-shaped tongue that wraps under the eye and licks up past it
    const tongue = () => { g.beginPath(); g.moveTo(150, 630); g.bezierCurveTo(40, 600, 20, 470, 96, 400); g.bezierCurveTo(60, 300, 120, 170, 236, 120); g.bezierCurveTo(262, 80, 250, 40, 300, 8);
      g.bezierCurveTo(312, 70, 372, 120, 350, 230); g.bezierCurveTo(336, 330, 262, 380, 250, 450); g.bezierCurveTo(246, 520, 300, 560, 270, 620); g.bezierCurveTo(240, 590, 200, 600, 150, 630); g.closePath(); };
    tongue(); g.strokeStyle = '#3d1b6e'; g.lineWidth = 26; g.stroke(); g.strokeStyle = '#b23a8e'; g.lineWidth = 14; g.stroke();
    const fl = g.createLinearGradient(40, 620, 330, 20); fl.addColorStop(0, '#d98a2a'); fl.addColorStop(.3, '#e9c23c'); fl.addColorStop(.6, '#d9a02c'); fl.addColorStop(.85, '#c9622e'); fl.addColorStop(1, '#a23a7a'); tongue(); g.fillStyle = fl; g.fill();
    g.save(); tongue(); g.clip(); for (let i = 0; i < 46; i++) { g.strokeStyle = r() < .5 ? 'rgba(120,50,20,.28)' : 'rgba(255,238,150,.3)'; g.lineWidth = 1.5 + r() * 3; const o = (r() - .5) * 150;
      g.beginPath(); g.moveTo(150 + o, 640); g.bezierCurveTo(60 + o, 470, 170 + o, 300, 250 + o * .6, 150); g.bezierCurveTo(280 + o * .4, 90, 290, 50, 300, 8); g.stroke(); } g.restore();
    // feathery gold lashes on the outer side
    for (let i = 0; i < 70; i++) { const y = 250 + r() * 190, x = 96 - (y - 250) * .12 + r() * 20; g.strokeStyle = `rgba(${220 + r() * 35},${170 + r() * 50},60,${.5 + r() * .4})`; g.lineWidth = 1.2 + r() * 1.6; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x - 30 - r() * 20, y - 6 + r() * 20, x - 50 - r() * 34, y + 10 + r() * 34); g.stroke(); }
    // the eye
    g.save(); g.translate(196, 318); g.rotate(-1.02);
    const lid = () => { g.beginPath(); g.moveTo(-128, 6); g.bezierCurveTo(-60, -78, 60, -74, 132, -4); g.bezierCurveTo(60, 66, -60, 70, -128, 6); g.closePath(); };
    lid(); g.strokeStyle = '#4a1f7a'; g.lineWidth = 24; g.stroke();
    const sc = g.createLinearGradient(0, -60, 0, 60); sc.addColorStop(0, '#8f8aa0'); sc.addColorStop(.35, '#e4e2ea'); sc.addColorStop(1, '#a9a6b6'); lid(); g.fillStyle = sc; g.fill(); g.strokeStyle = '#0c0812'; g.lineWidth = 9; g.stroke();
    g.save(); lid(); g.clip();
    g.fillStyle = '#0c0812'; g.beginPath(); g.arc(-4, -4, 56, 0, 7); g.fill();
    const ir = g.createRadialGradient(-4, -4, 8, -4, -4, 48); ir.addColorStop(0, '#3a7fd0'); ir.addColorStop(.55, '#2b4fa8'); ir.addColorStop(1, '#1b2466'); g.fillStyle = ir; g.beginPath(); g.arc(-4, -4, 48, 0, 7); g.fill();
    g.strokeStyle = '#5fd0e8'; g.lineWidth = 3; for (let i = 0; i < 22; i++) { const a = i / 22 * TAU; g.beginPath(); g.moveTo(-4 + Math.cos(a) * 21, -4 + Math.sin(a) * 21); g.lineTo(-4 + Math.cos(a) * 32, -4 + Math.sin(a) * 32); g.stroke(); }
    g.fillStyle = '#05040a'; g.beginPath(); g.arc(-4, -4, 19, 0, 7); g.fill(); g.fillStyle = '#f4f2f8'; g.beginPath(); g.arc(-16, 8, 9, 0, 7); g.fill();
    g.fillStyle = 'rgba(40,30,70,.35)'; g.fillRect(-140, -90, 280, 44);
    g.restore(); g.restore(); }
  const ft = new THREE.CanvasTexture(fc); ft.colorSpace = THREE.SRGBColorSpace; ft.anisotropy = 8;
  const fm = new THREE.MeshBasicMaterial({ map: ft, transparent: true, alphaTest: .4, side: THREE.DoubleSide, fog: false });
  const er = rng(7), flames = [];
  for (let i = 0; i < 18; i++) { const a = i / 18 * TAU + .1, R = 9.9 + (i % 2) * 1.6 + er() * .4, f = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 4.17), fm);
    f.position.set(C.x + Math.cos(a) * R, C.y + Math.sin(a) * R * .96, -.5 + (i % 2) * .9 + er() * .4); f.rotation.z = a - Math.PI * .5 + .9; f.userData = { z: f.rotation.z, p: er() * 6 }; scene.add(f); flames.push(f); }
  // the rainbow cord rising from the crown
  const cu = { uTime: { value: 0 } };
  const cord = new THREE.Mesh(new THREE.CylinderGeometry(.16, .16, 9, 20, 60, true), new THREE.ShaderMaterial({ uniforms: cu, fog: false,
    vertexShader: `varying vec2 vUv; varying vec3 vN; void main(){ vUv=uv; vN=normalize(normalMatrix*normal); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `varying vec2 vUv; varying vec3 vN; uniform float uTime;
    void main(){ float s=fract(vUv.x*2.+vUv.y*14.-uTime*.25); vec3 rb=.5+.5*cos(6.2831*(s+vec3(0.,.33,.67)));
      float band=smoothstep(.0,.08,s)*smoothstep(.55,.47,s); vec3 c=mix(vec3(1.,.96,.82), rb, band); c*=.55+.45*max(vN.z,0.); gl_FragColor=vec4(c,1.); }` }));
  cord.position.set(.3, 7.2, .5); scene.add(cord);
  const crown = glow(0xfff0ff, 3.2, .5); crown.position.set(.3, 2.9, .9); scene.add(crown);
  scene.add(points(400, i => { const q = rng(i + 3); return [(q() - .5) * 46, (q() - .5) * 30, -3 + q() * 7, 1, .7, .5]; }, { size: .06, opacity: .5 }));
  k.onTick(t => { gu.uTime.value = cu.uTime.value = t; field.rotation.z = t * .012;
    flames.forEach(f => { f.rotation.z = f.userData.z + Math.sin(t * .7 + f.userData.p) * .07; });
    bust.position.y = -1.375 + Math.sin(t * .4) * .04; crown.material.opacity = .42 + .12 * Math.sin(t * 1.1); });
  return k.api;
}

// ---------- Blue Record ----------
// The cover: John Dyer Baizley's painting of two women among fish, a rooster, vines and flowers,
// in blues, teals and pale flesh, with a white moon behind. The painting is sculpted into a deep
// relief, with loose leaves drifting in the space in front of it.
export function bluerecord(renderer, canvas, o) {
  const k = makeKit(renderer, canvas, { ...o, bg: 0x04101c, look: [0, 0, 1.2], radius: 24, el: .0, fov: 40, portrait: 1.75, yawRange: .5, pitchMin: -.28, pitchMax: .28,
    bloom: [.18, .6, .97], vignette: .5, exposure: 1, drift: .14, tone: THREE.NoToneMapping });
  const { scene } = k;
  scene.add(new THREE.AmbientLight(0xffffff, .45));
  const sun = new THREE.DirectionalLight(0xfff6e8, 1.7); sun.position.set(-7, 9, 12); scene.add(sun);
  const map = tex('./art/blue-full.jpg'), depth = tex('./art/blue-depth.png', false);
  const edge = (() => { const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 256, 256); g.filter = 'blur(7px)'; g.fillStyle = '#fff'; g.fillRect(14, 14, 228, 228); return new THREE.CanvasTexture(c); })();
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(16, 16, 320, 320), new THREE.MeshStandardMaterial({ map, displacementMap: depth, displacementScale: 3.4, bumpMap: depth, bumpScale: 6,
    emissive: 0xffffff, emissiveMap: map, emissiveIntensity: .7, roughness: .6, alphaMap: edge, transparent: true }));
  scene.add(panel);
  // the painted water carries on beyond the frame
  const wu = { uTime: { value: 0 } };
  const water = new THREE.Mesh(new THREE.PlaneGeometry(140, 90), new THREE.ShaderMaterial({ uniforms: wu, fog: false,
    vertexShader: `varying vec2 vP; void main(){ vP=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `varying vec2 vP; uniform float uTime;${NOISE}
    void main(){ vec2 p=vP*.42; p+=vec2(fbm(p*.6+uTime*.02),fbm(p*.6+7.-uTime*.02))*1.6; vec2 g=fract(p)-.5; vec2 id=floor(p);
      float h=hash(id); float blob=smoothstep(.42,.3,length(g+vec2(h-.5,fract(h*7.)-.5)*.3));
      float ln=smoothstep(.04,.0,abs(length(g)-.36)-.02);
      vec3 c=mix(vec3(.05,.2,.42), vec3(.02,.07,.2), blob)+vec3(.25,.5,.7)*ln*.35; c*=(smoothstep(60.,6.,length(vP))*.9+.1)*.55; gl_FragColor=vec4(c,1.); }` }));
  water.position.z = -1.5; scene.add(water);
  const moon = glow(0xf4f8ff, 22, .16); moon.position.set(-3.6, 3.4, -1); scene.add(moon);
  // fish, in the painting's colours, circling out in front
  const ft = (() => { const c = document.createElement('canvas'); c.width = 256; c.height = 128; const g = c.getContext('2d'), r = rng(21);
    const gr = g.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, '#123f6e'); gr.addColorStop(.45, '#2f8fb0'); gr.addColorStop(.75, '#9fd8d8'); gr.addColorStop(1, '#e9f4ee'); g.fillStyle = gr; g.fillRect(0, 0, 256, 128);
    for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(6,18,40,${.5 + r() * .4})`; g.beginPath(); g.arc(r() * 256, r() * 70, 1.5 + r() * 4, 0, 7); g.fill(); }
    g.strokeStyle = 'rgba(6,18,40,.35)'; g.lineWidth = 1; for (let i = 0; i < 60; i++) { const x = r() * 256, y = 50 + r() * 78; g.beginPath(); g.arc(x, y, 5, .3, 2.6); g.stroke(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const fishMat = new THREE.MeshStandardMaterial({ map: ft, roughness: .35, emissive: 0xffffff, emissiveMap: ft, emissiveIntensity: .35 });
  const finMat = new THREE.MeshStandardMaterial({ color: 0x2a7da6, roughness: .5, side: THREE.DoubleSide, emissive: 0x0c2c44 });
  const bodyGeo = new THREE.SphereGeometry(1, 28, 18).scale(1.25, .46, .26), tailGeo = new THREE.BufferGeometry();
  tailGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0, -.75, .5, 0, -.55, 0, 0, 0, 0, 0, -.55, 0, 0, -.75, -.5, 0]), 3)); tailGeo.computeVertexNormals();
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xf4f0dc }), pupMat = new THREE.MeshBasicMaterial({ color: 0x05080c });
  const fr = rng(52), fish = Array.from({ length: 0 }, (_, i) => { const g = new THREE.Group(); g.add(new THREE.Mesh(bodyGeo, fishMat));
    const tail = new THREE.Mesh(tailGeo, finMat); tail.position.x = -1.15; g.add(tail); const fin = new THREE.Mesh(tailGeo, finMat); fin.scale.set(.5, .6, 1); fin.rotation.z = -1.9; fin.position.set(.1, .38, 0); g.add(fin);
    for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(.1, 10, 8), eyeMat); e.position.set(.82, .1, s * .17); const p = new THREE.Mesh(new THREE.SphereGeometry(.05, 8, 6), pupMat); p.position.set(.87, .1, s * .23); g.add(e, p); }
    g.userData = { tail, a: fr() * TAU, rx: 6 + fr() * 9, ry: 3 + fr() * 6, z: 4.2 + fr() * 4.5, v: (.08 + fr() * .1) * (fr() < .5 ? 1 : -1), cy: (fr() - .5) * 8, s: .55 + fr() * .9, ph: fr() * 9 };
    g.scale.setScalar(g.userData.s); scene.add(g); return g; });
  // loose leaves and eggs drifting past
  const leafGeo = new THREE.BufferGeometry(); { const pts = [], n = 10; for (let i = 0; i <= n; i++) { const t = i / n, w = Math.sin(Math.PI * Math.pow(t, .7)) * .28; pts.push([t * 1.6 - .8, w], [t * 1.6 - .8, -w]); }
    const pos = [], idx = []; pts.forEach(p => pos.push(p[0], p[1], Math.sin(p[0] * 2) * .08)); for (let i = 0; i < n; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    leafGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); leafGeo.setIndex(idx); leafGeo.computeVertexNormals(); }
  const leafMats = [0x1d4f9a, 0x2b8fb4, 0x7fc0cf, 0x16306a].map(c => new THREE.MeshStandardMaterial({ color: c, roughness: .6, side: THREE.DoubleSide, emissive: new THREE.Color(c).multiplyScalar(.35) }));
  const lr = rng(88), drift = [];
  for (let i = 0; i < 26; i++) { const m = new THREE.Mesh(leafGeo, leafMats[i % 4]); m.userData = { x: (lr() - .5) * 44, y: (lr() - .5) * 26, z: 3.6 + lr() * 6, v: .2 + lr() * .4, r: lr() * 6, w: .2 + lr() * .6 }; m.scale.setScalar(.6 + lr() * .9); scene.add(m); drift.push(m); }
  const eggMat = new THREE.MeshPhysicalMaterial({ color: 0xf7f3ea, roughness: .35, clearcoat: .5, emissive: 0x55524a });
  for (let i = 0; i < 0; i++) { const m = new THREE.Mesh(new THREE.SphereGeometry(.34, 20, 14).scale(.8, 1, .8), eggMat); m.userData = { x: (lr() - .5) * 30, y: (lr() - .5) * 18, z: 4 + lr() * 4, v: .1 + lr() * .2, r: lr() * 6, w: .15 + lr() * .3 }; scene.add(m); drift.push(m); }
  scene.add(points(500, i => { const q = rng(i + 5); return [(q() - .5) * 50, (q() - .5) * 32, 2 + q() * 9, .8, .95, 1]; }, { size: .07, opacity: .45 }));
  k.onTick((t, dt) => { wu.uTime.value = t;
    for (const f of fish) { const d = f.userData; d.a += d.v * dt; const x = Math.cos(d.a) * d.rx, y = d.cy + Math.sin(d.a * 1.3 + d.ph) * d.ry * .4, z = d.z + Math.sin(d.a) * 1.6;
      f.position.set(x, y, z); f.rotation.set(0, d.v > 0 ? Math.atan2(-Math.cos(d.a) * 1.6, -Math.sin(d.a) * d.rx) + 0 : Math.atan2(Math.cos(d.a) * 1.6, Math.sin(d.a) * d.rx), 0);
      f.rotation.y = Math.atan2(-(Math.cos(d.a) * 1.6 * Math.sign(d.v)), -Math.sin(d.a) * d.rx * Math.sign(d.v)); d.tail.rotation.y = Math.sin(t * 6 + d.ph) * .5; }
    for (const m of drift) { const d = m.userData; d.y -= d.v * dt * .5; d.x += Math.sin(t * .3 + d.r) * dt * .3; if (d.y < -15) d.y = 15; m.position.set(d.x, d.y, d.z); m.rotation.set(t * d.w + d.r, t * d.w * .7, d.r + t * d.w * .5); }
  });
  return k.api;
}
