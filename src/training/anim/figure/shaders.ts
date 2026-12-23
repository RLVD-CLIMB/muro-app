// Sombreado plano por bandas (luz, base y sombra) de la figura 3D. `BODY_*`: cuerpo, ropa y material; `HEAD_*`: cara, cuello y pelo.
// `modo`: 0 liso, 2 pantalón (con tela suelta), 3 zapatilla, 4 piel, 5 camiseta, 6 presa del muro.
export const BODY_VERTEX = `uniform vec3 tela[4];uniform float modo;varying vec3 vO;attribute vec2 uv1;varying vec2 vR;varying vec3 vN;varying float vA,vM;varying vec3 vP;varying vec2 vU;
#include <common>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
void main(){
#include <beginnormal_vertex>
#include <morphnormal_vertex>
#include <skinbase_vertex>
#include <skinnormal_vertex>
#include <begin_vertex>
#include <morphtarget_vertex>
vM=0.;
#ifdef USE_MORPHNORMALS
for(int i=2;i<MORPHTARGETS_COUNT;i++)if(morphTargetInfluences[i]!=0.)vM+=length(getMorph(gl_VertexID,i,0).xyz)*morphTargetInfluences[i]*1000.;   // mm que abulta el musculo
#endif
if(modo==2.){float zz=1.-uv.y;if(zz>1.5)zz-=2.;float fu=uv.y<-.5?normal.x:-normal.x,mu=smoothstep(.50,.60,zz),ho=mix(.021,.0125+.010*smoothstep(.1,.8,-normal.z)-.003*smoothstep(.2,.8,-fu),mu);   // arriba solo vuela por detras: a los lados cuelgan las manos y delante sube la barra
 transformed+=normalize(objectNormal)*ho*smoothstep(.174,.216,zz)*(1.-smoothstep(.74,.92,zz))*(1.+.30*exp(-pow((zz-.245)/.06,2.))+.60*exp(-pow((zz-.465)/.075,2.)));}
if(modo==3.){vec2 k=objectNormal.xz;transformed.xz+=k/max(.001,length(k))*.006*(1.-smoothstep(.026,.036,1.-uv.y))*smoothstep(.15,.5,length(k));}
#include <skinning_vertex>
#ifdef USE_SKINNING
if(modo==2.){float zz=1.-uv.y;int lado=2;if(zz>1.5){zz-=2.;lado=0;}   // tela suelta: rodilla, cintura y tobillo quietos
 float km=smoothstep(.47,.57,zz)*(1.-smoothstep(.63,.76,zz)),ke=smoothstep(.176,.222,zz)*(1.-smoothstep(.33,.46,zz));vec3 nn=normalize(objectNormal);
 vec3 of=tela[lado]*km+tela[lado+1]*ke;float s=max(dot(of,nn),-.014*(km+ke));
 float an=atan(normal.x,normal.z),fa=zz*58.+an*1.3+sin(an*2.+zz*15.)*.8,am=max(s-.0075,0.)*(.42*ke+.30*km);   // pliegues que cruzan la pierna, mas hondos cuanto mas tira
 transformed+=nn*(s+am*sin(fa));vec3 ej=normalize((bindMatrixInverse*skinMatrix*bindMatrix*vec4(0.,1.,0.,0.)).xyz);objectNormal=normalize(nn-ej*am*58.*cos(fa)*.5);}
#endif
if(modo==6.){vec2 q=abs((modelMatrix*vec4(uv,0.,1.)).xy-vec2(0.,1.2));if(q.x>.86||q.y>1.38)transformed=vec3(uv,0.);}   // presa que se sale del muro: se recoge en un punto
vO=position;vU=uv;vR=uv1;vN=normalize(normalMatrix*objectNormal);vA=normalize(mat3(modelMatrix)*objectNormal).y;vec4 mv=modelViewMatrix*vec4(transformed,1.);vP=mv.xyz;gl_Position=projectionMatrix*mv;}`
export const BODY_FRAGMENT = `varying vec3 vO;uniform vec3 pc1,pc2;uniform vec3 c0,c1,c2,cl;uniform vec3 o1,o2;uniform float modo,um,um2;varying float vM;varying vec2 vR;varying vec2 vU;varying vec3 vN;varying float vA;varying vec3 vP;
void main(){float Z=1.-vU.y;bool iz=modo==2.&&Z>1.5;if(iz)Z-=2.;vec3 n=normalize(vN);if(!gl_FrontFacing)n=-n;
float d=dot(n,modo==2.?normalize(vec3(.66,.10,.74)):normalize(vec3(.55,.52,.65)));d-=1.6*max(0.,-vA-um2);float U=um;float sb=(vU.x-5.)*.1;bool ca=modo==4.&&vU.x>2.&&vU.x<9.;if(ca)U=-2.;if(modo==1.)U=-.45;if(modo==5.&&vU.x<5.){float k=(Z-1.05)/.075,j=(Z-1.185)/.045,s=.116-.010*exp(-k*k)+.026*exp(-j*j);U=mix(-2.,.28,smoothstep(s-.038,s,abs(vU.x-.5)));}   // s: costura lateral
if(modo==5.&&vU.x>5.&&vU.x<15.)U=.28;if(modo==4.&&vU.x>20.)U=mix(um,-.2,Z);if(modo==2.&&vU.x<5.)U=mix(U,-2.,(1.-smoothstep(.085,.125,vU.x))*smoothstep(.72,.80,Z)*step(.15,n.z));float w=fwidth(d)*1.2+.012;
vec3 c=mix(c2,c1,smoothstep(U-w,U+w,d));if(modo!=4.)c=mix(c,c0,smoothstep(.9-w*3.,.9+w*3.,d)*.35);
if(modo==1.){float f=1.-vU.y,x=abs(fract(vU.x+.5)-.5),a=fwidth(vU.x),g=mix(.004,.030,smoothstep(.45,1.05,f));c=mix(c*.80,c*1.12,smoothstep(.1,.95,f));c*=mix(.62,1.22,smoothstep(.05,.42,x));
 c=mix(mix(c,cl,.95*smoothstep(.52,.90,f)*(1.-smoothstep(4.6,6.,abs(vU.x)))),c,smoothstep(g,g+a*1.4,x));}
if(modo==2.){float z=Z,b=min(fwidth(z),.01)*1.3;c=mix(c,c1*.72,smoothstep(-b,b,z-(vU.x<5.?.939+.3*vU.x*vU.x:.944)));
 if(vU.x<5.){vec2 r=vec2(vU.x,z)-vec2(.139,.492);float t=atan(r.x,-r.y),l=abs(length(r)-.040)-.0052*max(0.,1.-abs(t)/.75);if(abs(t)<.75)c=mix(c2,c,smoothstep(0.,b,l));
  float q=.758+20.*vU.x*vU.x,m=min(q-z,z-q+.018*(1.-vU.x*vU.x/.0008));c=mix(c,c2,smoothstep(0.,b,m)*step(.30,n.z));}}
if(ca){float b=fwidth(sb)*1.3,z=1.-vU.y,e=fwidth(z)*1.3;c=mix(c,c2,smoothstep(0.,b,sb)*(1.-smoothstep(-e,0.,z)));}
if(modo==5.&&vU.x<5.){float x=vU.x-.5,a=abs(x),z=1.-vU.y,S=1.100+10.*(a-.068)*(a-.068),t=.013*smoothstep(.024,.062,a)*(1.-smoothstep(.095,.125,a)),k=min(z-S,S+t-z),b=fwidth(z)*1.3;c=mix(c,c2,smoothstep(0.,b,k));}
if(modo==5.){float b=fwidth(vR.x)*1.2;c=mix(mix(c2*.55,c2,smoothstep(U-w,U+w,d)),c,smoothstep(.40-b,.40+b,vR.x));}   // ribete de 4 mm, igual en escote y sisas
if(modo==4.&&vU.x>20.){float x=abs(vU.x-30.),a=fwidth(x);c=mix(c,c2,smoothstep(.80-a,.80+a,x));}
if(modo==3.){float q=vU.x,z=1.-vU.y,s=smoothstep(U-w,U+w,d);
 float g=min(.016+.25*(.088-z)/.062-q,z-.026),a=fwidth(g);c=mix(c,mix(o2,o1,s),smoothstep(-a,a,g));
 float u=z-(.017+max(0.,q-.7)*.03),b=fwidth(u);c=mix(mix(vec3(.006,.010,.02),vec3(.012,.02,.038),s),c,smoothstep(-b,b,u));}
if(vR.y>.001&&(modo==4.||modo==2.)){float a=clamp(vM/5.,0.,1.),k=vR.y*(1.+.9*a)-abs(vR.x),b=fwidth(vR.x)*1.2;c=mix(c,c2,(modo==4.?.55+.35*a:.7+.3*a)*smoothstep(-b,b,k));}   // sombras de musculo (tono.py)
if(modo==2.){float bp=fwidth(Z)*1.2;c=mix(mix(c2,c1,.35),c,smoothstep(-bp,bp,Z-.183));float lx=abs(vN.x),d1=max(abs(Z-.62)-.055,.62-lx),b1=fwidth(d1)*1.2;c=mix(c1*.90,c,smoothstep(-b1,b1,d1));float d2=max(abs(Z-.672)-.006,.62-lx);c=mix(c2,c,smoothstep(-b1,b1,d2));}
if(modo==4.&&vU.x<20.&&vO.z<0.&&vO.y>1.135&&vO.y<1.26){   // borde de la escapula: solo oscurece donde da la luz
 float t=sin((vO.y-1.135)/.125*3.14159),x=abs(vO.x),q=fwidth(x);c=mix(mix(c,c2,.75),c,smoothstep(-q,q,abs(x-(.088-.020*t))-.0036*t));}
if(modo==3.){   // zapatilla de monte: puntera de goma, entresuela clara y tacos
 float z=1.-vU.y,q=vU.x,k=smoothstep(U-w,U+w,d),b=fwidth(z);vec3 g=mix(vec3(.030,.026,.020),vec3(.060,.052,.040),k),cr=mix(c2,c0,k)*1.12;
 float pu=min(q-.80,.050+.10*(q-.80)-z),bp=fwidth(pu);c=mix(c,g,smoothstep(-bp,bp,pu));
 c=mix(cr,c,smoothstep(-b,b,z-.031));c=mix(g,c,smoothstep(-b,b,z-.017));
 float ta=abs(fract(q*13.)-.5)-.30,bt=fwidth(q*13.);c=mix(c,vec3(.004),(1.-smoothstep(-b,b,z-.0085))*smoothstep(-bt,bt,ta));}
gl_FragColor=vec4(c,1.);
#include <colorspace_fragment>
}`
export const HEAD_VERTEX = `varying vec3 vN,vP;varying vec2 vU;varying float vA;varying vec3 vX,vY,vF;
#include <common>
#include <morphtarget_pars_vertex>
#include <shadowmap_pars_vertex>
#include <skinning_pars_vertex>
void main(){vU=uv;vP=position;
#include <beginnormal_vertex>
#include <skinbase_vertex>
#include <skinnormal_vertex>
#include <defaultnormal_vertex>
#include <begin_vertex>
#include <morphtarget_vertex>
#include <skinning_vertex>
#include <project_vertex>
#include <worldpos_vertex>
#include <shadowmap_vertex>
vX=normalize(normalMatrix*vec3(1.,0.,0.));vY=normalize(normalMatrix*vec3(0.,1.,0.));vF=normalize(normalMatrix*vec3(0.,0.,1.));vN=normalize(transformedNormal);
#ifdef USE_SKINNING
vF=vN;
#endif
vA=normalize(mat3(modelMatrix)*objectNormal).y;}`
export const HEAD_FRAGMENT = `uniform vec3 c0,c1,c2;uniform vec3 cr;uniform float um,modo,nt,pn;varying vec3 vN,vP;varying vec2 vU;varying float vA;varying vec3 vX,vY,vF;
#include <common>
#include <packing>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
void main(){vec3 n=normalize(vN),L=normalize(vec3(.55,.52,.65));if(!gl_FrontFacing)n=-n;float x=abs(vU.x),h=vU.y-.335,Z=abs(modo)<.5?smoothstep(.19,.14,x)*smoothstep(-.19,-.13,h)*smoothstep(.26,.20,h):0.;n=normalize(mix(n,vF,Z));float d=dot(n,L),w=fwidth(d)*1.2+.012,s=smoothstep(um-w,um+w,d);
float m=smoothstep(.25,.75,getShadowMask());if(modo>.5)m=mix(1.,m,.75);m=mix(m,1.,max(Z,abs(modo)<.5?step(x,5.)*smoothstep(.30,.33,vU.y):0.));s*=m;vec3 c=mix(c2,c1,s);
if(pn>.5){float e=fwidth(h)+.0015,t=clamp(h/.175,0.,1.),dn=mix(.017,.012,t),fu=mix(.062,.010,pow(t,.55));   // nariz: dos planos dibujados, lado y base
float la=smoothstep(dn-e,dn+e,x)*smoothstep(fu+e,fu-e,x)*smoothstep(-.012-e,-.012+e,h-.35*max(0.,x-.045)),lu=dot(normalize(sign(vU.x)*vX*.8+vF*.6),L);
float q=x/.050,ba=smoothstep(-.026*(1.-q*q)-e,-.026*(1.-q*q)+e,h)*smoothstep(-.006+e,-.006-e,h-.008*q*q)*step(q,1.);
c=mix(c,mix(c2,c1,.40),s*la*smoothstep(.62,.34,lu));c=mix(c,mix(c2,c1,.22),s*ba*smoothstep(.35,.05,dot(-vY,L)));}

if(modo<-.5){vec2 p=vU;float e=fwidth(p.x)*1.5,A=length((p-vec2(.10,.10))/vec2(.60,.62))-1.,B=length((p-vec2(-.16,-.04))/vec2(.62,.62))-1.;c=mix(c,mix(c2,c1,.35),s*smoothstep(e,-e,A)*smoothstep(-e,e,B));}
if(modo>.5){float x=abs(fract(vU.x)-.5)*2.,a=fwidth(vU.x)*2.;float r=smoothstep(.98,.55,x);c*=mix(.66,1.12,r);c=mix(c,c0*1.25,s*.55*smoothstep(.34,.10,abs(x-.30))*smoothstep(.45,.75,d));if(nt>.5)c=mix(c,cr*mix(.55,1.,s),smoothstep(.93-a,.93+a,x)*(1.-smoothstep(.04,.34,vU.y)));}
gl_FragColor=vec4(c,1.);
#include <colorspace_fragment>
}`
