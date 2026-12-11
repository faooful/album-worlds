import * as THREE from 'three';
import { makeKit, NOISE, TAU, rng, glow, points } from './kit.js';

// Worlds rebuilt against the actual covers.
const ADD = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false };

// ---------- In Keeping Secrets of Silent Earth: 3 ----------
// The cover: a black night sky, a thin crescent moon up and to the left, and a broken field of
// brown-grey cloud lit from behind.
export function secrets(renderer, canvas, o) {
  const k = makeKit(renderer, canvas, { ...o, bg: 0x030303, look: [0, 9, 0], radius: 26, el: -.56, az: 0, fov: 46, bloom: [.35, .8, .8], vignette: .5,
    pitchMin: -.3, pitchMax: .3, yawRange: 1.3, drift: .1, introPull: .12, introYaw: .2, exposure: 1.05, tone: THREE.NoToneMapping });
  const { scene, camera } = k;
  const u = { uTime: { value: 0 }, uMoon: { value: new THREE.Vector3(-.42, .5, -1).normalize() } };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(800, 48, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: u,
    vertexShader: `varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `varying vec3 vW; uniform float uTime; uniform vec3 uMoon;${NOISE}
    float dens(vec3 p, float lo, float hi){
      vec2 q=p.xz*.0105+vec2(uTime*.0045, uTime*.0012);
      float base=fbm(q+vec2(0.,p.y*.004)), det=fbm(q*3.3+vec2(p.y*.03,-uTime*.003)), fine=noise(q*13.+p.y*.1);
      float cov=base*.82+det*.3+fine*.06;
      float h=(p.y-lo)/(hi-lo); float prof=smoothstep(0.,.25,h)*smoothstep(1.,.5,h);
      return smoothstep(.56,.8,cov+prof*.12-.06)*prof; }
    vec4 layer(vec3 ro, vec3 rd, float lo, float hi, float sgn, vec3 lit, vec3 dark){
      float dy=rd.y*sgn; if(dy<.015) return vec4(0.);
      float t0=(lo-ro.y*sgn)/dy, t1=(hi-ro.y*sgn)/dy; if(t1<0.) return vec4(0.); t0=max(t0,0.);
      const int N=14; float st=(t1-t0)/float(N); vec3 col=vec3(0.); float a=0.;
      float j=hash(gl_FragCoord.xy)*st;
      for(int i=0;i<N;i++){ vec3 p=ro+rd*(t0+j+st*float(i)); p.y*=sgn; float d=dens(p,lo,hi);
        if(d>.01){ float l=dens(p+vec3(uMoon.x,uMoon.y*sgn,uMoon.z)*9.,lo,hi); float li=exp(-l*2.6);
          float w=(1.-exp(-d*st*.11))*(1.-a); col+=mix(dark,lit,li*(.35+.65*(p.y-lo)/(hi-lo)*0.+.65*li))*w; a+=w; if(a>.98) break; } }
      float far=exp(-t0*.0016); return vec4(col*far, a*far); }
    void main(){ vec3 rd=normalize(vW-cameraPosition), ro=cameraPosition;
      vec3 c=vec3(.010,.009,.010)+vec3(.012,.010,.008)*pow(1.-abs(rd.y),3.);
      // the crescent: a lit disc with a shadow disc pushed across it
      float md=dot(rd,uMoon); vec3 mx=normalize(cross(vec3(0.,1.,0.),uMoon)), my=cross(uMoon,mx);
      vec2 mp=vec2(dot(rd,mx),dot(rd,my))/.042;
      float disc=smoothstep(1.,.96,length(mp))*step(0.,md);
      float shade=smoothstep(.985,1.03,length(mp-vec2(.3,-.08))*1.1);
      float tex=.75+.35*fbm(mp*3.+4.);
      c+=vec3(.86,.80,.70)*disc*shade*tex*1.25;
      c+=vec3(.20,.17,.13)*pow(max(md,0.),600.)*.9+vec3(.07,.06,.05)*pow(max(md,0.),40.);
      float near=pow(max(md,0.),6.);
      vec3 lit=vec3(.36,.30,.245)*(1.+near*1.3), dark=vec3(.04,.032,.027);
      vec4 up=layer(ro,rd,46.,82.,1.,lit,dark);
      c=mix(c,up.rgb/max(up.a,.001),up.a);
      vec4 dn=layer(ro,rd,30.,60.,-1.,lit*.5,dark*.7);
      c=mix(c,dn.rgb/max(dn.a,.001),dn.a);
      gl_FragColor=vec4(c,1.); }`,
  }));
  sky.frustumCulled = false; scene.add(sky);
  // a few wisps close to the camera, so the cloud has depth when you look around
  const wr = rng(31), wisps = [];
  for (let i = 0; i < 26; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: wispTex(), color: new THREE.Color(.36, .31, .27), transparent: true, opacity: .05 + wr() * .06, depthWrite: false, fog: false }));
    s.userData = { x: (wr() - .5) * 150, y: 22 + wr() * 30, z: -20 - wr() * 110, v: .5 + wr() * 1.2, r: wr() * 6 };
    s.scale.set(40 + wr() * 50, 16 + wr() * 18, 1); scene.add(s); wisps.push(s);
  }
  k.onTick((t) => {
    u.uTime.value = t; sky.position.copy(camera.position);
    for (const s of wisps) { const d = s.userData; s.position.set(((d.x + t * d.v + 75) % 150) - 75, d.y, d.z); s.material.rotation = d.r; }
  });
  return k.api;
}
let _wisp;
function wispTex() {
  if (_wisp) return _wisp;
  const c = document.createElement('canvas'); c.width = 256; c.height = 128; const g = c.getContext('2d'), r = rng(77);
  for (let i = 0; i < 90; i++) { const x = 40 + r() * 176, y = 40 + r() * 48, rad = 14 + r() * 34, gr = g.createRadialGradient(x, y, 0, x, y, rad);
    gr.addColorStop(0, 'rgba(255,255,255,.1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2); }
  return (_wisp = new THREE.CanvasTexture(c));
}

// ---------- Good Apollo, I'm Burning Star IV ----------
// The cover used here: a distressed red roman numeral IV on black.
export function apollo(renderer, canvas, o) {
  const k = makeKit(renderer, canvas, { ...o, bg: 0x000000, look: [0, 4.7, 0], radius: 25.5, el: .03, fov: 36, bloom: [.3, .7, .82], vignette: .45,
    pitchMin: -.08, pitchMax: .35, yawRange: 1.25, minY: .6, portrait: 2.35, exposure: 1 });
  const { scene } = k; scene.fog = new THREE.FogExp2(0x000000, .012);
  const S = (pts) => { const sh = new THREE.Shape(); pts.forEach(([x, y], i) => { const X = (x - 320) / 43.5, Y = (535 - y) / 43.5; i ? sh.lineTo(X, Y) : sh.moveTo(X, Y); }); sh.closePath(); return sh; };
  const I = S([[25, 100], [178, 100], [178, 107], [146, 113], [133, 121], [130, 136], [130, 498], [133, 514], [146, 522], [175, 528], [175, 535], [28, 535], [28, 528], [56, 522], [66, 514], [68, 498], [68, 136], [65, 121], [56, 113], [25, 107]]);
  const V = S([[185, 100], [300, 100], [300, 107], [276, 112], [268, 120], [272, 134], [401, 452], [537, 132], [540, 120], [532, 112], [492, 107], [492, 100], [615, 100], [615, 107], [590, 113], [576, 124], [568, 140], [386, 540], [378, 540], [216, 138], [208, 122], [198, 113], [185, 107]]);
  const geo = new THREE.ExtrudeGeometry([I, V], { depth: 1.5, bevelEnabled: true, bevelThickness: .07, bevelSize: .06, bevelSegments: 3, curveSegments: 4 });
  geo.translate(0, 0, -.75);
  { const p = geo.attributes.position, uv = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { uv[i * 2] = (p.getX(i) + 7.4) / 14.8 + p.getZ(i) * .02; uv[i * 2 + 1] = (p.getY(i) + .2) / 10.4; } geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); }
  // worn red paint: solid at the top, eaten away by black flecks toward the feet and the edges
  const cv = document.createElement('canvas'); cv.width = cv.height = 2048; const g = cv.getContext('2d'), r = rng(404);
  g.fillStyle = '#d81f2e'; g.fillRect(0, 0, 2048, 2048);
  for (let i = 0; i < 900; i++) { const x = r() * 2048, y = r() * 2048, rad = 20 + r() * 120, gr = g.createRadialGradient(x, y, 0, x, y, rad);
    gr.addColorStop(0, r() < .5 ? 'rgba(120,8,20,.10)' : 'rgba(240,60,60,.07)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2); }
  g.fillStyle = '#000';
  for (let i = 0; i < 52000; i++) { const y = Math.pow(r(), .42) * 2048, x = r() * 2048, wear = Math.pow(y / 2048, 3.2);
    if (r() > .05 + wear * .95) continue; const s = .6 + r() * r() * (2 + wear * 9); g.globalAlpha = .55 + r() * .45; g.beginPath(); g.ellipse(x, y, s, s * (.5 + r()), r() * 3, 0, 7); g.fill(); }
  for (let i = 0; i < 260; i++) { const x = r() * 2048, y = 300 + Math.pow(r(), .5) * 1748; g.globalAlpha = .5; g.lineWidth = .8 + r() * 1.6; g.strokeStyle = '#000';
    g.beginPath(); g.moveTo(x, y); let px = x, py = y; for (let s = 0; s < 6; s++) { px += (r() - .5) * 26; py += r() * 30; g.lineTo(px, py); } g.stroke(); }
  for (let i = 0; i < 120; i++) { const x = r() * 2048, y = 1250 + r() * 800, n = 20 + r() * 80; for (let j = 0; j < n; j++) { const a = r() * TAU, d = r() * r() * 70; g.globalAlpha = .8; g.beginPath(); g.arc(x + Math.cos(a) * d, y + Math.sin(a) * d * .7, .8 + r() * 3.5, 0, 7); g.fill(); } }
  g.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const paint = new THREE.MeshStandardMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: .42, roughness: .62, metalness: .05 });
  const iv = new THREE.Mesh(geo, paint); scene.add(iv);
  // the black floor: a dim mirror image under a dark glass sheet
  const mirror = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, color: 0x5a5a5a, fog: true })); mirror.scale.y = -1; mirror.position.y = -.02; scene.add(mirror);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x000000, roughness: .35, metalness: .2, transparent: true, opacity: .72 }));
  floor.position.y = -.01; scene.add(floor);
  const key = new THREE.DirectionalLight(0xfff0ea, 1.5); key.position.set(-8, 14, 22); scene.add(key);
  const rim = new THREE.DirectionalLight(0xff2030, 1.2); rim.position.set(10, 8, -20); scene.add(rim);
  scene.add(new THREE.AmbientLight(0x401014, .6));
  const halo = glow(0xff1020, 34, .07); halo.position.set(0, 5, -3); scene.add(halo);
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(40, 16).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: wispTex(), color: 0xff1a28, ...ADD, opacity: .16 })); pool.position.set(0, .03, 2.5);
  // flecks of the paint, lifting off
  const N = 900, er = rng(8), ed = Array.from({ length: N }, () => [(er() - .5) * 26, er() * 13, (er() - .5) * 14, .08 + er() * .35, er() * 9]);
  const flecks = points(N, i => ed[i].slice(0, 3), { size: .09, color: 0xff3040, opacity: .8 }); scene.add(flecks);
  k.onTick((t, dt) => { const pa = flecks.geometry.attributes.position;
    for (let i = 0; i < N; i++) { const e = ed[i]; e[1] += e[3] * dt; if (e[1] > 13) e[1] = 0; pa.setXYZ(i, e[0] + Math.sin(t * .3 + e[4]) * .5, e[1], e[2] + Math.cos(t * .23 + e[4]) * .4); }
    pa.needsUpdate = true; halo.material.opacity = .06 + .02 * Math.sin(t * .6); });
  return k.api;
}

// ---------- Ænima ----------
// The cover: a white-hot rectangle bursting into icy streaks, in a dark field tiled with dim teal eyes,
// all behind lenticular scan lines.
export function aenima(renderer, canvas, o) {
  const k = makeKit(renderer, canvas, { ...o, bg: 0x010204, look: [0, 0, 0], radius: 17, el: .0, fov: 38, bloom: [.5, .55, .9], vignette: .62,
    pitchMin: -.4, pitchMax: .4, yawRange: 1.0, portrait: 1.55, exposure: 1 });
  const { scene, camera } = k; scene.fog = new THREE.FogExp2(0x010204, .03);
  const W = 5.3, H = 3.9;
  const slab = new THREE.Mesh(new THREE.BoxGeometry(W, H, .5), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.7, 1.8, 1.85), fog: false })); scene.add(slab);
  const hu = { uTime: { value: 0 } };
  const haze = new THREE.Mesh(new THREE.PlaneGeometry(W * 2.6, H * 2.8), new THREE.ShaderMaterial({ ...ADD, uniforms: hu,
    vertexShader: `varying vec2 vP; void main(){ vP=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `varying vec2 vP; uniform float uTime;${NOISE}
    void main(){ vec2 q=max(abs(vP)-vec2(${(W / 2).toFixed(2)},${(H / 2).toFixed(2)}),0.); float d=length(q);
      float n=fbm(vec2(vP.x*5.,vP.y*.6-uTime*.15))*.5+fbm(vec2(vP.y*5.,vP.x*.6+uTime*.12))*.5;
      float a=exp(-d*1.5)*(.5+.6*n); gl_FragColor=vec4(mix(vec3(.2,.6,.58),vec3(.9,1.,1.),exp(-d*3.5))*a*.4,1.); }` }));
  haze.position.z = -.3; scene.add(haze);
  // the streaks: crossed blades standing off every edge of the rectangle
  const blade = (() => { const a = new THREE.PlaneGeometry(1, 1).translate(0, .5, 0), b = a.clone().rotateY(Math.PI / 2); const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([...a.attributes.position.array, ...b.attributes.position.array]), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([...a.attributes.uv.array, ...b.attributes.uv.array]), 2));
    g.setIndex([...a.index.array, ...[...b.index.array].map(i => i + 4)]); return g; })();
  const NB = 2600, su = { uTime: { value: 0 } };
  const streaks = new THREE.InstancedMesh(blade, new THREE.ShaderMaterial({ ...ADD, uniforms: su, side: THREE.DoubleSide,
    vertexShader: `varying vec2 vUv; varying float vH; uniform float uTime;
    void main(){ vUv=uv; vec4 o=instanceMatrix[3]; vH=fract(sin(dot(o.xy,vec2(12.9898,78.233)))*43758.5453);
      vec3 p=position; p.y*=1.+.22*sin(uTime*(1.5+vH*4.)+vH*40.);
      gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(p,1.); }`,
    fragmentShader: `varying vec2 vUv; varying float vH;
    void main(){ float l=vUv.y; float w=1.-abs(vUv.x-.5)*2.; float a=pow(1.-l,1.7)*pow(w,1.5);
      vec3 c=mix(vec3(.16,.62,.60),vec3(1.,1.,1.),pow(1.-l,2.6)); gl_FragColor=vec4(c*a*(.14+.3*vH),1.); }` }), NB);
  { const r = rng(5), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), per = 2 * (W + H);
    for (let i = 0; i < NB; i++) { let d = r() * per, x, y, ang;
      if (d < W) { x = d - W / 2; y = H / 2; ang = 0; } else if (d < W + H) { x = W / 2; y = H / 2 - (d - W); ang = -Math.PI / 2; }
      else if (d < 2 * W + H) { x = W / 2 - (d - W - H); y = -H / 2; ang = Math.PI; } else { x = -W / 2; y = -H / 2 + (d - 2 * W - H); ang = Math.PI / 2; }
      const horiz = Math.abs(ang) > 1 && Math.abs(ang) < 2, edge = horiz ? Math.abs(y) / (H / 2) : Math.abs(x) / (W / 2);
      const len = (.35 + Math.pow(r(), 2.4) * (horiz ? 5.2 : 3.6)) * (1.05 - edge * edge * .55), inset = r() * .5;
      e.set((r() - .5) * .5, 0, ang + (r() - .5) * .13); q.setFromEuler(e);
      const ox = horiz ? -Math.sign(x) * inset : 0, oy = horiz ? 0 : -Math.sign(y) * inset;
      m.compose(new THREE.Vector3(x + ox, y + oy, (r() - .5) * 1.1), q, new THREE.Vector3(.03 + r() * .09, len, .03 + r() * .09)); streaks.setMatrixAt(i, m); } }
  streaks.frustumCulled = false; scene.add(streaks);
  // the eyes: soft teal, heavy lidded, repeated across the dark
  const ec = document.createElement('canvas'); ec.width = 256; ec.height = 192; { const g = ec.getContext('2d');
    g.filter = 'blur(7px)'; g.translate(128, 96);
    const sk = g.createRadialGradient(0, 0, 10, 0, 0, 120); sk.addColorStop(0, 'rgba(74,120,118,.95)'); sk.addColorStop(.6, 'rgba(40,74,76,.7)'); sk.addColorStop(1, 'rgba(10,24,28,0)'); g.fillStyle = sk; g.beginPath(); g.ellipse(0, 0, 118, 84, 0, 0, 7); g.fill();
    g.fillStyle = 'rgba(128,176,170,.95)'; g.beginPath(); g.moveTo(-78, 4); g.quadraticCurveTo(0, -52, 78, 4); g.quadraticCurveTo(0, 46, -78, 4); g.fill();
    g.fillStyle = 'rgba(46,92,92,1)'; g.beginPath(); g.arc(2, 0, 31, 0, 7); g.fill();
    g.fillStyle = 'rgba(2,6,8,1)'; g.beginPath(); g.arc(2, 0, 17, 0, 7); g.fill();
    g.strokeStyle = 'rgba(8,20,24,.9)'; g.lineWidth = 9; g.beginPath(); g.moveTo(-88, 2); g.quadraticCurveTo(0, -66, 88, 2); g.stroke();
    g.strokeStyle = 'rgba(8,20,24,.6)'; g.lineWidth = 6; g.beginPath(); g.moveTo(-84, -26); g.quadraticCurveTo(0, -92, 84, -26); g.stroke(); }
  const eTex = new THREE.CanvasTexture(ec); eTex.colorSpace = THREE.SRGBColorSpace;
  const eu = { uTime: { value: 0 }, uMap: { value: eTex } }, NE = 520;
  const eyes = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: eu, fog: false,
    vertexShader: `varying vec2 vUv; varying float vB; uniform float uTime;
    void main(){ vUv=uv; vec4 o=instanceMatrix[3]; float h=fract(sin(dot(o.xy,vec2(41.3,17.7)))*9173.3);
      float r=length(o.xy*vec2(.8,1.)); vB=(.34+.75*exp(-r*r*.012))*(.72+.28*sin(uTime*(.4+h)+h*30.))*exp(o.z*.07);
      float blink=1.-.9*smoothstep(.985,1.,sin(uTime*(.3+h*.4)+h*50.));
      vec3 p=position; p.y*=blink; gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(p,1.); }`,
    fragmentShader: `varying vec2 vUv; varying float vB; uniform sampler2D uMap;
    void main(){ vec4 t=texture2D(uMap,vUv); gl_FragColor=vec4(t.rgb*vB, t.a*min(vB*1.6,1.)); }` }), NE);
  { const r = rng(61), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(); let n = 0;
    for (let layer = 0; layer < 3 && n < NE; layer++) { const z = -1.6 - layer * 2.6, sx = 2.5 + layer * .25, sy = 1.9 + layer * .2, cols = 13 + layer * 2, rows = 13 + layer * 2;
      for (let j = 0; j < rows && n < NE; j++) for (let i = 0; i < cols && n < NE; i++) {
        const x = (i - (cols - 1) / 2 + (j % 2) * .5) * sx + (r() - .5) * .5, y = (j - (rows - 1) / 2) * sy + (r() - .5) * .4;
        if (layer > 0 && r() < .35) continue;
        e.set(0, 0, (r() - .5) * .9); q.setFromEuler(e); const s = 2.5 + r() * .8;
        m.compose(new THREE.Vector3(x, y, z + (r() - .5) * .8), q, new THREE.Vector3(s, s * .75, 1)); eyes.setMatrixAt(n++, m); } }
    eyes.count = n; }
  eyes.frustumCulled = false; eyes.renderOrder = -1; scene.add(eyes);
  // lenticular scan lines, fixed to the lens
  scene.add(camera);
  const lines = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, fog: false,
    vertexShader: `void main(){ gl_Position=vec4(position.xy,0.,1.); }`,
    fragmentShader: `void main(){ float l=step(.5,fract(gl_FragCoord.y/4.)); gl_FragColor=vec4(0.,0.,0.,l*.34); }` }));
  lines.frustumCulled = false; lines.renderOrder = 50; camera.add(lines);
  const core = glow(0xbfefff, 11, .07); core.position.z = .4; scene.add(core);
  scene.add(points(500, i => { const q = rng(i + 9); return [(q() - .5) * 30, (q() - .5) * 22, (q() - .5) * 14 + 2, .5, .85, .85]; }, { size: .06, opacity: .5 }));
  k.onTick(t => { hu.uTime.value = su.uTime.value = eu.uTime.value = t; core.material.opacity = .06 + .02 * Math.sin(t * 1.3); });
  return k.api;
}
