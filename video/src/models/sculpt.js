import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
export { THREE };
export const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)), lerp=(a,b,t)=>a+(b-a)*t;
export const seg=(t,a,b)=>clamp((t-a)/(b-a)), ss=t=>t*t*(3-2*t), eo=t=>1-Math.pow(1-t,3), ei=t=>t*t*t;
export const S=(t,a,b)=>ss(seg(t,a,b));
export const back=t=>{const s=1.6;t=clamp(t)-1;return t*t*((s+1)*t+s)+1};
export const bump=(t,a,b,c,d)=>S(t,a,b)*(1-S(t,c,d));
export function rng(s){return()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
export function kf(t,keys){ // [[t,v|[..]],..] smooth
  if(t<=keys[0][0])return keys[0][1]; const L=keys.length-1; if(t>=keys[L][0])return keys[L][1];
  let i=0;while(t>keys[i+1][0])i++; const u=(keys[i][2]||ss)(seg(t,keys[i][0],keys[i+1][0])),a=keys[i][1],b=keys[i+1][1];
  return Array.isArray(a)?a.map((x,k)=>lerp(x,b[k],u)):lerp(a,b,u)}
// ---------- noise texture
function noiseTex(){const N=256,d=new Uint8Array(N*N*4),r=rng(7);
  const oct=(f)=>{const g=Float32Array.from({length:f*f},()=>r());return(x,y)=>{x=x*f/N;y=y*f/N;const a=x|0,b=y|0,u=ss(x-a),v=ss(y-b),q=(i,j)=>g[(j%f)*f+i%f];return lerp(lerp(q(a,b),q(a+1,b),u),lerp(q(a,b+1),q(a+1,b+1),u),v)}};
  const o=[4,8,16,32,64,128].map(oct),w=[.25,.22,.19,.15,.11,.08],o2=[64,128,256].map(oct);
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){let v=0;o.forEach((f,i)=>v+=f(x,y)*w[i]);const k=(y*N+x)*4;
    d[k]=clamp((v-.5)*1.7+.5)*255;d[k+1]=(o2[0](x,y)*.4+o2[1](x,y)*.35+o2[2](x,y)*.25)*255;
    d[k+2]=clamp(1-Math.abs(o[1](x,y)*.6+o[2](x,y)*.4-.5)*9)*255;d[k+3]=255}
  const t=new THREE.DataTexture(d,N,N);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.minFilter=THREE.LinearMipmapLinearFilter;t.magFilter=THREE.LinearFilter;t.generateMipmaps=true;t.needsUpdate=true;return t}
export const NOISE=noiseTex();
// material with triplanar grain + micro-bump. kind: stone | paint | wood | cloth
export function mat(kind,o={}){const P={stone:[.35,.42,.7,.85],paint:[.5,.15,.13,.5],cloth:[1.6,.16,.13,.92],polish:[.6,.14,.035,.24],gold:[.8,.2,.1,.3],leaf:[.9,.4,.6,.75],ground:[.22,.4,.9,.95]}[kind];
  const m=new THREE.MeshStandardMaterial({vertexColors:true,roughness:P[3],metalness:kind=="gold"?.85:0,...(({key,...r})=>r)(o)});
  m.onBeforeCompile=s=>{s.uniforms.nz={value:NOISE};
    s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vO;varying vec3 vON;').replace('#include <begin_vertex>','#include <begin_vertex>\nvO=position;vON=normal;');
    s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>
varying vec3 vO;varying vec3 vON;uniform sampler2D nz;float gN;
vec3 tri(vec3 p){vec3 w=pow(abs(vON),vec3(4.));w/=max(w.x+w.y+w.z,1e-4);return texture2D(nz,p.zy).rgb*w.x+texture2D(nz,p.xz).rgb*w.y+texture2D(nz,p.xy).rgb*w.z;}`)
    .replace('#include <color_fragment>',`#include <color_fragment>
vec3 n1=tri(vO*${P[0].toFixed(3)});vec3 n2=tri(vO*${(P[0]*5.3).toFixed(3)});gN=n1.r*.5+n2.r*.5;
diffuseColor.rgb*=1.+(gN-.5)*${(P[1]*2.2).toFixed(3)}+(n2.g-.5)*${(P[1]*.8).toFixed(3)};
${kind=='stone'||kind=='ground'?'diffuseColor.rgb*=1.-.28*n1.b*n2.r; diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.86,.95,.82),smoothstep(.5,.75,n1.r)*.5);':''}`)
    .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
{float h=(gN+n2.g*.35)*${(P[2]*.035).toFixed(4)};vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition);vec3 R1=cross(sy,normal),R2=cross(normal,sx);float de=dot(sx,R1)*faceDirection;vec3 g=sign(de)*(dFdx(h)*R1+dFdy(h)*R2);vec3 bn=abs(de)*normal-g;float bl=dot(bn,bn);if(bl>1e-20)normal=bn/sqrt(bl);if(!(dot(normal,normal)>.25))normal=vec3(0.,0.,1.);}`)
    .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>\nroughnessFactor=clamp(roughnessFactor+(gN-.5)*.35,.06,1.);`)};
  m.customProgramCacheKey=()=>kind+(o.key||'');return m}
// ---------- geometry bag
const _c=new THREE.Color();
export const M=(x=0,y=0,z=0,rx=0,ry=0,rz=0,sx=1,sy=sx,sz=sx)=>new THREE.Matrix4().compose(new THREE.Vector3(x,y,z),new THREE.Quaternion().setFromEuler(new THREE.Euler(rx,ry,rz,'YXZ')),new THREE.Vector3(sx,sy,sz));
export class Bag{constructor(){this.m={}}
  add(g,col,mt='paint',mx){g=g.index?g.toNonIndexed():g.clone();const keep=g.getAttribute('color');for(const k in g.attributes)if(!['position','normal','color'].includes(k))g.deleteAttribute(k);
    if(mx)g.applyMatrix4(mx);
    if(mx&&mx.determinant()<0){for(const k in g.attributes){const a=g.attributes[k];for(let i=0;i<a.count;i+=3)for(let c=0;c<3;c++){const q=a.array[(i+1)*3+c];a.array[(i+1)*3+c]=a.array[(i+2)*3+c];a.array[(i+2)*3+c]=q}}}
    if(!keep||col!=null){_c.set(col);const n=g.attributes.position.count,a=new Float32Array(n*3);for(let i=0;i<n;i++){a[i*3]=_c.r;a[i*3+1]=_c.g;a[i*3+2]=_c.b}g.setAttribute('color',new THREE.BufferAttribute(a,3))}
    (this.m[mt]??=[]).push(g);return this}
  addBag(b,mx){for(const k in b.m)for(const g of b.m[k])this.add(g,null,k,mx);return this}
  compact(){for(const k in this.m)if(this.m[k].length>1)this.m[k]=[mergeGeometries(this.m[k])];return this}
  build(MATS,{shadow=true}={}){const gr=new THREE.Group();this.compact();for(const k in this.m){const me=new THREE.Mesh(this.m[k][0],MATS[k]);me.castShadow=me.receiveShadow=shadow;me.frustumCulled=true;gr.add(me)}return gr}}
export const box=(w,h,d)=>new THREE.BoxGeometry(w,h,d);
export const cyl=(a,b,h,n=20)=>new THREE.CylinderGeometry(a,b,h,n);
export const sph=(r,a=18,b=12)=>new THREE.SphereGeometry(r,a,b);
export const tor=(r,t,a=Math.PI*2,n=28,m=8)=>new THREE.TorusGeometry(r,t,m,n,a);
export const lathe=(p,n=32)=>new THREE.LatheGeometry(p.map(q=>new THREE.Vector2(Math.max(q[0],1e-4),q[1])),n);
// pleated lathe: radius modulated by angle
export function pleat(p,n,f){const g=lathe(p,n),a=g.attributes.position,v=new THREE.Vector3();for(let i=0;i<a.count;i++){v.fromBufferAttribute(a,i);const an=Math.atan2(v.x,v.z),r=Math.hypot(v.x,v.z),k=f(an,v.y,r);a.setXYZ(i,Math.sin(an)*r*k[0],v.y+(k[2]||0),Math.cos(an)*r*(k[1]??k[0]))}g.computeVertexNormals();return g}
// rectangular moulding, profile [[out,y]...]
export function mould(hx,hz,pr){const v=[],n=[];const C=(o,y)=>[[-hx-o,y,hz+o],[hx+o,y,hz+o],[hx+o,y,-hz-o],[-hx-o,y,-hz-o]];
  for(let i=0;i<pr.length-1;i++){const a=C(...pr[i]),b=C(...pr[i+1]);for(let k=0;k<4;k++){const l=(k+1)%4,q=[a[k],a[l],b[l],a[k],b[l],b[k]];const A=new THREE.Vector3(...a[l]).sub(new THREE.Vector3(...a[k])),B=new THREE.Vector3(...b[k]).sub(new THREE.Vector3(...a[k]));const N=A.cross(B).normalize();q.forEach(p=>{v.push(...p);n.push(N.x,N.y,N.z)})}}
  const top=pr[pr.length-1],c=C(...top);[0,1,2,0,2,3].forEach(k=>{v.push(...c[k]);n.push(0,1,0)});
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(v,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(n,3));return g}
export const arc=(cx,cy,r,a0,a1,n=6)=>Array.from({length:n+1},(_,i)=>{const a=lerp(a0,a1,i/n)*Math.PI/180;return[cx+Math.cos(a)*r,cy+Math.sin(a)*r]});
export function tube(pts,r,n=32,m=8){const c=new THREE.CatmullRomCurve3(pts.map(p=>new THREE.Vector3(...p)));const g=new THREE.TubeGeometry(c,n,1,m),rf=typeof r=='function'?r:()=>r,a=g.attributes.position,P=new THREE.Vector3();
  for(let i=0;i<=n;i++){c.getPointAt(i/n,P);const R=rf(i/n);for(let j=0;j<=m;j++){const k=i*(m+1)+j;a.setXYZ(k,P.x+(a.getX(k)-P.x)*R,P.y+(a.getY(k)-P.y)*R,P.z+(a.getZ(k)-P.z)*R)}}g.computeVertexNormals();return g}
// ---------- SDF sculpting. prims: {e:[x,y,z],r:[..]} ellipsoid | {a,b,r,r2} capsule | {box,s,r}; k smooth; c colour; sub
export function sculpt(pr,res=46,k0=.05){const lo=[1e9,1e9,1e9],hi=[-1e9,-1e9,-1e9];
  const R=pr.map(p=>{const q={...p};if(p.rot){q.m=new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...p.rot)).invert().elements}return q});
  R.forEach(p=>{if(p.sub)return;const ps=p.e?[p.e]:p.box?[p.box]:[p.a,p.b],r=p.e?Math.max(...p.r):p.box?Math.hypot(...p.s):Math.max(p.r,p.r2||0);ps.forEach(q=>q.forEach((x,i)=>{lo[i]=Math.min(lo[i],x-r);hi[i]=Math.max(hi[i],x+r)}))});
  const sz=hi.map((h,i)=>h-lo[i]),h=Math.max(...sz)/res;for(let i=0;i<3;i++){lo[i]-=h*2;hi[i]+=h*2}
  const N=hi.map((x,i)=>Math.ceil((x-lo[i])/h)+1);
  const one=(p,x,y,z)=>{if(p.e||p.box){const c=p.e||p.box;x-=c[0];y-=c[1];z-=c[2];if(p.m){const m=p.m;[x,y,z]=[m[0]*x+m[4]*y+m[8]*z,m[1]*x+m[5]*y+m[9]*z,m[2]*x+m[6]*y+m[10]*z]}
      if(p.e){const r=p.r,a=Math.hypot(x/r[0],y/r[1],z/r[2]),b=Math.hypot(x/r[0]**2,y/r[1]**2,z/r[2]**2);return b<1e-9?-Math.min(...r):a*(a-1)/b}
      const q=[Math.abs(x)-p.s[0],Math.abs(y)-p.s[1],Math.abs(z)-p.s[2]];return Math.hypot(Math.max(q[0],0),Math.max(q[1],0),Math.max(q[2],0))+Math.min(Math.max(...q),0)-(p.rd||0)}
    const a=p.a,b=p.b,ba=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],t=clamp(((x-a[0])*ba[0]+(y-a[1])*ba[1]+(z-a[2])*ba[2])/(ba[0]**2+ba[1]**2+ba[2]**2));
    return Math.hypot(x-a[0]-ba[0]*t,y-a[1]-ba[1]*t,z-a[2]-ba[2]*t)-lerp(p.r,p.r2??p.r,t)};
  const f=(x,y,z)=>{let d=1e9;for(const p of R){const e=one(p,x,y,z),k=p.k??k0;if(p.sub){const u=clamp(.5-.5*(d+e)/k);d=lerp(d,-e,u)+k*u*(1-u)}else{const u=clamp(.5+.5*(e-d)/k);d=lerp(e,d,u)-k*u*(1-u)}}return d};
  const [nx,ny,nz]=N,F=new Float32Array(nx*ny*nz),id=(i,j,k)=>(k*ny+j)*nx+i;
  for(let k=0;k<nz;k++)for(let j=0;j<ny;j++)for(let i=0;i<nx;i++)F[id(i,j,k)]=f(lo[0]+i*h,lo[1]+j*h,lo[2]+k*h);
  const V=new Int32Array(nx*ny*nz).fill(-1),pos=[],ix=[];
  for(let k=0;k<nz-1;k++)for(let j=0;j<ny-1;j++)for(let i=0;i<nx-1;i++){let c=0,s=[0,0,0];const g=(a,b,d)=>F[id(i+a,j+b,k+d)];
    for(const[a,b]of EDG){const x=g(...a),y=g(...b);if(x<0!=y<0){const t=x/(x-y);for(let q=0;q<3;q++)s[q]+=lerp(a[q],b[q],t);c++}}
    if(c){V[id(i,j,k)]=pos.length/3;pos.push(lo[0]+(i+s[0]/c)*h,lo[1]+(j+s[1]/c)*h,lo[2]+(k+s[2]/c)*h)}}
  const quad=(a,b,c,d,fl)=>fl?ix.push(a,c,b,a,d,c):ix.push(a,b,c,a,c,d);
  for(let k=1;k<nz-1;k++)for(let j=1;j<ny-1;j++)for(let i=1;i<nx-1;i++){const s=F[id(i,j,k)]<0;
    if(s!=F[id(i+1,j,k)]<0)quad(V[id(i,j-1,k-1)],V[id(i,j,k-1)],V[id(i,j,k)],V[id(i,j-1,k)],!s);
    if(s!=F[id(i,j+1,k)]<0)quad(V[id(i-1,j,k-1)],V[id(i-1,j,k)],V[id(i,j,k)],V[id(i,j,k-1)],!s);
    if(s!=F[id(i,j,k+1)]<0)quad(V[id(i-1,j-1,k)],V[id(i,j-1,k)],V[id(i,j,k)],V[id(i-1,j,k)],!s)}
  const nr=[],cl=[],hasC=pr.some(p=>p.c!=null),e=h*.5;
  for(let i=0;i<pos.length;i+=3){let[x,y,z]=[pos[i],pos[i+1],pos[i+2]];let a=f(x+e,y,z)-f(x-e,y,z),b=f(x,y+e,z)-f(x,y-e,z),c=f(x,y,z+e)-f(x,y,z-e),l=Math.hypot(a,b,c)||1;nr.push(a/l,b/l,c/l);
    if(hasC){let W=0,C=[0,0,0];for(const p of R){if(p.c==null)continue;const w=Math.exp(-Math.max(one(p,x,y,z),-.01)*(p.cs||90));_c.set(p.c);W+=w;C[0]+=_c.r*w;C[1]+=_c.g*w;C[2]+=_c.b*w}cl.push(C[0]/W,C[1]/W,C[2]/W)}}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(nr,3));if(hasC)g.setAttribute('color',new THREE.Float32BufferAttribute(cl,3));g.setIndex(ix);return g}
const EDG=[];for(let a=0;a<8;a++)for(let b=0;b<3;b++)if(!(a>>b&1)){const v=n=>[n&1,n>>1&1,n>>2&1];EDG.push([v(a),v(a|1<<b)])}
export const mir=p=>p.flatMap(q=>{const o={...q},m=v=>v&&[-v[0],v[1],v[2]];if(q.e)o.e=m(q.e);if(q.a){o.a=m(q.a);o.b=m(q.b)}if(q.box)o.box=m(q.box);if(q.rot)o.rot=[q.rot[0],-q.rot[1],-q.rot[2]];return[q,o]});
// ---------- post
const FS=`varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`;
export class Post{constructor(r,W,H){this.r=r;this.W=W;this.H=H;const ho={type:THREE.HalfFloatType,minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter};
  this.rt=new THREE.WebGLRenderTarget(W,H,{...ho,samples:4});this.rt.depthTexture=new THREE.DepthTexture(W,H,THREE.UnsignedIntType);
  const q=(d)=>new THREE.WebGLRenderTarget(W/d|0,H/d|0,{...ho,depthBuffer:false});this.ao=q(2);this.ao2=q(2);this.b=[q(4),q(4),q(12),q(12)];this.df=[q(3),q(3)];
  this.sc=new THREE.Scene();this.cam=new THREE.OrthographicCamera(-1,1,1,-1,0,1);this.quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2));this.quad.frustumCulled=false;this.sc.add(this.quad);
  const m=(f,u)=>new THREE.ShaderMaterial({vertexShader:FS,fragmentShader:'varying vec2 v;'+f,uniforms:u,depthTest:false,depthWrite:false}),U=x=>({value:x});
  const DZ=`uniform sampler2D d;uniform vec2 nf;float dz(vec2 u){float z=texture2D(d,u).r;return nf.x*nf.y/(nf.y-z*(nf.y-nf.x));}`;
  this.mao=m(DZ+`uniform vec2 pj;uniform sampler2D nz;
vec3 P(vec2 u){float z=dz(u);return vec3((u*2.-1.)*pj*z,-z);}
void main(){vec3 p=P(v);vec2 e=vec2(1./${W}.,1./${H}.)*1.5;vec3 a=P(v+vec2(e.x,0.))-p,b=p-P(v-vec2(e.x,0.));vec3 dx=abs(a.z)<abs(b.z)?a:b;a=P(v+vec2(0.,e.y))-p;b=p-P(v-vec2(0.,e.y));vec3 dy=abs(a.z)<abs(b.z)?a:b;vec3 n=normalize(cross(dx,dy));
float rot=fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))))*6.283;float o=0.;float R=.42;
for(int i=0;i<11;i++){float f=(float(i)+.5)/11.;float an=rot+float(i)*2.4;vec2 of=vec2(cos(an),sin(an))*f*R/(-p.z)/pj;of=clamp(of,-.12,.12);vec3 q=P(v+of)-p;float l=length(q);o+=max(0.,dot(q,n)/(l+1e-4)-.12)*smoothstep(R*1.6,R*.2,l);}
gl_FragColor=vec4(1.-clamp(o/11.*2.1,0.,.85),-p.z/60.,0.,1.);}`,{d:U(),nf:U(new THREE.Vector2),pj:U(new THREE.Vector2),nz:U(NOISE)});
  this.mbl=m(`uniform sampler2D t;uniform vec2 s;void main(){vec4 c=texture2D(t,v);float w=1.,o=c.r;for(int i=-3;i<=3;i++){if(i==0)continue;vec4 q=texture2D(t,v+s*float(i));float k=exp(-abs(q.g-c.g)*400.);o+=q.r*k;w+=k;}gl_FragColor=vec4(o/w,c.g,0.,1.);}`,{t:U(),s:U(new THREE.Vector2)});
  this.mbr=m(`uniform sampler2D t;uniform vec2 s;void main(){vec3 c=vec3(0.);for(int i=0;i<4;i++){vec2 o=vec2(float(i&1)-.5,float(i>>1)-.5)*s*2.;vec3 q=min(texture2D(t,v+o).rgb,vec3(12.));float l=max(q.r,max(q.g,q.b));c+=q*smoothstep(.95,2.2,l);}gl_FragColor=vec4(c*.25,1.);}`,{t:U(),s:U(new THREE.Vector2)});
  this.mga=m(`uniform sampler2D t;uniform vec2 s;void main(){vec3 c=texture2D(t,v).rgb*.196;c+=(texture2D(t,v+s*1.41).rgb+texture2D(t,v-s*1.41).rgb)*.297;c+=(texture2D(t,v+s*3.29).rgb+texture2D(t,v-s*3.29).rgb)*.094;c+=(texture2D(t,v+s*5.2).rgb+texture2D(t,v-s*5.2).rgb)*.011;gl_FragColor=vec4(c,1.);}`,{t:U(),s:U(new THREE.Vector2)});
  this.mco=m(DZ+`uniform sampler2D t,ao,b1,b2,df;uniform float fo,ap,ex,vg,tm,fade;uniform vec3 tint;
vec3 aces(vec3 x){x*=.72;return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
void main(){float z=dz(v);vec3 c=texture2D(t,v).rgb;float coc=clamp(abs(1./z-1./fo)*fo*ap-.12,0.,1.);c=mix(c,texture2D(df,v).rgb,coc);float a=texture2D(ao,v).r;a=mix(a,1.,smoothstep(40.,80.,z));c*=mix(vec3(.55,.42,.5)*a,vec3(1.),a);
c+=texture2D(b1,v).rgb*.42+texture2D(b2,v).rgb*.5;c*=ex*tint;vec2 q=v-.5;c*=1.-vg*dot(q,q)*1.5;c=aces(c);c=pow(c,vec3(1./2.2));c=mix(c,c*c*(3.-2.*c),.28);float g=dot(c,vec3(.3,.6,.1));c=mix(vec3(g),c,1.1);
c+=(fract(sin(dot(gl_FragCoord.xy+tm*61.,vec2(12.9898,78.233)))*43758.5)-.5)*.018;gl_FragColor=vec4(c*fade,1.);}`,{d:U(),nf:this.mao.uniforms.nf,t:U(),ao:U(),b1:U(),b2:U(),df:U(),fo:U(10),ap:U(1),ex:U(1),vg:U(1),tm:U(0),fade:U(1),tint:U(new THREE.Color(1,1,1))});}
 pass(m,o){this.quad.material=m;this.r.setRenderTarget(o);this.r.render(this.sc,this.cam)}
 render(scene,cam,o){const{r,W,H}=this;r.setRenderTarget(this.rt);r.render(scene,cam);r.shadowMap.needsUpdate=false;
  const A=this.mao.uniforms;A.d.value=this.rt.depthTexture;A.nf.value.set(cam.near,cam.far);const ty=Math.tan(cam.fov*Math.PI/360);A.pj.value.set(ty*cam.aspect,ty);this.pass(this.mao,this.ao);
  const B=this.mbl.uniforms;B.t.value=this.ao.texture;B.s.value.set(2/W,0);this.pass(this.mbl,this.ao2);B.t.value=this.ao2.texture;B.s.value.set(0,2/H);this.pass(this.mbl,this.ao);
  const blur=(x,y,k)=>{const G=this.mga.uniforms;G.t.value=x.texture;G.s.value.set(k/x.width,0);this.pass(this.mga,y);G.t.value=y.texture;G.s.value.set(0,k/x.height);this.pass(this.mga,x)};
  this.mbr.uniforms.t.value=this.rt.texture;this.mbr.uniforms.s.value.set(1/W,1/H);this.pass(this.mbr,this.b[0]);blur(this.b[0],this.b[1],1);
  const G=this.mga.uniforms;G.t.value=this.b[0].texture;G.s.value.set(1/(W/4),0);this.pass(this.mga,this.b[2]);blur(this.b[2],this.b[3],1.3);blur(this.b[2],this.b[3],2);
  G.t.value=this.rt.texture;G.s.value.set(1/W*2,0);this.pass(this.mga,this.df[0]);blur(this.df[0],this.df[1],1.2);
  const C=this.mco.uniforms;C.d.value=this.rt.depthTexture;C.t.value=this.rt.texture;C.ao.value=this.ao.texture;C.b1.value=this.b[0].texture;C.b2.value=this.b[2].texture;C.df.value=this.df[0].texture;
  for(const k of['fo','ap','ex','vg','tm','fade'])C[k].value=o[k];C.tint.value.setRGB(...(o.tint||[1,1,1]));this.pass(this.mco,null)}}
