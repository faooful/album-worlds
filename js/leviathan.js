import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

// An original storm scene made after the mood of the Leviathan cover:
// a white whale breaching over a ship, heavy teal swell, an ember sky.

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
function rng(seed) { let s = seed; return () => (s = s * 16807 % 2147483647) / 2147483647; }

// One list of swells drives the GPU surface and the CPU heights the ship rides on.
const WAVES = [ // heading in degrees, steepness, wavelength
  [28, .21, 74], [57, .19, 46], [10, .16, 29], [74, .13, 17.5], [-16, .10, 10.5], [44, .09, 6.3],
];
const RIPPLES = [[63, .075, 3.7], [-4, .065, 2.3], [35, .05, 1.45], [102, .05, 2.9], [-38, .045, 1.8], [18, .04, 1.05], [80, .035, .78]];
const TIME_SCALE = .62;
const dirOf = a => [Math.cos(a * Math.PI / 180), Math.sin(a * Math.PI / 180)];
const waveArgs = ([a, q, l], qx = '') => { const d = dirOf(a); return `vec2(${d[0].toFixed(4)},${d[1].toFixed(4)}),${q.toFixed(3)}${qx},${l.toFixed(2)}`; };
function seaHeight(x, z, t) {
  let y = 0;
  for (const [a, q, l] of WAVES) {
    const d = dirOf(a), k = TAU / l;
    y += q / k * Math.sin(k * (d[0] * x + d[1] * z - Math.sqrt(9.8 / k) * t));
  }
  return y;
}

const NOISE = /* glsl */`
float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y); }
float worley(vec2 p){ vec2 i=floor(p), f=fract(p); float d=1.;
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g=vec2(float(x),float(y)); vec2 o=vec2(hash(i+g),hash(i+g+31.7)); vec2 r=g+o-f; d=min(d,dot(r,r)); }
  return sqrt(d); }
float fbm(vec2 p){ float a=.5, s=0.; for(int i=0;i<5;i++){ s+=a*noise(p); p=p*2.03+vec2(17.,9.); a*=.5; } return s; }
`;
const SKY = /* glsl */`
uniform vec3 uSunDir; uniform float uFlash;
vec3 skyBase(vec3 d){
  float h=max(d.y,0.); float az=atan(d.x,-d.z);
  vec3 gold=vec3(.8,.56,.13), red=vec3(.4,.03,.028), dark=vec3(.045,.006,.012), teal=vec3(.05,.15,.16);
  vec3 c=mix(red, dark, smoothstep(.3,.85,h));
  c=mix(c, teal, smoothstep(-.25,-1.2,az)*smoothstep(.55,0.,h)*.9);
  float g=exp(-az*az*6.5)*exp(-pow((h-.07)*5.5,2.))*.8;
  c=mix(c, gold, g);
  return c;
}
`;

export function createLeviathan(renderer, canvas, { reduced }) {
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x2a3c40, 0.004);
  const camera = new THREE.PerspectiveCamera(42, 1, 0.3, 2400);
  const sunDir = new THREE.Vector3(0.06, 0.2, -1).normalize();
  const shared = { uTime: { value: 0 }, uSunDir: { value: sunDir }, uFlash: { value: 0 } };

  // ---------- lights ----------
  const sun = new THREE.DirectionalLight(0xffc266, 1.8); sun.position.copy(sunDir).multiplyScalar(100); scene.add(sun);
  scene.add(new THREE.HemisphereLight(0xcfdde2, 0x1c7088, 1.05));
  const fill = new THREE.DirectionalLight(0xfff6ea, 3.1); fill.position.set(-38, 52, 60); scene.add(fill);
  const bounce = new THREE.DirectionalLight(0x55c2d4, .9); bounce.position.set(40, -6, 30); scene.add(bounce);
  const strike = new THREE.DirectionalLight(0xcfe0ff, 0); strike.position.set(20, 80, -40); scene.add(strike);

  // ---------- sky ----------
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1800, 48, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: shared,
    vertexShader: `varying vec3 vDir; void main(){ vDir=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `varying vec3 vDir; uniform float uTime;${NOISE}${SKY}
    float cloudD(vec2 uv){ float n=fbm(uv*1.1+vec2(uTime*.022,uTime*.012)); float n2=fbm(uv*2.7-vec2(uTime*.03,0.)+n*1.6); return smoothstep(.12,.52,n*.62+n2*.5); }
    void main(){
      vec3 d=normalize(vDir); vec3 c=skyBase(d);
      float sd=max(dot(d,uSunDir),0.);
      c+=vec3(1.1,.8,.3)*pow(sd,30.)*.16;
      vec2 uv=d.xz/(max(d.y,0.)+.16);
      float dens=cloudD(uv)*smoothstep(.012,.13,d.y);
      vec2 toSun=normalize(uSunDir.xz/(uSunDir.y+.16)-uv+1e-4);
      float shade=0.; for(int i=1;i<=4;i++) shade+=cloudD(uv+toSun*.11*float(i));
      float T=exp(-shade*1.15);
      vec3 lit=mix(vec3(.07,.006,.012), vec3(.66,.06,.035), T*(.45+.55*pow(sd,2.)));
      lit+=vec3(.5,.3,.06)*smoothstep(.3,0.,d.y)*T*pow(sd,3.);
      lit+=vec3(1.2,.7,.2)*pow(sd,9.)*dens*(1.-dens)*2.;
      c=mix(c, lit, dens*.96);
      float sh=fbm(vec2(atan(d.z,d.x)*11.,2.3))*fbm(vec2(atan(d.z,d.x)*37.,d.y*6.+uTime*.05));
      c*=1.-smoothstep(.16,.42,sh)*smoothstep(.2,.02,d.y)*smoothstep(-.01,.03,d.y)*.2;
      c=mix(c, vec3(.01,.12,.16), smoothstep(-.005,-.06,d.y));
      float cover=dens;
      c+=(cover*.9+.12)*uFlash*vec3(.6,.72,1.)*1.6*smoothstep(-.05,.3,d.y);
      gl_FragColor=vec4(c,1.);
    }`,
  }));
  sky.renderOrder = -10; sky.frustumCulled = false;
  { // light the whale and the ship with the sky itself
    const cubeRT = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType });
    const cubeCam = new THREE.CubeCamera(1, 4000, cubeRT), skyScene = new THREE.Scene();
    skyScene.add(sky); cubeCam.update(renderer, skyScene);
    const pm = new THREE.PMREMGenerator(renderer);
    scene.environment = pm.fromCubemap(cubeRT.texture).texture; scene.environmentIntensity = .45;
    pm.dispose(); cubeRT.dispose();
  }
  scene.add(sky);

  // ---------- ocean ----------
  const SEA = 1700, SEG = 420;
  const seaGeo = new THREE.PlaneGeometry(2, 2, SEG, SEG).rotateX(-Math.PI / 2);
  { // squeeze the grid toward the middle so the swell is finely tessellated where the camera is
    const p = seaGeo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i);
      p.setXYZ(i, Math.sign(x) * Math.pow(Math.abs(x), 2.6) * SEA, 0, Math.sign(z) * Math.pow(Math.abs(z), 2.6) * SEA + 14);
    }
  }
  const seaU = { ...shared, uWhale: { value: new THREE.Vector4(0, 0, 7, 1) }, uShip: { value: new THREE.Vector4(0, 0, 1, 0) } };
  const sea = new THREE.Mesh(seaGeo, new THREE.ShaderMaterial({
    uniforms: seaU, fog: false,
    vertexShader: `uniform float uTime; varying vec2 vP0; varying vec3 vW; varying float vCrest;
    #define W(D,Q,L) { float k=6.2831853/L; float f=k*(dot(D,p0)-sqrt(9.8/k)*t); float a=(Q)/k; disp+=vec3(D.x*a*cos(f), a*sin(f), D.y*a*cos(f)); crest+=(Q)*sin(f); }
    void main(){
      vec2 p0=position.xz; float t=uTime*${TIME_SCALE.toFixed(2)}; vec3 disp=vec3(0.); float crest=0.;
      ${WAVES.map(w => `W(${waveArgs(w)})`).join('\n      ')}
      vec3 p=position+disp; vP0=p0; vW=p; vCrest=crest;
      gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
    }`,
    fragmentShader: `uniform float uTime; uniform vec4 uWhale; uniform vec4 uShip;
    varying vec2 vP0; varying vec3 vW; varying float vCrest;${NOISE}${SKY}
    #define W(D,Q,L) { float k=6.2831853/L; float f=k*(dot(D,p0)-sqrt(9.8/k)*t); float s=sin(f), c=cos(f); T+=vec3(-D.x*D.x*(Q)*s, D.x*(Q)*c, -D.x*D.y*(Q)*s); B+=vec3(-D.x*D.y*(Q)*s, D.y*(Q)*c, -D.y*D.y*(Q)*s); crest+=(Q)*s; }
    #define LAG(D,Q,L) { float k=6.2831853/L; lag+=(Q)*sin(k*(dot(D,p0)-sqrt(9.8/k)*(t-2.4))); }
    void main(){
      vec2 p0=vP0; float t=uTime*${TIME_SCALE.toFixed(2)};
      vec3 toCam=cameraPosition-vW; float dist=length(toCam); vec3 V=toCam/dist;
      float near=exp(-dist*.016);
      vec3 T=vec3(1.,0.,0.), B=vec3(0.,0.,1.); float crest=0.;
      ${WAVES.map(w => `W(${waveArgs(w)})`).join('\n      ')}
      float big=crest; float lag=0.;
      ${WAVES.slice(0, 4).map(w => `LAG(${waveArgs(w)})`).join('\n      ')}
      ${RIPPLES.map(w => `W(${waveArgs(w, '*near')})`).join('\n      ')}
      vec3 N=normalize(cross(B,T));
      vec2 q=vW.xz*.5+vec2(uTime*.35,uTime*.2);
      float e=.35; float n0=fbm(q);
      N=normalize(N+vec3(n0-fbm(q+vec2(e,0.)),0.,n0-fbm(q+vec2(0.,e)))*(.9*near+.12));
      if(dot(N,V)<0.) N=reflect(N,V);

      float fres=.025+.975*pow(1.-max(dot(N,V),0.),5.);
      vec3 R=reflect(-V,N); R.y=abs(R.y)+.02; R=normalize(R);
      vec3 refl=skyBase(R)*mix(.4,.85,smoothstep(.3,.7,fbm(R.xz/(R.y+.2)*1.3)));
      float hgt=vW.y;
      vec3 KL=normalize(vec3(-.42,.68,.6));
      vec3 water=mix(vec3(.0,.06,.12), vec3(.015,.4,.54), smoothstep(-2.5,5.,hgt));
      vec3 sunH=normalize(vec3(uSunDir.x,0.,uSunDir.z));
      // the whale's long shadow, thrown toward the camera
      vec2 rel=vW.xz-uWhale.xy; float along=dot(rel,-sunH.xz), across=abs(dot(rel,vec2(-sunH.z,sunH.x)));
      float shadow=smoothstep(10.,3.,across)*smoothstep(-5.,5.,along)*smoothstep(60.,15.,along)*.3;
      float lightK=1.-shadow;

      // foam: lacy cells that fill in where the water is breaking
      float fn=fbm(vW.xz*.42+vec2(uTime*.12,0.)), fn2=fbm(vW.xz*1.9-vec2(0.,uTime*.25));
      vec2 fp=vW.xz*.5, flow=vec2(uTime*.07,uTime*.04);
      float lace=max(smoothstep(.18,.8,worley(fp+flow+fn*.6)), .85*smoothstep(.25,.8,worley(fp*2.9-flow*2.+fn2)));
      float mask=smoothstep(.2,.6, big+(fn-.5)*.62);
      mask=max(mask, .55*smoothstep(.1,.5, lag+(fn-.5)*.55));
      mask+=smoothstep(.56,.74,fbm(vec2(dot(vW.xz,vec2(.83,.55))*.06, dot(vW.xz,vec2(-.55,.83))*.5)+uTime*.05))*.26*smoothstep(-.3,.4,big);
      float dw=length(rel);
      float churn=smoothstep(uWhale.z+11.,uWhale.z-2.,dw)*uWhale.w;
      mask+=churn*(.55+.6*fn);
      float ds=length(vW.xz-uShip.xy);
      mask+=smoothstep(11.,3.,ds)*.9;
      mask=clamp(mask,0.,1.);
      float foam=smoothstep(1.-mask, 1.28-mask, lace*.58+fn2*.5)*smoothstep(0.,.06,mask);
      foam=mix(foam, mask*(.4+.6*fn2), 1.-near*.999);

      float through=pow(max(dot(-V,sunH),0.),3.)*smoothstep(.5,5.5,hgt)*lightK;
      water+=vec3(.08,.6,.7)*through*.5;
      water+=vec3(.1,.5,.58)*mask*(.4+.4*lightK);
      vec3 col=mix(water, refl, fres*.55);
      vec3 Hh=normalize(V+KL);
      float spec=pow(max(dot(N,Hh),0.),260.);
      col+=vec3(1.,.98,.92)*(spec*3.+pow(max(dot(N,Hh),0.),40.)*.1)*near;

      float ndl=max(dot(N,KL),0.);
      vec3 foamCol=vec3(1.,1.,.97)*(.46+.72*ndl)*(.8+.2*lace)+vec3(.04,.15,.2)+vec3(.6,.7,1.)*uFlash;
      col=mix(col, foamCol, foam*.94);
      col+=vec3(.25,.33,.5)*uFlash*(.2+fres);

      vec3 fogc=mix(skyBase(normalize(vec3(-V.x,.012,-V.z))), vec3(.07,.28,.34), .55);
      float fg=1.-exp(-pow(dist*.0027,1.5));
      col=mix(col, fogc, fg);
      gl_FragColor=vec4(col,1.);
    }`,
  }));
  sea.frustumCulled = false; scene.add(sea);

  // ---------- whale ----------
  const whale = new THREE.Group(); whale.scale.setScalar(1.72); scene.add(whale);
  const WL = 36;
  const CREST = { u0: .134, u1: .646, t0: .02, t1: .45 };
  const bodyR = t => {
    const cap = t < .05 ? .9 * Math.pow(1 - (1 - t / .05) ** 2, .42) : .9 + .1 * smooth(.05, .14, t);
    const s = clamp((t - .36) / .64, 0, 1);
    const brow = 1 + .24 * Math.exp(-(((t - .1) / .12) ** 2)) - .07 * Math.exp(-(((t - .3) / .06) ** 2));
    return [2.55 * brow * cap * lerp(1, .1, Math.pow(s, 1.12)), 3.15 * brow * cap * lerp(1, .2, Math.pow(s, 1.45)) * (1 + .07 * Math.sin(Math.PI * clamp((t - .3) / .4, 0, 1)))];
  };
  const bodyPoint = (t, th, out) => {
    const [rx, ry] = bodyR(t), n = lerp(2.7, 2, smooth(.2, .5, t)), c = Math.cos(th), s = Math.sin(th);
    const jaw = s < 0 ? lerp(.78, 1, smooth(.2, .42, t)) : 1;
    return out.set(rx * jaw * Math.sign(c) * Math.pow(Math.abs(c), 2 / n), ry * Math.sign(s) * Math.pow(Math.abs(s), 2 / n) - .25 * Math.sin(Math.PI * t), WL * (.5 - t));
  };
  {
    const NS = 110, NR = 44, pos = [], uv = [], idx = [], v = new THREE.Vector3();
    for (let i = 0; i <= NS; i++) {
      const t = Math.pow(i / NS, 1.55);
      for (let j = 0; j <= NR; j++) {
        bodyPoint(t, -Math.PI / 2 + j / NR * TAU, v);
        pos.push(v.x, v.y, v.z); uv.push(j / NR, t);
      }
    }
    for (let i = 0; i < NS; i++) for (let j = 0; j < NR; j++) {
      const a = i * (NR + 1) + j, b = a + NR + 1;
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    const n = g.attributes.normal;
    for (let i = 0; i <= NS; i++) { // weld the belly seam
      const a = i * (NR + 1), b = a + NR;
      v.set(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize();
      n.setXYZ(a, v.x, v.y, v.z); n.setXYZ(b, v.x, v.y, v.z);
    }
    // hide: white as old ivory, softly mottled, with an engraved crest plate over the brow
    const TS = 2048, mk = () => { const e = document.createElement('canvas'); e.width = e.height = TS; return e; };
    const cv = mk(), bv = mk(), c = cv.getContext('2d'), b = bv.getContext('2d'), r = rng(4242);
    c.fillStyle = '#f4f2ec'; c.fillRect(0, 0, TS, TS); b.fillStyle = '#808080'; b.fillRect(0, 0, TS, TS);
    for (let i = 0; i < 520; i++) {
      const x = r() * TS, y = r() * TS, rad = 40 + r() * 200, k = r();
      const gr = c.createRadialGradient(x, y, 0, x, y, rad);
      gr.addColorStop(0, k < .5 ? 'rgba(118,140,152,.04)' : k < .8 ? 'rgba(255,255,252,.12)' : 'rgba(196,186,160,.04)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = gr; c.fillRect(x - rad, y - rad, rad * 2, rad * 2);
      const g2 = b.createRadialGradient(x, y, 0, x, y, rad * .6); g2.addColorStop(0, k < .5 ? 'rgba(40,40,40,.07)' : 'rgba(230,230,230,.07)'); g2.addColorStop(1, 'rgba(128,128,128,0)');
      b.fillStyle = g2; b.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
    const belly = c.createLinearGradient(0, 0, TS, 0); // u=0 and u=1 are the belly
    belly.addColorStop(0, 'rgba(52,104,122,.36)'); belly.addColorStop(.17, 'rgba(52,104,122,0)'); belly.addColorStop(.83, 'rgba(52,104,122,0)'); belly.addColorStop(1, 'rgba(52,104,122,.36)');
    c.fillStyle = belly; c.fillRect(0, 0, TS, TS);
    c.lineCap = b.lineCap = 'round'; c.lineJoin = b.lineJoin = 'round';
    for (let i = 0; i < 230; i++) { // long soft creases along the body
      let x = r() * TS, y = r() * TS; const len = 200 + r() * 700, w = 2 + r() * 5, ph = r() * 9;
      c.strokeStyle = `rgba(104,120,130,${.05 + r() * .09})`; c.lineWidth = w; b.strokeStyle = `rgba(30,30,30,${.12 + r() * .2})`; b.lineWidth = w * 1.3;
      c.beginPath(); b.beginPath(); c.moveTo(x, y); b.moveTo(x, y);
      for (let k = 0; k < len; k += 40) { x += Math.sin(k * .01 + ph) * 9; y += 40; c.lineTo(x, y); b.lineTo(x, y); }
      c.stroke(); b.stroke();
    }
    // the crest: the filigree itself, traced off the cover painting and laid over the brow and flank
    const crestImg = new Image();
    crestImg.onload = () => { const x0 = CREST.u0 * TS, x1 = CREST.u1 * TS, y0 = (1 - CREST.t1) * TS, y1 = (1 - CREST.t0) * TS;
      for (const [ctx, op, n] of [[c, 'multiply', 1], [b, 'multiply', 1]]) { ctx.save(); ctx.globalCompositeOperation = op; ctx.translate(x0, y1); ctx.scale((x1 - x0) / crestImg.width, -(y1 - y0) / crestImg.height);
        ctx.globalAlpha = ctx === c ? .8 : .8; for (let i = 0; i < n; i++) ctx.drawImage(crestImg, 0, 0); ctx.restore(); }
      hide.needsUpdate = true; bump.needsUpdate = true; };
    crestImg.src = './art/lev-crest.png';
    const hide = new THREE.CanvasTexture(cv); hide.colorSpace = THREE.SRGBColorSpace; hide.wrapS = THREE.RepeatWrapping; hide.anisotropy = 16;
    const bump = new THREE.CanvasTexture(bv); bump.wrapS = THREE.RepeatWrapping; bump.anisotropy = 8;
    const skin = new THREE.MeshPhysicalMaterial({ map: hide, bumpMap: bump, bumpScale: 1.1, roughness: .52, metalness: 0, clearcoat: .45, clearcoatRoughness: .3 });
    whale.add(new THREE.Mesh(g, skin));
    whale.userData.skin = skin;

    // lower jaw, narrow and slightly open, with a row of teeth each side
    const hinge = new THREE.Group(); hinge.position.set(0, -3.0, WL * .5 - 12.2); hinge.rotation.x = .23; whale.add(hinge);
    const JL = 10.2;
    const jaw = new THREE.Mesh(new THREE.CylinderGeometry(.3, 1.05, JL, 18, 6).rotateX(Math.PI / 2).scale(1, .46, 1).translate(0, 0, JL / 2), skin);
    hinge.add(jaw);
    const tooth = new THREE.ConeGeometry(.14, .8, 8), ivory = new THREE.MeshStandardMaterial({ color: 0xf6ecd2, roughness: .3 });
    const maw = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 14).scale(1.2, .5, 5.4), new THREE.MeshStandardMaterial({ color: 0x3a0b10, roughness: .55 })); maw.position.set(0, -3.05, WL * .5 - 7.4); whale.add(maw);
    const teeth = new THREE.InstancedMesh(tooth, ivory, 36), m = new THREE.Matrix4();
    for (let i = 0; i < 18; i++) for (let sgn = -1; sgn <= 1; sgn += 2) {
      const z = 2.6 + i * .42, rad = lerp(1.05, .3, z / JL);
      m.makeRotationZ(-sgn * .25); m.setPosition(sgn * rad * .62, rad * .34 + .14, z);
      teeth.setMatrixAt(i * 2 + (sgn > 0 ? 1 : 0), m);
    }
    hinge.add(teeth);
    const dark = new THREE.MeshStandardMaterial({ color: 0x0b0d0e, roughness: .25 });
    for (const sgn of [-1, 1]) {
      const eg = new THREE.Group(); bodyPoint(.335, sgn > 0 ? -.42 : Math.PI + .42, eg.position); whale.add(eg);
      const sock = new THREE.Mesh(new THREE.SphereGeometry(.5, 20, 12).scale(.2, .6, 1.15), dark); sock.rotation.x = -.3; eg.add(sock);
      const iris = new THREE.Mesh(new THREE.SphereGeometry(.25, 18, 12), new THREE.MeshStandardMaterial({ color: 0x45b9dc, emissive: 0x0a5876, emissiveIntensity: .7, roughness: .12 })); iris.position.x = sgn * .05; eg.add(iris);
      const pupil = new THREE.Mesh(new THREE.SphereGeometry(.12, 12, 10), dark); pupil.position.x = sgn * .2; eg.add(pupil);
      const fin = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 12).scale(1.15, .16, 2.3), skin);
      bodyPoint(.4, sgn > 0 ? -.75 : Math.PI + .75, fin.position);
      fin.position.x += sgn * .9; fin.position.z -= 1.2; fin.rotation.set(.25, sgn * .5, sgn * -.75); whale.add(fin);
    }
    const hump = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 10).scale(.5, .55, 2.3), skin);
    bodyPoint(.66, Math.PI / 2, hump.position); hump.position.y -= .2; whale.add(hump);
    const fl = new THREE.Shape();
    fl.moveTo(0, .8); fl.bezierCurveTo(1.2, .5, 3.6, -.2, 5.6, -2.6); fl.bezierCurveTo(3.6, -2.3, 1.4, -2.2, 0, -1.5);
    fl.bezierCurveTo(-1.4, -2.2, -3.6, -2.3, -5.6, -2.6); fl.bezierCurveTo(-3.6, -.2, -1.2, .5, 0, .8);
    const fluke = new THREE.Mesh(new THREE.ExtrudeGeometry(fl, { depth: .22, bevelEnabled: true, bevelSize: .12, bevelThickness: .12, bevelSegments: 3, curveSegments: 20 }).rotateX(-Math.PI / 2).translate(0, .11, 0), skin);
    fluke.position.set(0, -.2, -WL / 2 - .2); whale.add(fluke);
  }

  // A second animal, far off: only its flukes, going under.
  const far = new THREE.Group();
  {
    const fl = new THREE.Shape();
    fl.moveTo(0, .8); fl.bezierCurveTo(1.2, .5, 3.6, -.2, 5.6, -2.6); fl.bezierCurveTo(3.6, -2.3, 1.4, -2.2, 0, -1.5);
    fl.bezierCurveTo(-1.4, -2.2, -3.6, -2.3, -5.6, -2.6); fl.bezierCurveTo(-3.6, -.2, -1.2, .5, 0, .8);
    const mat = new THREE.MeshStandardMaterial({ color: 0x1c2224, roughness: .4 });
    const f = new THREE.Mesh(new THREE.ExtrudeGeometry(fl, { depth: .3, bevelEnabled: true, bevelSize: .12, bevelThickness: .12, bevelSegments: 2 }), mat);
    f.position.y = 6.3; f.rotation.x = -.35; far.add(f);
    const stock = new THREE.Mesh(new THREE.CylinderGeometry(.45, 1.5, 9, 14).scale(.6, 1, 1), mat); stock.position.y = 1.6; far.add(stock);
    far.position.set(-74, 0, -92); far.rotation.y = .5; far.scale.setScalar(1.5); far.visible = false; scene.add(far);
  }

  // ---------- ship ----------
  const ship = new THREE.Group(); ship.rotation.order = 'YZX'; scene.add(ship);
  const shipLight = new THREE.PointLight(0xff7a22, 120, 46, 1.6);
  {
    const HL = 11.5, HB = 1.55, HD = 1.85, NS = 34, NR = 16;
    const halfW = s => HB * (1 - Math.pow(Math.abs((s - .38) / (s < .38 ? 1.1 : .62)), 2.2));
    const topY = s => .55 + 2.3 * (s - .45) ** 2 + .55 * smooth(.3, .02, s);
    const pos = [], uv = [], idx = [];
    for (let i = 0; i <= NS; i++) {
      const s = i / NS, w = Math.max(halfW(s), .001), d = HD * (1 - .45 * s ** 3), ty = topY(s);
      for (let j = 0; j <= NR; j++) {
        const ph = j / NR * Math.PI, sn = Math.sin(ph);
        pos.push(HL * (s - .5), ty - Math.pow(sn, .75) * (ty + d), -Math.cos(ph) * w * (.55 + .45 * Math.pow(1 - sn, .5) + .0));
        uv.push(s * 3, j / NR);
      }
    }
    for (let i = 0; i < NS; i++) for (let j = 0; j < NR; j++) { const a = i * (NR + 1) + j, b = a + NR + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    const c0 = pos.length / 3; pos.push(-HL / 2, topY(0) - .9, 0); uv.push(0, .5); // transom
    for (let j = 0; j < NR; j++) idx.push(c0, j, j + 1);
    const hg = new THREE.BufferGeometry();
    hg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); hg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    hg.setIndex(idx); hg.computeVertexNormals();
    const pc = document.createElement('canvas'); pc.width = 256; pc.height = 256;
    const g = pc.getContext('2d'), r = rng(77);
    g.fillStyle = '#20140c'; g.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 9) { g.fillStyle = `rgba(0,0,0,${.25 + r() * .3})`; g.fillRect(0, y, 256, 1.5); for (let k = 0; k < 3; k++) g.fillRect(r() * 256, y, 1.5, 9); }
    g.fillStyle = '#a8742a'; g.fillRect(0, 14, 256, 9); g.fillRect(0, 233, 256, 9);
    g.fillStyle = '#0e0906'; g.fillRect(0, 0, 256, 8); g.fillRect(0, 248, 256, 8);
    const planks = new THREE.CanvasTexture(pc); planks.colorSpace = THREE.SRGBColorSpace; planks.wrapS = THREE.RepeatWrapping;
    const wood = new THREE.MeshStandardMaterial({ map: planks, roughness: .78, side: THREE.DoubleSide });
    ship.add(new THREE.Mesh(hg, wood));
    const dp = [], di = [];
    for (let i = 0; i <= NS; i++) { const s = i / NS, w = Math.max(halfW(s), .001) * .96, y = topY(s) - .22; dp.push(HL * (s - .5), y, -w, HL * (s - .5), y, w); if (i < NS) { const a = i * 2; di.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
    const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.Float32BufferAttribute(dp, 3)); dg.setIndex(di); dg.computeVertexNormals();
    ship.add(new THREE.Mesh(dg, new THREE.MeshStandardMaterial({ color: 0x6b4a2a, roughness: .9 })));

    const spar = new THREE.MeshStandardMaterial({ color: 0x24160d, roughness: .7 });
    const sc = document.createElement('canvas'); sc.width = sc.height = 256;
    { const q = sc.getContext('2d'), rr = rng(19), gr = q.createLinearGradient(0, 0, 0, 256);
      gr.addColorStop(0, '#1d5870'); gr.addColorStop(.6, '#2f8299'); gr.addColorStop(1, '#58aebc'); q.fillStyle = gr; q.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 90; i++) { q.strokeStyle = rr() < .5 ? `rgba(12,48,66,${.1 + rr() * .25})` : `rgba(190,232,236,${.08 + rr() * .2})`; q.lineWidth = 1 + rr() * 5; const x = rr() * 256; q.beginPath(); q.moveTo(x, rr() * 120); q.bezierCurveTo(x + 10, 100, x - 14, 180, x + (rr() - .5) * 30, 256); q.stroke(); }
      q.globalCompositeOperation = 'destination-out';
      for (let x = -6; x < 256; x += 9 + rr() * 12) { const w = 8 + rr() * 16, d = 12 + rr() * rr() * 120; q.beginPath(); q.moveTo(x, 257); q.lineTo(x + w * .4, 256 - d); q.lineTo(x + w, 257); q.fill(); }
      for (let i = 0; i < 7; i++) { q.beginPath(); q.ellipse(rr() * 256, 70 + rr() * 170, 3 + rr() * 9, 8 + rr() * 26, rr() * 3, 0, 7); q.fill(); }
      for (let i = 0; i < 10; i++) { const y = 40 + rr() * 200, sd = rr() < .5 ? 0 : 256, d = 6 + rr() * 22; q.beginPath(); q.moveTo(sd, y - 8); q.lineTo(sd + (sd ? -d : d), y); q.lineTo(sd, y + 8); q.fill(); } }
    const sailTex = new THREE.CanvasTexture(sc); sailTex.colorSpace = THREE.SRGBColorSpace;
    const canvasMat = new THREE.MeshStandardMaterial({ map: sailTex, alphaTest: .5, roughness: .92, side: THREE.DoubleSide, emissive: 0x0c3a48, emissiveIntensity: .25 });
    const plainSail = new THREE.MeshStandardMaterial({ color: 0x3f8fa4, roughness: .92, side: THREE.DoubleSide });
    const rig = [];
    const sail = (w0, w1, h, x, yTop, bulge, torn) => {
      const sg = new THREE.PlaneGeometry(1, 1, 10, 8), p = sg.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const u = p.getX(i) + .5, v = p.getY(i) + .5, w = lerp(w1, w0, v);
        const rag = torn && v < .5 ? Math.sin(u * 23) * .12 * (1 - v * 2) : 0;
        p.setXYZ(i, x + bulge * Math.sin(Math.PI * u) * Math.sin(Math.PI * clamp(v * .9 + .1, 0, 1)), yTop - (1 - v) * h + rag, (u - .5) * w);
      }
      sg.computeVertexNormals(); ship.add(new THREE.Mesh(sg, canvasMat));
    };
    const masts = [[-3.5, 8.2, .86], [.2, 10.6, 1], [3.6, 9, .9]];
    masts.forEach(([x, h, k], mi) => {
      const base = topY(x / HL + .5) - .3;
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(.06, .13, h, 8), spar); mast.position.set(x, base + h / 2, 0); ship.add(mast);
      const levels = [.16, .46, .72, .93], widths = [4.3, 4.0, 3.1, 2.2];
      for (let l = 1; l < levels.length; l++) {
        const y = base + h * levels[l], w = widths[l] * k;
        const yard = new THREE.Mesh(new THREE.CylinderGeometry(.045, .045, w + .4, 6).rotateX(Math.PI / 2), spar); yard.position.set(x + .1, y, 0); ship.add(yard);
        const furled = (mi === 2 && l === 3) || (mi === 0 && l === 1);
        if (furled) { const roll = new THREE.Mesh(new THREE.CylinderGeometry(.13, .13, w, 8).rotateX(Math.PI / 2), plainSail); roll.position.set(x + .1, y - .12, 0); ship.add(roll); }
        else sail(widths[l] * k, widths[l - 1] * k * (l === 1 ? .98 : 1), h * (levels[l] - levels[l - 1]) - .25, x + .12, y - .08, .55 + .2 * l, mi === 1 && l === 1);
        rig.push(x, y, w / 2, x - 1.2, base + h * levels[l - 1], HB * .9, x, y, -w / 2, x - 1.2, base + h * levels[l - 1], -HB * .9);
      }
      for (const sgn of [-1, 1]) for (const dx of [-.7, -.25, .3]) rig.push(x, base + h * .74, 0, x + dx, base + .2, sgn * halfW(x / HL + .5) * .97);
      rig.push(x, base + h, 0, x - 3.4, base + (mi ? h * .5 : .4), 0);
    });
    const bow = new THREE.Vector3(HL / 2 - .3, topY(1) - .1, 0), tip = new THREE.Vector3(HL / 2 + 3.3, topY(1) + 1.25, 0);
    const sprit = new THREE.Mesh(new THREE.CylinderGeometry(.05, .09, bow.distanceTo(tip), 6), spar);
    sprit.position.copy(bow).lerp(tip, .5); sprit.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tip.clone().sub(bow).normalize()); ship.add(sprit);
    const foreTop = new THREE.Vector3(3.6, topY(.81) - .3 + 9, 0);
    const jg = new THREE.BufferGeometry(), jv = [];
    [[.95, .74], [.6, .5]].forEach(([a, b]) => {
      const p0 = bow.clone().lerp(tip, a), p1 = new THREE.Vector3(3.75, lerp(2, foreTop.y, b + .2), 0), p2 = bow.clone().lerp(tip, a - .42).setZ(.5);
      jv.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, p2.x, p2.y, p2.z);
    });
    jg.setAttribute('position', new THREE.Float32BufferAttribute(jv, 3)); jg.computeVertexNormals(); ship.add(new THREE.Mesh(jg, plainSail));
    rig.push(tip.x, tip.y, 0, foreTop.x, foreTop.y, 0, tip.x, tip.y, 0, .2, topY(.5) + 10.2, 0, bow.x, bow.y, 0, foreTop.x, foreTop.y * .75, 0);
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(rig, 3));
    ship.add(new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: 0x120b06, transparent: true, opacity: .85 })));
    const flame = new THREE.MeshBasicMaterial({ color: new THREE.Color(4.5, 1.9, .5), fog: false });
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(.11, 10, 8), flame); lamp.position.set(-HL / 2 - .15, topY(0) + .75, 0); ship.add(lamp);
    for (const z of [-.6, 0, .6]) { const win = new THREE.Mesh(new THREE.PlaneGeometry(.3, .26), flame); win.position.set(-HL / 2 - .02, topY(0) - .55, z); win.rotation.y = -Math.PI / 2; ship.add(win); }
    shipLight.position.set(-HL / 2 - .6, topY(0) + .9, 0); ship.add(shipLight);
    ship.scale.setScalar(2.3);
  }
  const shipPos = new THREE.Vector2(16.5, -10.5), shipYaw = 3.6;
  const shipF = new THREE.Vector2(Math.cos(shipYaw), -Math.sin(shipYaw)), shipS = new THREE.Vector2(-shipF.y, shipF.x);

  // ---------- rain ----------
  const RAIN = 5200, BOX = new THREE.Vector3(90, 54, 90);
  {
    const p = new Float32Array(RAIN * 6), e = new Float32Array(RAIN * 2), sp = new Float32Array(RAIN * 2), r = rng(9);
    for (let i = 0; i < RAIN; i++) {
      const x = r() * BOX.x, y = r() * BOX.y, z = r() * BOX.z, s = .75 + r() * .6;
      p.set([x, y, z, x, y, z], i * 6); e.set([0, 1], i * 2); sp.set([s, s], i * 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aEnd', new THREE.BufferAttribute(e, 1)); g.setAttribute('aSpeed', new THREE.BufferAttribute(sp, 1));
    const rain = new THREE.LineSegments(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false,
      uniforms: { ...shared, uBox: { value: BOX } },
      vertexShader: `uniform float uTime; uniform vec3 uBox; attribute float aEnd; attribute float aSpeed; varying float vA;
      void main(){
        vec3 wind=vec3(.34,-1.,.2);
        vec3 p=position+wind*uTime*30.*aSpeed;
        p=mod(p,uBox)-uBox*.5;
        p.xz+=cameraPosition.xz; p.y+=uBox.y*.5-6.;
        p+=wind*aEnd*1.25*aSpeed;
        vec4 mv=viewMatrix*vec4(p,1.);
        vA=(1.-aEnd*.7)*smoothstep(46.,12.,-mv.z)*smoothstep(1.,4.,-mv.z);
        gl_Position=projectionMatrix*mv;
      }`,
      fragmentShader: `uniform float uFlash; varying float vA; void main(){ gl_FragColor=vec4(vec3(.85,.93,1.)*(1.+uFlash*2.), vA*.2); }`,
    }));
    rain.frustumCulled = false; rain.renderOrder = 5; scene.add(rain);
  }

  // ---------- spray and mist ----------
  const dotCv = document.createElement('canvas'); dotCv.width = dotCv.height = 64;
  { const g = dotCv.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.4, 'rgba(255,255,255,.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64); }
  const dotTex = new THREE.CanvasTexture(dotCv);
  const SPRAY = 7200, sPos = new Float32Array(SPRAY * 3), sVel = new Float32Array(SPRAY * 3), sLife = new Float32Array(SPRAY * 2), sSize = new Float32Array(SPRAY);
  const sprayGeo = new THREE.BufferGeometry();
  sprayGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3)); sprayGeo.setAttribute('aLife', new THREE.BufferAttribute(sLife, 2)); sprayGeo.setAttribute('aSize', new THREE.BufferAttribute(sSize, 1));
  const puffCv = document.createElement('canvas'); puffCv.width = puffCv.height = 128;
  { const g = puffCv.getContext('2d'), r = rng(808);
    for (let i = 0; i < 70; i++) { const a = r() * TAU, d = Math.sqrt(r()) * 34, x = 64 + Math.cos(a) * d, y = 64 + Math.sin(a) * d, rad = 9 + r() * 20, gr = g.createRadialGradient(x, y, 0, x, y, rad);
      gr.addColorStop(0, 'rgba(255,255,255,.13)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2); } }
  const puffTex = new THREE.CanvasTexture(puffCv);
  const fires = Array.from({ length: 8 }, (_, i) => { const f = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTex, color: new THREE.Color(3.4, 1.0, .14), blending: THREE.AdditiveBlending, transparent: true, opacity: .85, depthWrite: false, fog: false }));
    f.position.set(-4.6 + i * 1.15, 1.2 + (i % 2) * .7, (i % 3 - 1) * .7); ship.add(f); return f; });
  const sprayMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false,
    uniforms: { ...shared, uPuff: { value: puffTex }, uScale: { value: 600 } },
    vertexShader: `attribute vec2 aLife; attribute float aSize; uniform float uScale; uniform vec3 uSunDir; varying float vA; varying float vBig; varying float vGlow; varying float vRot;
    void main(){ float k=clamp(aLife.x/aLife.y,0.,1.); vBig=step(.8,aSize); vRot=aLife.y*23.+k*(vBig*1.5);
      vA=smoothstep(0.,mix(.05,.25,vBig),k)*(1.-k)*(1.-k*vBig*.3);
      vec4 mv=viewMatrix*vec4(position,1.);
      vGlow=pow(max(dot(normalize(position-cameraPosition),uSunDir),0.),3.);
      gl_PointSize=min(aSize*(1.+k*mix(.6,2.4,vBig))*uScale/-mv.z, 420.); gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `uniform sampler2D uPuff; uniform float uFlash; varying float vA; varying float vBig; varying float vGlow; varying float vRot;
    void main(){ vec2 pc=gl_PointCoord-.5; float a;
      if(vBig>.5){ float s=sin(vRot), c=cos(vRot); a=texture2D(uPuff, mat2(c,-s,s,c)*pc*.92+.5).a*.032; }
      else a=smoothstep(.5,.15,length(pc))*.75;
      vec3 col=vec3(.86,.95,.98)+vec3(.5,.36,.12)*vGlow+uFlash*vec3(.8,.9,1.2);
      gl_FragColor=vec4(col, a*vA); }`,
  });
  const spray = new THREE.Points(sprayGeo, sprayMat); spray.frustumCulled = false; spray.renderOrder = 4; scene.add(spray);
  const sr = rng(31), tmpV = new THREE.Vector3();
  let waterline = new THREE.Vector3();
  function spawn(i, t, prewarm) {
    const u = sr();
    if (u < .3) { // water pouring off the hide
      bodyPoint(.03 + sr() * .5, sr() * TAU, tmpV); whale.localToWorld(tmpV);
      if (tmpV.y < 1) tmpV.y = 1 + sr() * 2;
      sVel.set([(sr() - .5) * 2.5, -1 - sr() * 3, (sr() - .5) * 2.5], i * 3); sSize[i] = sr() < .12 ? 1 + sr() * 1.4 : .02 + sr() * .04; sLife[i * 2 + 1] = 1.6 + sr() * 1.6;
    } else if (u < .9) { // the crown thrown up where it breaks the surface
      const a = sr() * TAU, rad = 4 + sr() * 9;
      tmpV.set(waterline.x + Math.cos(a) * rad, 0, waterline.z + Math.sin(a) * rad * .8); tmpV.y = seaHeight(tmpV.x, tmpV.z, t) + .3;
      if (sr() < .16) { // slow, heavy mist
        const out = .6 + sr() * 2.2;
        sVel.set([Math.cos(a) * out + 1.2, 1.5 + sr() * 5.5, Math.sin(a) * out + .8], i * 3); sSize[i] = 1.6 + sr() * 3.4; sLife[i * 2 + 1] = 3.2 + sr() * 3.6;
        tmpV.y += sr() * 2.5;
      } else { // thrown droplets
        const out = 2 + sr() * 6;
        sVel.set([Math.cos(a) * out + 1.5, 4 + sr() * 8, Math.sin(a) * out + 1], i * 3); sSize[i] = .02 + sr() * .045; sLife[i * 2 + 1] = 1.8 + sr() * 2.4;
      }
    } else { // spray at the ship's bow
      tmpV.set(ship.position.x + (sr() - .5) * 20, ship.position.y - 2.2, ship.position.z + 3 + (sr() - .5) * 8);
      sVel.set([shipF.x * 2 + (sr() - .5) * 3, 3 + sr() * 5, shipF.y * 2 + (sr() - .5) * 3], i * 3); sSize[i] = sr() < .3 ? .9 + sr() * 1.3 : .02 + sr() * .04; sLife[i * 2 + 1] = 1.2 + sr() * 1.6;
    }
    sPos.set([tmpV.x, tmpV.y, tmpV.z], i * 3); sLife[i * 2] = prewarm ? sr() * sLife[i * 2 + 1] : 0;
  }
  const mistMat = new THREE.SpriteMaterial({ map: puffTex, color: 0xe8f4f8, transparent: true, opacity: .03, depthWrite: false, fog: false });
  const mists = Array.from({ length: 16 }, (_, i) => { const s = new THREE.Sprite(mistMat.clone()); s.userData = { a: i / 16 * TAU, r: 5 + sr() * 9, h: 1 + sr() * 7, s: 13 + sr() * 15, w: .05 + sr() * .08 }; s.renderOrder = 3; scene.add(s); return s; });

  // churned foam piled up where the animal breaks the surface
  const foamCv = document.createElement('canvas'); foamCv.width = foamCv.height = 256;
  { const g = foamCv.getContext('2d'), r = rng(515);
    for (let i = 0; i < 150; i++) { const a = r() * TAU, d = Math.pow(r(), .7) * 84, x = 128 + Math.cos(a) * d, y = 128 + Math.sin(a) * d * .85, rad = 7 + r() * 22 * (1 - d / 130), gr = g.createRadialGradient(x - rad * .25, y - rad * .3, 0, x, y, rad);
      const sh = r() < .3; gr.addColorStop(0, sh ? 'rgba(196,226,234,.95)' : 'rgba(255,255,255,.98)'); gr.addColorStop(.62, sh ? 'rgba(170,210,224,.8)' : 'rgba(240,250,252,.85)'); gr.addColorStop(1, 'rgba(210,236,242,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, rad, 0, 7); g.fill(); } }
  const foamTex = new THREE.CanvasTexture(foamCv); foamTex.colorSpace = THREE.SRGBColorSpace;
  const foamMat = new THREE.SpriteMaterial({ map: foamTex, color: 0xffffff, transparent: true, opacity: .8, depthWrite: false, fog: false });
  const A_SHIP = -.52;
  const foams = Array.from({ length: 300 }, (_, i) => { const f = new THREE.Sprite(foamMat.clone()); const trail = i >= 240, rr = Math.pow(sr(), .8), a = trail ? A_SHIP + (sr() - .5) * .7 : sr() * TAU;
    const mound = .3 + .7 * Math.pow(Math.max(Math.cos(a - A_SHIP), 0), 1.4);
    f.userData = { a, r: trail ? 12 + sr() * 12 : 3 + rr * 9, h: trail ? sr() * 1.6 : .1 + Math.pow(1 - rr, 1.4) * 7 * mound * (.35 + .65 * sr()), s: (trail ? 2 : 2.4) + sr() * 3.2, w: .2 + sr() * .5 };
    f.material.opacity = .5 + sr() * .4; f.material.color.setRGB(.82 + sr() * .18, .93 + sr() * .07, 1); f.renderOrder = 2; scene.add(f); return f; });

  // ---------- lightning ----------
  const boltGeo = new THREE.BufferGeometry(); boltGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(600 * 3), 3));
  const boltMat = new THREE.LineBasicMaterial({ color: new THREE.Color(3, 3.4, 4.5), transparent: true, opacity: 0, fog: false, depthWrite: false });
  const bolt = new THREE.LineSegments(boltGeo, boltMat); bolt.frustumCulled = false; scene.add(bolt);
  const lr = rng(555);
  let nextStrike = 5, strikeT = 99;
  function makeBolt() {
    const a = boltGeo.attributes.position.array; let n = 0;
    const seg = (x0, y0, z0, x1, y1, z1) => { if (n < 598) { a.set([x0, y0, z0, x1, y1, z1], n * 3); n += 2; } };
    const walk = (x, y, z, steps, spread, depth) => {
      for (let i = 0; i < steps && y > 0; i++) {
        const nx = x + (lr() - .5) * spread, ny = y - (5 + lr() * 9), nz = z + (lr() - .5) * spread * .4;
        seg(x, y, z, nx, Math.max(ny, 0), nz);
        if (depth < 2 && lr() < .2) walk(nx, ny, nz, 4 + lr() * 6 | 0, spread * 1.4, depth + 1);
        x = nx; y = ny; z = nz;
      }
    };
    const side = lr() < .5 ? -1 : 1;
    walk(camera.position.x + side * (40 + lr() * 150), 150, camera.position.z - 330 - lr() * 120, 40, 15, 0);
    boltGeo.setDrawRange(0, n); boltGeo.attributes.position.needsUpdate = true;
  }

  // ---------- post ----------
  const rt = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, samples: 4 });
  const composer = new EffectComposer(renderer, rt);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(2, 2), .42, .75, .9); composer.addPass(bloom);
  composer.addPass(new OutputPass());
  const grade = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, uTime: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime; varying vec2 vUv;
    float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
    void main(){ vec2 q=vUv-.5; vec4 c=texture2D(tDiffuse,vUv); float ca=dot(q,q)*.006; c.r=texture2D(tDiffuse,vUv+q*ca).r; c.b=texture2D(tDiffuse,vUv-q*ca).b;
      c.rgb*=mix(.5,1.,smoothstep(.86,.28,length(q*vec2(1.,.92))));
      c.rgb=mix(c.rgb, c.rgb*c.rgb*(3.-2.*c.rgb), .28);
      c.rgb+=(hash(vUv*vec2(1731.,977.)+fract(uTime)*31.)-.5)*.045;
      gl_FragColor=c; }`,
  });
  composer.addPass(grade);

  // ---------- camera ----------
  const whaleQ = (() => { const z = new THREE.Vector3(-.5, .78, .36).normalize(), d = new THREE.Vector3(.6, .35, .7);
    const y = d.addScaledVector(z, -d.dot(z)).normalize(), x = new THREE.Vector3().crossVectors(y, z);
    return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), .68)); })();
  const wob = new THREE.Quaternion(), wobE = new THREE.Euler();
  function poseWhale(t) {
    const heave = Math.sin(t * .34), roll = Math.sin(t * .21 + 1);
    whale.position.set(1.6, -3.4 + heave * 1.2, 0);
    whale.quaternion.copy(whaleQ).multiply(wob.setFromEuler(wobE.set(heave * .035, roll * .03, roll * .03)));
    whale.updateMatrixWorld(true);
    tmpV.set(0, 0, 2.1); whale.localToWorld(tmpV); waterline.copy(tmpV);
    seaU.uWhale.value.set(waterline.x, waterline.z, 7.5, 1.1 + heave * .2);
  }
  const look = new THREE.Vector3(2.6, 11.5, 2);
  let yaw = 0, pitch = 0, yawT = 0, pitchT = 0, drag = null, active = false, intro = 1, time = 0, viewR = 44, phone = false;
  canvas.addEventListener('pointerdown', e => { if (!active) return; drag = { x: e.clientX, y: e.clientY, yaw: yawT, pitch: pitchT }; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', e => {
    if (!active || !drag) return;
    yawT = clamp(drag.yaw - (e.clientX - drag.x) * .0042, -.75, .75);
    pitchT = clamp(drag.pitch + (e.clientY - drag.y) * .003, -.07, .32);
  });
  const end = () => { drag = null; };
  canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end);

  function resize(w, h) {
    const a = w / h; phone = a < .8;
    camera.aspect = a;
    camera.fov = clamp(THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(27)) / a)), 40, 68);
    viewR = phone ? 62 : 49;
    camera.updateProjectionMatrix();
    const pr = renderer.getPixelRatio();
    composer.setPixelRatio(pr); composer.setSize(w, h);
    sprayMat.uniforms.uScale.value = h * pr / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
  }

  function update(dt) {
    time += dt;
    const t = time, ts = t * TIME_SCALE;
    shared.uTime.value = t; grade.uniforms.uTime.value = t;

    // whale: a slow heave, as if the whole breach were hanging in the air
    poseWhale(t);

    // ship: ride the swell
    const sx = shipPos.x + Math.sin(t * .11) * 1.2, sz = shipPos.y + Math.cos(t * .09) * 1.2, hs = (x, z) => seaHeight(x, z, ts);
    const hb = hs(sx + shipF.x * 5, sz + shipF.y * 5), ha = hs(sx - shipF.x * 5, sz - shipF.y * 5);
    const hp = hs(sx + shipS.x * 1.7, sz + shipS.y * 1.7), hq = hs(sx - shipS.x * 1.7, sz - shipS.y * 1.7), h0 = hs(sx, sz);
    const k = 1 - Math.exp(-dt * 3.5);
    ship.position.set(sx, lerp(ship.position.y, (h0 * 2 + hb + ha) / 4 + 4.3, k), sz);
    ship.rotation.y = shipYaw;
    ship.rotation.z = lerp(ship.rotation.z, Math.atan2(hb - ha, 10) * .6 + .3, k);
    ship.rotation.x = lerp(ship.rotation.x, Math.atan2(hp - hq, 3.4) * .5 - .34 + Math.sin(t * .8) * .04, k);
    seaU.uShip.value.set(sx, sz, 1, 1);
    fires.forEach((f, i) => { const k2 = .75 + .35 * Math.sin(t * 9 + i * 2.1) * Math.sin(t * 5.3 + i); f.scale.setScalar(2.4 * k2); f.material.rotation = t * .6 + i; });
    shipLight.intensity = 120 * (.85 + .15 * Math.sin(t * 13) * Math.sin(t * 7.3));

    far.position.y = hs(far.position.x, far.position.z) - 5.5 + Math.sin(t * .25) * 2.6;
    far.rotation.z = Math.sin(t * .25 + 1) * .12;

    // spray
    const g = 5.2 * dt;
    for (let i = 0; i < SPRAY; i++) {
      sLife[i * 2] += dt;
      if (sLife[i * 2] >= sLife[i * 2 + 1]) { spawn(i, ts, false); continue; }
      const big = sSize[i] > .8; sVel[i * 3 + 1] -= big ? g * .28 : g; sVel[i * 3] += (big ? 2.2 : 1.1) * dt; if (big) { sVel[i * 3] *= 1 - dt * .4; sVel[i * 3 + 1] *= 1 - dt * .5; }
      sPos[i * 3] += sVel[i * 3] * dt; sPos[i * 3 + 1] += sVel[i * 3 + 1] * dt; sPos[i * 3 + 2] += sVel[i * 3 + 2] * dt;
    }
    sprayGeo.attributes.position.needsUpdate = true; sprayGeo.attributes.aLife.needsUpdate = true; sprayGeo.attributes.aSize.needsUpdate = true;
    foams.forEach(f => { const d = f.userData, a = d.a + Math.sin(t * d.w + d.a * 3) * .12, x = waterline.x + Math.cos(a) * d.r * 1.15 + 1.5, z = waterline.z + Math.sin(a) * d.r * .8 + 1;
      f.position.set(x, hs(x, z) + d.h + Math.sin(t * 1.3 + d.a * 5) * .25, z); f.scale.setScalar(d.s * (1 + .12 * Math.sin(t * 2 + d.a * 9))); f.material.rotation = d.a * 4 + t * d.w; });
    mists.forEach(m => { const d = m.userData, a = d.a + t * d.w;
      m.position.set(waterline.x + Math.cos(a) * d.r, d.h + Math.sin(t * .3 + d.a) * 1.2, waterline.z + Math.sin(a) * d.r); m.scale.setScalar(d.s); m.material.rotation = a; });

    // lightning
    strikeT += dt; nextStrike -= dt;
    if (nextStrike <= 0 && !reduced) { nextStrike = 6 + lr() * 11; strikeT = 0; makeBolt(); }
    const fl = strikeT > 1.2 ? 0 : Math.exp(-strikeT * 9) + (strikeT > .16 ? .75 * Math.exp(-(strikeT - .16) * 11) : 0) + (strikeT > .36 ? .3 * Math.exp(-(strikeT - .36) * 7) : 0);
    shared.uFlash.value = fl; strike.intensity = fl * 5; boltMat.opacity = clamp(fl * 1.6, 0, 1);

    // camera
    intro = Math.max(intro - dt / (reduced ? .01 : 6.5), 0);
    const io = intro * intro * (3 - 2 * intro);
    const drift = reduced ? 0 : Math.sin(t * .07) * .16;
    yaw += (yawT - yaw) * (1 - Math.exp(-dt * 4)); pitch += (pitchT - pitch) * (1 - Math.exp(-dt * 4));
    const az = -.04 + yaw + drift * .7 + io * .25, el = .0 + pitch + io * .14, rad = viewR + io * 12;
    camera.position.set(look.x + Math.sin(az) * Math.cos(el) * rad, look.y - 6.4 + Math.sin(el) * rad, look.z + Math.cos(az) * Math.cos(el) * rad);
    const hc = hs(camera.position.x, camera.position.z);
    camera.position.y = Math.max(camera.position.y + hc * .45, hc + 2.6);
    camera.lookAt(look.x - (phone ? 4 : 0), look.y + io * 3, look.z);
    camera.rotation.z += reduced ? 0 : Math.sin(t * .23) * .012;
    sky.position.copy(camera.position);
  }

  function render() {
    renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = .92;
    composer.render();
  }

  // settle the spray so the first frame is already mid-storm
  poseWhale(0);
  for (let i = 0; i < SPRAY; i++) spawn(i, 0, true);
  update(.016);

  return {
    update, render, resize,
    warm() { try { renderer.compile(scene, camera); } catch (e) { /* compiled on first frame instead */ } },
    enter() { active = true; intro = 1; yaw = yawT = 0; pitch = pitchT = 0; nextStrike = 4.5; canvas.style.cursor = 'grab'; },
    leave() { active = false; drag = null; },
  };
}
