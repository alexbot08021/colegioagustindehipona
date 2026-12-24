{
const T = THREE, V = (x, y, z) => new T.Vector3(x, y, z);
const msg = document.getElementById('load');
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const canvas = document.getElementById('c');
const tactil = matchMedia('(pointer:coarse)').matches, movil = tactil && Math.min(screen.width, screen.height) < 600;
const ancho = () => canvas.clientWidth || innerWidth, altoP = () => canvas.clientHeight || innerHeight;
let R;
try { R = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); }
catch (e) { msg.textContent = 'Este navegador no tiene WebGL activo, necesario para ver la escena.'; throw e; }
R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap; R.autoClear = false;
const scene = new T.Scene(), cam = new T.PerspectiveCamera(48, 1, .05, 400);

/* ---------- Cielo y Tierra (un solo shader, por rayo) ---------- */
const loader = new T.TextureLoader();
const tex = (u, srgb) => loader.loadAsync(u).then(t => { t.wrapS = T.RepeatWrapping; t.anisotropy = R.capabilities.getMaxAnisotropy(); t.colorSpace = srgb ? T.SRGBColorSpace : T.NoColorSpace; return t; });
const sky = {
  day: { value: null }, night: { value: null }, clouds: { value: null }, sun: { value: V(0, 0, -1) }, C: { value: V(0, -1, 0) },
  M: { value: new T.Matrix3() }, inv: { value: new T.Matrix4() }, camW: { value: new T.Matrix4() }, t: { value: 0 }, prog: { value: 0 }, pulse: { value: 0 }, S: { value: [] }, LN: { value: [] }, LT: { value: [] }, LL: { value: [] }
};
const skyMat = new T.ShaderMaterial({
  uniforms: sky, depthTest: false, depthWrite: false, glslVersion: T.GLSL3, defines: { NS: 16 },
  vertexShader: `out vec3 rd; uniform mat4 inv,camW; void main(){ gl_Position=vec4(position.xy,1.,1.); vec4 p=inv*vec4(position.xy,1.,1.); rd=(camW*vec4(p.xyz/p.w,0.)).xyz; }`,
  fragmentShader: `
precision highp float; in vec3 rd; out vec4 o;
uniform sampler2D day,night,clouds; uniform vec3 sun,C; uniform mat3 M; uniform float t,prog,pulse; uniform vec3 S[NS],LN[NS],LT[NS]; uniform float LL[NS];
const float RA=1.030, H=.0046, PI=3.14159265;
const vec3 BR=vec3(.055,.135,.33); const float BM=.012;
float h1(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(mix(h1(i),h1(i+vec3(1,0,0)),f.x),mix(h1(i+vec3(0,1,0)),h1(i+vec3(1,1,0)),f.x),f.y),mix(mix(h1(i+vec3(0,0,1)),h1(i+vec3(1,0,1)),f.x),mix(h1(i+vec3(0,1,1)),h1(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*n3(p);p=p*2.03+7.1;a*=.5;}return s;}
vec2 hit(vec3 d,float r){float b=dot(d,-C),c=dot(C,C)-r*r,q=b*b-c;if(q<0.)return vec2(1e9,-1e9);q=sqrt(q);return vec2(-b-q,-b+q);}
float ch(float mu){return 1./(mu+.15*pow(max(93.885-degrees(acos(clamp(mu,0.,1.))),.1),-1.253)*2.6);}
float sunOD(float r,float mu){ // profundidad optica hacia el sol
 float d=exp(-(r-1.)/H); if(mu>=0.)return d*ch(mu);
 float p=r*sqrt(max(1.-mu*mu,0.)); float e=exp(-(max(p,.985)-1.)/H); return min(2.*e*ch(0.)-d*ch(-mu),400.);}
vec3 atm(vec3 d,float t0,float t1,out vec3 tr){
 const int N=16; float ds=(t1-t0)/float(N); vec3 L=vec3(0.); float od=0.; float mu=dot(d,sun);
 float pr=.0597*(1.+mu*mu), g=.80, pm=.12*(1.-g*g)/pow(1.+g*g-2.*g*mu,1.5);
 for(int i=0;i<N;i++){ vec3 p=d*(t0+(float(i)+.5)*ds)-C; float r=length(p), de=exp(-max(r-1.,0.)/H)*ds/H; od+=de*.5;
  float so=sunOD(r,dot(p/r,sun)); vec3 a=exp(-(BR*1.0+BM)*(so+od)-vec3(.02,.045,.002)*(so+od)*.5);
  L+=a*de*(BR*pr+BM*pm); od+=de*.5; }
 tr=exp(-(BR+BM)*od); return L*21.; }
vec2 uvOf(vec3 n){return vec2(atan(n.x,n.z)/(2.*PI)+.5, asin(clamp(n.y,-1.,1.))/PI+.5);}
vec4 smp(sampler2D s,vec2 u,vec2 dx,vec2 dy){return textureGrad(s,u,dx,dy);}
vec3 stars(vec3 d){ vec3 c=vec3(0.);
 for(int k=0;k<3;k++){ float s=70.+90.*float(k); vec3 p=d*s,i=floor(p); float h=h1(i+float(k)*17.); 
  if(h>.955){ vec3 q=i+.25+.5*vec3(h1(i+3.),h1(i+5.),h1(i+9.)); float l=length(cross(normalize(q),d))*s; float b=pow((h-.955)*22.,9.)*7.+.10; 
   float tw=.75+.25*sin(t*2.+h*900.); c+=mix(vec3(1.,.78,.55),vec3(.65,.8,1.),h1(i+1.))*b*tw*smoothstep(.075+.012*min(b,4.),.0,l);} }
 vec3 ax=normalize(vec3(.45,.55,.62)); float w=dot(d,ax); float band=exp(-w*w*22.); float f=fbm(d*5.+3.),g=fbm(d*14.);
 c+=band*vec3(.055,.062,.115)*smoothstep(.25,.75,f)*(1.4-g)*2.2+band*vec3(.09,.05,.05)*pow(f,4.); return c;}
void main(){ vec3 d=normalize(rd); vec2 a=hit(d,RA),e=hit(d,1.); bool g=e.x>0.&&e.x<1e8; vec3 col=vec3(0.),tr=vec3(1.),L=vec3(0.);
 vec3 pp=d*(g?e.x:0.)-C; vec3 n=M*normalize(pp); vec2 u=uvOf(n),u2=vec2(fract(u.x+.5),u.y); vec2 dx=dFdx(u),dy=dFdy(u),dx2=dFdx(u2),dy2=dFdy(u2);
 if(abs(dx.x)>abs(dx2.x))dx=dx2; if(abs(dy.x)>abs(dy2.x))dy=dy2; dx=clamp(dx,-.02,.02);dy=clamp(dy,-.02,.02);
 if(a.x<1e8&&a.y>0.) L=atm(d,max(a.x,0.),g?e.x:a.y,tr); if(g){ float cl=exp(-e.x*3.2); L*=mix(1.,.42,cl); tr=mix(tr,vec3(1.),.65*cl); }
 if(g){ vec3 N=normalize(pp); float mu=dot(N,sun);
  float f1=fbm(n*90.),f2=fbm(n*420.+f1*3.);
  vec3 alb=smp(day,u,dx,dy).rgb; float water=smoothstep(.004,.022,alb.b-alb.r); alb=pow(alb,vec3(.9))*(.74+.52*f2)*1.15; alb=mix(alb,alb*vec3(.8,1.,1.)+vec3(.004,.022,.050),water);
  vec2 cu=u+vec2(t*.00004,0.); vec2 wr=(vec2(f1,f2)-.5)*.0035;
  float c=smp(clouds,cu+wr,dx,dy).r; c=smoothstep(.16,.92,c*(.60+.85*f2))*.92; 
  vec3 st=M*sun; vec3 ns=normalize(n+st*.004); float sh=smp(clouds,uvOf(ns)+vec2(t*.00004,0.)+wr,dx,dy).r;
  mu+=.10; float so=sunOD(1.0005,mu); vec3 sc=exp(-(BR*.8+BM)*so)*smoothstep(-.12,.10,mu)*2.9; 
  float li=max(mu,0.)*.9+.13*smoothstep(-.2,.25,mu); vec3 amb=vec3(.10,.19,.42)*smoothstep(-.30,.25,mu)*.55+vec3(.17,.27,.50);
  vec3 gr=alb*(sc*li*(1.-.65*sh)+amb);
  vec3 hv=normalize(sun-d); float sp=pow(max(dot(hv,N),0.),140.); gr+=water*sp*sc*2.2*(1.-c);
  vec3 cl=vec3(.92,.95,1.)*(sc*(li*1.0+.05)*(.75+.5*f2)+amb*1.4);
  col=mix(gr,cl,c*.95);
  vec3 nt=smp(night,u,dx*.8,dy*.8).rgb; float city=nt.r*nt.r*.95+smp(night,u,dx*4.+vec2(.0004,0.),dy*4.+vec2(0.,.0008)).r*.22; city*=.45+1.5*n3(n*2600.); float dark=1.-smoothstep(-.12,.10,mu);
  col+=vec3(1.,.60,.26)*city*3.0*dark*(1.-c*.8)*(.5+1.*f2);
  float px=length(fwidth(n))+1e-6;
  for(int k=0;k<NS-1;k++){ float q=abs(dot(n,LN[k])); float w=max(.0008,px*.8); if(q<w*5.&&LL[k]>0.){ float al=atan(dot(n,LT[k]),dot(n,S[k])); if(al>0.&&al<LL[k]){ float pk=float(k)+al/LL[k]; float done=step(pk,prog); float ds=done>.5?1.:smoothstep(.35,.5,abs(fract(al*70.-t*.25)-.5)*2.)*.75;
    col+=mix(vec3(1.,.95,.85),vec3(1.,.62,.16),done)*(smoothstep(w,w*.4,q)*1.5+exp(-q*q/(w*w*4.))*.28)*ds; } } }
  for(int k=0;k<NS;k++){ float q=length(n-S[k]); float w=max(.0026,px*2.2); if(q<w*9.){ float nx=k==int(floor(prog))+1?1.:0.; col+=vec3(1.,.72,.25)*(smoothstep(w,w*.6,q)*3.+exp(-q*q/(w*w*5.))*.3); float rr=w*(1.5+5.*pulse); col+=nx*vec3(1.,.85,.5)*smoothstep(w*.45,0.,abs(q-rr))*(1.-pulse)*3.; } }
 } else { col=stars(d)*(1.-smoothstep(.0,.6,dot(L,vec3(.4)))); float s=dot(d,sun); 
  col+=vec3(1.,.93,.82)*(smoothstep(.99990,.99997,s)*260.+pow(max(s,0.),2600.)*5.+pow(max(s,0.),260.)*.35); }
 float ag=0.; if(!g){ float rr=length(cross(d,C)); if(dot(d,C)>0.) ag=exp(-pow((rr-1.008)*150.,2.)); } col+=vec3(.10,.28,.50)*ag*.30;
 o=vec4(col*tr+L,1.); }`
});
const skyMesh = new T.Mesh(new T.PlaneGeometry(2, 2), skyMat); skyMesh.frustumCulled = false; skyMesh.renderOrder = -10;
// el cielo y la Tierra se calculan aparte, a su propia escala; Santa y los renos siempre van nitidos
const cielo = new T.Scene(); cielo.add(skyMesh); let rtC = null, escC = movil ? .62 : tactil ? .7 : 1;
const fondo = new T.Mesh(skyMesh.geometry, new T.ShaderMaterial({ uniforms: { a: { value: null } }, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,1.,1.);}', fragmentShader: 'varying vec2 u;uniform sampler2D a;void main(){gl_FragColor=vec4(texture2D(a,u).rgb,1.);}' })); fondo.frustumCulled = false; fondo.renderOrder = -10; scene.add(fondo);
/* ---------- Mallas ---------- */
const dec = (s, A) => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new A(u.buffer); };
const G = {};
for (const [k, m] of Object.entries(window.MODELOS)) {
  const g = new T.BufferGeometry(), q = dec(m.p, Int16Array), p = new Float32Array(q.length); for (let i = 0; i < q.length; i++) p[i] = q[i] / 32767 * m.s;
  const c = dec(m.c, Uint8Array); 
  g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('normal', new T.BufferAttribute(dec(m.n, Int8Array), 3, true)); g.setAttribute('color', new T.BufferAttribute(c, 3, true));
  g.setIndex(new T.BufferAttribute(dec(m.i, Uint16Array), 1));
  if (m.bi) { g.setAttribute('skinIndex', new T.BufferAttribute(dec(m.bi, Uint8Array), 4)); g.setAttribute('skinWeight', new T.BufferAttribute(dec(m.bw, Uint8Array), 4, true)); }
  G[k] = g;
}
const P = o => new T.MeshPhysicalMaterial(o);
const noiseGL = `float hh(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float nn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(hh(i),hh(i+vec3(1,0,0)),f.x),mix(hh(i+vec3(0,1,0)),hh(i+vec3(1,1,0)),f.x),f.y),mix(mix(hh(i+vec3(0,0,1)),hh(i+vec3(1,0,1)),f.x),mix(hh(i+vec3(0,1,1)),hh(i+vec3(1,1,1)),f.x),f.y),f.z);}`;
// relieve fino de tela, piel, pelo
const bump = (mat, scale, amt) => { mat.onBeforeCompile = s => {
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO=position;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vO;\n' + noiseGL).replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  { vec3 q=vO*vec3(${scale}); float b=(nn(q)+.5*nn(q*2.1))*${amt.toFixed(5)}; vec3 px=dFdx(-vViewPosition),py=dFdy(-vViewPosition); vec3 r1=cross(py,normal),r2=cross(normal,px); float dt=dot(px,r1);
    vec3 gr=sign(dt)*(dFdx(b)*r1+dFdy(b)*r2); normal=normalize(abs(dt)*normal-gr);} `); };
  mat.customProgramCacheKey = () => 'b' + scale + amt; return mat; };
const velvet = bump(P({ vertexColors: true, roughness: .82, sheen: 1, sheenRoughness: .38, sheenColor: new T.Color(1, .16, .13) }), '260.,260.,260.', .0011);
const skinM = bump(P({ vertexColors: true, roughness: .48, sheen: .4, sheenColor: new T.Color(1, .4, .3), clearcoat: .12, clearcoatRoughness: .5 }), '420.,420.,420.', .00025);
const leatherM = bump(P({ vertexColors: true, roughness: .42, clearcoat: .35, clearcoatRoughness: .35 }), '170.,170.,170.', .0007);
const furBase = P({ vertexColors: true, roughness: .95 }), hornM = bump(P({ vertexColors: true, roughness: .62 }), '90.,30.,90.', .0016);
const deerM = P({ vertexColors: true, roughness: .78 });
const lacquer = P({ color: 0xb8060b, roughness: .32, metalness: .12, clearcoat: 1, clearcoatRoughness: .07 });
const gold = P({ color: 0xffc05a, metalness: 1, roughness: .24 });
const shellMat = (len, dens, n, grav, aniso, deer) => { const m = P({ vertexColors: true, roughness: .9, sheen: .5, sheenColor: new T.Color(1, .95, .9) }); m.onBeforeCompile = s => {
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO;varying float vL;varying float vK;').replace('#include <begin_vertex>', `#include <begin_vertex>
   vO=position; vL=(float(gl_InstanceID)+1.)/${n}.; vK=1.; ${deer ? 'vec3 c=color; if(c.r<.07||(c.r>.3&&c.g<.09)||(c.r>.8&&c.b<.4)||(position.x>1.2&&position.y>1.2))vK=0.; vK*=smoothstep(.1,.3,position.y); if(position.x>.55&&position.y>.75&&position.y<1.3)vK*=1.9;' : ''}
   transformed+=(objectNormal*vL+vec3(${grav})*vL*vL)*${len}*vK;`);
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vO;varying float vL;varying float vK;\n' + noiseGL).replace('#include <color_fragment>', `#include <color_fragment>
   { if(vK<.05)discard; vec3 q=vO*vec3(${aniso})*${dens}.; q+=(nn(vO*60.)-.5)*3.; vec3 i=floor(q),f=fract(q)-.5; float r=hh(i),k=hh(i+7.); float hgt=.35+.65*r; float rad=.62*(1.-vL/hgt); if(vL>hgt||length(f+(vec3(k,r,hh(i+3.))-.5)*.35)>rad+.12)discard; diffuseColor.rgb*=mix(.62,1.12,vL)*(.85+.3*k); }`); };
  m.customProgramCacheKey = () => 's' + len + dens + n + aniso + !!deer; return m; };
const inst = (g, n) => { const i = new T.InstancedBufferGeometry(); i.index = g.index; for (const k in g.attributes) i.setAttribute(k, g.attributes[k]); i.instanceCount = n; return i; };
const add = (p, g, m, sh = true) => { const o = new T.Mesh(g, m); o.castShadow = sh; o.receiveShadow = true; o.frustumCulled = false; p.add(o); return o; };
const tube = (pts, r, seg = 80, closed) => new T.TubeGeometry(new T.CatmullRomCurve3(pts, closed, 'centripetal'), seg, r, 10, closed);

const flight = new T.Group(); scene.add(flight);

const LOGO = { r: 900 / 1100, m: P({ transparent: true, roughness: .75, envMapIntensity: .5, polygonOffset: true, polygonOffsetFactor: -2, opacity: 0 }) };
const regalo = (padre, x, y, z, w, h, d, c, rb, ry, rz) => { const g = new T.Group(); g.position.set(x, y, z); g.rotation.set(rz * .6, ry, rz); padre.add(g); const m = P({ color: c, roughness: .35, clearcoat: .6, clearcoatRoughness: .2 }), r = P({ color: rb, roughness: .28, metalness: .35 });
    add(g, new T.BoxGeometry(w, h, d), m); add(g, new T.BoxGeometry(w * .16, h * 1.02, d * 1.02), r); add(g, new T.BoxGeometry(w * 1.02, h * 1.02, d * .16), r);
    for (const s of [1, -1]) { const b = add(g, new T.TorusGeometry(w * .16, w * .045, 8, 20), r); b.scale.set(1, .7, 1.6); b.position.set(s * w * .15, h * .5 + w * .1, 0); b.rotation.z = s * .5; } return g; };
/* ---------- Trineo ---------- */
const sled = new T.Group(); flight.add(sled);
{
  const v2 = a => a.map(q => new T.Vector2(...q)), W = .56;
  const low = [[-1.62, 1.42], [-1.60, 1.05], [-1.42, .62], [-1.0, .38], [-.3, .31], [.5, .31], [.95, .44], [1.20, .74], [1.24, 1.02]], top = [[1.24, 1.02], [1.02, 1.0], [.62, .88], [.1, .84], [-.5, .93], [-1.05, 1.08], [-1.40, 1.25], [-1.62, 1.42]];
  const lo = new T.CatmullRomCurve3(low.map(q => V(q[0], q[1], 0)), false, 'centripetal').getPoints(70), hi = new T.CatmullRomCurve3(top.map(q => V(q[0], q[1], 0)), false, 'centripetal').getPoints(60);
  const sh = new T.Shape([...lo, ...hi.slice(1, -1)].map(p => new T.Vector2(p.x, p.y)));
  const side = new T.ExtrudeGeometry(sh, { depth: .03, bevelEnabled: true, bevelSize: .012, bevelThickness: .012, bevelSegments: 3 });
  const strip = (pts, w, m) => { const g = new T.BufferGeometry(), p = [], ix = []; pts.forEach((q, i) => { p.push(q.x, q.y, -w, q.x, q.y, w); if (i) { const a = i * 2; ix.push(a - 2, a - 1, a, a - 1, a + 1, a); } }); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); const o = add(sled, g, m); return o; };
  const inner = lacquer.clone(); inner.side = T.DoubleSide;
  const curl = new T.CatmullRomCurve3([V(1.2, .74, 0), V(1.27, 1.02, 0), V(1.25, 1.24, 0), V(1.10, 1.33, 0), V(.99, 1.24, 0), V(1.03, 1.14, 0), V(1.11, 1.17, 0)], false, 'centripetal').getPoints(50);
  const back = new T.CatmullRomCurve3([V(-1.62, 1.42, 0), V(-1.66, 1.58, 0), V(-1.80, 1.63, 0), V(-1.88, 1.53, 0), V(-1.81, 1.46, 0)], false, 'centripetal').getPoints(36);
  strip(lo, W, inner); strip(curl, W, inner); strip(back, W, inner);
  for (const s of [1, -1]) {
    const e = add(sled, side, lacquer); e.position.z = s > 0 ? W - .015 : -W - .015;
    const z = s * (W + .02), g3 = a => a.map(p => V(p.x, p.y, z));
    add(sled, tube(g3(hi), .024, 90), gold); add(sled, tube(g3(lo), .017, 90), gold); add(sled, tube(g3(curl), .022, 60), gold); add(sled, tube(g3(back), .022, 40), gold);
    // filigrana
    const zz = s * (W + .032), spiral = (cx, cy, r, a0, dir, tail) => { const q = tail.map(t => V(t[0], t[1], zz)); for (let i = 0; i <= 26; i++) { const k = i / 26, a = a0 + dir * k * 8.2, rr = r * (1 - k * .86); q.push(V(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, zz)); } add(sled, tube(q, .0095, 110), gold, false); };
    spiral(.66, .63, .115, Math.PI, -1, [[-.05, .50], [.25, .47], [.48, .53]]); spiral(-.33, .66, .10, 0, 1, [[.36, .44], [.1, .40], [-.12, .46]]); spiral(.98, .80, .09, -2.2, 1, [[.72, .47], [.86, .60]]); spiral(-.08, .68, .085, -1.6, 1, [[.40, .50], [.2, .555]]);
    // patines
    const zr = s * .47; add(sled, tube([V(-1.75, .07, zr), V(-1.2, .0, zr), V(0, -.02, zr), V(1.0, .0, zr), V(1.5, .13, zr), V(1.80, .45, zr), V(1.76, .78, zr), V(1.56, .86, zr), V(1.46, .72, zr), V(1.56, .63, zr)], .030, 140), gold);
    for (const [a, b] of [[-1.15, -.95], [-.35, -.3], [.55, .5]]) { add(sled, tube([V(a - .12, .0, zr), V(a, .16, zr + s * .02), V(b, .36, zr + s * .03)], .021, 20), gold); add(sled, tube([V(a + .16, .0, zr), V(a + .04, .16, zr + s * .02), V(b, .36, zr + s * .03)], .021, 20), gold); }
    // foquitos
    const bg = new T.SphereGeometry(.021, 12, 10), cs = [[1, .55, .16], [1, .16, .1], [.25, 1, .35], [.25, .55, 1]];
    for (let i = 2; i < 60; i += 4) { const c = cs[(i / 4 | 0) % 4], b = add(sled, bg, new T.MeshBasicMaterial({ color: new T.Color(c[0] * 3.2, c[1] * 3.2, c[2] * 3.2) }), false); b.position.set(hi[i].x, hi[i].y - .062, s * (W + .045)); }
  }
  const seat = P({ color: 0x4a0a0c, roughness: .9, sheen: 1, sheenColor: new T.Color(.7, .1, .1) });
  const bx = (w, h, d, m, x, y, z, ry = 0, rz = 0) => { const o = add(sled, new T.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.rotation.set(0, ry, rz); return o; };
  bx(.6, .38, 1.06, seat, -.2, .5, 0); bx(.13, .75, 1.06, seat, -.52, .85, 0, 0, .12);
  // escudo con el logo del colegio
  const crest = (w, h, r) => { const s = new T.Shape(), a = w / 2, b = h / 2; s.moveTo(-a + r * .5, b); s.lineTo(a - r * .5, b); s.quadraticCurveTo(a, b, a, b - r * .5); s.lineTo(a, -b + r * 1.5); s.bezierCurveTo(a, -b + r * .5, a - r, -b, a - r * 1.7, -b); s.lineTo(-a + r * 1.7, -b); s.bezierCurveTo(-a + r, -b, -a, -b + r * .5, -a, -b + r * 1.5); s.lineTo(-a, b - r * .5); s.quadraticCurveTo(-a, b, -a + r * .5, b); return s; };
  const enamel = P({ color: 0xf7f6f2, roughness: .75, envMapIntensity: .5 });
  const badge = (w, h, x, y, z, ry) => { const g = new T.Group(); g.position.set(x, y, z); g.rotation.y = ry; sled.add(g); const s = crest(w, h, .13);
    add(g, new T.ExtrudeGeometry(s, { depth: .025, bevelEnabled: false, curveSegments: 20 }), enamel); add(g, tube(s.getSpacedPoints(90).slice(0, -1).map(p => V(p.x, p.y, .025)), .016, 180, true), gold);
    const lh = h * .84, lp = add(g, new T.PlaneGeometry(lh * LOGO.r, lh), LOGO.m, false); lp.position.set(0, h * .012, .0275); };
  badge(.60, .72, -.90, .745, W + .035, 0); badge(.60, .72, -.90, .745, -W - .035, Math.PI); badge(.50, .60, 1.285, .93, 0, Math.PI / 2);
  // farol
  const lan = new T.Group(); lan.position.set(1.12, 1.36, .36); sled.add(lan);
  const cy = (r1, r2, h, y, m, n = 16) => { const o = add(lan, new T.CylinderGeometry(r1, r2, h, n), m); o.position.y = y; };
  cy(.06, .068, .025, 0, gold); cy(.02, .066, .055, .19, gold); add(lan, new T.TorusGeometry(.026, .005, 8, 20), gold).position.y = .24;
  for (let i = 0; i < 6; i++) { const o = add(lan, new T.CylinderGeometry(.004, .004, .16, 6), gold, false); o.position.set(Math.cos(i * 1.047) * .055, .09, Math.sin(i * 1.047) * .055); }
  const fl = add(lan, new T.SphereGeometry(.026, 14, 12), new T.MeshBasicMaterial({ color: new T.Color(9, 4.6, 1.5) }), false); fl.scale.y = 1.7; fl.position.y = .08;
  // costal y regalos
  const sk = add(sled, G.sack, velvet); sk.position.set(-1.05, .52, 0);
  const gift = (...a) => regalo(sled, ...a);
  gift(-1.05, 1.80, .10, .25, .24, .25, 0x0d6b3a, 0xffd27a, .4, .18); gift(-1.26, 1.76, -.14, .2, .28, .2, 0x1b4fa8, 0xf4f4f4, .9, -.25); gift(-1.42, 1.22, .33, .24, .2, .22, 0x0d6b3a, 0xe33a2c, -.3, .2); gift(-.90, 1.74, -.2, .19, .19, .19, 0xffc05a, 0xb30d18, .1, -.3);
}

/* ---------- Santa ---------- */
const santa = new T.Group(); santa.position.set(-.13, .68, 0); flight.add(santa);
const head = new T.Group(); head.position.set(0, .9, 0); const armW = new T.Group(); armW.position.set(0, .77, -.28); santa.add(head, armW);
const inHead = new T.Group(); inHead.position.y = -.9; head.add(inHead); const inArm = new T.Group(); inArm.position.set(0, -.77, .28); armW.add(inArm);
const NF = movil ? 8 : 12, NB = movil ? 6 : 9, furS = shellMat(.026, 150, NF, '-.35,-.25,0.', '1.,1.,1.'), beardS = shellMat(.016, 210, NB, '-.2,-.9,0.', '1.,.16,1.');
add(santa, G.coat, velvet); add(santa, G.fur, furBase); add(santa, inst(G.fur, NF), furS, false); add(santa, G.leather, leatherM);
add(inArm, G.armCoat, velvet); add(inArm, G.armFur, furBase); add(inArm, inst(G.armFur, NF), furS, false); add(inArm, G.armMitt, leatherM);
add(inHead, G.skin, skinM); add(inHead, G.beard, furBase); add(inHead, inst(G.beard, NB), beardS, false); add(inHead, G.hat, velvet); add(inHead, G.pom, furBase); add(inHead, inst(G.pom, NF), furS, false);
{ const b = add(santa, new T.TorusGeometry(.062, .013, 8, 4), gold); b.rotation.set(0, Math.PI / 2, 0); b.rotation.order = 'YXZ'; b.position.set(.425, .315, 0); }
const eyes = [], lids = [];
for (const s of [1, -1]) {
  const e = new T.Group(); e.position.set(.196, 1.066, .062 * s); inHead.add(e); const look = new T.Group(); e.add(look); eyes.push(look);
  const white = P({ color: 0xf6f1ec, roughness: .18, clearcoat: 1, clearcoatRoughness: .03 }), r = .0325;
  add(look, new T.SphereGeometry(r, 28, 20), white, false);
  const cap = (a, k, c) => { const o = add(look, new T.SphereGeometry(r * k, 24, 10, 0, 6.2832, 0, a), P({ color: c, roughness: .12, clearcoat: 1, clearcoatRoughness: .02 }), false); o.rotation.z = -Math.PI / 2; };
  cap(.56, 1.012, 0x123a63); cap(.48, 1.022, 0x3f8fc9); cap(.25, 1.034, 0x050505);
  const gl = add(look, new T.SphereGeometry(.0040, 8, 8), new T.MeshBasicMaterial({ color: new T.Color(1.6, 1.6, 1.6) }), false); gl.position.set(.0325, .0095, .007);
  const lm = P({ color: 0xc9805f, roughness: .55, side: T.DoubleSide }), up = new T.Group(); e.add(up); lids.push(up);
  add(up, new T.SphereGeometry(r * 1.10, 24, 14, 0, 6.2832, 0, Math.PI / 2), lm, false); const lw = add(e, new T.SphereGeometry(r * 1.09, 24, 14, 0, 6.2832, 0, Math.PI / 2), lm, false); lw.rotation.z = Math.PI - .52;
}

/* ---------- Renos ---------- */
const J = [[0, 1, 0], [.55, 1.08, 0], [.92, 1.47, 0]], FL = [[.42, .90, .115], [.42, .40, .13], [.405, .13, .13]], HL = [[-.44, .98, .10], [-.56, .43, .13], [-.50, .13, .13]];
for (const [L, s] of [[FL, 1], [FL, -1], [HL, 1], [HL, -1]]) for (const p of L) J.push([p[0], p[1], p[2] * s]);
const par = [-1, 0, 1, 0, 3, 4, 0, 6, 7, 0, 9, 10, 0, 12, 13];
const ND = movil ? 4 : 6, pelos = [], deerShell = shellMat(.013, 170, ND, '-.9,-.5,0.', '.45,1.,1.', true), deerShellG = inst(G.deer, ND);
const herd = [];
const pathY = x => .012 * x * x - .02, slope = x => Math.atan(.024 * x);
const makeDeer = (x, z, ph, red) => {
  const g = new T.Group(); flight.add(g); const b = J.map(() => new T.Bone());
  b.forEach((o, i) => { const p = J[i], q = par[i] < 0 ? [0, 0, 0] : J[par[i]]; o.position.set(p[0] - q[0], p[1] - q[1], p[2] - q[2]); if (par[i] >= 0) b[par[i]].add(o); });
  const m = new T.SkinnedMesh(G.deer, deerM), f = new T.SkinnedMesh(deerShellG, deerShell); m.add(b[0]); m.updateMatrixWorld(true); const sk = new T.Skeleton(b); m.bind(sk); f.bind(sk, m.matrixWorld); f.visible = !movil || x < 6; pelos.push(f);
  m.castShadow = m.receiveShadow = f.receiveShadow = true; m.frustumCulled = f.frustumCulled = false; g.add(m, f);
  const h = new T.Group(); h.position.set(-.92, -1.47, 0); b[2].add(h); const an = add(h, G.antler, hornM); an.scale.setScalar(.8); an.position.set(.18, .32, 0);
  for (const s of [1, -1]) { const e = add(h, new T.SphereGeometry(.028, 18, 14), P({ color: 0x120a06, roughness: .08, clearcoat: 1, clearcoatRoughness: .02 }), false); e.position.set(1.043, 1.553, .073 * s); }
  const parp = new T.Group(); parp.visible = false; h.add(parp);
  for (const s of [1, -1]) { const l = add(parp, new T.SphereGeometry(.033, 18, 14), P({ color: 0x8a6a4c, roughness: .8 }), false); l.position.set(1.043, 1.553, .073 * s); const c = add(parp, new T.TorusGeometry(.024, .0045, 8, 18, Math.PI), P({ color: 0x140a06, roughness: .6 }), false); c.position.set(1.045, 1.556, .101 * s); c.rotation.z = Math.PI; }
  if (red) { const n = add(h, new T.SphereGeometry(.043, 22, 16), new T.MeshStandardMaterial({ color: 0xff1a10, emissive: 0xff1408, emissiveIntensity: 3.4, roughness: .3 }), false); n.position.set(1.285, 1.415, 0); const l = new T.PointLight(0xff3018, 1.2, 3); l.position.set(1.42, 1.44, 0); h.add(l); }
  for (const [bx, by, bz] of [[.71, .86, 0], [.66, .93, .12], [.66, .93, -.12], [.30, .70, .06], [.30, .70, -.06]]) add(b[bx > .5 ? 1 : 0], new T.SphereGeometry(.027, 14, 12), gold, false).position.set(bx - J[bx > .5 ? 1 : 0][0], by - J[bx > .5 ? 1 : 0][1], bz);
  g.position.set(x, pathY(x), z); g.rotation.z = slope(x); herd.push({ g, b, ph, x, z, y: g.position.y, r: g.rotation.z, jump: 9, s: 0, zz: 0, parp });
};
[2.95, 4.95, 6.95, 8.95].forEach((x, i) => { makeDeer(x, .52, i * 1.35, false); makeDeer(x + .06, -.52, i * 1.35 + 2.4, false); }); makeDeer(10.9, 0, .8, true);
const gallop = t => herd.forEach((d, n) => {
  const p = t * 5.2 + d.ph, b = d.b, S = Math.sin, act = 1 - .86 * d.s, r = (i, v) => { b[i].rotation.z = v * act; };
  d.g.position.y = d.y + S(p + .6) * .035; d.g.rotation.z = d.r + S(p - .5) * .045; if (d.jump < 1.1) { const q = d.jump / 1.1; d.g.position.y += S(q * Math.PI) * .42; d.g.rotation.z += S(q * Math.PI * 2) * .22; } 
  r(1, -.05 - S(p - .5) * .06); r(2, .02 + S(p - .9) * .06); b[2].rotation.y = S(t * .7 + n * 2.1) * .12 * act; b[1].rotation.z -= d.s * (.50 + S(t * 1.7) * .05); b[2].rotation.z -= d.s * .38; d.g.position.y -= d.s * (.10 + S(t * 1.7) * .04); d.g.rotation.x = d.zz * S(t * 38) * .045; d.g.position.x = d.x - .40 * d.s; d.g.position.z = d.z + .95 * d.s; b[2].rotation.y -= .55 * d.s; b[1].rotation.y = -.25 * d.s; d.parp.visible = d.s > .45;
  for (const [k, o] of [[3, 0], [6, .55]]) { const q = p + o; r(k, .22 + .78 * S(q)); r(k + 1, -.12 - 1.25 * Math.max(0, S(q + 1.5)) ** 1.3); r(k + 2, -.1 - .7 * Math.max(0, S(q + 1.2))); }
  for (const [k, o] of [[9, 2.7], [12, 3.2]]) { const q = p + o; r(k, -.08 + .62 * S(q)); r(k + 1, .06 + .85 * Math.max(0, S(q + 1.6)) - .22 * Math.max(0, S(q - 1.6))); r(k + 2, -.1 - .55 * Math.max(0, S(q + 1.2))); }
});
{ // riendas y tiro
  const strapM = P({ color: 0x7c0a10, roughness: .5, clearcoat: .3 }), y = x => pathY(x);
  for (const s of [1, -1]) {
    const w = [V(.42, 1.22, s > 0 ? .25 : .15), V(1.1, 1.42, s * .24), V(1.9, 1.36, s * .25)]; for (const x of [2.95, 4.95, 6.95, 8.95]) w.push(V(x + .1, y(x) + 1.33, s * .27), V(x + 1.05, y(x + 1) + 1.24, s * .25)); w.push(V(10.7, y(10.7) + 1.35, s * .17), V(11.5, y(11.5) + 1.56, s * .1));
    add(flight, tube(w, .010, 260), strapM);
    for (const x of [2.95, 4.95, 6.95, 8.95]) { add(flight, tube([V(x + .1, y(x) + 1.33, s * .27), V(x + .5, y(x) + 1.37, s * .36), V(x + .88, y(x) + 1.44, s * .45)], .008, 20), strapM, false); add(flight, tube([V(x - 1.05, y(x) + .80, s * .06), V(x - .7, y(x) + .92, s * .26), V(x - .4, y(x) + 1.0, s * .33)], .011, 20), strapM, false); }
    add(flight, tube([V(1.2, .5, s * .4), V(1.6, .66, s * .2), V(2.0, .78, 0)], .014, 24), strapM);
  }
  const c = [V(1.95, .78, 0)]; for (let x = 2.5; x < 10.6; x += .5) c.push(V(x, y(x) + .80 + .02 * Math.sin(x * 4), 0)); add(flight, tube(c, .016, 160), strapM);
}

/* ---------- Avion con estelas, mas abajo ---------- */
const plane = new T.Group(); scene.add(plane);
{
  const m = P({ color: 0xf2f5fa, roughness: .35, metalness: .1, clearcoat: .6 }), bl = P({ color: 0x24406e, roughness: .4 });
  const f = add(plane, new T.CapsuleGeometry(.19, 3.4, 8, 24), m, false); f.rotation.z = Math.PI / 2;
  const wing = (pts, th, mt) => { const s = new T.Shape(pts.map(p => new T.Vector2(...p))); return new T.ExtrudeGeometry(s, { depth: th, bevelEnabled: false }); };
  for (const s of [1, -1]) {
    const w = add(plane, wing([[.55, 0], [-.35, 0], [-.95, 1.9], [-.68, 1.9]], .035), m, false); w.rotation.x = s * Math.PI / 2; w.position.y = -.05; 
    const h = add(plane, wing([[-1.45, 0], [-1.85, 0], [-2.05, .75], [-1.86, .75]], .025), m, false); h.rotation.x = s * Math.PI / 2; h.position.y = .06;
    const e = add(plane, new T.CylinderGeometry(.085, .07, .42, 16), bl, false); e.rotation.z = Math.PI / 2; e.position.set(.12, -.17, s * .62);
    const L = 46, g = new T.PlaneGeometry(L, .55, 40, 1); g.rotateX(-Math.PI / 2); g.translate(-L / 2, 0, 0);
    const c = new T.Mesh(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: { b: { value: 1 } }, vertexShader: 'varying vec2 u;void main(){u=uv;vec3 p=position;p.z*=mix(2.6,.35,u.x);gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}', fragmentShader: 'varying vec2 u;uniform float b;void main(){float a=smoothstep(0.,.75,u.x)*smoothstep(1.,.985,u.x)*pow(max(1.-abs(u.y*2.-1.),0.),1.5);gl_FragColor=vec4(vec3(1.,.93,.88)*b,a*.75);}' }));
    c.position.set(-.1, -.17, s * .62); plane.add(c); plane.userData['c' + s] = c;
    const li = add(plane, new T.SphereGeometry(.05, 8, 8), new T.MeshBasicMaterial({ color: s > 0 ? new T.Color(.2, 6, 1) : new T.Color(8, .3, .2) }), false); li.position.set(-.8, -.02, s * 1.9); plane.userData['l' + s] = li;
  }
  const fin = add(plane, wing([[-1.35, 0], [-1.9, 0], [-2.1, .72], [-1.85, .72]], .03), bl, false); fin.position.set(0, .12, -.015);
}

/* ---------- Polvo de estrellas ---------- */
const NP = 1500; const dust = new T.Points(new T.BufferGeometry(), new T.ShaderMaterial({
  transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { t: { value: 0 }, px: { value: 800 } },
  vertexShader: `attribute vec4 s; uniform float t,px; varying float a; varying vec3 c; void main(){ vec3 p; float life=fract(s.x+t*(.10+.10*s.y)); 
   if(s.w<.80){ float o=s.w/.80; float side=s.z>.5?1.:-1.; p=vec3(-1.3-life*15.+ (o<.35? o*7.:0.), .02+ (life*life*-1.2)+sin(life*9.+s.y*6.3)*.16*(.3+life*2.), side*.47+(s.y-.5)*(.12+life*2.6)+cos(life*7.+s.z*40.)*.14*life*2.); a=pow(1.-life,1.6)*(.45+.55*sin(t*9.+s.x*400.)); c=mix(vec3(1.,.62,.2),vec3(1.,.9,.7),s.y); }
   else { p=vec3(mix(16.,-12.,fract(s.x+t*(.13+.12*s.y))),(s.z-.35)*9.,(s.y*31.-floor(s.y*31.)-.6)*12.); a=.30; c=vec3(.8,.9,1.); }
   vec4 v=modelViewMatrix*vec4(p,1.); gl_Position=projectionMatrix*v; float z=-v.z; a*=smoothstep(.6,1.8,z); gl_PointSize=min(px*(.032+.062*s.y*s.y*s.y)/max(z,.3),36.); }`,
  fragmentShader: `varying float a;varying vec3 c;void main(){vec2 p=gl_PointCoord*2.-1.;float r=length(p);float st=max(0.,1.-abs(p.x*p.y)*26.)*max(0.,1.-r);float k=exp(-r*r*14.)+st*.45;gl_FragColor=vec4(c*k*a*3.6,1.);}`
}));
{ const s = new Float32Array(NP * 4); let q = 7; for (let i = 0; i < s.length; i++) { q = q * 16807 % 2147483647; s[i] = q / 2147483647; } dust.geometry.setAttribute('position', new T.BufferAttribute(new Float32Array(NP * 3), 3)); dust.geometry.setAttribute('s', new T.BufferAttribute(s, 4)); dust.frustumCulled = false; flight.add(dust); }

/* ---------- Luces ---------- */
const sunL = new T.DirectionalLight(0xffffff, 4); sunL.castShadow = true; sunL.shadow.mapSize.set(movil ? 1024 : 2048, movil ? 1024 : 2048); Object.assign(sunL.shadow.camera, { left: -4, right: 9, top: 5, bottom: -5, near: 1, far: 50 }); sunL.shadow.bias = -.0006; sunL.shadow.normalBias = .018; sunL.shadow.radius = 4;
const key = new T.DirectionalLight(0xffe2c4, 1.6), rim = new T.DirectionalLight(0x6fb0ff, 1.4), hemi = new T.HemisphereLight(0x223a66, 0x3c7fd6, .8), lamp = new T.PointLight(0xffa03c, 2.2, 4.5, 1.6);
key.position.set(5, 5, 9); rim.position.set(-6, 1, -5); lamp.position.set(1.05, 1.62, .46); flight.add(lamp); sunL.target.position.set(2.5, 1, 0); scene.add(sunL, sunL.target, key, rim, hemi);
{ // reflejos: arriba espacio, abajo tierra azul, un sol y dos paneles suaves
  const e = new T.Scene(); e.add(new T.Mesh(new T.SphereGeometry(20, 32, 32), new T.ShaderMaterial({ side: T.BackSide, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec3 d;void main(){vec3 n=normalize(d);vec3 c=mix(vec3(.10,.26,.55),vec3(.012,.02,.05),smoothstep(-.35,.05,n.y));c+=vec3(.5,.8,1.4)*exp(-pow((n.y+.08)*14.,2.));
   c+=vec3(1.,.72,.42)*9.*smoothstep(.93,.985,dot(n,normalize(vec3(.62,.02,-1.))));c+=vec3(1.,.9,.78)*2.6*smoothstep(.80,.95,dot(n,normalize(vec3(.4,.8,.9))))*.6;c+=vec3(.7,.85,1.)*1.6*smoothstep(.9,.97,dot(n,normalize(vec3(-1.,.35,.5))));gl_FragColor=vec4(c,1.);}` })));
  const pm = new T.PMREMGenerator(R); scene.environment = pm.fromScene(e, .01).texture; pm.dispose();
}
const polar = (az, el) => V(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));
const C3 = (r, g, b) => new T.Color(r, g, b);
const LUZ = {
  alba: { az: -.33, el: -.02, sun: C3(1, .60, .32), si: 5.0, key: .62, rim: .7, hemi: .34, exp: 1.0, plane: 1.0 },
  dia: { az: 1.35, el: .62, sun: C3(1, .95, .87), si: 3.4, key: .35, rim: .5, hemi: .5, exp: .85, plane: 1.2 },
  noche: { az: .30, el: -.62, sun: C3(.55, .70, 1), si: 1.3, key: .5, rim: 1.0, hemi: .22, exp: 1.12, plane: .16 }
};
const now = { ...LUZ.alba, sun: LUZ.alba.sun.clone() }; let luz = LUZ.alba;

/* ---------- Camara ---------- */
const VIEW = {
  hero: { t: V(1.60, 1.27, 0), p: V(3.0, 1.70, 4.2), f: 48 }, close: { t: V(.20, 1.56, 0), p: V(2.05, 1.80, 1.75), f: 36 }, wide: { t: V(3.9, 1.35, 0), p: V(8.2, 3.0, 11.2), f: 42 }
};
const TALL = { hero: { t: V(.75, 1.3, 0), p: V(3.5, 1.9, 4.9), f: 56 }, close: { t: V(.10, 1.60, 0), p: V(2.75, 1.95, 2.3), f: 46 }, wide: { t: V(4.0, 1.7, 0), p: V(15.5, 4.2, 9.5), f: 56 } };
let view = 'close', intro = true, az = 0, el = 0, zoom = 1, azT = 0, elT = 0, zT = 1; const cP = V(), cT = V(); let cF = 47, first = true;
let foco = false, dorm = null;
const endIntro = () => { intro = false; };
const goal = () => foco && dorm ? enfoque() : (cam.aspect < .95 ? TALL : VIEW)[view];


/* ---------- Viaje: Polo Norte -> Coatzintla ----------
   [nombre, latitud, longitud, hora de llegada en horas del 24 de diciembre, hora del centro de Mexico] */
const PARADAS = [['Polo Norte', 90, 0, 10], ['Tokio', 35.7, 139.7, 11.2], ['Pekín', 39.9, 116.4, 12], ['Nueva Delhi', 28.6, 77.2, 13.3], ['Belén', 31.7, 35.2, 15.6], ['El Cairo', 30.05, 31.2, 16], ['Roma', 41.9, 12.5, 17], ['Hipona (Argelia)', 36.9, 7.77, 17.5], ['París', 48.86, 2.35, 18.2], ['Madrid', 40.4, -3.7, 18.7], ['Río de Janeiro', -22.9, -43.2, 21.2], ['Bogotá', 4.7, -74.1, 22.6], ['Nueva York', 40.7, -74, 23.6], ['La Habana', 23.1, -82.4, 24.2], ['Ciudad de México', 19.43, -99.13, 24.75], ['Coatzintla', 20.49, -97.47, 25]];
const NP_ = PARADAS.length, KM = 6371, rad = Math.PI / 180;
const geo = (la, lo) => V(Math.cos(la * rad) * Math.sin(lo * rad), Math.sin(la * rad), Math.cos(la * rad) * Math.cos(lo * rad));
const PT = PARADAS.map(p => geo(p[1], p[2])), LEG = [];
for (let i = 0; i < NP_; i++) { sky.S.value.push(PT[i]); const n = V(), tg = V(); let L = 0; if (i < NP_ - 1) { n.crossVectors(PT[i], PT[i + 1]).normalize(); tg.crossVectors(n, PT[i]); L = PT[i].angleTo(PT[i + 1]); } sky.LN.value.push(n); sky.LT.value.push(tg); sky.LL.value.push(L); LEG.push(L); }
const KMTOT = LEG.reduce((a, b) => a + b, 0) * KM;
// recorrido rapido: segundos por tramo
const DUR = LEG.slice(0, -1).map(L => 3 + 5.4 * Math.sqrt(L * KM / 2000)), INI = [0]; DUR.forEach(d => INI.push(INI.at(-1) + d)); const TOTAL = INI.at(-1), PAUSA = 12;
const hoy = () => new Date(Date.now() - 6 * 3600e3), anio = (d => d.getUTCMonth() < 6 ? d.getUTCFullYear() - 1 : d.getUTCFullYear())(hoy()), T0 = Date.UTC(anio, 11, 24, 6);
const horaViva = () => (Date.now() - T0) / 3600e3 + (window.__skew || 0);
let modo = (h => h >= 10 && h < 48 ? 'vivo' : 'tour')(horaViva()), tau = 0, hora = 10, prog = 0, llego = false, mano = false;
const gp = V(), hd = V(), tan = V(), nA = V(), fw = V(), sd = V(), m1 = new T.Matrix4(), m2 = new T.Matrix4(), q0 = new T.Quaternion(), q1 = new T.Quaternion(); let alto = .06, snap = true;
const suave = u => u * u * (3 - 2 * u);
const trip = (t, dt) => {
  let k = 0, u = 0, hT = .058;
  if (modo === 'vivo') { hora = horaViva(); const h = T.MathUtils.clamp(hora, 10, 25); while (k < NP_ - 2 && h >= PARADAS[k + 1][3]) k++; u = T.MathUtils.clamp((h - PARADAS[k][3] - .05) / (PARADAS[k + 1][3] - PARADAS[k][3] - .05), 0, 1); llego = hora >= 25; }
  else { if (!mano) tau += dt; if (tau > TOTAL + PAUSA) { tau = 0; snap = true; } const x = Math.min(tau, TOTAL); while (k < NP_ - 2 && x >= INI[k + 1]) k++; const v = Math.min(1, (x - INI[k]) / DUR[k]); u = suave(T.MathUtils.clamp((v - .06) / .88, 0, 1)); hora = PARADAS[k][3] + (PARADAS[k + 1][3] - PARADAS[k][3]) * v; llego = tau >= TOTAL; hT += .085 * Math.sin(Math.PI * u) ** 2 * Math.min(1, LEG[k] / .7); }
  if (llego) { k = NP_ - 2; u = 1; } prog = k + u; if (llego || (k === NP_ - 2 && u > .5)) hT = .046;
  const a = u * LEG[k]; gp.copy(PT[k]).multiplyScalar(Math.cos(a)).addScaledVector(sky.LT.value[k], Math.sin(a)); tan.copy(PT[k]).multiplyScalar(-Math.sin(a)).addScaledVector(sky.LT.value[k], Math.cos(a));
  // el suelo del recorrido queda bajo el trineo, en cuadro
  alto = snap ? hT : alto + (hT - alto) * (1 - Math.exp(-dt * 2)); const up = sky.C.value.set(.07, 1, .25).normalize().multiplyScalar(-1 - alto); nA.set(-.325, -.41, -.95).normalize();
  const b = nA.dot(up), disc = b * b - up.lengthSq() + 1; if (disc > 0) nA.multiplyScalar(b - Math.sqrt(disc)).sub(up).normalize(); else nA.copy(up).multiplyScalar(-1).normalize();
  fw.set(1, 0, 0).addScaledVector(nA, -nA.x).normalize(); sd.crossVectors(fw, nA); m2.makeBasis(fw, nA, sd);
  // rumbo con giro suave
  if (snap) hd.copy(tan); else { const g = 1 - Math.exp(-dt * 2.2), old = sd.copy(hd); hd.lerp(tan, g); if (hd.lengthSq() < .02) hd.crossVectors(gp, old); } hd.addScaledVector(gp, -hd.dot(gp)).normalize();
  const giro = sd.crossVectors(hd, tan).dot(gp); bank += ((calm ? 0 : T.MathUtils.clamp(-giro * .35, -.28, .28)) - bank) * (snap ? 1 : Math.min(1, dt * 3));
  sd.crossVectors(hd, gp); m1.makeBasis(hd, gp, sd); sky.M.value.setFromMatrix4(m1.multiply(m2.transpose())); snap = false;
  sky.prog.value = llego ? NP_ - 2 + .9999 : prog; sky.pulse.value = (t * .55) % 1;
  etiquetas();
};
// nombres de las paradas, detras del trineo
const rotulos = PARADAS.map(p => { const c = document.createElement('canvas'), x = c.getContext('2d'); const f = '600 44px "Avenir Next","Segoe UI",system-ui,sans-serif'; x.font = f; const w = Math.ceil(x.measureText(p[0]).width) + 44; c.width = w; c.height = 64; x.font = f; x.textBaseline = 'middle'; x.fillStyle = 'rgba(5,11,24,.8)'; x.beginPath(); x.roundRect ? x.roundRect(0, 0, w, 64, 22) : x.rect(0, 0, w, 64); x.fill(); x.fillStyle = '#fff'; x.fillText(p[0], 22, 34);
  const tx = new T.CanvasTexture(c); tx.colorSpace = T.SRGBColorSpace; const s = new T.Sprite(new T.SpriteMaterial({ map: tx, transparent: true, depthWrite: false, sizeAttenuation: false, color: new T.Color(1.5, 1.5, 1.5) })); s.scale.set(.040 * w / 64, .040, 1); s.center.set(.5, -.45); s.renderOrder = -5; scene.add(s); return s; });
const etiquetas = () => { const Mt = m1.identity().setFromMatrix3(sky.M.value).transpose(), C = sky.C.value; PT.forEach((p, i) => { const n = tan.copy(p).applyMatrix4(Mt), s = rotulos[i], v = -n.dot(C); s.visible = v > 1.004; if (!s.visible) return; s.material.opacity = Math.min(1, (v - 1.004) * 90); s.position.copy(n.add(C).normalize().multiplyScalar(110)).add(cam.position); }); };

/* ---------- Jirones de nube que pasan cerca ---------- */
const nub = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); let q = 11; const r = () => (q = q * 16807 % 2147483647) / 2147483647; for (let i = 0; i < 46; i++) { const a = r() * 6.28, d = r() * 34, X = 64 + Math.cos(a) * d * 1.1, Y = 64 + Math.sin(a) * d * .55, R_ = 10 + r() * 18, g = x.createRadialGradient(X, Y, 0, X, Y, R_); g.addColorStop(0, 'rgba(255,255,255,.13)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); }
  const tx = new T.CanvasTexture(c); return Array.from({ length: 16 }, (_, i) => { const s = new T.Sprite(new T.SpriteMaterial({ map: tx, transparent: true, depthWrite: false, opacity: .3, rotation: r() * .5 - .25 })); s.userData = { a: r(), y: -2.4 - r() * 3.4, z: -3 - r() * 13, v: .035 + r() * .03, k: 3.5 + r() * 5 }; s.renderOrder = -4; scene.add(s); return s; }); })();
const puffs = t => nub.forEach(s => { const d = s.userData, f = calm ? d.a : (d.a + t * d.v) % 1; s.position.set(24 - f * 48, d.y, d.z); s.scale.set(d.k * 1.9, d.k * .8, 1); s.material.opacity = .34 * Math.sin(f * Math.PI); s.material.color.setScalar(.10 + .75 * now.plane); });

/* ---------- Regalos que caen ---------- */
const caidos = []; let total = 0;
const soltar = () => { const cs = [[0xb3121c, 0xffd27a], [0x0d6b3a, 0xf4f4f4], [0x1b4fa8, 0xffd27a], [0xf3ead8, 0xc4121c]][total++ % 4], g = regalo(flight, -.95, 1.95, .2, .27, .25, .27, cs[0], cs[1], total, .2);
  caidos.push({ g, t: 0, v: V(-.5 + (total % 3) * .35, 2.5, 1.0) }); if (caidos.length > 14) flight.remove(caidos.shift().g); document.getElementById('giftT').textContent = `Regalos ${total}`; tin(1318, .1); tin(1760, .1, .09); };
const drops = dt => { for (let i = caidos.length; i--;) { const c = caidos[i]; c.t += dt; c.v.y -= 3 * dt; c.v.x -= .5 * dt; c.g.position.addScaledVector(c.v, dt); c.g.rotation.x += dt * 1.7; c.g.rotation.y += dt * 1.2; c.g.scale.setScalar(Math.max(.01, Math.min(1, (4.5 - c.t) / 1.6))); if (c.t > 4.5) { flight.remove(c.g); caidos.splice(i, 1); } } };

/* ---------- Musica: cajita con Jingle Bells (1857) y cascabeles ---------- */
let AC = null, sonando = false, tnext = 0, paso = 0, reloj = 0;
const tin = (f, vol, at = 0, len = 1.1) => { if (!AC || !sonando) return; const t = AC.currentTime + at; for (const [k, a] of [[1, 1], [2.76, .35], [5.4, .12]]) { const o = AC.createOscillator(), g = AC.createGain(); o.frequency.value = f * k; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol * a, t + .004); g.gain.exponentialRampToValueAtTime(.0001, t + len / k ** .5); o.connect(g).connect(AC.destination); o.start(t); o.stop(t + len); } };
const casc = at => { for (const f of [4100, 5230, 6710, 7900]) { const t = AC.currentTime + at, o = AC.createOscillator(), g = AC.createGain(); o.type = 'square'; o.frequency.value = f; g.gain.setValueAtTime(.007, t); g.gain.exponentialRampToValueAtTime(.0001, t + .09); o.connect(g).connect(AC.destination); o.start(t); o.stop(t + .1); } };
const E_ = 659.3, F_ = 698.5, G_ = 784, C_ = 523.3, D_ = 587.3, NOTAS = [[E_, 1], [E_, 1], [E_, 2], [E_, 1], [E_, 1], [E_, 2], [E_, 1], [G_, 1], [C_, 1.5], [D_, .5], [E_, 4], [F_, 1], [F_, 1], [F_, 1.5], [F_, .5], [F_, 1], [E_, 1], [E_, 1], [E_, .5], [E_, .5], [E_, 1], [D_, 1], [D_, 1], [E_, 1], [D_, 2], [G_, 2], [E_, 1], [E_, 1], [E_, 2], [E_, 1], [E_, 1], [E_, 2], [E_, 1], [G_, 1], [C_, 1.5], [D_, .5], [E_, 4], [F_, 1], [F_, 1], [F_, 1.5], [F_, .5], [F_, 1], [E_, 1], [E_, 1], [E_, .5], [E_, .5], [G_, 1], [G_, 1], [F_, 1], [D_, 1], [C_, 4]];
const tocar = () => { if (!sonando || document.hidden) { tnext = 0; return; } if (tnext < AC.currentTime) tnext = AC.currentTime + .1; while (tnext < AC.currentTime + .6) { const [f, b] = NOTAS[paso++ % NOTAS.length], at = tnext - AC.currentTime; tin(f * 2, .045, at, 1.4); for (let i = 0; i < b * 2; i++) casc(at + i * .165); tnext += b * .33; } };

/* ---------- Tablero y mapa ---------- */
const mapaListo = () => requestAnimationFrame(() => tablero());
if (Math.min(ancho(), altoP()) < 600) { document.getElementById('panel').classList.add('mini'); document.getElementById('ver').setAttribute('aria-expanded', 'false'); document.getElementById('ver').setAttribute('aria-label', 'Mostrar mapa'); }
document.getElementById('ver').onclick = e => { const c = document.getElementById('panel').classList.toggle('mini'); mapaListo(); e.currentTarget.setAttribute('aria-expanded', !c); e.currentTarget.setAttribute('aria-label', c ? 'Mostrar mapa' : 'Ocultar mapa'); };
const $ = i => document.getElementById(i), mapa = $('mapa'), mx = mapa.getContext('2d'); let base = null, tUI = 0;
const LA1 = 90, LA0 = -40; const xy = (n, w, h) => [(Math.atan2(n.x, n.z) / (2 * Math.PI) + .5) * w, (LA1 - Math.asin(T.MathUtils.clamp(n.y, -1, 1)) / rad) / (LA1 - LA0) * h];
const pintaMapa = () => {
  const w = mapa.clientWidth * 2, h = Math.round(w * (LA1 - LA0) / 360); if (!w) return; if (mapa.width !== w) { mapa.width = w; mapa.height = h; base = null; }
  if (!base && sky.day.value) { base = document.createElement('canvas'); base.width = w; base.height = h; const b = base.getContext('2d'), im = sky.day.value.image; b.drawImage(im, 0, 0, im.width, im.height * (LA1 - LA0) / 180, 0, 0, w, h); b.fillStyle = 'rgba(6,16,40,.42)'; b.fillRect(0, 0, w, h); }
  if (base) mx.drawImage(base, 0, 0); mx.lineWidth = 3.4; mx.lineCap = 'round'; const v = tan;
  for (let k = 0; k < NP_ - 1; k++) { const N = 40; for (let i = 0; i < N; i++) { const pk = k + i / N, P2 = []; for (const j of [i, i + 1]) { const a = j / N * LEG[k]; v.copy(PT[k]).multiplyScalar(Math.cos(a)).addScaledVector(sky.LT.value[k], Math.sin(a)); if (v.y > .9995) v.copy(geo(88.5, 139.7)); P2.push(xy(v, w, h)); } const done = pk < prog; if (!done && i % 4 > 1) continue; mx.strokeStyle = done ? '#ffb938' : 'rgba(255,255,255,.75)'; mx.beginPath(); mx.moveTo(...P2[0]); mx.lineTo(...P2[1]); mx.stroke(); } }
  PT.forEach((p, i) => { const [X, Y] = xy(i ? p : geo(88.5, 139.7), w, h), last = i === NP_ - 1; mx.fillStyle = last ? '#ff2b3d' : '#fff'; mx.beginPath(); mx.arc(X, Y + (i ? 0 : 3), last ? 8 : 4.5, 0, 7); mx.fill(); if (last) { mx.lineWidth = 3; mx.strokeStyle = '#fff'; mx.stroke(); } });
  const [X, Y] = xy(prog < .01 ? geo(87, 139.7) : gp, w, h); mx.fillStyle = 'rgba(255,190,60,.35)'; mx.beginPath(); mx.arc(X, Y, 19, 0, 7); mx.fill(); mx.fillStyle = '#ffd05c'; mx.strokeStyle = '#7a0d12'; mx.lineWidth = 4; mx.beginPath(); mx.arc(X, Y, 9.5, 0, 7); mx.fill(); mx.stroke();
};
const reloj12 = h => { const m = Math.round(h * 60) % 1440, H = m / 60 | 0; return `${H % 12 || 12}:${String(m % 60).padStart(2, '0')} ${H < 12 ? 'a. m.' : 'p. m.'}`; };
const falta = h => { const m = Math.max(0, Math.ceil(h * 60)); return m >= 1440 ? `${m / 1440 | 0} d ${(m % 1440) / 60 | 0} h` : m >= 60 ? `${m / 60 | 0} h ${m % 60} min` : `${m} min`; };
const tablero = () => { acomoda();
  const k = Math.min(NP_ - 2, prog | 0), u = prog - k, sig = PARADAS[k + 1], km = (LEG.slice(0, k).reduce((a, b) => a + b, 0) + u * LEG[k]) * KM, antes = modo === 'vivo' && hora < 10;
  $('tit').textContent = llego ? '¡Santa llegó a Coatzintla!' : antes ? 'Santa prepara el trineo' : u < .02 ? `Santa está en ${PARADAS[k][0]}` : `Rumbo a ${sig[0]}`;
  $('l1').textContent = llego ? '¡Feliz Navidad!' : antes ? `Sale del Polo Norte a las 10:00 a. m. (${falta(10 - hora)})` : u < .02 ? `Sigue ${sig[0]}, ${reloj12(sig[3])}` : `${modo === 'vivo' ? 'Llega ahí' : `Son las ${reloj12(hora)} · llega`} a las ${reloj12(sig[3])}`.replace(/las 1:/g, 'la 1:');
  $('l2').textContent = llego ? `Recorrió ${Math.round(KMTOT).toLocaleString('es-MX')} km desde el Polo Norte` : `Coatzintla ≈ 1:00 a. m. (en ${falta(25 - hora)})`;
  if (!mano) $('pos').value = modo === 'tour' ? Math.min(1, tau / TOTAL) * 1000 : 0; $('pos').hidden = modo !== 'tour'; pintaMapa();
};

/* ---------- Post: brillo + tono ---------- */
const rtO = { type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: false };
let main, mips = []; const qs = new T.Scene(), qc = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new T.Mesh(new T.PlaneGeometry(2, 2)); quad.frustumCulled = false; qs.add(quad);
const pass = (fs, u) => new T.ShaderMaterial({ uniforms: u, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: 'varying vec2 u;uniform sampler2D a;uniform vec2 px;' + fs });
const down = pass('uniform float th;vec3 s(vec2 o){vec3 c=min(texture2D(a,u+o*px).rgb,vec3(60.));if(th>0.){float l=max(c.r,max(c.g,c.b));c*=max(l-th,0.)/max(l,1e-4);c/=1.+l*.035;}return c;}void main(){gl_FragColor=vec4((s(vec2(-1.,-1.))+s(vec2(1.,-1.))+s(vec2(-1.,1.))+s(vec2(1.,1.)))*.25,1.);}', { a: { value: null }, px: { value: new T.Vector2() }, th: { value: 0 } });
const upP = pass('void main(){vec3 c=texture2D(a,u).rgb*4.;for(int i=-1;i<2;i++)for(int j=-1;j<2;j++){if(i==0&&j==0)continue;c+=texture2D(a,u+vec2(float(i),float(j))*px).rgb*((i==0||j==0)?2.:1.);}gl_FragColor=vec4(c/16.*.82,1.);}', { a: { value: null }, px: { value: new T.Vector2() } }); upP.blending = T.AdditiveBlending; upP.transparent = true;
const fin = pass(`uniform sampler2D b;uniform float ex,t;vec3 aces(vec3 v){v=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*v;v=(v*(v+.0245786)-.000090537)/(v*(.983729*v+.432951)+.238081);return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*v,0.,1.);}
void main(){vec3 c=texture2D(a,u).rgb+texture2D(b,u).rgb*.16;vec2 q=u-.5;c*=1.-dot(q,q)*.55;c=aces(c*ex*1.25);c=mix(vec3(dot(c,vec3(.3,.6,.1))),c,1.08);c=pow(max(c,0.),vec3(1./2.2));c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233))+t)*43758.5)-.5)/170.;gl_FragColor=vec4(c,1.);}`, { a: { value: null }, b: { value: null }, px: { value: new T.Vector2() }, ex: { value: 1 }, t: { value: 0 } });
let pr = Math.min(devicePixelRatio || 1, 2), nivel = 0;
const size = () => {
  const w = ancho(), h = altoP(); R.setPixelRatio(pr); R.setSize(w, h, false); cam.aspect = w / h; const W = Math.max(2, w * pr | 0), H = Math.max(2, h * pr | 0);
  main?.dispose(); mips.forEach(m => m.dispose()); main = new T.WebGLRenderTarget(W, H, { ...rtO, depthBuffer: true, samples: 4 }); mips = []; rtC?.dispose(); rtC = new T.WebGLRenderTarget(Math.max(2, W * escC | 0), Math.max(2, H * escC | 0), rtO); fondo.material.uniforms.a.value = rtC.texture; for (let i = 1; i < 8 && (H >> i) > 4; i++) mips.push(new T.WebGLRenderTarget(Math.max(2, W >> i), H >> i, rtO)); dust.material.uniforms.px.value = H * .75; first = true;
};
let rT; const cambia = () => { clearTimeout(rT); rT = setTimeout(size, 120); };
addEventListener('orientationchange', cambia); const ojo = new ResizeObserver(cambia); size(); ojo.observe(canvas);
canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); R.setAnimationLoop(null); msg.textContent = 'El navegador pausó la escena. Toca para volver a cargarla.'; msg.classList.remove('off'); msg.style.pointerEvents = 'auto'; msg.onclick = () => location.reload(); });
// deja a Santa en el espacio libre entre el tablero y los botones
let ox = 0, oy = 0, oxT = 0, oyT = 0; const acomoda = () => { const w = ancho(), h = altoP(), p = document.getElementById('panel').getBoundingClientRect(), b = document.getElementById('abajo').getBoundingClientRect();
  if (w / h < .95) { oxT = 0; oyT = T.MathUtils.clamp(((p.bottom + b.top) / 2 - h / 2) / h + (foco ? .06 : .02), -.12, .14); } else if (h < 520) { oxT = foco ? .06 : .13; oyT = foco ? -.02 : 0; } else { oxT = 0; oyT = .06; } };
const draw = (m, t) => { quad.material = m; R.setRenderTarget(t); R.render(qs, qc); };
const tmp = V();
let waveT = 0, bank = 0, cuadro = 0;
// si el equipo va lento se aligera el fondo, el pelaje y las sombras; la nitidez casi no se toca
const aligera = () => { if (nivel >= 4) return false; nivel++; if (nivel === 1) escC *= .8; if (nivel === 2) pelos.forEach((f, i) => f.visible = f.visible && i === 0); if (nivel === 3) { escC *= .8; pr = Math.min(pr, movil ? 1.75 : 1.5); } if (nivel === 4) pr = Math.min(pr, movil ? 1.5 : 1.25); const f = first; size(); first = f; return true; };
const frame = (t, dt) => {
  const k = first ? 1 : 1 - Math.exp(-dt * 2.6), kc = first ? 1 : 1 - Math.exp(-dt * 1.3);
  for (const q in luz) q === 'sun' ? now.sun.lerp(luz.sun, k) : now[q] += (luz[q] - now[q]) * k;
  // vuelo
  const sw = calm ? 0 : 1; flight.position.y = Math.sin(t * .9) * .05 * sw; flight.rotation.set(bank + Math.sin(t * .6) * .022 * sw, 0, .035 + Math.sin(t * .75) * .012 * sw);
  gallop(calm ? .35 : t); waveT = Math.max(0, waveT - dt); const wv = Math.min(1, waveT); armW.rotation.x = Math.sin(t * (3.1 + 0 * wv)) * .13 * sw + Math.sin(t * 9) * .20 * wv; herd.forEach(d => d.jump += dt); trip(t, dt); juego(t, dt); drops(dt); puffs(t); armW.rotation.z = -.05 + Math.sin(t * 1.5) * .04 * sw;
  santa.rotation.z = Math.sin(t * 1.8) * .014 * sw; 
  // camara
  const g = goal(); cP.lerp(g.p, kc); cT.lerp(g.t, kc); if (first) { acomoda(); ox = oxT; oy = oyT; } cF += (g.f - cF) * kc; az += (azT - az) * Math.min(1, dt * 7 + (first ? 1 : 0)); el += (elT - el) * Math.min(1, dt * 7 + (first ? 1 : 0)); zoom += (zT - zoom) * Math.min(1, dt * 7 + (first ? 1 : 0)); first = false;
  tmp.copy(cP).sub(cT); const r = tmp.length() * zoom, a0 = Math.atan2(tmp.x, tmp.z) + az + Math.sin(t * .17) * .05 * sw, e0 = T.MathUtils.clamp(Math.asin(tmp.y / tmp.length()) + el + Math.sin(t * .23) * .018 * sw, -.5, 1.1);
  cam.position.set(Math.sin(a0) * Math.cos(e0), Math.sin(e0), Math.cos(a0) * Math.cos(e0)).multiplyScalar(r).add(cT); cam.fov = cF; const iw = ancho(), ih = altoP(), kO = Math.min(1, dt * 4); ox += (oxT - ox) * kO; oy += (oyT - oy) * kO; cam.setViewOffset(iw, ih, -ox * iw, -oy * ih, iw, ih); cam.up.set(.015, 1, 0); cam.lookAt(cT); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  // mirada
  const ha = Math.atan2(-(cam.position.z), cam.position.x + .1), turn = T.MathUtils.clamp(ha, -.75, .75) * .72; head.rotation.y = turn + Math.sin(t * .8) * .04 * sw; head.rotation.x = 0; head.rotation.z = .01 + Math.sin(t * 1.3) * .025 * sw;
  const rest = T.MathUtils.clamp(ha - head.rotation.y, -.42, .42); eyes.forEach(e => e.rotation.set(0, rest, 0)); const bl = calm ? 0 : Math.max(0, 1 - Math.abs((t % 4.3) - 4.1) * 11); lids.forEach(l => l.rotation.z = .30 - bl * 1.15);
  // avion
  const pl = ((t * .35 + 15) % 60); plane.position.set(-24 + pl, -7.2, -34); plane.rotation.set(.12, .10, 0); plane.scale.setScalar(1.05); for (const s of [1, -1]) { plane.userData['c' + s].material.uniforms.b.value = now.plane; plane.userData['l' + s].visible = (t * 1.1 + s * .1) % 1 < .5; }
  // sol
  const S = polar(now.az, now.el); sky.sun.value.copy(S); const lit = polar(luz === LUZ.noche ? -.6 : now.az, Math.max(now.el, luz === LUZ.noche ? .9 : .16)); sunL.position.copy(sunL.target.position).addScaledVector(lit, 20); sunL.color.copy(now.sun); sunL.intensity = now.si; key.intensity = now.key; rim.intensity = now.rim; hemi.intensity = now.hemi; lamp.intensity = 2.0 + Math.sin(t * 11) * .12 + Math.sin(t * 17.3) * .1;
  sky.t.value = t; dust.material.uniforms.t.value = t; sky.inv.value.copy(cam.projectionMatrixInverse); sky.camW.value.copy(cam.matrixWorld);
  R.setRenderTarget(rtC); R.render(cielo, cam); if (nivel > 1) { R.shadowMap.autoUpdate = false; R.shadowMap.needsUpdate = (++cuadro & 1) === 0; }
  R.setRenderTarget(main); R.clear(); R.render(scene, cam);
  let src = main; mips.forEach((m, i) => { down.uniforms.a.value = src.texture; down.uniforms.px.value.set(.5 / src.width, .5 / src.height); down.uniforms.th.value = i ? 0 : 1.0; draw(down, m); src = m; });
  for (let i = mips.length - 1; i > 0; i--) { upP.uniforms.a.value = mips[i].texture; upP.uniforms.px.value.set(1 / mips[i].width, 1 / mips[i].height); draw(upP, mips[i - 1]); }
  fin.uniforms.a.value = main.texture; fin.uniforms.b.value = mips[0].texture; fin.uniforms.ex.value = now.exp; fin.uniforms.t.value = t % 7; draw(fin, null);
};

/* ---------- Controles ---------- */
const TOMAS = ['hero', 'close', 'wide'], TN = { hero: 'Trineo', close: 'Santa de cerca', wide: 'Vista panorámica' }, aviso = q => decir(q, ancho() / 2, altoP() - 130);
document.getElementById('toma').onclick = () => { endIntro(); foco = false; pintaJuego(); view = TOMAS[(TOMAS.indexOf(view) + 1) % 3]; azT = elT = 0; zT = 1; aviso(TN[view]); };
const pts = new Map(); let pinch = 0;
canvas.onpointerdown = e => { endIntro(); canvas.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); pinch = 0; };
canvas.onpointermove = e => { const p = pts.get(e.pointerId);
  if (dorm && (p || (foco && e.pointerType === 'mouse')) && pts.size < 2 && sobre(e.clientX, e.clientY)) { if (ult) rasca(Math.min(90, Math.hypot(e.clientX - ult[0], e.clientY - ult[1])) / 1500, e.clientX, e.clientY); ult = [e.clientX, e.clientY]; if (p) pts.set(e.pointerId, ult); return; } ult = null; if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; pts.set(e.pointerId, [e.clientX, e.clientY]);
  if (pts.size > 1) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) zT = T.MathUtils.clamp(zT * pinch / d, .6, 1.9); pinch = d; return; }
  azT = T.MathUtils.clamp(azT - dx * .005, -1.5, 1.3); elT = T.MathUtils.clamp(elT + dy * .004, -.6, .8); };
const zona = (p, w, h, d, x, y, z, f) => { const o = new T.Mesh(new T.BoxGeometry(w, h, d)); o.visible = false; o.position.set(x, y, z); p.add(o); o.userData.f = f; return o; };
const globo = $('globo'); let gT; const decir = (txt, x, y) => { globo.textContent = txt; globo.style.left = T.MathUtils.clamp(x, 90, ancho() - 90) + 'px'; globo.style.top = Math.max(60, y - 26) + 'px'; globo.classList.add('on'); clearTimeout(gT); gT = setTimeout(() => globo.classList.remove('on'), 2200); };
const FR = ['¡Jo, jo, jo!', '¡Feliz Navidad!', '¡Ya casi llego a Coatzintla!', '¡Pórtense bien!']; let fr = 0; const RN = ['Trueno', 'Relámpago', 'Bromista', 'Cupido', 'Cometa', 'Alegre', 'Bailarín', 'Saltarín', 'Rodolfo'];
const zonas = [zona(santa, .8, 1.5, 1, .1, .7, 0, (x, y) => { waveT = 2.4; decir(llego ? '¡Llegué! ¡Feliz Navidad, Coatzintla!' : FR[fr++ % FR.length], x, y); }), zona(sled, 1.0, 1.6, 1.1, -1.1, 1.1, 0, () => soltar()), ...herd.map((d, i) => zona(d.g, 2.0, 2.2, .5, .25, 1.1, 0, (x, y) => { if (d === dorm) { acercar(); rasca(.06, x, y); return; } d.jump = 0; decir(RN[i], x, y); tin(2093, .09); tin(2637, .08, .1); }))];
const ray = new T.Raycaster(), toca = (x, y) => { ray.setFromCamera(new T.Vector2(x / ancho() * 2 - 1, 1 - y / altoP() * 2), cam); const h = ray.intersectObjects(zonas, false)[0]; if (h) h.object.userData.f(x, y); return !!h; };

/* ---------- Juego: despertar al reno dormido ---------- */
let ult = null, espera = 10, avance = 0, sueno = 0, puntos = 0, previo = -1, chispa = 0;
const tarj = $('juego'), POS = [0, 2, 4, 6, 8];
const enfoque = () => { const d = dorm, y = pathY(d.x), al = cam.aspect < .95; return { t: V(d.x + (al ? .38 : .30), y + (al ? .55 : .72), d.z + .95), p: V(d.x + (al ? 2.3 : 2.15), y + 1.55, d.z + (al ? 5.3 : 4.3)), f: al ? 46 : 40 }; };
const pintaJuego = () => { tarj.classList.toggle('on', !!dorm); tarj.classList.toggle('cerca', foco); document.body.classList.toggle('rascando', foco && !!dorm); document.body.classList.toggle('durmiendo', !!dorm); if (!dorm) return; const n = RN[herd.indexOf(dorm)]; $('jt').textContent = foco ? `¡Rasca a ${n}!` : `¡${n} se durmió!`; $('js').textContent = foco ? 'Pasa el dedo o el mouse sobre el reno, o toca el botón varias veces' : 'Ráscalo para que despierte y siga el viaje'; $('jb').textContent = foco ? '¡Rasca!' : 'Despertar'; };
const dormir = i => { if (dorm) return; if (i === undefined) { do i = POS[Math.random() * POS.length | 0]; while (i === previo); } previo = i; dorm = herd[i]; avance = 0; sueno = 0; $('jp').style.width = '0%'; tin(523, .08, 0, 1.6); tin(392, .08, .3, 1.8); pintaJuego(); };
const acercar = () => { if (!dorm || foco) return; endIntro(); foco = true; azT = elT = 0; zT = 1; pintaJuego(); };
const corazon = (x, y) => { const e = document.createElement('i'); e.className = 'cor'; e.style.left = x + (Math.random() * 50 - 25) + 'px'; e.style.top = y - 10 + 'px'; e.style.setProperty('--g', (Math.random() * 60 - 30) + 'deg'); e.style.color = ['#ff4d63', '#ffd05c', '#fff'][Math.random() * 3 | 0]; document.body.append(e); setTimeout(() => e.remove(), 1000); };
const despierta = gano => { const d = dorm; dorm = null; d.jump = 0; d.zz = 0; espera = 14 + Math.random() * 8; const x = ancho() / 2, y = altoP() * .42; if (gano) { puntos++; $('jn').textContent = puntos; $('marca').hidden = false; decir(`¡${RN[herd.indexOf(d)]} despertó!`, x, y); for (let i = 0; i < 16; i++) setTimeout(() => corazon(x + Math.random() * 240 - 120, y + Math.random() * 120), i * 35); [1047, 1319, 1568, 2093].forEach((f, i) => tin(f, .1, i * .11)); } pintaJuego(); setTimeout(() => { if (!dorm) { foco = false; pintaJuego(); } }, 1500); };
const rasca = (q, x, y) => { if (!dorm) return; avance = Math.min(1, avance + q); sueno = 0; dorm.zz = 1; $('jp').style.width = avance * 100 + '%'; const n = performance.now(); if (x !== undefined && n - chispa > 90) { chispa = n; corazon(x, y); tin(1500 + avance * 1200, .03, 0, .2); } if (avance >= 1) despierta(true); };
$('jb').onclick = e => { if (!foco) return acercar(); rasca(.13, ancho() / 2, altoP() * .45); };
// letras Z que flotan sobre el reno dormido
const zetas = (() => { const c = document.createElement('canvas'); c.width = c.height = 96; const x = c.getContext('2d'); x.font = '900 80px system-ui,sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineWidth = 10; x.strokeStyle = '#12306b'; x.strokeText('Z', 48, 50); x.fillStyle = '#fff'; x.fillText('Z', 48, 50); const tx = new T.CanvasTexture(c); tx.colorSpace = T.SRGBColorSpace; return [0, 1, 2].map(i => { const s = new T.Sprite(new T.SpriteMaterial({ map: tx, transparent: true, depthWrite: false, color: new T.Color(1.4, 1.4, 1.4) })); s.visible = false; s.userData.i = i; flight.add(s); return s; }); })();
const juego = (t, dt) => {
  for (const d of herd) { d.s += ((d === dorm ? 1 - avance * .55 : 0) - d.s) * Math.min(1, dt * (d === dorm ? 1.6 : 6)); d.zz *= Math.exp(-dt * 5); }
  if (dorm) { sueno += dt; if (sueno > 1.5 && avance > 0) { avance = Math.max(0, avance - dt * .06); $('jp').style.width = avance * 100 + '%'; } if (sueno > 45) despierta(false); } else if (!foco && !llego && (espera -= dt) < 0) dormir();
  zetas.forEach(s => { s.visible = !!dorm && dorm.s > .3; if (!s.visible) return; const f = (t * .38 + s.userData.i / 3) % 1; s.position.set(dorm.g.position.x + 1.05 + Math.sin(f * 5 + s.userData.i) * .10 - f * .25, dorm.g.position.y + 1.45 + f * .85, dorm.g.position.z + .4); s.scale.setScalar(.14 + f * .22); s.material.opacity = Math.sin(f * Math.PI) ** .6; });
};
const sobre = (x, y) => { ray.setFromCamera(new T.Vector2(x / ancho() * 2 - 1, 1 - y / altoP() * 2), cam); return !!dorm && ray.intersectObject(zonas[2 + herd.indexOf(dorm)], false).length > 0; };
let ini = null; canvas.addEventListener('pointerdown', e => { ini = pts.size > 1 ? null : [e.clientX, e.clientY]; });
canvas.onpointerup = canvas.onpointercancel = e => { pts.delete(e.pointerId); pinch = 0; if (e.type === 'pointerup' && ini && Math.hypot(e.clientX - ini[0], e.clientY - ini[1]) < 8) toca(e.clientX, e.clientY); };
const pintaModo = () => { $('modoT').textContent = modo === 'tour' ? 'En vivo' : 'Recorrido'; $('modo').setAttribute('aria-label', modo === 'tour' ? 'Ver a Santa en vivo' : 'Ver el recorrido completo'); };
const ponModo = m => { modo = m; snap = true; if (m === 'tour') tau = 0; pintaModo(); tablero(); };
pintaModo(); $('modo').onclick = () => { ponModo(modo === 'tour' ? 'vivo' : 'tour'); aviso(modo === 'tour' ? 'Recorrido completo' : 'Santa en vivo'); };
$('gift').onclick = soltar; const pos = $('pos'); pos.oninput = () => { mano = true; tau = pos.value / 1000 * TOTAL; }; pos.onchange = () => { mano = false; };
const LN_ = ['alba', 'dia', 'noche'], LX = { alba: 'Amanecer', dia: 'Día', noche: 'Noche' }; $('luz').onclick = () => { const n = LN_[(LN_.findIndex(q => LUZ[q] === luz) + 1) % 3]; luz = LUZ[n]; aviso(LX[n]); };
$('son').onclick = async () => { try { AC ||= new (window.AudioContext || window.webkitAudioContext)(); await AC.resume(); } catch { return; } sonando = !sonando; $('son').setAttribute('aria-pressed', sonando); if (sonando) { clearInterval(reloj); reloj = setInterval(tocar, 200); tocar(); } };
canvas.addEventListener('wheel', e => { endIntro(); e.preventDefault(); zT = T.MathUtils.clamp(zT * Math.exp(e.deltaY * .001), .6, 1.9); }, { passive: false });

window.__s = { frame, aligera, info: () => [R.domElement.width, R.domElement.height, rtC.width, nivel], dormir, acercar, rasca, juego, get dorm() { return dorm; }, tablero, toca, soltar, viaje: (m, v) => { modo = m; snap = true; if (m === 'tour') tau = v * TOTAL; else window.__skew = v - (Date.now() - T0) / 3600e3; }, set: (v, l) => { view = v; luz = LUZ[l]; first = true; }, orbit: (a, e) => { azT = a; elT = e; first = true; } };
const fino = !tactil && R.capabilities.maxTextureSize >= 8192 && Math.max(screen.width, screen.height) > 950 && !(navigator.deviceMemory < 4), rojo = t => { t.format = T.RedFormat; t.needsUpdate = true; return t; };
Promise.all([tex(fino ? 'dia8k.jpg' : 'dia.jpg', true), tex(fino ? 'noche8k.jpg' : 'noche.jpg', false).then(rojo), tex('nubes.jpg', false).then(rojo), tex('logo-colegio.png', true)]).then(([a, b, c, l]) => {
  l.wrapS = T.ClampToEdgeWrapping; LOGO.m.map = l; LOGO.m.opacity = 1; LOGO.m.needsUpdate = true;
  sky.day.value = a; sky.night.value = b; sky.clouds.value = c; tablero(); window.__ready = true; if (window.__test) return;
  let last = performance.now(), t = 0, n = 0, m0 = 0, mN = 0;
  R.setAnimationLoop(ms => { const dt = Math.min(.1, Math.max(0, (ms - last) / 1000)); last = ms; t += dt; if (intro && t > 6) { intro = false; view = 'hero'; } frame(t, dt); if ((tUI += dt) > .12) { tUI = 0; tablero(); } if (!n++) msg.classList.add('off');
    // mide 3 segundos despues de arrancar; 30 cuadros por segundo es normal en ahorro de bateria
    if (t > 4 && !document.hidden) { m0 += dt; mN++; if (m0 > 3) { const lento = m0 / mN > .043; m0 = -1.5; mN = 0; if (lento) aligera(); } } });
}).catch(() => { msg.textContent = 'No se pudo cargar la Tierra. Recarga la página para intentarlo de nuevo.'; });
}
