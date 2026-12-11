import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

// Shared scaffolding for the album worlds: an orbiting camera you can drag,
// bloom and a film grade, and a few small helpers for particles and glows.

export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export function rng(seed) { let s = seed; return () => (s = s * 16807 % 2147483647) / 2147483647; }

export const NOISE = /* glsl */`
float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y); }
float fbm(vec2 p){ float a=.5, s=0.; for(int i=0;i<5;i++){ s+=a*noise(p); p=p*2.03+vec2(17.,9.); a*=.5; } return s; }
float hash3(vec3 p){ p=fract(p*.3183099+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float noise3(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.-2.*f);
  return mix(mix(mix(hash3(i),hash3(i+vec3(1,0,0)),f.x), mix(hash3(i+vec3(0,1,0)),hash3(i+vec3(1,1,0)),f.x), f.y),
             mix(mix(hash3(i+vec3(0,0,1)),hash3(i+vec3(1,0,1)),f.x), mix(hash3(i+vec3(0,1,1)),hash3(i+vec3(1,1,1)),f.x), f.y), f.z); }
float fbm3(vec3 p){ float a=.5, s=0.; for(int i=0;i<4;i++){ s+=a*noise3(p); p=p*2.02+vec3(11.,5.,7.); a*=.5; } return s; }
`;

let _glow, _puff;
export function glowTex() {
  if (_glow) return _glow;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.25, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return (_glow = new THREE.CanvasTexture(c));
}
export function puffTex() {
  if (_puff) return _puff;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), r = rng(808);
  for (let i = 0; i < 70; i++) { const a = r() * TAU, d = Math.sqrt(r()) * 34, x = 64 + Math.cos(a) * d, y = 64 + Math.sin(a) * d, rad = 9 + r() * 20, gr = g.createRadialGradient(x, y, 0, x, y, rad);
    gr.addColorStop(0, 'rgba(255,255,255,.13)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2); }
  return (_puff = new THREE.CanvasTexture(c));
}
export function glow(color, size, opacity = 1) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  s.scale.setScalar(size); return s;
}
// A cloud of soft points. fill(i) returns [x,y,z] or [x,y,z,r,g,b].
export function points(n, fill, { size = .2, color = 0xffffff, opacity = 1, additive = true, fog = false } = {}) {
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3); let hasCol = false;
  for (let i = 0; i < n; i++) { const p = fill(i); pos.set(p.slice(0, 3), i * 3); if (p.length > 3) { hasCol = true; col.set(p.slice(3, 6), i * 3); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  if (hasCol) g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const m = new THREE.Points(g, new THREE.PointsMaterial({ map: glowTex(), size, color, vertexColors: hasCol, transparent: true, opacity, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, sizeAttenuation: true, fog }));
  m.frustumCulled = false; return m;
}
// A sky dome drawn by a fragment shader; body must set vec3 c from direction d.
export function dome(body, uniforms = {}) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(900, 40, 20), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { uTime: { value: 0 }, ...uniforms },
    vertexShader: `varying vec3 vDir; void main(){ vDir=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `varying vec3 vDir; uniform float uTime;${NOISE}\nvoid main(){ vec3 d=normalize(vDir); vec3 c=vec3(0.);\n${body}\ngl_FragColor=vec4(c,1.); }`,
  }));
  m.renderOrder = -10; m.frustumCulled = false; return m;
}

export function makeKit(renderer, canvas, o) {
  const scene = new THREE.Scene(); scene.background = new THREE.Color(o.bg ?? 0x000000);
  const camera = new THREE.PerspectiveCamera(o.fov ?? 40, 1, .1, o.far ?? 2000);
  const rt = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, samples: 4 });
  const composer = new EffectComposer(renderer, rt);
  composer.addPass(new RenderPass(scene, camera));
  const b = o.bloom ?? [.6, .7, .8];
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(2, 2), b[0], b[1], b[2]));
  composer.addPass(new OutputPass());
  const grade = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uVig: { value: o.vignette ?? .5 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime, uVig; varying vec2 vUv;
    float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
    void main(){ vec2 q=vUv-.5; vec4 c=texture2D(tDiffuse,vUv); float ca=dot(q,q)*.005; c.r=texture2D(tDiffuse,vUv+q*ca).r; c.b=texture2D(tDiffuse,vUv-q*ca).b;
      c.rgb*=mix(1.-uVig,1.,smoothstep(.88,.28,length(q*vec2(1.,.92))));
      c.rgb=mix(c.rgb, c.rgb*c.rgb*(3.-2.*c.rgb), .22);
      c.rgb+=(hash(vUv*vec2(1731.,977.)+fract(uTime)*31.)-.5)*.04;
      gl_FragColor=c; }`,
  });
  composer.addPass(grade);

  const look = new THREE.Vector3(...(o.look ?? [0, 0, 0]));
  let R = o.radius ?? 12, time = 0, intro = 1, active = false, drag = null, yaw = 0, pitch = 0, yawT = 0, pitchT = 0, tick = null;
  const yr = o.yawRange ?? 1.1, p0 = o.pitchMin ?? -.12, p1 = o.pitchMax ?? .45;
  canvas.addEventListener('pointerdown', e => { if (!active) return; drag = { x: e.clientX, y: e.clientY, yaw: yawT, pitch: pitchT }; canvas.setPointerCapture(e.pointerId); canvas.style.cursor = 'grabbing'; });
  canvas.addEventListener('pointermove', e => { if (!active || !drag) return;
    yawT = clamp(drag.yaw - (e.clientX - drag.x) * .0045, -yr, yr); pitchT = clamp(drag.pitch + (e.clientY - drag.y) * .0032, p0, p1); });
  const end = () => { if (drag && active) canvas.style.cursor = 'grab'; drag = null; };
  canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end);

  const api = {
    resize(w, h) {
      camera.aspect = w / h; camera.updateProjectionMatrix();
      R = (o.radius ?? 12) * (w / h < .8 ? (o.portrait ?? 1.5) : 1);
      composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(w, h);
    },
    update(dt) {
      time += dt; grade.uniforms.uTime.value = time;
      if (tick) tick(time, dt);
      intro = Math.max(intro - dt / (o.reduced ? .01 : (o.introTime ?? 5)), 0);
      const io = intro * intro * (3 - 2 * intro), k = 1 - Math.exp(-dt * 4);
      yaw += (yawT - yaw) * k; pitch += (pitchT - pitch) * k;
      const az = (o.az ?? 0) + yaw + (o.reduced ? 0 : Math.sin(time * .08) * (o.drift ?? .16)) + io * (o.introYaw ?? .35);
      const el = (o.el ?? .1) + pitch + io * .1, rad = R * (1 + io * (o.introPull ?? .45));
      camera.position.set(look.x + Math.sin(az) * Math.cos(el) * rad, look.y + Math.sin(el) * rad, look.z + Math.cos(az) * Math.cos(el) * rad);
      if (o.minY != null) camera.position.y = Math.max(camera.position.y, o.minY);
      camera.lookAt(look);
    },
    render() { renderer.toneMapping = o.tone ?? THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = o.exposure ?? 1; composer.render(); },
    warm() { try { renderer.compile(scene, camera); } catch (e) { /* compiled on first frame */ } },
    enter() { active = true; intro = 1; yaw = yawT = pitch = pitchT = 0; canvas.style.cursor = 'grab'; },
    leave() { active = false; drag = null; },
  };
  return { scene, camera, look, api, onTick(fn) { tick = fn; }, get time() { return time; } };
}
