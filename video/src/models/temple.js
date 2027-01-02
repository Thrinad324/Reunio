import {THREE,Bag,M,mould,arc,box,cyl,sph,tor,lathe,pleat,tube,sculpt,mir,mat,rng,lerp,NOISE} from './sculpt.js';
// Carved granite Shiva temple, lingam, water spout and Nandi. All geometry is generated here.
// Faces +z (east); the water leaves through the +x (north) wall.
export const C={cream:'#a39a90',sand:'#8f857b',stone:'#7d756e',dark:'#3a3532',terra:'#877d74',red:'#756b64',teal:'#968c82',ochre:'#b0a392',gold:'#e8b04a',green:'#3d7a3c',blue:'#8a8178',pink:'#a89c90',white:'#aba196',granite:'#34302f'};
const set=()=>({stone:mat('stone'),paint:mat('stone',{key:'p'}),polish:mat('polish'),gold:mat('gold',{}),leaf:mat('leaf',{side:THREE.DoubleSide}),cloth:mat('cloth',{side:THREE.DoubleSide}),ground:mat('ground'),dark:mat('polish',{key:'dk',roughness:.34})});
export const MATS=set();
/** Everything in front of this plane is cut away. Set .constant to the z of the cut. */
export const CUT=new THREE.Plane(new THREE.Vector3(0,0,-1),99);
const TM=set();for(const k in TM){TM[k].clippingPlanes=[CUT];TM[k].clipShadows=true}
export const INSIDE=new THREE.MeshStandardMaterial({color:'#74503f',roughness:.95,side:THREE.BackSide,clippingPlanes:[CUT],emissive:'#74503f',emissiveIntensity:.05,polygonOffset:true,polygonOffsetFactor:2,polygonOffsetUnits:6});
// A sliced solid shows its own inner faces, in one flat colour, so the cut reads as solid stone.
const sliced=b=>{const g=b.build(TM);for(const m of [...g.children]){const i=new THREE.Mesh(m.geometry,INSIDE);g.add(i)}return g};
// ---- ornaments
const kudu=(r,c1=C.cream,c2=C.terra)=>{const b=new Bag();b.add(tor(r,r*.26,Math.PI*1.5,16,7),c1,'paint',M(0,r,0,0,0,-Math.PI/4));b.add(cyl(r*.85,r*.85,r*.25,16),c2,'paint',M(0,r,-r*.12,Math.PI/2));b.add(sph(r*.42,10,8),C.gold,'gold',M(0,r,r*.1,0,0,0,1,1,.6));b.add(new THREE.ConeGeometry(r*.34,r*.75,8),c1,'paint',M(0,r*2.25,0));return b.compact()};
const finial=(s)=>{const b=new Bag();b.add(lathe([[0,0],[.5,0],[.55,.08],[.3,.16],[.24,.25],[.55,.45],[.66,.68],[.5,.92],[.2,1.02],[.3,1.1],[.16,1.18],[.13,1.4],[.03,1.75],[0,1.8]].map(p=>[p[0]*s,p[1]*s]),16),C.gold,'gold');return b};
const pil=(h,w,c)=>{const b=new Bag();b.add(mould(w*.5,w*.5,[[.035,0],[.035,.1],[0,.13],[0,h*.72],[.03,h*.74],[.03,h*.78],[0,h*.8],[0,h*.86],[.05,h*.9],[.07,h*.94],[.07,h]]),c,'paint');b.add(box(w*.55,h*.4,w*1.12),C.terra,'paint',M(0,h*.42,0));b.add(sph(w*.28,8,6),C.gold,'gold',M(0,h*.62,w*.5,0,0,0,1,1,.5));return b.compact()};
const deity=(c)=>{const b=new Bag();b.add(sculpt([{e:[0,.52,0],r:[.1,.13,.07]},{e:[0,.34,0],r:[.1,.08,.07]},{a:[-.05,.3,0],b:[-.06,.02,.02],r:.05,r2:.035},{a:[.05,.3,0],b:[.07,.02,.02],r:.05,r2:.035},{e:[0,.74,0],r:[.065,.075,.065]},{a:[0,.8,0],b:[0,.97,0],r:.06,r2:.02},...mir([{a:[.1,.6,0],b:[.2,.46,.04],r:.03},{a:[.2,.46,.04],b:[.17,.62,.08],r:.025},{a:[.09,.6,-.02],b:[.24,.66,0],r:.028},{a:[.24,.66,0],b:[.26,.83,.02],r:.024}])],30,.03),c,'paint');b.add(tor(.19,.018,6.28,20,5),C.gold,'gold',M(0,.78,-.05));return b.compact()};
const kuta=(w,h,c1,c2)=>{const b=new Bag();b.add(mould(w*.42,w*.42,[[0,0],[0,h*.36],[.03,h*.38],[.07,h*.42],[.07,h*.46],[0,h*.5],[-.03,h*.56]]),c1,'paint');b.add(box(w*.34,h*.24,w*.9),C.dark,'paint',M(0,h*.18,0));b.add(box(w*.9,h*.24,w*.34),C.dark,'paint',M(0,h*.18,0));
  b.add(pleat([[w*.34,h*.54],[w*.5,h*.6],[w*.5,h*.7],[w*.38,h*.84],[w*.16,h*.95],[0,h*.98]],24,a=>[1+.05*Math.cos(a*8)]),c2,'paint');b.addBag(finial(w*.2),M(0,h*.96,0));for(let i=0;i<4;i++)b.addBag(kudu(w*.15),M(Math.sin(i*Math.PI/2)*w*.5,h*.55,Math.cos(i*Math.PI/2)*w*.5,0,i*Math.PI/2));return b.compact()};
const shala=(l,w,h,c1,c2)=>{const b=new Bag();b.add(mould(l*.48,w*.42,[[0,0],[0,h*.36],[.03,h*.38],[.07,h*.42],[.07,h*.46],[0,h*.5]]),c1,'paint');for(let i=-1;i<2;i++)b.add(box(l*.18,h*.25,w*.9),i?C.dark:C.terra,'paint',M(i*l*.3,h*.18,0));
  const sh=new THREE.Shape();arc(0,h*.68,w*.5,-35,215,16).forEach((p,i)=>i?sh.lineTo(...p):sh.moveTo(...p));const e=new THREE.ExtrudeGeometry(sh,{depth:l,bevelEnabled:false,curveSegments:16});b.add(e,c2,'paint',M(-l/2,0,0,0,Math.PI/2));
  for(let i=0;i<5;i++)b.add(tor(w*.51,.018,Math.PI*1.35,16,5),C.gold,'paint',M(lerp(-.45,.45,i/4)*l,h*.68,0,0,Math.PI/2,-.55));
  for(let i=-1;i<2;i++)b.addBag(finial(w*.2),M(i*l*.3,h*.66+w*.5,0));b.addBag(kudu(w*.28,C.cream,C.teal),M(0,h*.42,w*.47));return b.compact()};
const K=kudu(.11),FIN=finial(.1);
function cornice(b,hx,hz,y,col,o=.24){b.add(mould(hx,hz,[[0,y],[.05,y+.02],[.05,y+.06],[o*.7,y+.08],[o,y+.1],[o,y+.13],...arc(o-.16,y+.1,.16,20,90,5),[0,y+.29],[-.03,y+.34]]),col,'paint');
  for(const[L,d,ry]of[[hx,hz,0],[hx,hz,Math.PI],[hz,hx,Math.PI/2],[hz,hx,-Math.PI/2]]){const n=Math.max(2,Math.round(L*2/.62));for(let i=0;i<n;i++){const u=lerp(-L+.16,L-.16,i/(n-1)),c=Math.cos(ry),s=Math.sin(ry),z=d+o-.03;b.addBag(K,M(u*c+z*s,y+.06,-u*s+z*c,0,ry))}}}
export function makeTemple(){const G=new THREE.Group(),out={group:G};const H=2.5;
  // plinth
  const b=new Bag(),P=0.35;
  for(const[x,z]of[[H+.1,H+.1],[H*.62,H+.22],[H+.22,H*.62]])b.add(mould(x,z,[[.22,0],[.22,.09],[.14,.11],[.14,.17],...arc(.1,.22,.07,-80,80,5),[.02,.3],[.1,.31],[.1,P]]),C.stone,'stone');
  for(let i=0;i<4;i++)for(let k=0;k<12;k++){const a=i*Math.PI/2,u=lerp(-2.45,2.45,k/11),z=2.78;b.add(sph(.05,8,6),C.ochre,'paint',M(u*Math.cos(a)+z*Math.sin(a),.25,-u*Math.sin(a)+z*Math.cos(a)))}
  G.add(sliced(b));
  // walls (front separately)
  const W0=2.3,T=.3,WH=2.25,y0=P;const side=(front,north)=>{const w=new Bag();
    const c=C.cream;if(front){w.add(box(1.75,WH,T),c,'paint',M(-1.625,y0+WH/2,2.35));w.add(box(1.75,WH,T),c,'paint',M(1.625,y0+WH/2,2.35));w.add(box(1.6,.5,T),c,'paint',M(0,y0+WH-.25,2.35));}
    else if(north){w.add(box(5,.48,T),c,'paint',M(0,y0+.24,2.35));w.add(box(2.28,.35,T),c,'paint',M(-1.36,y0+.65,2.35));w.add(box(2.28,.35,T),c,'paint',M(1.36,y0+.65,2.35));w.add(box(5,WH-.82,T),c,'paint',M(0,y0+.82+(WH-.82)/2,2.35))}
    else w.add(box(5,WH,T),c,'paint',M(0,y0+WH/2,2.35));
    w.add(box(5.04,.1,T+.05),C.red,'paint',M(0,y0+.05,2.35).multiply(M(front?0:0)));if(front){w.m.paint.pop();for(const s of[-1,1])w.add(box(1.7,.1,T+.05),C.red,'paint',M(1.65*s,y0+.05,2.35))}
    for(const u of[-2.35,-1.55,-.82,.82,1.55,2.35])w.addBag(pil(WH,.2,C.sand),M(u,y0,2.53));
    for(let i=0;i<24;i++){const u=lerp(-2.4,2.4,i/23);w.add(sph(.055,8,5),i%2?C.ochre:C.teal,'paint',M(u,y0+WH-.1,2.52,0,0,0,1,1,.5))}
    if(!front){const N=!north;if(N){// central niche
      w.add(box(.86,1.5,.1),C.red,'paint',M(0,y0+.95,2.5));w.add(box(.62,1.22,.02),C.dark,'paint',M(0,y0+.92,2.56));w.addBag(deity(C.ochre),M(0,y0+.36,2.64,0,0,0,1.12));
      for(const s of[-1,1])w.addBag(pil(1.35,.1,C.ochre),M(.38*s,y0+.24,2.62));w.add(mould(.5,.1,[[0,0],[.04,.03],[.04,.08],[0,.1]]),C.terra,'paint',M(0,y0+1.6,2.58));w.addBag(kudu(.2,C.ochre,C.teal),M(0,y0+1.66,2.62))}
      else{w.add(box(.8,.75,.1),C.red,'paint',M(0,y0+1.55,2.5));w.add(box(.6,.6,.02),C.dark,'paint',M(0,y0+1.52,2.56));w.addBag(kudu(.22,C.ochre,C.teal),M(0,y0+1.27,2.6))}
      for(const s of[-1,1]){w.add(box(.4,.95,.06),C.terra,'paint',M(1.18*s,y0+1.0,2.5));w.addBag(deity(s>0?C.teal:C.pink),M(1.18*s,y0+.55,2.58,0,0,0,.85));w.addBag(K,M(1.18*s,y0+1.5,2.56,0,0,0,1.3))}}
    else{for(const s of[-1,1]){w.addBag(pil(1.78,.16,C.ochre),M(.78*s,y0,2.54));w.addBag(deity(C.ochre),M(1.2*s,y0+.2,2.62,0,0,0,1.5))}
      w.add(box(1.9,.16,.2),C.red,'paint',M(0,y0+1.83,2.56));w.addBag(kudu(.24,C.ochre,C.teal),M(0,y0+1.86,2.62));
      // toran leaves + marigolds
      for(let i=0;i<13;i++){const u=lerp(-.7,.7,i/12),y=y0+1.72-.1*(1-(u/.7)**2);w.add(sph(.05,8,6),i%2?'#f08a12':'#f5c118','cloth',M(u,y,2.68));const l=new THREE.ConeGeometry(.05,.22,5);w.add(l,C.green,'leaf',M(u,y-.13,2.68,0,0,Math.PI,1,1,.3))}}
    return w};
  out.front=sliced(side(true));G.add(out.front);
  const ws=new Bag();ws.addBag(side(false),M(0,0,0,0,Math.PI));ws.addBag(side(false),M(0,0,0,0,-Math.PI/2));ws.addBag(side(false,true),M(0,0,0,0,Math.PI/2));ws.add(box(4.5,.04,4.5),'#6d5d52','stone',M(0,P-.01,0));G.add(out.walls=sliced(ws));
  // wall cap ring (stays after the lid lifts)
  const cap=new Bag();for(const[x,z,w,d]of[[0,2.35,5,.34],[0,-2.35,5,.34],[2.35,0,.34,5],[-2.35,0,.34,5]])cap.add(box(w,.06,d),C.red,'paint',M(x,y0+WH+.03,z));G.add(out.cap=sliced(cap));
  // tower
  const t=new Bag();let y=y0+WH+.06;t.add(box(5,.1,5),C.cream,'paint',M(0,y+.05,0));cornice(t,2.5,2.5,y,C.terra,.34);cornice(t,1.5,2.66,y,C.terra,.34);cornice(t,2.66,1.5,y,C.terra,.34);y+=.34;
  const cols=[[C.cream,C.teal,C.terra],[C.white,C.terra,C.ochre],[C.cream,C.blue,C.terra]];
  [2.2,1.66,1.18].forEach((h,i)=>{const hh=.95-.1*i,[a,bb,c]=cols[i];t.add(box(h*1.52,hh+.3,h*1.52),a,'paint',M(0,y+hh/2,0));
    const kw=h*.42;const ku=kuta(kw,hh*1.05,a,bb),sa=shala(h*.85,kw*.9,hh*1.0,a,c);
    for(const s of[-1,1])for(const q of[-1,1])t.addBag(ku,M(s*(h-kw*.35),y,q*(h-kw*.35)));
    for(let k=0;k<4;k++){const A=k*Math.PI/2;t.addBag(sa,M(Math.sin(A)*(h-kw*.25),y,Math.cos(A)*(h-kw*.25),0,A));t.addBag(deity([C.ochre,C.pink,C.teal,C.ochre][k]),M(Math.sin(A)*(h+.1),y+.02,Math.cos(A)*(h+.1),0,A,0,.55));
      for(const s of[-1,1]){const u=s*h*.52;t.addBag(deity(s>0?C.teal:C.ochre),M(Math.sin(A)*(h*.86)+Math.cos(A)*u,y+.02,Math.cos(A)*(h*.86)-Math.sin(A)*u,0,A,0,.6))}}
    y+=hh;const nx=[1.66,1.18,.82][i];cornice(t,nx,nx,y,[C.terra,C.teal,C.terra][i],.26);y+=.34});
  t.add(pleat([[.74,0],[.66,.05],[.62,.4],[.7,.46]],40,a=>[1+.03*Math.cos(a*16)]),C.cream,'paint',M(0,y-.02,0));
  for(let i=0;i<8;i++){const a=i*Math.PI/4;t.addBag(deity(i%2?C.ochre:C.pink),M(Math.sin(a)*.68,y,Math.cos(a)*.68,0,a,0,.4))}y+=.42;
  t.add(pleat([[.7,0],[1.0,.06],[1.08,.16],[1.04,.34],[.9,.6],[.66,.86],[.4,1.02],[.3,1.08]],64,a=>[1+.035*Math.cos(a*16)]),C.teal,'paint',M(0,y,0));
  for(let i=0;i<4;i++){const a=i*Math.PI/2;t.addBag(kudu(.3,C.ochre,C.red),M(Math.sin(a)*1.0,y+.02,Math.cos(a)*1.0,-.12,a))}
  for(let i=0;i<16;i++){const a=i*Math.PI/8;t.add(sph(.05,8,6),C.gold,'gold',M(Math.sin(a)*1.08,y+.1,Math.cos(a)*1.08))}
  t.add(pleat([[.3,0],[.5,.05],[.44,.12],[.2,.18]],32,a=>[1+.12*Math.abs(Math.cos(a*6))]),C.ochre,'paint',M(0,y+1.04,0));t.addBag(finial(.42),M(0,y+1.16,0));
  out.tower=sliced(t);G.add(out.tower);out.top=y+2;
  // porch
  const p=new Bag();for(const[x,z]of[[1.35,1.0]])p.add(mould(x,z,[[.16,0],[.16,.1],[.06,.13],...arc(.04,.2,.06,-80,80,4),[.02,.28],[.08,.29],[.08,P]]),C.stone,'stone',M(0,0,3.6));
  for(let i=0;i<3;i++)p.add(box(1.7,.12*(3-i)-.01,.26),C.stone,'stone',M(0,.06*(3-i),4.78+i*.26-.05));
  const col=new Bag();col.add(mould(.13,.13,[[.05,0],[.05,.12],[0,.15],[0,.5]]),C.sand,'paint');col.add(pleat([[.13,.5],[.15,.54],[.12,.6],[.115,1.25],[.15,1.3],[.13,1.36],[.2,1.46],[.1,1.52]],24,a=>[1+.05*Math.cos(a*8)]),C.cream,'paint');col.add(mould(.1,.1,[[.1,1.52],[.12,1.56],[.12,1.66],[0,1.68]]),C.terra,'paint');col.add(tor(.14,.02),C.gold,'gold',M(0,.56,0,Math.PI/2));col.add(tor(.14,.02),C.gold,'gold',M(0,1.3,0,Math.PI/2));col.add(box(.18,.26,.28),C.terra,'paint',M(0,.32,0));col.compact();
  for(const x of[-1.15,1.15])for(const z of[2.95,4.35])p.addBag(col,M(x,P,z));
  G.add(sliced(p));
  const pr=new Bag();pr.add(box(2.7,.14,1.9),C.cream,'paint',M(0,P+1.74,3.62));const rr=new Bag();cornice(rr,1.3,.95,0,C.terra,.26);pr.addBag(rr,M(0,P+1.8,3.62));pr.addBag(shala(1.5,.5,.62,C.cream,C.teal),M(0,P+2.1,4.1));for(const s of[-1,1])pr.addBag(kuta(.5,.62,C.cream,C.ochre),M(1.05*s,P+2.1,4.15));G.add(out.porchRoof=sliced(pr));
  return out}
export function makeLinga(){const G=new THREE.Group(),b=new Bag(),y=.35;
  b.add(pleat([[1.12,0],[1.12,.1],[1.0,.13],[.9,.18],[.78,.24],[.74,.3],[.78,.36],[.92,.42],[1.02,.47],[1.04,.52]],64,a=>[1]),C.granite,'dark',M(0,y,0));
  b.add(pleat([[.76,.26],[.82,.3],[.76,.34]],72,a=>[1+.04*Math.abs(Math.cos(a*12))]),'#554c46','dark',M(0,y,0));
  // yoni plate with groove
  const outl=(r,w,x1)=>{const s=new THREE.Shape(),a0=Math.asin(w/r)+.28;for(let i=0;i<=60;i++){const a=lerp(a0,Math.PI*2-a0,i/60);i?s.lineTo(Math.cos(a)*r,Math.sin(a)*r):s.moveTo(Math.cos(a)*r,Math.sin(a)*r)}s.quadraticCurveTo(r+.1,-w,r+.28,-w);s.lineTo(x1,-w*.82);s.lineTo(x1,w*.82);s.lineTo(r+.28,w);s.quadraticCurveTo(r+.1,w,Math.cos(a0)*r,Math.sin(a0)*r);return s};
  const o=outl(1.08,.27,2.5),hole=outl(.93,.15,2.6);const rim=new THREE.Shape(o.getPoints(8));
  // rim as extruded band: body full low + raised rim pieces
  const body=new THREE.ExtrudeGeometry(o,{depth:.1,bevelEnabled:true,bevelSize:.025,bevelThickness:.025,bevelSegments:3,curveSegments:12});b.add(body,C.granite,'dark',M(0,y+.64,0,Math.PI/2));
  const pts=hole.getPoints(8),op=o.getPoints(8);const band=(list,rad)=>{const open=list.filter(q=>q.x<2.45);const k=open.findIndex((q,i)=>i>0&&Math.hypot(q.x-open[i-1].x,q.y-open[i-1].y)>.9);return open};
  const rp=[];for(let i=0;i<=40;i++){const u=i/40;rp.push([lerp(2.48,1.3,u),0,-.2])}
  const path=[[2.48,0,-.2],[1.9,0,-.205],[1.4,0,-.215]];for(let i=0;i<=40;i++){const a=lerp(.33,Math.PI*2-.33,i/40);path.push([Math.cos(a)*1.0,0,-Math.sin(a)*1.0])}path.push([1.4,0,.215],[1.9,0,.205],[2.48,0,.2]);
  b.add(tube(path,.062,200,8),'#3d3836','dark',M(0,y+.67,0));
  // lingam
  const R=.37;b.add(lathe([[R+.07,0],[R+.07,.05],[R,.08],[R,.5],...arc(0,.5,R,0,90,14).map(p=>[p[0],.5+(p[1]-.5)*1.12])],56),'#1d1b1d','dark',M(0,y+.66,0));
  for(let i=0;i<3;i++)b.add(tube(Array.from({length:13},(_,k)=>{const a=lerp(-.85,.85,k/12);return[Math.sin(a)*(R+.004),y+.66+.37+i*.062+.02*Math.cos(a*1.6),Math.cos(a)*(R+.004)]}),u=>.019*Math.min(1,Math.sin(Math.PI*clampu(u))*3+.12),30,6),'#cfc9bd','cloth');
  b.add(sph(.045,14,10),'#c4161c','cloth',M(0,y+.66+.455,R+.005,0,0,0,1,1.2,.4));
  G.add(b.build(MATS));
  const f=new Bag(),r=rng(3);for(let i=0;i<34;i++){const a=i/34*6.283;f.add(sph(.055,8,6),i%3?'#f59a14':'#f7cf2a','cloth',M(Math.cos(a)*.5,y+.73,Math.sin(a)*.5,0,a))}
  for(let i=0;i<5;i++){const a=i*1.3+.3;for(let k=-1;k<2;k++)f.add(new THREE.SphereGeometry(.07,8,6),'#4f8f3a','leaf',M(Math.cos(a+k*.5)*.16+.0,y+.66+.5+R*1.1+.0,Math.sin(a+k*.5)*.16,0,-(a+k*.5),-.35,1.1,.12,.5))}
  f.add(sph(.05,8,6),'#fff','cloth',M(0,y+.66+.5+R*1.12+.04,0));G.add(f.build(MATS));
  return G}
const clampu=u=>Math.min(1,Math.max(0,u));
export function makeChannel(){const b=new Bag();
  // gomukha
  b.add(sculpt([{e:[0,0,0],r:[.17,.19,.2],c:C.sand},{a:[0,-.01,.1],b:[0,-.07,.36],r:.14,r2:.11,c:C.sand},{e:[0,-.07,.42],r:[.115,.085,.06],c:C.terra},...mir([{e:[.19,.06,-.02],r:[.11,.045,.03],c:C.terra,rot:[0,0,-.3]},{a:[.1,.16,-.02],b:[.16,.3,.02],r:.035,r2:.012,c:C.ochre},{e:[.125,.05,.17],r:[.03,.035,.03],c:'#181210',k:.01,cs:200}]),{a:[0,-.1,.5],b:[0,-.1,.3],r:.045,sub:1,k:.02}],44,.05),null,'paint',M(2.62,.98,0,0,Math.PI/2,0,1.25));
  b.add(box(.14,.62,.72),C.ochre,'paint',M(2.56,1.0,0));b.add(tor(.3,.035,6.28,28,7),C.gold,'gold',M(2.64,1.0,0,0,Math.PI/2));
  // trough
  const L0=2.9,L1=6.6;for(const s of[-1,1])for(let i=0;i<8;i++){const x=lerp(L0,L1,(i+.5)/8),w=(L1-L0)/8-.02;b.add(mould(w/2-.02,.085,[[.02,0],[.02,.12],[0,.15]]),i%2?'#8f8379':'#9c8f83','stone',M(x,0,s*.36))}
  b.add(box(L1-L0,.03,.6),'#3c3a3a','stone',M((L0+L1)/2,.015,0));b.add(box(.14,.15,.9),'#8f8379','stone',M(2.88,.07,0));
  b.add(lathe([[1.0,0],[1.0,.12],[.96,.2],[.78,.2],[.74,.16],[.74,.03],[0,.03]],48),'#94877c','stone',M(7.45,0,0));for(let i=0;i<12;i++){const a=i/12*6.28;b.addBag(kudu(.1,C.sand,C.terra),M(7.45+Math.sin(a)*1.0,-.01,Math.cos(a)*1.0,0,a,0,.8))}
  return b.build(MATS)}
export function makeNandi(){const b=new Bag(),w='#3a3634';
  b.add(mould(.75,1.05,[[.1,0],[.1,.08],[.02,.1],[.02,.2],[.08,.22],[.08,.3]]),C.stone,'stone');
  b.add(sculpt([{e:[0,.36,.25],r:[.42,.36,.66]},{e:[0,.3,.6],r:[.4,.3,.3]},{e:[0,.72,-.18],r:[.17,.2,.2],k:.14},{a:[0,.5,-.3],b:[0,.9,-.55],r:.25,r2:.19,k:.15},{e:[0,.98,-.66],r:[.19,.19,.2]},{a:[0,.95,-.74],b:[0,.84,-.95],r:.15,r2:.12},{e:[0,.83,-.99],r:[.125,.095,.07]},
   ...mir([{a:[.2,1.04,-.6],b:[.36,1.0,-.58],r:.06,r2:.03},{a:[.1,1.14,-.6],b:[.17,1.34,-.62],r:.045,r2:.015},{a:[.3,.2,-.35],b:[.34,.1,-.75],r:.13,r2:.1},{a:[.34,.1,-.75],b:[.2,.08,-.5],r:.09,r2:.075},{e:[.38,.25,.55],r:[.17,.25,.3]},{a:[.42,.1,.7],b:[.44,.08,.2],r:.1,r2:.07},{e:[.13,1.0,-.83],r:[.035,.04,.03],k:.01}]),{a:[0,.4,.9],b:[.3,.12,.95],r:.04,r2:.05}],70,.07),w,'dark',M(0,.3,0));
  for(const s of[-1,1])b.add(sph(.03,10,8),'#f2e6d0','polish',M(.155*s,1.31,-.845));
  for(let i=0;i<22;i++){const a=i/22*6.283;b.add(sph(.05,8,6),i%2?'#f59a14':'#d8271f','cloth',M(Math.sin(a)*.29,.98+Math.cos(a)*.16-.02,-.42-Math.cos(a)*.2))}
  b.add(pleat([[.03,.1],[.07,.06],[.09,0]],16,()=>[1]),C.gold,'gold',M(0,.72,-.68));
  const cl=new THREE.SphereGeometry(1,28,16,0,6.283,0,1.25);b.add(cl,'#a3261f','cloth',M(0,.66,.28,0,0,0,.445,.375,.42));b.add(tor(1,.05,6.283,36,6),C.gold,'gold',M(0,.78,.28,Math.PI/2,0,0,.43,.41,.5));
  return b.build(MATS)}
export function diya(){const b=new Bag();b.add(lathe([[0,0],[.06,0],[.07,.02],[.13,.06],[.15,.1],[.135,.1],[.1,.06],[0,.05]],20),'#a34a22','paint');b.add(lathe([[0,.08],[.125,.082]],16),'#c98a1e','polish');return b}
export function deepam(h=1.9){const b=new Bag();b.add(lathe([[.3,0],[.3,.06],[.2,.1],[.1,.16],[.06,.25],[.1,.32],[.05,.4],[.05,h*.5],[.09,h*.53],[.05,h*.57],[.045,h*.86],[.1,h*.89],[.2,h*.93],[.24,h*.97],[.2,h*.97],[0,h*.94]],28),C.gold,'gold');b.add(lathe([[0,h*.96],[.05,h],[.03,h*1.05],[0,h*1.12]],12),C.gold,'gold');return b}
