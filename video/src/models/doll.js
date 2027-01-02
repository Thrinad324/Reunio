import {THREE,Bag,M,box,cyl,sph,tor,lathe,pleat,tube,sculpt,mir,lerp,clamp,rng} from './sculpt.js';
import {MATS,C} from './temple.js';
const cache={};const memo=(k,f)=>cache[k]??=f();
// ---- painted face (planar decal on the head)
export function faceTex(o,ex){const c=document.createElement('canvas');c.width=c.height=512;const g=c.getContext('2d');g.lineCap='round';g.lineJoin='round';
  const E=(x)=>{const s=x<256?-1:1,y=250;g.save();g.translate(x,y);g.scale(s,1);
    if(ex.blink>.7){g.strokeStyle='#1a0f0c';g.lineWidth=9;g.beginPath();g.moveTo(-42,2);g.quadraticCurveTo(0,26,46,0);g.stroke()}
    else{const h=ex.wide?38:31;g.beginPath();g.moveTo(-46,6);g.quadraticCurveTo(-6,-h*1.35,52,-4);g.quadraticCurveTo(4,h*1.1,-46,6);g.fillStyle='#fffaf0';g.fill();g.save();g.clip();
      const lx=(ex.lx||0)*16*s,ly=(ex.ly||0)*11;g.fillStyle='#3b1c0e';g.beginPath();g.arc(2+lx,-2+ly,22,0,7);g.fill();g.fillStyle='#0b0605';g.beginPath();g.arc(2+lx,-2+ly,13,0,7);g.fill();g.fillStyle='#fff';g.beginPath();g.arc(2+lx-7*s,-10+ly,6,0,7);g.fill();g.restore();
      g.strokeStyle='#150b08';g.lineWidth=10;g.beginPath();g.moveTo(-48,7);g.quadraticCurveTo(-6,-h*1.4,58,-9);g.stroke();g.lineWidth=4;g.beginPath();g.moveTo(-46,8);g.quadraticCurveTo(4,h*1.15,54,-5);g.stroke()}
    const br=ex.worry||0;g.strokeStyle=o.brow||'#1d100b';g.lineWidth=o.brow?15:11;g.beginPath();g.moveTo(-40,-52-br*20);g.quadraticCurveTo(8,-80+br*6,62,-50+br*12);g.stroke();g.restore()};
  E(166);E(346);
  if(o.vib){g.strokeStyle='rgba(250,246,236,.95)';g.lineWidth=9;for(let i=0;i<3;i++){g.beginPath();g.moveTo(180,112+i*20);g.quadraticCurveTo(256,100+i*20,332,112+i*20);g.stroke()}}
  g.fillStyle='#c5161c';g.beginPath();g.ellipse(256,o.vib?134:160,o.vib?9:15,o.vib?12:17,0,0,7);g.fill();
  const my=404;if(!o.beard){g.strokeStyle='#7d231c';g.fillStyle='#a63a2e';g.lineWidth=7;const sm=ex.smile??.5;g.beginPath();if(ex.open){g.ellipse(256,my,24,18+ex.open*12,0,0,7);g.fillStyle='#571410';g.fill();g.stroke()}else{g.moveTo(214,my-sm*10);g.quadraticCurveTo(256,my+sm*34-4,298,my-sm*10);g.stroke();g.beginPath();g.moveTo(232,my+sm*9);g.quadraticCurveTo(256,my+sm*9+20,280,my+sm*9);g.quadraticCurveTo(256,my+sm*14,232,my+sm*9);g.fill()}}
  if(o.stache){g.fillStyle='#1a0f0c';g.beginPath();g.moveTo(256,368);g.quadraticCurveTo(210,360,180,388);g.quadraticCurveTo(172,372,166,368);g.quadraticCurveTo(190,404,256,384);g.quadraticCurveTo(322,404,346,368);g.quadraticCurveTo(340,372,332,388);g.quadraticCurveTo(302,360,256,368);g.fill()}
  for(const x of[120,392]){const q=g.createRadialGradient(x,340,0,x,340,46);q.addColorStop(0,'rgba(214,70,40,.38)');q.addColorStop(1,'rgba(214,70,40,0)');g.fillStyle=q;g.fillRect(x-50,290,100,100)}
  if(o.fem){g.fillStyle='#ffd257';g.beginPath();g.arc(297,352,8,0,7);g.fill()}
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;return t}
const headGeo=()=>memo('head',()=>sculpt([{e:[0,.02,0],r:[.25,.275,.245]},{e:[0,-.1,.04],r:[.19,.17,.18]},{e:[0,-.02,.245],r:[.034,.06,.045],k:.05},{e:[0,-.055,.262],r:[.042,.03,.035],k:.03},...mir([{e:[.25,-.02,-.01],r:[.035,.075,.05],k:.03}])],56,.06));
const faceGeo=()=>memo('face',()=>{const h=headGeo().toNonIndexed(),p=h.attributes.position,n=h.attributes.normal,P=[],N=[],U=[];for(let i=0;i<p.count;i+=3){let ok=true;for(let k=0;k<3;k++)if(n.getZ(i+k)<.12||p.getZ(i+k)<.05)ok=false;if(!ok)continue;for(let k=0;k<3;k++){const j=i+k;P.push(p.getX(j)+n.getX(j)*.002,p.getY(j)+n.getY(j)*.002,p.getZ(j)+n.getZ(j)*.002);N.push(n.getX(j),n.getY(j),n.getZ(j));U.push(p.getX(j)/.5+.5,(p.getY(j)+.02)/.5+.5)}}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(N,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(U,2));return g});
export const footGeo=(alta)=>memo('foot'+alta,()=>{const s='#c98f63',a=alta?'#b0121f':s;const pr=[{e:[0,.055,-.1],r:[.055,.058,.065],c:s},{a:[0,.075,-.08],b:[.004,.05,.1],r:.055,r2:.045,c:s},{a:[0,.135,-.085],b:[0,.08,-.085],r:.046,r2:.05,c:s},{e:[0,.035,.1],r:[.072,.036,.07],c:s},{e:[0,.006,0],r:[.075,.014,.19],c:a,k:.02}];
  [[-.05,.19,.026],[-.017,.196,.019],[.01,.188,.0175],[.034,.175,.0165],[.055,.155,.0155]].forEach(([x,z,r])=>pr.push({a:[x*.9,.028,z-.07],b:[x,.022,z],r,c:s,k:.018}));if(alta)[[-.05,.212],[-.017,.212],[.01,.203],[.034,.189],[.055,.168]].forEach(([x,z])=>pr.push({e:[x,.03,z-.004],r:[.014,.009,.011],c:'#c81626',k:.004,cs:260}));return sculpt(pr,84,.045)});
const handGeo=()=>memo('hand',()=>{const pr=[{box:[0,-.06,0],s:[.028,.038,.006],rd:.016},{a:[0,0,0],b:[0,-.03,0],r:.03,r2:.03},{a:[.03,-.04,.005],b:[.06,-.095,.014],r:.016,r2:.013}];[-.034,-.012,.011,.033].forEach((x,i)=>pr.push({a:[x*.95,-.1,0],b:[x*1.05,-[.168,.185,.18,.16][3-i],.004],r:.0135,r2:.011,k:.012}));return sculpt(pr,54,.02)});
const skinMat={};const SK=c=>{if(!skinMat[c]){const m=MATS.polish.clone();m.onBeforeCompile=MATS.polish.onBeforeCompile;m.customProgramCacheKey=MATS.polish.customProgramCacheKey;m.roughness=.48;skinMat[c]=m}return skinMat[c]};
const limb=(l,r0,r1,c,mt='skin')=>{const g=lathe([[0,.0],[r0*.8,.0+r0*.35],[r0,0],[lerp(r0,r1,.5)*1.02,-l*.5],[r1,-l],[r1*.7,-l-r1*.5],[0,-l-r1*.7]].map(p=>p).reverse(),16);return g};
export class Doll{constructor(o={}){this.o=o={skin:'#c98a5c',cloth:'#f1e7d2',border:'#b3231d',shawl:'#c7392b',hair:'#17100e',...o};
  MATS.skin=SK('x');const G=this.g=new THREE.Group(),B=this.body=new THREE.Group();G.add(B);const HY=1.5;
  const mk=(f,p=B)=>{const b=new Bag();f(b);const g=b.build(MATS);p.add(g);return g};
  const fem=o.fem;
  // lower garment
  this.skirt=mk(b=>{const pf=(a,y,r)=>{const k=clamp((.9-y)/.75);const fr=Math.exp(-a*a*4);return[1+k*(.035*Math.cos(a*22)+.05*fr*Math.cos(a*30)),(1+k*.035*Math.cos(a*22))*.84]};
    b.add(pleat([[.2,.95],[.235,.88],[.265,.76],[.285,.55],[.3,.34],[.325,.14],[.33,.1],[.3,.1],[.27,.3]],110,pf),o.cloth,'cloth');
    b.add(pleat([[.327,.19],[.337,.185],[.341,.105],[.333,.1]],110,pf),o.border,'cloth');b.add(pleat([[.332,.215],[.338,.21],[.338,.2],[.33,.195]],110,pf),C.gold,'gold');
    b.add(pleat([[.215,.97],[.25,.95],[.25,.89],[.235,.87]],40,a=>[1,.86]),fem?C.gold:o.border,fem?'gold':'cloth');
    if(!fem){for(let i=0;i<5;i++)b.add(tube([[.02*(i-2),.9,.2],[.03*(i-2),.6,.265],[.035*(i-2),.14,.305]],u=>.014+.012*u,14,6),i%2?o.cloth:o.border,'cloth')}});
  this.skirt.children.forEach(m=>{const a=m.geometry.attributes.position,q=new Float32Array(a.count*3);for(let i=0;i<a.count;i++){const x=a.getX(i),y=a.getY(i),z=a.getZ(i),an=Math.atan2(x,z),k=clamp((.85-y)/.7),w=Math.exp(-((an+.3)**2)*1.5)*k;q[i*3]=-.02*w;q[i*3+1]=.42*w*k*k;q[i*3+2]=.58*w*Math.sqrt(k)}m.geometry.morphAttributes.position=[new THREE.BufferAttribute(q,3)];m.geometry.morphTargetsRelative=true;m.updateMorphTargets()});
  // torso
  this.torso=mk(b=>{b.add(memo('torso'+!!fem,()=>sculpt([{e:[0,.98,0],r:[.19,.13,.145]},{e:[0,1.14,0],r:[.2,.15,.14]},{a:[-.16,1.24,0],b:[.16,1.24,0],r:.085},{a:[0,1.25,0],b:[0,1.4,.0],r:.085,r2:.075},...(fem?mir([{e:[.08,1.14,.1],r:[.08,.075,.07]}]):mir([{e:[.075,1.17,.09],r:[.085,.06,.045]}])),...(o.belly?[{e:[0,1.0,.07],r:[.2,.16,.16]}]:[])],44,.07)),fem?o.blouse||'#1f7f7a':o.skin,fem?'cloth':'skin');
    if(fem)b.add(cyl(.074,.09,.16,20),o.skin,'skin',M(0,1.36,0));
    const nk=(r,y,t,c,mt,f=.8)=>b.add(tube(Array.from({length:25},(_,i)=>{const a=i/24*6.283;return[Math.sin(a)*r,y-.5*r*(1+Math.cos(a))*f,Math.cos(a)*r*.82+.025]}),t,60,6),c,mt);
    nk(.115,1.36,.012,C.gold,'gold',.5);if(fem)nk(.14,1.35,.013,C.gold,'gold',1.1);
    if(!fem){for(let i=0;i<30;i++){const a=i/30*6.283,r=.15;b.add(sph(.019,8,6),'#5a2416','polish',M(Math.sin(a)*r,1.345-.095*(1+Math.cos(a))*1.05,Math.cos(a)*r*.8+.045))}
      b.add(tube([[.13,1.32,0],[.06,1.2,.14],[-.1,1.0,.16],[-.2,.93,.02],[-.05,1.05,-.15],[.1,1.25,-.1],[.13,1.32,0]],.008,50,5),'#f5efe0','cloth');
      // shawl over the left shoulder
      const sh=(z)=>[[.15,.9,z*.19],[.165,1.1,z*.175],[.155,1.28,z*.1],[.15,1.345,0]];b.add(tube([...sh(1),[.15,1.28,-.1],[.165,1.1,-.175],[.15,.86,-.19]],.001,4,4),o.shawl,'cloth');
      const P=[[.9,.185],[1.05,.185],[1.18,.165],[1.28,.115],[1.335,.0],[1.28,-.115],[1.18,-.165],[1.05,-.175],[.84,-.185]];const g=new THREE.PlaneGeometry(1,1,10,40),a=g.attributes.position,cu=new THREE.CatmullRomCurve3(P.map(p=>new THREE.Vector3(0,p[0],p[1]))),q=new THREE.Vector3();for(let i=0;i<a.count;i++){const u=a.getX(i)+.5,v=clamp(.5-a.getY(i));cu.getPointAt(v,q);a.setXYZ(i,.085+u*.13+.0,q.y+.012*Math.cos(u*19)-.05*Math.max(0,u-.5)*(q.y>1.25?1.2:0),q.z*(1.03)+Math.sign(q.z)*.012*Math.sin(u*19))}g.computeVertexNormals();b.add(g,o.shawl,'cloth')}
    else{const P=[[.86,.2,-.16],[1.0,.2,-.08],[1.12,.19,.02],[1.24,.13,.12],[1.335,.0,.155],[1.2,-.16,.16],[.95,-.2,.15],[.62,-.27,.14],[.42,-.3,.14]];const g=new THREE.PlaneGeometry(1,1,12,50),a=g.attributes.position,cu=new THREE.CatmullRomCurve3(P.map(p=>new THREE.Vector3(p[2],p[0],p[1]))),q=new THREE.Vector3();const cols=[],c1=new THREE.Color(o.cloth),c2=new THREE.Color(o.border);for(let i=0;i<a.count;i++){const u=a.getX(i)+.5,v=clamp(.5-a.getY(i));cu.getPointAt(v,q);const w=(u-.5)*.17;a.setXYZ(i,q.x+w,q.y+w*.25+.0,q.z*1.06+Math.sign(q.z)*(.012*Math.sin(u*22)+.018));const c=(u<.12||u>.88||v>.93)?c2:c1;cols.push(c.r,c.g,c.b)}g.setAttribute('color',new THREE.Float32BufferAttribute(cols,3));g.computeVertexNormals();b.add(g,null,'cloth')}});
  // head
  const H=this.head=new THREE.Group();H.position.set(0,HY+.11,.0);B.add(H);
  mk(b=>{b.add(headGeo(),o.skin,'skin');if(o.fem||o.ear!==false)for(const s of[-1,1]){b.add(sph(.026,10,8),C.gold,'gold',M(.275*s,-.1,0));if(fem)b.add(lathe([[0,.05],[.02,.03],[.04,0],[.0,-.01]],12),C.gold,'gold',M(.278*s,-.165,0))}
    if(!o.bald){const pr=[{e:[0,.085,-.045],r:[.262,.235,.24]},{e:[0,-.03,-.1],r:[.235,.2,.17]}];b.add(sculpt([...pr,{e:[0,-.085,.235],r:[.25,.25,.2],sub:1,k:.03}],52,.05),o.hair,'polish');
      if(fem){b.add(sph(.13,18,14),o.hair,'polish',M(0,-.02,-.27,0,0,0,1,1,.8));for(let i=0;i<16;i++){const a=i/16*6.283;b.add(sph(.03,7,5),i%4?'#fbf7ea':'#f08a12','cloth',M(Math.sin(a)*.135,-.02+Math.cos(a)*.135,-.27))}b.add(tube([[0,-.1,-.31],[0,-.35,-.25],[.02,-.62,-.24],[.0,-.85,-.25]],u=>.055*(1-.55*u)*(1+.14*Math.sin(u*60)),60,8),o.hair,'polish');
        b.add(tube([[0,.3,.06],[0,.24,.145],[0,.17,.19]],.006,10,5),C.gold,'gold');b.add(sph(.02,8,6),C.gold,'gold',M(0,.165,.2))}
      else if(o.bun){b.add(sph(.11,16,12),o.hair,'polish',M(0,.36,-.06,0,0,0,1,1.1,1));b.add(tor(.075,.02),'#5a2416','polish',M(0,.3,-.06,Math.PI/2))}
      else b.add(sph(.06,12,8),o.hair,'polish',M(0,.14,-.285,0,0,0,1,1.2,.8))}
    if(o.beard)b.add(sculpt([{e:[0,-.2,.13],r:[.19,.12,.12]},{a:[0,-.24,.17],b:[0,-.52,.2],r:.13,r2:.035},...mir([{e:[.19,-.08,.08],r:[.05,.12,.08]},{a:[.01,-.105,.265],b:[.12,-.16,.225],r:.032,r2:.014,k:.02},{a:[.05,-.25,.2],b:[.07,-.44,.2],r:.06,r2:.02,k:.02}])],52,.05),o.beard,'cloth')},H);
  this.faceM=new THREE.MeshStandardMaterial({transparent:true,roughness:.5,polygonOffset:true,polygonOffsetFactor:-2,depthWrite:false});this.face=new THREE.Mesh(faceGeo(),this.faceM);this.face.receiveShadow=true;H.add(this.face);this.ex={};this.expr({});
  // arms
  this.arm=[1,-1].map(s=>{const a=new THREE.Group();a.position.set(.225*s,1.25,0);B.add(a);const L=.3;mk(b=>{b.add(limb(L,.062,.048),o.skin,'skin');if(fem)b.add(lathe([[.058,-.13],[.068,-.12],[.072,0],[.055,.06],[0,.075]],18),o.blouse||'#1f7f7a','cloth');b.add(tor(.06,.011),C.gold,'gold',M(0,-.14,0,Math.PI/2))},a);
    const f=new THREE.Group();f.position.y=-L;a.add(f);mk(b=>{b.add(limb(.26,.05,.034),o.skin,'skin');for(let i=0;i<(fem?4:1);i++)b.add(tor(.041,.009),i%2?'#b3231d':C.gold,i%2?'polish':'gold',M(0,-.235+i*.022,0,Math.PI/2))},f);
    const h=new THREE.Group();h.position.y=-.28;f.add(h);mk(b=>b.add(handGeo(),o.skin,'skin',M(0,0,0,0,0,0,s*1.15,1.15,1.15)),h);return{s,a,f,h}});
  // feet
  this.feet=[1,-1].map(s=>{const f=new THREE.Group();G.add(f);const b=new Bag();const g=footGeo(fem);b.add(g,fem?null:o.skin,'skin',M(0,0,0,0,0,0,s>0?1.15:-1.15,1.15,1.15));if(fem){b.add(tor(.066,.011),'#e9e6df','gold',M(0,.155,-.095,1.45));for(let i=0;i<10;i++){const a=i*.628;b.add(sph(.012,6,5),'#e9e6df','gold',M(Math.sin(a)*.07,.135,-.095+Math.cos(a)*.07))}}f.add(b.build(MATS));return f});
  this.stand();this.pose('down')}
 expr(e){const k=JSON.stringify(e);if(k===this._ek)return;this._ek=k;const key=k+(this.o.fem?1:0)+(this.o.vib?1:0)+(this.o.stache?1:0)+(this.o.beard?1:0);this.faceM.map=memo('ft'+key,()=>faceTex(this.o,e));this.faceM.needsUpdate=!this._f;this._f=1}
 stand(){this.feet.forEach((f,i)=>{f.position.set(i?-.12:.12,0,.06);f.rotation.set(0,i?-.12:.12,0)})}
 // reach: hand target in body space; pole bends the elbow
 reach(i,tx,ty,tz,pole=[0,-.5,-.6],hand){const A=this.arm[i],L1=.3,L2=.28;const S=A.a.position,d=new THREE.Vector3(tx-S.x,ty-S.y,tz-S.z);let l=d.length();const m=L1+L2-.004;if(l>m){d.multiplyScalar(m/l);l=m}const dn=d.clone().normalize();
  const p=new THREE.Vector3(pole[0]*A.s,pole[1],pole[2]);p.addScaledVector(dn,-p.dot(dn)).normalize();const ca=(L1*L1+l*l-L2*L2)/(2*L1*l),sa=Math.sqrt(Math.max(0,1-ca*ca));const e=dn.clone().multiplyScalar(ca*L1).addScaledVector(p,sa*L1);
  const dn0=new THREE.Vector3(0,-1,0);A.a.quaternion.setFromUnitVectors(dn0,e.clone().normalize());const fo=d.clone().sub(e).normalize().applyQuaternion(A.a.quaternion.clone().invert());A.f.quaternion.setFromUnitVectors(dn0,fo);
  if(hand){const q=A.a.quaternion.clone().multiply(A.f.quaternion).invert();A.h.quaternion.copy(q.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(...hand,'YXZ'))))}else A.h.quaternion.identity()}
 pose(p,k=1){const P={down:[[.3,.72,.06],null],namaste:[[.026,1.13,.27],1],stop:[[.24,1.12,.36],2],up:[[.16,1.62,.2],3]};for(const i of[0,1]){const s=i?-1:1;const q=typeof p=='string'?P[p]:p;const a=P.down[0],b=q[0];const t=b.map((x,j)=>lerp(a[j],x,k));
    const h=q[1]==1?[Math.PI*.0,s*Math.PI/2,0]:null;this.reach(i,t[0]*s,t[1],t[2],q[1]==1?[.9,-.6,-.1]:[.4,-.4,-.7],h&&k>.5?[Math.PI,-s*Math.PI/2,s*.3]:null)}}
 // right foot stepping out: k 0..1, height h, forward z
 step(k,h=.36,z=.52,rx=-.15){const f=this.feet[1];f.position.set(-.12,h*k,lerp(.06,z,k));f.rotation.set(rx*k,-.1,0);this.skirt.children.forEach(m=>m.morphTargetInfluences[0]=k);
  if(!this.shin){const b=new Bag();b.add(cyl(.06,.053,.2,18),this.o.skin,'skin',M(0,.235,-.112,-.2));this.shin=b.build(MATS);f.add(this.shin)}this.shin.visible=false}
 seat(col){const b=new Bag();this.skirt.visible=false;this.feet.forEach(f=>f.visible=false);b.add(sculpt([{e:[0,.9,0],r:[.24,.13,.2]},...mir([{a:[.13,.86,.02],b:[.42,.83,.24],r:.13,r2:.105},{a:[.42,.82,.24],b:[.02,.8,.4],r:.1,r2:.075}])],60,.05),col,'cloth');for(const s of[-1,1])b.add(footGeo(0),this.o.skin,'skin',M(s*.1,.87,.38,0,-s*1.9,s*.9,1));b.add(tube([[-.5,.8,.1],[0,.76,.5],[.5,.8,.1]],.02,20,5),C.gold,'cloth');this.body.add(b.build(MATS));this.body.position.y=-.72}
 // waddle walk. ph in cycles
 walk(ph,amp=1){const w=ph*Math.PI*2;this.body.position.y=Math.abs(Math.sin(w))*.045*amp;this.body.rotation.set(.05*amp,Math.sin(w)*.07*amp,Math.cos(w)*.045*amp);this.feet.forEach((f,i)=>{const a=w+i*Math.PI;f.position.set(i?-.12:.12,Math.max(0,Math.cos(a))*.1*amp,.06+Math.sin(a)*.17*amp);f.rotation.x=-Math.sin(a)*.3*amp})}
}
