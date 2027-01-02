import {THREE,Bag,M,box,cyl,tor,lathe,pleat,tube,mould,lerp,rng} from './sculpt.js';
import {MATS,makeLinga} from './temple.js';
import {bush} from './grove.js';
import {Doll} from './doll.js';
/** A forest hermitage: a teacher under a banyan, two students, and a small lingam with a ring of light round it. */
export function makeHermitage(){const herm=new THREE.Group();
{const b=new Bag(),r=rng(21);b.add(new THREE.CircleGeometry(60,48),'#5d6b3c','ground',M(0,0,0,-Math.PI/2));b.add(new THREE.CircleGeometry(3.6,40),'#9a7a55','ground',M(0,.012,.6,-Math.PI/2));
 // banyan
 b.add(tube([[0,-.2,-2.6],[.1,1.2,-2.7],[-.15,2.6,-2.8],[.2,4.3,-2.9]],u=>1.0-.45*u+.35*Math.pow(1-u,4)+.05*Math.sin(u*30),40,18),'#6b513d','stone');
 for(let i=0;i<11;i++){const a=i/11*6.283,x=Math.cos(a),z=Math.sin(a);b.add(tube([[x*.5,1.0,-2.7+z*.5],[x*.95,.45,-2.7+z*.95],[x*1.5,.1,-2.7+z*1.5],[x*2.2,-.12,-2.7+z*2.1]],u=>.3*(1-u*.75),16,8),'#654b38','stone')}
 const br=[[3.6,4.6,-2],[-3.8,4.7,-2.2],[1.8,5.6,-3.5],[-2,5.8,-3.4],[4.6,4.0,-3.6],[-4.6,4.1,-3.8],[.3,5.2,-.6]];for(const q of br){b.add(tube([[0,2.9,-2.8],[q[0]*.35,4.0,-2.8+(q[2]+2.8)*.4],q],u=>.42*(1-u*.7),18,9),'#6b513d','stone');for(let i=0;i<5;i++){const u=.45+i*.13,x=q[0]*u+r()*.4,z=lerp(-2.8,q[2],u)+r()*.4;if(Math.abs(x)<1.1)continue;b.add(tube([[x,4.2,z],[x+.08,2.4,z+.05],[x-.04,0,z]],uu=>.04+.03*uu,18,6),'#7a5e46','stone')}}
 for(let i=0;i<15;i++){const a=i*2.4,R=1.2+i*.3;bush(b,Math.cos(a)*R,5.5+r()*1.1,-2.9+Math.sin(a)*R*.6,1.35+r()*.5,['#3c6b35','#4f7f38','#2e5b38'][i%3],210,i+40)}
 for(let i=0;i<14;i++){const a=lerp(.1,3.04,i/13);bush(b,Math.cos(a)*(9+r()*3),.7,-4-Math.sin(a)*6,1.3+r(),['#34603a','#47703a','#2b5440'][i%3],110,i+70)}
 // hut
 b.add(cyl(1.5,1.55,1.6,24),'#a8764d','paint',M(-4.9,.8,-3.9));b.add(pleat([[2.15,1.35],[1.5,2.0],[.8,2.75],[.08,3.5]],70,a=>[1+.03*Math.cos(a*34)]),'#b08a4a','cloth',M(-4.9,0,-3.9));b.add(box(.75,1.2,.2),'#2a1a12','paint',M(-4.25,.6,-2.5,0,.4));
 // seat: stone slab with grass mat
 b.add(mould(1.05,.72,[[.06,0],[.08,.12],[0,.2],[.05,.3],[.05,.38]]),'#857a70','stone',M(0,0,-.75));b.add(box(1.9,.03,1.25),'#c79a3e','cloth',M(0,.395,-.75));for(let i=0;i<9;i++)b.add(box(1.92,.012,.03),'#a8321f','cloth',M(0,.415,-1.3+i*.137));
 // kamandalam + staff
 b.add(lathe([[0,0],[.13,0],[.2,.08],[.21,.18],[.14,.28],[.07,.32],[.08,.38],[.11,.4],[0,.4]],22),'#a8622b','polish',M(.78,.41,-.4));b.add(tor(.13,.015,Math.PI,16,6),'#a8622b','polish',M(.78,.78,-.4));b.add(tube([[.97,.45,-.3],[1.06,.52,-.22],[1.1,.63,-.18]],u=>.045-.02*u,8,8),'#a8622b','polish');
 b.add(tube([[-1.35,0,-1.1],[-1.3,1.4,-1.2],[-1.22,2.1,-1.25],[-1.05,2.25,-1.2]],.035,20,7),'#6e4b2d','paint');
 // grass
 for(let i=0;i<420;i++){const a=r()*6.283,d=3.4+r()*6;const g=new THREE.ConeGeometry(.022,.22+r()*.22,3);b.add(g,['#6f8a3f','#557a3a','#8a9a48'][i%3],'leaf',M(Math.cos(a)*d,.1,Math.sin(a)*d,(r()-.5)*.6,0,(r()-.5)*.6))}
 herm.add(b.build(MATS))}
const mini=new THREE.Group();mini.position.set(0,.16,1.55);mini.scale.setScalar(.42);{const l=makeLinga();mini.add(l);const b=new Bag();b.add(mould(1.9,1.9,[[.1,-.38],[.1,-.1],[0,-.05],[0,.02]]),'#8f8379','stone');mini.add(b.build(MATS))}herm.add(mini);
const arcRing=(()=>{const g=new THREE.TorusGeometry(1.62,.05,8,120,Math.PI*2);const a=g.attributes.uv;const m=new THREE.Mesh(g,new THREE.ShaderMaterial({transparent:true,uniforms:{b:{value:0},k:{value:1}},vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'varying vec2 v;uniform float b,k;void main(){float u=fract(v.x+.25);u=1.-u;if(u>b)discard;gl_FragColor=vec4(vec3(3.4,1.7,.4)*k,1.);}'}));m.rotation.x=-Math.PI/2;m.position.y=.1;mini.add(m);return m})();
const sage=new Doll({beard:'#ece6da',brow:'#f2ede2',hair:'#8d8378',bun:1,vib:1,belly:1,skin:'#b97a4e',shawl:'#e07b1c',cloth:'#e07b1c'});sage.seat('#e07b1c');sage.g.position.set(0,.41,-.75);sage.g.scale.setScalar(1.15);herm.add(sage.g);
const dis=[new Doll({bun:1,cloth:'#f0c46a',shawl:'#f0c46a',vib:1}),new Doll({bun:1,cloth:'#f4ead4',shawl:'#d8562a',vib:1,skin:'#9c6440'})];dis.forEach((d,i)=>{d.seat(i?'#f4ead4':'#f0c46a');d.g.position.set(i?1.3:-1.3,.0,.95);d.g.rotation.y=i?-2.2:2.2;d.pose('namaste');herm.add(d.g)});
const hermFlames=[[-.75,.42,-.3],[-.98,0,2.2],[.98,0,2.2],[-1.9,0,-.2],[1.95,0,-.3]];
return{group:herm,sage,students:dis,ring:arcRing.material.uniforms,flames:hermFlames}}
