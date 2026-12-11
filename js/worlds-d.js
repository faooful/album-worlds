import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { makeKit, NOISE, TAU, rng, glow, puffTex, points } from './kit.js';

const ADD = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false };

// ---------- De-Loused in the Comatorium ----------
// The cover: a gold head lying on a white plate on a steel instrument table, face up, a wide beam of
// light leaving its open mouth toward the upper left; brushed steel wall behind, an operating room
// with surgical lamps and a small figure in a far doorway to the right.
export function deloused(renderer, canvas, o) {
  const k = makeKit(renderer, canvas, { ...o, bg: 0x0a0907, look: [.2, 2.7, 0], radius: 15.5, el: .06, az: .0, fov: 36, portrait: 1.5, yawRange: .75,
    bloom: [.38, .7, .9], vignette: .55, pitchMin: -.05, pitchMax: .4, minY: .8, exposure: 1.0, drift: .1 });
  const { scene } = k; scene.fog = new THREE.FogExp2(0x0a0907, .012);
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), .04).texture; scene.environmentIntensity = .42; pm.dispose();
  const brushed = (w, h, base, n, vertical) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'), r = rng(w + h);
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < n; i++) { g.strokeStyle = `rgba(${r() < .5 ? '255,255,255' : '0,0,0'},${.02 + r() * .06})`; g.lineWidth = .5 + r() * 1.5; const a = r() * (vertical ? w : h); g.beginPath();
      if (vertical) { g.moveTo(a, 0); g.lineTo(a + (r() - .5) * 3, h); } else { g.moveTo(0, a); g.lineTo(w, a + (r() - .5) * 3); } g.stroke(); }
    return { c, g }; };
  // steel wall, in tall panels
  { const { c, g } = brushed(1024, 1024, '#8a8378', 2600, true);
    for (const x of [0, 340, 700]) { g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(x, 0, 4, 1024); g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(x + 4, 0, 2, 1024); }
    g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(0, 640, 1024, 4);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(16, 16), new THREE.MeshStandardMaterial({ map: t, metalness: .85, roughness: .38, envMapIntensity: 1.2 })); wall.position.set(-7.2, 6, -5.2); scene.add(wall); }
  const dark = new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: .5, metalness: .4 });
  const steel = new THREE.MeshStandardMaterial({ color: 0xb9b4aa, metalness: .95, roughness: .26, envMapIntensity: 1.5 });
  const box = (w, h, d, x, y, z, m) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); scene.add(b); return b; };
  box(3.6, 16, 3, 2.7, 6, -5, dark);                                   // the dark column between wall and room
  { const c = document.createElement('canvas'); c.width = 64; c.height = 64; const g = c.getContext('2d'); g.fillStyle = '#c9c5ba'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#2a2a2a'; for (let y = 3; y < 64; y += 6) g.fillRect(0, y, 64, 3);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const vent = new THREE.Mesh(new THREE.PlaneGeometry(.9, 1.5), new THREE.MeshStandardMaterial({ map: t, roughness: .5 })); vent.position.set(3.4, 5.3, -3.48); scene.add(vent); }
  // the operating room beyond
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 80).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x23261f, roughness: .22, metalness: .3 })); floor.position.set(0, -3.4, -20); scene.add(floor);
  box(30, 16, .4, 16, 4.6, -30, new THREE.MeshStandardMaterial({ color: 0x8c8a80, roughness: .9 }));
  const door = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 5.6), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.1, 1.05, .95), fog: false })); door.position.set(8.2, -.6, -29.7); scene.add(door);
  const doorGlow = glow(0xfff0d0, 12, .3); doorGlow.position.set(8.2, -.6, -29.5); scene.add(doorGlow);
  { const fig = new THREE.Group(), fm = new THREE.MeshBasicMaterial({ color: 0x0c0b0a }); const body = new THREE.Mesh(new THREE.CapsuleGeometry(.32, 1.5, 4, 10), fm), hd = new THREE.Mesh(new THREE.SphereGeometry(.26, 12, 10), fm);
    body.position.y = 1.1; hd.position.y = 2.4; const arms = new THREE.Mesh(new THREE.BoxGeometry(.5, .2, .3), new THREE.MeshBasicMaterial({ color: 0x8a6a50 })); arms.position.set(0, 1.75, .3); fig.add(body, hd, arms); fig.position.set(8.2, -3.4, -29); scene.add(fig); }
  box(2.6, .1, 1.3, 11.5, -1.2, -17, steel); box(.1, 2.2, .1, 10.4, -2.3, -17, steel); box(.1, 2.2, .1, 12.6, -2.3, -17, steel); // a far gurney
  box(60, .3, 60, 8, 10.6, -18, new THREE.MeshStandardMaterial({ color: 0x9a968a, roughness: .9 }));                              // ceiling
  // surgical lamps on jointed arms
  const lampMat = new THREE.MeshStandardMaterial({ color: 0x1b1c1e, roughness: .4, metalness: .6 });
  const lamp = (x, y, z, s, tilt) => { const g = new THREE.Group(); const dish = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 12, 0, TAU, 0, 1.0).scale(1, .5, 1), lampMat); dish.material.side = THREE.DoubleSide;
    const lens = new THREE.Mesh(new THREE.CircleGeometry(.82, 28).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.3, 1.25, 1.1), fog: false })); lens.position.y = .28; g.add(dish, lens);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, 3.2, 8), lampMat); arm.position.set(-1.2, 1.3, 0); arm.rotation.z = -.9; g.add(arm);
    const arm2 = new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, 4, 8), lampMat); arm2.position.set(-2.6, 3.4, 0); g.add(arm2);
    g.position.set(x, y, z); g.scale.setScalar(s); g.rotation.z = tilt; scene.add(g); };
  lamp(9.2, 7.2, -12, 1.15, .35); lamp(7.2, 6.3, -15, .85, -.25);
  const roomLight = new THREE.PointLight(0xdfe6d8, 45, 40, 1.6); roomLight.position.set(9, 4, -16); scene.add(roomLight);
  // the instrument table
  { const { c } = brushed(512, 512, '#a09a8e', 1600, false); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const topM = new THREE.MeshStandardMaterial({ map: t, metalness: .9, roughness: .3, envMapIntensity: 1.4 });
    box(11, .14, 5.4, -.6, 0, 0, topM); box(11.2, .3, .1, -.6, -.1, 2.7, steel); box(11, .1, 5.2, -.6, -2.6, 0, topM);
    for (const x of [-5.9, 4.7]) for (const z of [-2.5, 2.5]) box(.16, 3.6, .16, x, -1.8, z, steel); }
  const china = new THREE.MeshPhysicalMaterial({ color: 0xb8b4aa, roughness: .22, clearcoat: .8, clearcoatRoughness: .2 });
  const plate = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [1.5, 0], [2.3, .16], [2.75, .3], [2.8, .34], [2.3, .24], [1.5, .1], [0, .1]].map(p => new THREE.Vector2(p[0], p[1])), 64), china); plate.position.set(1.3, .08, .1); scene.add(plate);
  // instruments
  const tool = (x, z, rot, len) => { const g = new THREE.Group(); for (const s of [-1, 1]) { const b = new THREE.Mesh(new THREE.BoxGeometry(len, .03, .05), steel); b.rotation.y = s * .07; b.position.x = len * .1; g.add(b);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(.11, .022, 6, 18).rotateX(Math.PI / 2), steel); ring.position.set(-len * .42, 0, s * .13); g.add(ring); } g.position.set(x, .1, z); g.rotation.y = rot; scene.add(g); };
  tool(-.6, 2.0, .1, 1.5); tool(-3.3, 1.5, .5, 1.3); tool(-3.9, 1.9, .7, 1.2); tool(.3, .9, -.3, .9);
  box(2, .12, 1.2, -5, .14, 1.3, steel); box(1.5, .04, .1, 0, .1, 2.35, steel);
  { const pole = new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, 12, 8), steel); pole.position.set(-8.2, 3, -3.2); scene.add(pole); const barM = new THREE.Mesh(new THREE.CylinderGeometry(.04, .04, 2.2, 8).rotateZ(Math.PI / 2), steel); barM.position.set(-7.4, 8.4, -3.2); scene.add(barM);
    const bag = new THREE.Mesh(new THREE.SphereGeometry(.5, 16, 12).scale(.7, 1.3, .35), new THREE.MeshPhysicalMaterial({ color: 0xd8d4c4, transparent: true, opacity: .45, roughness: .2 })); bag.position.set(-6.7, 7.5, -3.2); scene.add(bag); }
  // the head: a sphere pushed into a skull with brow, nose, lips, chin and an open mouth
  const hg = new THREE.SphereGeometry(1.5, 320, 240), p = hg.attributes.position, v = new THREE.Vector3();
  const pl = (y, pts) => { if (y >= pts[0][0]) return pts[0][1]; for (let i = 1; i < pts.length; i++) if (y >= pts[i][0]) { const f = (y - pts[i][0]) / (pts[i - 1][0] - pts[i][0]); const e = f * f * (3 - 2 * f); return pts[i][1] + (pts[i - 1][1] - pts[i][1]) * e; } return pts[pts.length - 1][1]; };
  const G = (d, s) => Math.exp(-d * d / (s * s));
  // the face in profile, top to bottom: how far each feature stands out on the centre line
  const NOSE = [[.14, 0], [.1, .02], [-.07, .2], [-.1, .19], [-.135, .05], [-.16, 0]];
  const LIPS = [[-.15, 0], [-.2, .075], [-.235, .05], [-.25, -.1], [-.4, -.1], [-.42, .04], [-.46, .075], [-.52, .015], [-.6, .1], [-.68, .06], [-.8, -.02], [-.95, 0]];
  const BROW = [[.4, 0], [.22, .035], [.13, -.01], [.05, 0]];
  const face = n => { if (n.z < .05) return 0; const x = n.x / 1.5, y = (n.y + .06) / 1.5, k = Math.min((n.z - .05) / .25, 1);
    let d = pl(y, NOSE) * G(x, .065 + .05 * G(y + .09, .06));
    d += .05 * (G(x - .085, .04) + G(x + .085, .04)) * G(y + .1, .04);                       // nostril wings
    d += pl(y, LIPS) * G(x, .19);
    d += pl(y, BROW) * G(Math.abs(x) - .2, .2);
    d -= .055 * (G(x - .2, .1) + G(x + .2, .1)) * G(y - .1, .055);                           // eye sockets
    d += .03 * (G(x - .2, .075) + G(x + .2, .075)) * G(y - .09, .03);                        // closed lids
    d -= .012 * (G(x - .2, .09) + G(x + .2, .09)) * G(y - .075, .008);                       // the line where they meet
    d += .035 * (G(x - .3, .15) + G(x + .3, .15)) * G(y + .12, .14);                         // cheeks
    d -= .03 * (G(x - .19, .04) + G(x + .19, .04)) * G(y + .27, .12);                        // folds beside the mouth
    return d * k * 1.35; };
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const n = v.clone().normalize();
    const back = Math.max(-n.z, 0), top = Math.max(n.y, 0);
    const r = 1 + face(n) + .1 * back * back + .06 * top - .07 * Math.max(-n.y - .55, 0) * (1 - back);
    v.copy(n).multiplyScalar(1.5 * r); v.x *= .9; v.y *= 1.04; p.setXYZ(i, v.x, v.y, v.z); }
  hg.computeVertexNormals();
  const F = { mouth: new THREE.Vector3(0, -.548, .836).normalize() };
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xc9952a, metalness: 1, roughness: .36, envMapIntensity: 1.9 });
  const head = new THREE.Group(); head.add(new THREE.Mesh(hg, goldMat));
  for (const s of [-1, 1]) { const ear = new THREE.Group(); const lobe = new THREE.Mesh(new THREE.TorusGeometry(.2, .075, 10, 24, 4.6).scale(.75, 1.25, .5), goldMat); lobe.rotation.z = 2.2;
    const inner = new THREE.Mesh(new THREE.SphereGeometry(.14, 12, 10).scale(.7, 1, .4), goldMat); ear.add(lobe, inner); ear.scale.setScalar(1.6); ear.position.set(s * 1.36, -.2, -.2); ear.rotation.y = s * Math.PI / 2; head.add(ear); }
  // lying face up: crown to the right, the nearer ear toward the viewer
  { const a = 114 * Math.PI / 180, f = new THREE.Vector3(Math.cos(a), Math.sin(a), 0), c = new THREE.Vector3(Math.sin(a), -Math.cos(a), 0), x = new THREE.Vector3().crossVectors(c, f);
    head.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, c, f)); head.rotateOnWorldAxis(new THREE.Vector3(0, 1, 0), .22); }
  head.position.set(1.7, 1.62, .1); scene.add(head);
  const mouthL = F.mouth.clone().multiplyScalar(1.3); mouthL.x *= .9; mouthL.y *= 1.04;
  const throat = new THREE.Mesh(new THREE.SphereGeometry(.2, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 4.6, 3.6), fog: false })); throat.position.copy(mouthL); head.add(throat);
  head.updateMatrixWorld(true);
  const mouthW = throat.getWorldPosition(new THREE.Vector3()), beamDir = new THREE.Vector3(-.84, .52, .14).normalize();
  // the beam: a wide cone of dusty light
  const bu = { uTime: { value: 0 } }, BL = 20;
  const beam = new THREE.Mesh(new THREE.ConeGeometry(5.6, BL, 64, 1, true).translate(0, -BL / 2, 0).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ ...ADD, uniforms: bu, side: THREE.DoubleSide,
    vertexShader: `varying vec3 vP; varying vec3 vN; varying vec3 vV; void main(){ vP=position; vN=normalize(normalMatrix*normal); vec4 mv=modelViewMatrix*vec4(position,1.); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `varying vec3 vP; varying vec3 vN; varying vec3 vV; uniform float uTime;${NOISE}
    void main(){ float l=clamp(vP.z/${BL.toFixed(1)},0.,1.); float side=pow(abs(dot(normalize(vN),normalize(vV))),1.25); float n=fbm3(vP*.45+vec3(0.,0.,-uTime*.3));
      float a=pow(1.-l,1.6)*side*(.6+.6*n)*.62+exp(-l*26.)*.8; gl_FragColor=vec4(vec3(1.,.93,.74)*a,1.); }` }));
  beam.position.copy(mouthW); beam.lookAt(mouthW.clone().add(beamDir)); scene.add(beam);
  const spot = new THREE.SpotLight(0xffe6b4, 900, 40, .3, .8, 1.3); spot.position.copy(mouthW); spot.target.position.copy(mouthW).addScaledVector(beamDir, 10); scene.add(spot, spot.target);
  const mouthGlow = glow(0xfff0c8, 1.6, .8); mouthGlow.position.copy(mouthW); scene.add(mouthGlow);
  const mr = rng(5), motes = points(700, () => { const l = mr() * 17, a = mr() * TAU, rr = Math.sqrt(mr()) * (l / BL) * 5.2; return [Math.cos(a) * rr, Math.sin(a) * rr, l + .5]; }, { size: .08, color: 0xfff0c8, opacity: .8 });
  beam.add(motes);
  const key = new THREE.SpotLight(0xffe2b0, 60, 50, .45, .8, 1.3); key.position.set(8, 12, 9); key.target.position.set(1.5, 1.2, 0); scene.add(key, key.target);
  const fill = new THREE.DirectionalLight(0x8fa0b0, .5); fill.position.set(-6, 5, 8); scene.add(fill);
  k.onTick(t => { bu.uTime.value = t; motes.rotation.z = t * .05; mouthGlow.scale.setScalar(1.6 + .2 * Math.sin(t * 2.2)); spot.intensity = 900 + 90 * Math.sin(t * 2.2); });
  return k.api;
}

// ---------- Blackwater Park ----------
// The cover: a near-monochrome wood in fog. Thin bare trees arch over a pale glow, a line of dark
// figures stands in the distance right of centre, and the foreground is black tangled ground with
// a rain-ringed pool at the lower left.
export function blackwater(renderer, canvas, o) {
  const FOG = 0x767b7c;
  const k = makeKit(renderer, canvas, { ...o, bg: FOG, look: [0, 4.4, -6], radius: 17, el: -.07, fov: 44, bloom: [.3, .9, .86], vignette: .85, pitchMin: -.02, pitchMax: .22, minY: 1.3,
    exposure: .8, drift: .18, yawRange: .8, portrait: 1.2 });
  const { scene } = k; scene.fog = new THREE.FogExp2(FOG, .024);
  const sky = new THREE.Mesh(new THREE.SphereGeometry(300, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: `varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `varying vec3 vD; void main(){ vec3 d=normalize(vD); float g=max(dot(d,normalize(vec3(.06,.2,-1.))),0.);
      vec3 c=mix(vec3(.08,.09,.1), vec3(.42,.44,.43), pow(g,3.))+vec3(.5,.5,.45)*pow(g,14.); gl_FragColor=vec4(c,1.); }` }));
  sky.renderOrder = -10; scene.add(sky);
  scene.add(new THREE.HemisphereLight(0xb9bdbb, 0x0c0d0e, 1.0));
  const back = new THREE.DirectionalLight(0xe6e4da, 1.2); back.position.set(2, 9, -30); scene.add(back);
  // ground: black, lumpy, rising at the left like the bank on the cover
  const gr = rng(14), gg = new THREE.PlaneGeometry(200, 160, 120, 100).rotateX(-Math.PI / 2), gp = gg.attributes.position;
  const hgt = (x, z) => Math.sin(x * .21) * Math.cos(z * .17) * .45 + Math.sin(x * .07 + 1) * .5 + 1.5 * Math.exp(-((x + 13) ** 2 + (z - 2) ** 2) / 60) - .75 * Math.exp(-((x + 5) ** 2 + (z - 9) ** 2) / 22);
  for (let i = 0; i < gp.count; i++) { const x = gp.getX(i), z = gp.getZ(i); gp.setY(i, hgt(x, z) + (gr() - .5) * .14); }
  gg.computeVertexNormals(); scene.add(new THREE.Mesh(gg, new THREE.MeshStandardMaterial({ color: 0x0b0c0d, roughness: 1 })));
  // trees and roots: chains of tapering segments that bend as they grow
  const mats = [], q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), tr = rng(99), m4 = new THREE.Matrix4(), sc = new THREE.Vector3();
  const grow = (pos, dir, len, rad, depth, droop, segs) => {
    const p = pos.clone(), d = dir.clone(), bend = new THREE.Vector3((tr() - .5), (tr() - .5) * .3, (tr() - .5)).multiplyScalar(.16), sl = len / segs;
    for (let s = 0; s < segs; s++) { const f = s / segs, r0 = rad * (1 - f * .72);
      q.setFromUnitVectors(up, d); mats.push(m4.compose(p, q, sc.set(r0, sl * 1.04, r0)).clone()); p.addScaledVector(d, sl);
      d.add(bend).add(new THREE.Vector3((tr() - .5) * .16, -droop * (.4 + f), (tr() - .5) * .16)).normalize();
      if (depth < 4 && s > 1 && tr() < (depth === 0 ? .5 : .34)) {
        const cd = d.clone().add(new THREE.Vector3((tr() - .5) * 1.7, (tr() - .15) * 1.1, (tr() - .5) * 1.7)).normalize();
        grow(p, cd, len * (.42 + tr() * .3) * (1 - f * .4), r0 * .5, depth + 1, droop + .05 + tr() * .06, Math.max(4, segs - 2)); } }
  };
  for (let i = 0; i < 230; i++) { const side = tr() < .5 ? -1 : 1, x = side * (2.5 + Math.pow(tr(), .8) * 46), z = 7 - Math.pow(tr(), .85) * 58;
    grow(new THREE.Vector3(x, hgt(x, z) - .4, z), new THREE.Vector3((tr() - .5) * .3 - side * .1, 1, (tr() - .5) * .3).normalize(), 9 + tr() * 12, .05 + tr() * tr() * .22, 0, .004 + tr() * .02, 16); }
  for (let i = 0; i < 46; i++) { const x = (tr() - .5) * 34, z = 3 + tr() * 9, a = tr() * TAU; // roots and fallen sticks across the foreground
    grow(new THREE.Vector3(x, hgt(x, z) + .02, z), new THREE.Vector3(Math.cos(a), .1, Math.sin(a) * .5).normalize(), 3 + tr() * 6, .03 + tr() * .05, 2, .03, 8); }
  const trees = new THREE.InstancedMesh(new THREE.CylinderGeometry(.74, 1, 1, 5, 1).translate(0, .5, 0), new THREE.MeshStandardMaterial({ color: 0x0c0d0e, roughness: 1 }), mats.length);
  mats.forEach((m, i) => trees.setMatrixAt(i, m)); trees.frustumCulled = false; scene.add(trees);
  // the figures in the fog
  const figMat = new THREE.MeshBasicMaterial({ color: 0x1b1e1e });
  const robe = new THREE.LatheGeometry([[.0, 3.05], [.2, 3.0], [.27, 2.8], [.25, 2.58], [.36, 2.42], [.5, 2.2], [.48, 1.6], [.56, .8], [.7, 0], [0, 0]].map(q => new THREE.Vector2(q[0], q[1])), 14);
  { const rp = robe.attributes.position, jr = rng(77); for (let i = 0; i < rp.count; i++) rp.setXYZ(i, rp.getX(i) * (1 + (jr() - .5) * .22), rp.getY(i), rp.getZ(i) * (.7 + (jr() - .5) * .2)); }
  [[.2, -30, 1.5], [2.3, -31, 1.25], [4.2, -29.5, 1.45], [6.3, -31.5, 1.2], [8.3, -30.5, 1.35], [-2.2, -33, 1.0], [10.6, -33, 1.05]].forEach(([x, z, h]) => { const g = new THREE.Mesh(robe, figMat); g.position.set(x, hgt(x, z) - .3, z); g.scale.set(h * 1.1, h, h * 1.1); g.rotation.y = x; scene.add(g); });
  // the pool, lower left, ringed by rain
  const pu = { uTime: { value: 0 } };
  const pool = new THREE.Mesh(new THREE.CircleGeometry(6.5, 64).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ uniforms: pu, transparent: true, fog: false,
    vertexShader: `varying vec2 vP; void main(){ vP=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `varying vec2 vP; uniform float uTime;${NOISE}
    float ring(vec2 p, vec2 c, float t0, float per){ float t=mod(uTime+t0,per); float d=length((p-c)*vec2(1.,1.)); float w=t*.8; return exp(-pow((d-w)*5.,2.))*exp(-t*.9)*step(.0,t); }
    void main(){ float edge=smoothstep(6.5,4.2,length(vP)+fbm(vP*.9)*1.6); float r=0.;
      r+=ring(vP,vec2(-1.5,.6),0.,3.7)+ring(vP,vec2(1.2,1.6),1.3,4.3)+ring(vP,vec2(.2,-1.4),2.1,3.1)+ring(vP,vec2(-2.8,-1.),.6,5.1)+ring(vP,vec2(2.6,-.4),2.9,4.7);
      float sheen=.5+.5*fbm(vP*.35+vec2(uTime*.02,0.));
      vec3 c=mix(vec3(.05,.055,.06), vec3(.42,.44,.44), sheen*.5+r*.9); gl_FragColor=vec4(c, edge*.92); }` }));
  pool.position.set(-6, hgt(-6, 7) + .3, 7); scene.add(pool);
  scene.add(k.camera);
  const paper = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, fog: false,
    vertexShader: `void main(){ gl_Position=vec4(position.xy,0.,1.); }`,
    fragmentShader: `${NOISE}
    void main(){ vec2 p=gl_FragCoord.xy; float a=.5; vec2 q=vec2(p.x*cos(a)-p.y*sin(a), p.x*sin(a)+p.y*cos(a));
      float st=noise(vec2(q.x*.9, q.y*.035))*.6+noise(vec2(q.x*.35, q.y*.012)+9.)*.4; float gr=noise(p*.9)*.5+noise(p*2.3)*.5;
      float d=smoothstep(.42,.8,st)*.2+smoothstep(.5,.95,gr)*.16; gl_FragColor=vec4(vec3(.03,.035,.035), d); }` }));
  paper.frustumCulled = false; paper.renderOrder = 60; k.camera.add(paper);
  // fog banks and the pale light behind the trees
  const light = glow(0xeceadf, 60, .3); light.position.set(1.5, 9, -60); scene.add(light);
  const fr = rng(41), fogs = Array.from({ length: 30 }, () => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTex(), color: 0xb9bcb8, transparent: true, opacity: .4, depthWrite: false, fog: false }));
    s.userData = { x: (fr() - .5) * 80, y: .8 + fr() * 4.5, z: -44 + fr() * 40, v: .12 + fr() * .3, s: 14 + fr() * 18 }; s.scale.set(s.userData.s, s.userData.s * .42, 1); scene.add(s); return s; });
  const AN = 600, ar = rng(8), ad = Array.from({ length: AN }, () => [(ar() - .5) * 44, ar() * 16, (ar() - .5) * 44 - 4, 5 + ar() * 5, ar() * 6]);
  const rain = points(AN, i => ad[i].slice(0, 3), { size: .05, color: 0xdfe2e0, opacity: .35, additive: false, fog: true }); scene.add(rain);
  k.onTick((t, dt) => { pu.uTime.value = t;
    fogs.forEach(s => { const d = s.userData; d.x += d.v * dt; if (d.x > 40) d.x = -40; s.position.set(d.x, d.y + Math.sin(t * .2 + d.s) * .2, d.z); s.material.opacity = .26 + .12 * Math.sin(t * .15 + d.s); });
    const pa = rain.geometry.attributes.position;
    for (let i = 0; i < AN; i++) { const e = ad[i]; e[1] -= e[3] * dt; if (e[1] < 0) e[1] = 16; pa.setXYZ(i, e[0], e[1], e[2]); }
    pa.needsUpdate = true; });
  return k.api;
}
