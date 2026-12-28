// The endless highway: its path, its lighting shader (shared by every surface) and the strip builder.
'use strict';
const cl = (x, a, b) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { x = cl((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
let SD = 0;
const rnd = n => { let x = Math.sin((n + SD) * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const LANES = 4, LW = 3.7, L0 = 1.35, EDGE = L0 + LANES * LW, WALL = EDGE + .75, LAMP = 48, laneX = i => L0 + (i + .5) * LW; // lanes are numbered from the median outwards

const Road = {
  // the curves and hills are a few long waves added together. Each trip picks its own
  T: [[.50, 1150, .4], [.22, 470, 1.9], [.10, 263, 0]], H: [[5, 520, 0], [3, 283, 1]], hills: 1, id: 0,
  // the same number always builds the same freeway, so friends in a race share one
  seed(n) { let x = (n >>> 0) || 1; const r = () => { x = (x + 0x6D2B79F5) | 0; let t = Math.imul(x ^ x >>> 15, 1 | x); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }, u = (a, b) => a + (b - a) * r(); this.id = n; SD = Math.floor(r() * 900) * 3.137; const tw = u(.55, 1.12); this.T = [[u(.34, .58) * tw, u(980, 1500), u(0, 6.28)], [u(.13, .25) * tw, u(400, 640), u(0, 6.28)], [u(.04, .11) * tw, u(240, 350), u(0, 6.28)]]; this.H = [[u(3, 8.5), u(430, 720), u(0, 6.28)], [u(1.2, 3.6), u(230, 360), u(0, 6.28)]]; this.hills = u(.65, 1.5); this.X = [0]; this.Z = [0]; SEC.length = 0; const K = ['city', 'forest', 'bridge', 'tunnel']; ORDER.length = 0; let p = '', w = 0; while (ORDER.length < 24) { let k = K[r() < .38 ? 0 : r() < .55 ? 1 : r() < .55 ? 2 : 3]; if (k == p || k == 'tunnel' && w < 2 || k == 'bridge' && p == 'tunnel' && r() < .5) continue; w = k == 'tunnel' ? 0 : w + 1; ORDER.push(p = k); LENS[ORDER.length - 1] = 120 * Math.round({ city: u(11, 21), tunnel: u(5, 8), forest: u(10, 19), bridge: u(8, 13) }[k]); } if (ORDER[23] == ORDER[0]) ORDER[23] = ORDER[0] == 'city' ? 'forest' : 'city'; if (ORDER[23] == ORDER[22]) ORDER.pop(); },
  th(s) { let a = 0; for (const [m, l, p] of this.T) a += m * Math.sin(s / l + p); return a; },
  k(s) { let a = 0; for (const [m, l, p] of this.T) a += m / l * Math.cos(s / l + p); return a; },
  y(s) { let a = 0; for (const [m, l, p] of this.H) a += m * Math.sin(s / l + p); return a; }, dy(s) { let a = 0; for (const [m, l, p] of this.H) a += m / l * Math.cos(s / l + p); return a; },
  X: [0], Z: [0], S0: -1200,
  c(s) { const f = (s - this.S0) / 4, i = Math.floor(f), X = this.X, Z = this.Z; while (X.length < i + 3) { const m = this.S0 + (X.length - .5) * 4, t = this.th(m); X.push(X[X.length - 1] + Math.sin(t) * 4); Z.push(Z[Z.length - 1] + Math.cos(t) * 4); } const t = f - i; return [lerp(X[i], X[i + 1], t), lerp(Z[i], Z[i + 1], t)]; },
  // world position of a point s metres along and lat metres to the right of the median
  at(s, lat, out = {}) { const c = this.c(s), t = this.th(s); out.x = c[0] - Math.cos(t) * lat; out.z = c[1] + Math.sin(t) * lat; out.y = this.y(s); out.t = t; return out; },
};
// Scenery comes in long sections that fade into each other
const SEC = []; const ORDER = ['city', 'tunnel', 'forest', 'bridge', 'city', 'forest', 'tunnel', 'city', 'bridge', 'forest'], LEN = { city: 2160, tunnel: 720, forest: 1920, bridge: 1200 };
const LENS = [];
const secAt = s => { if (!SEC.length) SEC.push({ a: -1200, b: LENS.length ? 120 * (2 + (SD * 7 | 0) % 11) : 1560, k: ORDER[0], i: 0 }); while (SEC[SEC.length - 1].b <= s + 3000) { const p = SEC[SEC.length - 1], k = ORDER[(p.i + 1) % ORDER.length]; SEC.push({ a: p.b, b: p.b + (LENS[(p.i + 1) % ORDER.length] || LEN[k]), k, i: p.i + 1 }); } let i = SEC.length - 1; while (i && SEC[i].a > s) i--; return SEC[i]; };
const secW = (s, k) => { const q = secAt(s), d0 = s - q.a, d1 = q.b - s, W = 130; let w = q.k == k ? 1 : 0; if (d0 < W && q.i) { const p = SEC[q.i - 1]; w = lerp(p.k == k ? 1 : 0, w, .5 + .5 * ss(0, W, d0)); } else if (d1 < W) { const n = SEC[q.i + 1]; w = lerp(w, n.k == k ? 1 : 0, .5 * ss(W, 0, d1)); } return w; };
const inTun = s => { const q = secAt(s); return q.k == 'tunnel' ? Math.min(ss(0, 26, s - q.a), ss(0, 26, q.b - s)) : 0; }, isTun = s => secAt(s).k == 'tunnel';
const nz = (x, y) => { const X = Math.floor(x), Y = Math.floor(y), f = x - X, g = y - Y, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g), h = (a, b) => rnd(a * 57.3 + b * 113.7); return lerp(lerp(h(X, Y), h(X + 1, Y), u), lerp(h(X, Y + 1), h(X + 1, Y + 1), u), v); };
const landH = (s, lat) => { const a = Math.abs(lat), y = Road.y(s), sd = lat < 0 ? 50 : 0, hill = Road.hills * nz(s / 260 + sd, a / 190) * 34 + nz(s / 90 + sd, a / 70) * 9 + (a > 60 ? Math.pow(1 - Math.abs(2 * nz(s / 430 + sd + 9, a / 300) - 1), 2) * 125 * ss(110, 620, a) + nz(s / 38 + sd, a / 34) * 4 * ss(60, 160, a) : 0), wf = secW(s, 'forest'), wb = secW(s, 'bridge'), wt = secW(s, 'tunnel'), up = ss(23, 170, a), up2 = ss(19, 85, a); let h = 0;
  h += secW(s, 'city') * (y - 7.5 + (a > 540 ? nz(s / 330 + sd, a / 260) * 95 * ss(540, 900, a) : 0)); h += wf * (y - .9 - 1.6 * ss(18, 24, a) + hill * up); h += wb * -38; h += wt * (y + 8 + (24 + hill) * up2 - 9 * (1 - up2)); if (a > 1180) h = lerp(h, -44, ss(1180, 1480, a)); return h; };

const U = { uSun: { value: new THREE.Vector3(0, 1, 0) }, uFogC: { value: new THREE.Color() }, uFogS: { value: new THREE.Color() }, uFogD: { value: .001 }, uLamp: { value: 0 }, uTunC: { value: new THREE.Color(1, .93, .82) }, uNight: { value: 0 }, uWet: { value: 0 }, uTime: { value: 0 }, uHLp: { value: new THREE.Vector3() }, uHLd: { value: new THREE.Vector3(0, 0, 1) }, uHLi: { value: 0 }, tRefl: { value: null }, uRefl: { value: new THREE.Matrix4() }, tNoise: { value: null }, uSky: { value: new THREE.Color() }, uFlash: { value: 0 }, uCity: { value: 0 }, uWood: { value: 0 }, uSideC: { value: new THREE.Color(.3, .3, .3) } };
const GLV = `varying vec4 vRS; varying vec2 vHd; varying vec3 vWP; varying float vMk;
#ifdef K_STRIP
attribute vec4 aRS; attribute vec2 aHd;
#endif
#ifdef K_CAR
uniform vec4 uRS; uniform vec2 uHd; uniform vec3 uCP;
#endif
#ifdef K_INST
attribute vec4 iRS; attribute vec4 iFx; varying vec4 vFx;
#endif
`;
const GLV2 = `
#ifdef K_STRIP
vWP=(modelMatrix*vec4(transformed,1.)).xyz; vRS=aRS; vHd=aHd;
#endif
#ifdef K_CAR
vWP=(modelMatrix*vec4(transformed,1.)).xyz; vHd=uHd; {vec3 o=vWP-uCP; vRS=vec4(uRS.x+dot(o.xz,uHd),uRS.y-(o.x*uHd.y-o.z*uHd.x),o.y,uRS.w);}
#endif
#ifdef K_INST
vWP=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz; vFx=iFx; vHd=vec2(sin(iFx.x),cos(iFx.x)); {vec3 o=vWP-(modelMatrix*instanceMatrix[3]).xyz; vRS=vec4(iRS.x+dot(o.xz,vHd),iRS.y-(o.x*vHd.y-o.z*vHd.x),o.y+iRS.z,iRS.w);}
#endif
`;
const GLF = `varying vec4 vRS; varying vec2 vHd; varying vec3 vWP;
#ifdef K_INST
varying vec4 vFx;
#endif
uniform vec3 uSun,uFogC,uFogS,uHLp,uHLd,uTunC,uSky; uniform float uFogD,uLamp,uNight,uWet,uTime,uHLi,uFlash,uCity,uWood; uniform vec3 uSideC; uniform sampler2D tNoise,tRefl; uniform mat4 uRefl;
const vec3 LC=vec3(1.,.79,.55);
vec3 toR(vec3 v){return vec3(v.x*vHd.x+v.z*vHd.y,-(v.x*vHd.y-v.z*vHd.x),v.y);}
float h11(float n){return fract(sin(n*127.1)*43758.5453);} float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
// street lamps repeat every 48 m, so their light can be worked out exactly anywhere on the road
vec3 lampD(vec3 P,vec3 N){ if(uLamp<=0.) return vec3(0.); float e=0.,k=floor(P.x/48.); for(int i=0;i<2;i++) for(int j=0;j<2;j++){ vec3 L=vec3((k+float(i))*48.-P.x,(j==0?-5.2:5.2)-P.y,10.6-P.z); float d2=dot(L,L); L/=sqrt(d2); e+=max(dot(N,L),0.)*pow(max(L.z,0.),.55)/(d2+4.); } return e*uLamp*95.*LC; }
vec3 tunD(vec3 P,vec3 N){ float e=0.,sg=P.y<0.?-1.:1.; for(int j=0;j<2;j++){ vec2 L=vec2(sg*(j==0?4.4:13.)-P.y,6.3-P.z); float d=length(L); L/=d; e+=max(dot(N.yz,L),0.)/(d+.6); } return e*2.3*uTunC; }
float lampS(vec3 P,vec3 R,float r){ if(R.z<=.02) return 0.; float t=(10.6-P.z)/R.z; if(t<0.) return 0.; vec2 q=P.xy+R.xy*t; float ds=(fract(q.x/48.+.5)-.5)*48.,dl=abs(q.y)-5.2; float w=.28+t*r*1.1; return exp(-(ds*ds*.5+dl*dl)/(w*w))*.08/(w*w); }
float tunS(vec3 P,vec3 R,float r){ if(R.z<=.02) return 0.; float t=(6.3-P.z)/R.z; if(t<0.) return 0.; vec2 q=P.xy+R.xy*t; float a=abs(q.y),dl=min(abs(a-4.4),abs(a-13.)),w=.16+t*r*.9; float ds=abs(fract(q.x/6.)-.5)*6.; float sm=smoothstep(2.1+w,2.1-w,ds)*step(a,16.6); return exp(-dl*dl/(w*w))*sm*.16/w; }
vec3 headL(vec3 N){ if(uHLi<=0.) return vec3(0.); vec3 q=vWP-uHLp; float d=length(q); q/=d; float c=dot(q,uHLd); float up=q.y-uHLd.y; float b=smoothstep(.84,.985,c)*(uFlash>.5?1.4:smoothstep(.028,-.012,up)*.93+.07); return vec3(1.,.96,.88)*uHLi*b*max(dot(N,-q)*.9+.1,0.)*90./(d*d+25.)*smoothstep(1.5,15.,d)*(uFlash>.5?1.6:1.); }
// what a shiny car sees to its left and right: the city going by, or a wall of trees. Worked out per pixel, so it slides along the paint as you move
vec4 sideR(vec3 P,vec3 R){ float w=uCity+uWood; float sg=R.y<0.?-1.:1.,pl=uCity>uWood?27.:24.,t=(pl*sg-P.y)/(sg*max(abs(R.y),.03)),s=P.x+R.x*t,h=P.z+R.z*t; vec2 fw=min(fwidth(vec2(s,h)),vec2(60.)); if(w<.02||abs(R.y)<.03||t<0.) return vec4(0.); float far=smoothstep(420.,120.,t)*smoothstep(40.,8.,max(fw.x,fw.y)); if(uCity>uWood){ float c=floor(s/24.+sg*.31)+sg*57.,q=h11(c*.37+4.1),H=8.+q*q*64.; vec2 f=vec2(fract(s/24.+sg*.31),h); float gap=smoothstep(.0,.03,f.x)*smoothstep(1.,.97,f.x); float a=smoothstep(H+.5+fw.y,H-.5-fw.y,h)*mix(gap,.94,clamp(fw.x/6.,0.,1.))*far; vec2 g=vec2(s/2.9,h/3.7); float lod=clamp(max(t/170.,max(fw.x/1.5,fw.y/1.9)),0.,1.); float win=smoothstep(.12,.2,fract(g.x))*smoothstep(.2,.3,fract(g.y)); win=mix(win,.62,lod); vec3 wall=mix(vec3(.45,.40,.34),vec3(.24,.22,.22),h11(c*.71))*uSideC,wn=uSideC*(.55+.9*h11(c*1.3)); float lit=step(.76,h21(floor(g)+c))*uNight; wn=mix(wn,vec3(1.,.74,.42)*.55,mix(lit,.16*uNight,lod)); return vec4(mix(wall,wn,win),a*w); } float H=8.+7.*texture2D(tNoise,vec2(s*.013,sg*.3)).r+5.*texture2D(tNoise,vec2(s*.09,sg*.7)).g; return vec4(vec3(.10,.15,.07)*uSideC*(.5+.8*texture2D(tNoise,vec2(s*.11,h*.13)).b),smoothstep(H+1.2,H-1.2,h)*far*w); }
vec3 fogIt(vec3 c,float f){ vec3 v=vWP-cameraPosition; float d=length(v); float a=1.-exp(-pow(d*uFogD,1.25)); float g=pow(max(dot(v/d,uSun),0.),9.); return mix(c,mix(uFogC,uFogS,g),a*(1.-f*.96)); }
float AA(float d,float w){ return 1.-smoothstep(-w,w,d); }
`;
const LIT = `{ vec3 Nw=inverseTransformDirection(normal,viewMatrix),Vw=normalize(cameraPosition-vWP),N=toR(Nw),V=toR(Vw),P=vRS.xyz; float it=vRS.w,it1=1.-it;
reflectedLight.directDiffuse*=it1; reflectedLight.directSpecular*=it1; reflectedLight.indirectDiffuse*=mix(1.,.10,it); reflectedLight.indirectSpecular*=mix(1.,.10,it);
vec3 E=lampD(P,N)*it1+tunD(P,N)*it+headL(Nw); reflectedLight.directDiffuse+=E*material.diffuseColor*RETRO;
vec3 R=reflect(-V,N); float fz=pow(1.-max(dot(N,V),0.),5.); float mr=max(material.roughness,.05);
vec3 sp=(lampS(P,R,mr)*uLamp*150.*LC*it1+tunS(P,R,mr)*uTunC*7.*it); reflectedLight.directSpecular+=sp*(material.specularColor+(1.-material.specularColor)*fz*(1.-mr));
#ifdef USE_CLEARCOAT
clearcoatSpecularDirect*=it1; clearcoatSpecularIndirect*=mix(1.,.10,it); { vec4 sb=sideR(P,R); clearcoatSpecularIndirect=mix(clearcoatSpecularIndirect,sb.rgb*(.045+.955*fz),sb.a*it1*.9); } clearcoatSpecularDirect+=(lampS(P,R,.02)*uLamp*150.*LC*it1+tunS(P,R,.02)*uTunC*7.*it)*(.05+.95*fz);
#endif
XLIT }
`;
// Every material in the game goes through here, so they all share one set of lights and one haze
function patch(m, o) { if (m.transparent && o.mask != null) { m.blending = THREE.CustomBlending; m.blendSrc = THREE.SrcAlphaFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.blendSrcAlpha = THREE.ZeroFactor; m.blendDstAlpha = THREE.OneFactor; } // alpha in the picture marks what moves with you, so glass must leave it alone
  m.onBeforeCompile = s => { Object.assign(s.uniforms, U, o.u || {}); const K = '#define ' + o.kind + '\n';
    s.vertexShader = K + (o.vpre || '') + GLV + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + (o.vtx || '')).replace('#include <project_vertex>', '#include <project_vertex>\n' + GLV2 + (o.vpost || ''));
    let f = K + (o.fpre || '') + GLF + (o.fn || '') + '\n' + s.fragmentShader; const r = (a, b) => { f = f.replace(a, b); };
    if (o.color) r('#include <color_fragment>', '#include <color_fragment>\n' + o.color);
    if (o.rough) r('#include <roughnessmap_fragment>', 'float roughnessFactor=roughness;\n' + o.rough); if (o.metal) r('#include <metalnessmap_fragment>', 'float metalnessFactor=metalness;\n' + o.metal);
    if (o.normal) r('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + o.normal); if (o.emis) r('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + o.emis);
    if (f.includes('#include <aomap_fragment>')) r('#include <aomap_fragment>', '#include <aomap_fragment>\n' + LIT.replace('RETRO', o.retro || '1.').replace('XLIT', o.lit || ''));
    r('#include <opaque_fragment>', '#include <opaque_fragment>\n' + '{ float z=gl_FragColor.r+gl_FragColor.g+gl_FragColor.b; if(!(z>=0.)) gl_FragColor.rgb=diffuseColor.rgb*.2; else gl_FragColor.rgb=min(gl_FragColor.rgb,vec3(120.)); }' + (o.nofog ? '' : 'gl_FragColor.rgb=fogIt(gl_FragColor.rgb,vRS.w);') + (m.transparent ? (o.alpha || '') : o.mask != null ? `gl_FragColor.a*=${o.mask.toFixed(2)};` : '')); s.fragmentShader = f; };
  m.customProgramCacheKey = () => o.key; m.fog = false; return m; }

// Sweep a cross-section along the road. prof: [lat, y] points, drawn left to right
function sweep(prof, s0, s1, step, o = {}) { const n = Math.max(1, Math.round((s1 - s0) / step)), m = prof.length, P = [], N = [], RS = [], HD = [], UV = [], I = [], O = Road.at(s0, 0), base = Math.floor(s0 / 3600) * 3600, p = {}; let run = [0]; for (let j = 1; j < m; j++) run[j] = run[j - 1] + Math.hypot(prof[j][0] - prof[j - 1][0], prof[j][1] - prof[j - 1][1]);
  for (let i = 0; i <= n; i++) { const s = lerp(s0, s1, i / n), it = o.inside ? 1 : 0, t = Road.th(s), sy = Road.y(s); for (let j = 0; j < m - 1; j++) for (const q of [j, j + 1]) { const [la, y0] = prof[q], y = o.h ? o.h(s, la) - sy : y0; Road.at(s, la, p); P.push(p.x - O.x, p.y + y - O.y, p.z - O.z); let a = prof[j + 1][0] - prof[j][0], b = prof[j + 1][1] - prof[j][1], l = Math.hypot(a, b) || 1; const nl = -b / l, nu = a / l; N.push(-Math.cos(t) * nl, nu, Math.sin(t) * nl); RS.push(s - base, la, y, it ? it : (o.fade ? inTun(s) : 0)); HD.push(Math.sin(t), Math.cos(t)); UV.push(run[q], s - base); } }
  const w = (m - 1) * 2; for (let i = 0; i < n; i++) for (let j = 0; j < m - 1; j++) { const a = i * w + j * 2, b = a + 1, c = a + w, d = c + 1; I.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(), A = (k, a, z) => g.setAttribute(k, new THREE.Float32BufferAttribute(a, z)); A('position', P, 3); A('normal', N, 3); A('aRS', RS, 4); A('aHd', HD, 2); A('uv', UV, 2); g.setIndex(I); if (o.h) g.computeVertexNormals(); return g; }
