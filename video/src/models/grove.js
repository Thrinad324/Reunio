import {THREE,Bag,M,sph,tube,lerp,rng} from './sculpt.js';
export function bush(b,x,y,z,s,col,n=160,seed=1){const r=rng(seed*97+3),g=new THREE.SphereGeometry(1,7,5);for(let i=0;i<n;i++){const u=r()*2-1,a=r()*6.283,q=Math.sqrt(1-u*u),k=.72+r()*.33;const c=new THREE.Color(col).offsetHSL((r()-.5)*.04,0,(r()-.5)*.1+u*.05);b.add(g,c,'leaf',M(x+Math.cos(a)*q*s*k,y+u*s*.72*k,z+Math.sin(a)*q*s*k,r()*3,r()*3,r()*3,s*.15,s*.035,s*.09))}b.add(sph(s*.78,14,10),new THREE.Color(col).multiplyScalar(.45),'leaf',M(x,y,z,0,0,0,1,.72,1))}
/** Palms and bushes behind the temple wall. */
export function makeGrove(MATS){
const tr=new Bag(),R=rng(5);
function palm(x,z,h,lean){const q=new Bag();const top=[lean,h,0];q.add(tube([[0,0,0],[lean*.15,h*.4,0],[lean*.55,h*.75,0],top],u=>.2-.09*u+.012*Math.sin(u*150),70,9),'#8a6a4c','stone');
 for(let i=0;i<13;i++){const a=i*2.4,up=.5+R()*.7,l=2.5+R()*.6;const P=[],I=[],n=14;for(let k=0;k<=n;k++){const u=k/n,rx=l*u,y=up*Math.sin(u*2.2)*1.2-u*u*1.9;const w=.52*Math.sin(Math.PI*Math.pow(u,.6))+.02;for(const s of[-1,0,1])P.push(rx-(s?u*.12:0),y-(s?w*.45:0),s*w)}
  const ps=[];for(let k=0;k<n;k++){for(const s of[0,1]){const A=(k*3+s)*3,B=A+3,Cc=A+9,D=Cc+3;const v=j=>P.slice(j,j+3);const cut=.62;const a0=v(A),b0=v(B),c0=v(Cc),d0=v(D);const mid=(p,q,t)=>p.map((e,i)=>lerp(e,q[i],t));
     if(s==0){ps.push(...b0,...a0,...mid(b0,d0,cut),...b0,...mid(a0,c0,cut*.5),...mid(b0,d0,1))}else ps.push(...a0,...mid(a0,c0,1),...b0,...a0,...mid(a0,c0,cut),...mid(b0,d0,.4))}}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(ps,3));g.computeVertexNormals();q.add(g,['#3f7a35','#4f8a3a','#2f6a34'][i%3],'leaf',M(top[0],top[1],0,0,a))}
 for(let i=0;i<6;i++)q.add(sph(.15,10,8),'#8c8a35','paint',M(top[0]+Math.sin(i)*.22,h-.18,Math.cos(i)*.22));tr.addBag(q.compact(),M(x,0,z,0,R()*6))}
[[-11,-9,8,1],[-13,-4,7,-1],[11.5,-9.5,8.5,-.8],[13,-3.5,7,1],[-8,-14.5,9,.6],[8.5,-15,9.5,-.5],[-16,4,8,.8],[16.5,5,8.5,-.9],[2,-16,8,.8],[-3,-17,9.5,-.7]].forEach(a=>palm(...a));
for(let i=0;i<22;i++){const a=lerp(-15,15,i/21);bush(tr,a+R(),.9,-15.6-R()*2,1.3+R()*.9,['#3f7136','#567f38','#2f6440'][i%3],170,i)}
return tr.build(MATS)}
