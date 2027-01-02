import {THREE,NOISE} from './sculpt.js';
const WV=`varying vec3 vP;varying vec2 vU;varying vec3 vW;varying vec3 vN;void main(){vU=uv;vP=position;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;vN=normalize(mat3(modelMatrix)*normal);gl_Position=projectionMatrix*viewMatrix*w;}`;
export function waterMat(o={}){return new THREE.ShaderMaterial({transparent:true,side:THREE.DoubleSide,depthWrite:!!o.dw,uniforms:{tm:{value:0},pr:{value:0},milk:{value:0},glow:{value:0},red:{value:0},nz:{value:NOISE},sp:{value:o.sp??1},sc:{value:new THREE.Vector2(...(o.sc||[1,1]))},al:{value:o.al??.9},fade:{value:1},stk:{value:o.stk||0}},vertexShader:WV,
 fragmentShader:`varying vec3 vP;varying vec2 vU;varying vec3 vW;varying vec3 vN;uniform float tm,pr,milk,glow,red,sp,al,fade,stk;uniform vec2 sc;uniform sampler2D nz;
 void main(){float s=vU.x;float fr=s-pr+ (texture2D(nz,vec2(vU.y*.35,tm*.05)).g-.5)*.05;if(fr>0.)discard;
 vec2 p=vec2(s*sc.x-tm*sp,vU.y*sc.y);float a=texture2D(nz,p*vec2(.11,.22)).r,b=texture2D(nz,p*vec2(.27,.5)+.3+vec2(-tm*sp*.1,0.)).g;float rip=a*.6+b*.5;
 vec3 v=normalize(cameraPosition-vW);vec3 n=normalize(vN+vec3((a-.5)*1.5,0.,(b-.5)*1.5));float fz=pow(1.-abs(dot(n,v)),3.);float spc=pow(max(0.,dot(reflect(-v,n),normalize(vec3(-.5,.7,.4)))),40.);
 vec3 wc=mix(vec3(.05,.2,.28),vec3(.35,.68,.8),smoothstep(.35,.8,rip))+fz*vec3(.35,.42,.55);vec3 mc=mix(vec3(.80,.76,.70),vec3(1.05,1.02,.97),smoothstep(.35,.7,rip));vec3 c=mix(wc,mc,milk);c+=spc*1.4+smoothstep(.72,.8,rip)*.35;
 float ed=smoothstep(.0,.12,min(vU.y,1.-vU.y));vec3 gc=mix(vec3(.16,.85,1.6),vec3(1.9,.10,.03),red);c=mix(c,c*mix(vec3(.45),vec3(.5,.06,.03),red)+gc*(.55+rip*.9+.6*smoothstep(.7,.8,rip)),glow);c+=smoothstep(-.06,0.,fr)*vec3(.5,.6,.65)*step(pr,1.5);
 gl_FragColor=vec4(c,mix(al,1.,max(milk*.9,glow*.6))*mix(.75,1.,ed)*fade*mix(1.,smoothstep(.47,.64,texture2D(nz,vec2(vU.y*.9+a*.06,s*.35-tm*.22)).r)*.95,stk));}`})}
