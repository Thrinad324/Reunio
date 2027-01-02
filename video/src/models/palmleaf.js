import {THREE,Bag,M,box,sph,tor,tube,mould,mat,rng} from './sculpt.js';
import {C,MATS} from './temple.js';
function leafTex(txt,size,gold){const c=document.createElement('canvas');c.width=1600;c.height=300;const g=c.getContext('2d'),r=rng(size+txt.length);const q=g.createLinearGradient(0,0,0,300);q.addColorStop(0,'#b88a45');q.addColorStop(.2,'#d9b06a');q.addColorStop(.5,'#e3be7c');q.addColorStop(.8,'#d4a75e');q.addColorStop(1,'#a87835');g.fillStyle=q;g.fillRect(0,0,1600,300);
 for(let i=0;i<260;i++){g.strokeStyle=`rgba(90,50,15,${.03+r()*.1})`;g.lineWidth=.6+r()*2;const y=r()*300;g.beginPath();g.moveTo(0,y);g.bezierCurveTo(500,y+r()*6,1000,y-r()*6,1600,y+r()*4);g.stroke()}
 for(let i=0;i<30;i++){g.fillStyle=`rgba(80,40,10,${r()*.14})`;g.beginPath();g.ellipse(r()*1600,r()*300,r()*30,r()*7,0,0,7);g.fill()}
 g.strokeStyle='#5d2410';g.lineWidth=4;g.strokeRect(26,22,1548,256);g.lineWidth=2;g.strokeRect(36,32,1528,236);
 for(const s of[0,1])for(let k=0;k<7;k++){const x=s?1600-80-k*0:80;g.save();g.translate(s?1482:118,150);g.rotate(k/7*6.283);g.strokeStyle='#8b2a14';g.lineWidth=4;g.beginPath();g.ellipse(0,-34,13,28,0,0,7);g.stroke();g.restore()}
 g.font=`700 ${size*.86}px 'Noto Sans Telugu'`;g.textAlign='center';g.textBaseline='middle';if(gold){g.fillStyle='#fff';g.globalCompositeOperation='source-over';g.fillStyle='#fff';g.fillRect(0,0,1600,300);g.fillStyle='#000'}else g.fillStyle='#4a180a';g.fillText(txt,800,168);
 const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;return t}
/** A palm-leaf manuscript on red silk. titles: [[text, size]]. Needs the Telugu font loaded first. */
export function makeManuscript(titles){const book=new THREE.Group(),leaves=[];
const b=new Bag(),r=rng(8);b.add(box(14,.2,16),'#4a2b1a','paint',M(0,-.3,0));for(let i=0;i<9;i++)b.add(box(.04,.02,16),'#25130b','paint',M(-6+i*1.5,-.195,0));
  b.add(box(4.0,.12,4.6),'#8e1f1c','cloth',M(0,-.15,0));b.add(mould(2.02,2.32,[[0,-.2],[0,-.085],[-.1,-.084]]),'#d9a032','cloth');b.add(box(3.7,.02,4.3),'#9c2420','cloth',M(0,-.08,0));
  for(let i=0;i<40;i++){const a=r()*6.28,d=2.6+r()*2;b.add(sph(.1,7,5),['#f59a14','#f7cf2a','#d8271f','#fff6e6'][i%4],'cloth',M(Math.cos(a)*d*.95,-.12,Math.sin(a)*d*1.3,r()*3,r()*3,0,1,.35,.7))}
  book.add(b.build(MATS));const flames=[[-2.3,-.19,-2.7,1.6,1.4],[2.3,-.19,-2.7,1.6,1.4],[-2.3,-.19,2.7,1.6,1.4],[2.3,-.19,2.7,1.6,1.4]];
  titles.forEach(([tx,s],i)=>{const g=new THREE.Group();const geo=box(3.5,.035,.66);const m=mat('paint',{key:'lf'+i,map:leafTex(tx,s),vertexColors:false,roughness:.6,emissiveMap:leafTex(tx,s,1),emissive:new THREE.Color(.95,.5,.12),emissiveIntensity:0});const me=new THREE.Mesh(geo,[3,3,2,3,3,3].map(k=>k==2?m:new THREE.MeshStandardMaterial({color:'#a87c40',roughness:.8})));me.castShadow=me.receiveShadow=true;g.add(me);book.add(g);leaves.push({g,m})});
  const w=new Bag();for(const z of[0])w.add(box(3.62,.09,.74),'#6b2a18','polish');for(let i=0;i<9;i++)w.add(sph(.05,10,8),C.gold,'gold',M(-1.5+i*.375,.05,0,0,0,0,1,.5,1));w.add(tor(.2,.02),C.gold,'gold',M(0,.05,0,Math.PI/2));const cv=w.build(MATS);book.add(cv);leaves.cover=cv;
  const cord=new Bag();for(const s of[-1,1]){cord.add(tube([[s*1.05,.2,-.42],[s*1.05,.26,0],[s*1.05,.2,.42],[s*1.15,0,.6],[s*1.35,-.05,.95]],.018,24,6),'#c9281f','cloth')}const cd=cord.build(MATS);book.add(cd);leaves.cord=cd
return{group:book,leaves,flames}}
