const railVertexShader = `
#ifdef INSPECT_ASSEMBLY
uniform vec3 cutNormal;
uniform float cutLimit;
varying float cutDepth;
#endif
attribute vec3 finish;
attribute vec3 albedo;
attribute float cavity;
attribute vec3 origin;
varying vec3 co, N, pt, wo, fini, lc;
varying float role;attribute float partRole;
varying float shadow;
void main(){
#ifdef INSPECT_ASSEMBLY
 cutDepth=dot(cutNormal,(modelMatrix*vec4(position,1.)).xyz)-cutLimit;
#endif
 co=albedo; fini=finish; pt=position; N=normal; lc=origin;
 shadow=cavity;role=partRole;
 wo=vec3(modelViewMatrix[0][2],modelViewMatrix[1][2],modelViewMatrix[2][2]);
 if(!isOrthographic) wo=-(modelViewMatrix*vec4(position,1.)).xyz*mat3(modelViewMatrix);
 gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`;

const railFragmentShader = `
#ifdef INSPECT_ASSEMBLY
uniform float shellAlpha;
varying float cutDepth;
#endif
uniform float chosen,shine,lum,turn,ambient,textureOn,aoMix;
uniform sampler2D atlas;varying float role;
varying vec3 co,N,pt,wo,fini,lc;
varying float shadow;
const float PI=3.14159265359;
float sat(float x){return clamp(x,0.,1.);}
float fifth(float x){float xx=x*x;return xx*xx*x;}
float hash(vec3 p){
 p=fract(p*vec3(.11369,.13787,.15973));
 p+=dot(p,p.yzx+31.32);
 return fract((p.x+p.y)*p.z);
}
float noise3(vec3 p){
 vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
 mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z)-.5;
}
vec3 env(vec3 d,float lod){
 float u=.5-(atan(d.y,d.x)+turn)/(2.*PI);
 float v=.5-asin(clamp(d.z,-1.,1.))/PI;
 vec3 t=textureLod(atlas,vec2(u,v),lod).rgb;
 return t*t*12.;
}
vec3 rectLight(vec3 n,vec3 V,vec3 L,vec3 f0,float rough,float radius){
 vec3 h=normalize(V+L);
 float nl=sat(dot(n,L)),nh=sat(dot(n,h)),nv=max(.032,dot(n,V)),lh=sat(dot(h,L));
 float a=rough*rough+radius, a2=a*a;
 float t=(nh*a2-nh)*nh+1.;
 float D=a2/(PI*t*t);
 float k=.5*a;
 float G=.25/((nv*(1.-k)+k)*(nl*(1.-k)+k));
 return nl*D*G*mix(f0,vec3(1.),fifth(1.-lh));
}
void main(){
#ifdef INSPECT_ASSEMBLY
 float edgeWidth=max(0.000001,fwidth(cutDepth));
 if(cutDepth>0.) discard;
#endif
 int mid=int(floor(fini.z*255.+.5));
 int kind=int(role*255.+.5);
 bool glass=mid==30||mid==3;
 bool lens=mid==27;
 bool mask=mid==21;
 bool enamel=mid==25||mid==9||mid==19||mid==18||mid==22;
 bool rust=mid==13||mid==23||mid==11;
 bool isCast=rust||mid==14;
 bool brushed=fini.x>.59&&!isCast;
 bool rubber=mid==2||mid==7||mid==12||mid==26;
 vec3 V=normalize(wo);
 vec3 n=normalize(N+vec3(0.,0.,.000001));
 if(dot(n,V)<0.)n=-n;
 float pixel=max(length(dFdx(pt)),length(dFdy(pt)));
 float detail=textureOn*(1.-smoothstep(.0004,.009,pixel));
 float grain=(hash(floor(pt*1650.))-.5)*detail;
 float wear=(noise3(pt*6.3)*.52+noise3(pt*55.)*.31+noise3(pt*324.)*.41)*textureOn;
 float scratch=0.;
 if(brushed)scratch=detail*(noise3(pt*vec3(4.,510.,975.))+.46*noise3(pt*vec3(3.,137.,340.)));
 float strength=isCast?.16:brushed?.041:rubber?.052:enamel?.009:.025;
 if(!glass&&!mask&&!lens)n=normalize(n+strength*vec3(grain,wear*.63,grain*.45+scratch*.39));
 float rough=clamp(fini.y+(glass||mask?0.:.107*wear+.12*scratch+.05*grain),.065,.86);
 float metal=fini.x;
 if(glass||mask)metal=.12;
 if(rubber)metal=.027;
 if(enamel)metal=.235;
 vec3 color=co*(1.+(isCast?.265:brushed?.095:enamel?.042:.089)*wear+.124*scratch+.049*grain);
 if(rust)color=mix(color,vec3(.584,.324,.182),smoothstep(.015,.31,wear)*.57);
 if(isCast)color+=vec3(.094,.077,.046)*smoothstep(.18,.42,wear)*sat(3.*(1.-max(max(abs(n.x),abs(n.y)),abs(n.z))));
 float cut=0.;
 if(kind==1||kind==2||kind==3){
  vec3 axis=pt-lc;
  float r=length(axis.xz);
  float facing=smoothstep(.81,.97,abs(n.y));
  float ring=facing*(.5+.5*sin(r*3180.))*detail;
  rough=clamp(rough+.095*(ring-.28),.068,.82);
  color*=1.-.123*ring;
  if(kind==1){
   float valley=1.-smoothstep(.002,.0037,abs(r-.029));
   vec2 key=abs(axis.xz);
   float core=1.-smoothstep(.004,.0053,max(key.x,key.y*.866+key.x*.5));
   cut=sat(.57*valley+.92*core)*facing;
  }
  if(kind==3){
   float valley=1.-smoothstep(.001,.0025,abs(r-.067));
   cut=.37*valley*facing;
  }
 }
 float nv=sat(dot(n,V)),fr=fifth(1.-nv);
 float ao=1.-ambient*aoMix*(1.-shadow)*(glass||mask?.27:enamel?.47:.81);
 vec3 R=reflect(-V,n);
 vec3 c=color*color;
 float a=cos(turn),b=sin(turn);
 vec3 key=normalize(vec3(-.42*a-.72*b,.42*b-.72*a,.73));
 vec3 fill=normalize(vec3(.94*a+.32*b,-.94*b+.32*a,.36));
 float du=sat(dot(key,n)),dv=sat(dot(fill,n));
 vec3 hemi=mix(vec3(.47,.47,.48),vec3(.84,.922,1.01),.5+.5*n.z);
 vec3 irradiance=hemi+vec3(.53,.49,.435)*du+vec3(.185,.239,.286)*dv;
 vec3 diffuse=c*irradiance*(1.-.80*metal)*ao;
 vec3 route=pt;
 vec3 refl=normalize(R+(pt-vec3(0,0,2.2))*vec3(.045,.065,.104));
 float lod=clamp(8.04+log2(max(.005,rough*rough*1.35)),.0,8.91);
 vec3 hdr=env(refl,lod);
 vec3 f0=mix(vec3(rubber?.024:.041),c,metal);
 vec3 f=mix(f0,vec3(1.),fr*.74);
 float specAO=ao*(.42+.58*ao);
 vec3 spec=hdr*f*(.87-.50*rough)*specAO;
 spec+=.32*rectLight(n,V,key,f0,rough,.169)*vec3(1.,.923,.831)*specAO;
 spec+=.185*rectLight(n,V,fill,f0,rough,.102)*vec3(.72,.898,1.)*specAO;
 if(enamel||mask)spec+=env(refl,3.25)*(.02+.16*fr)*specAO;
 if(glass||mask){
   vec3 glassDir=normalize(R+vec3(pt.x*.102,pt.y*.09,pt.z*.265-.368));
   float vert=clamp(.54+.46*glassDir.z,0.,1.);
   vec3 tint=mix(vec3(.58,.78,.873),vec3(.61,.959,.89),vert);
   vec3 pane=env(glassDir,glass?1.10:2.54);
   diffuse=c*(glass?.485:.65)*ao+vec3(.003,.007,.009)*vert;
   spec=(pane*(mask?.029:.054)+vec3(.006,.012,.017)*vert)*tint*(.83+fr*3.6)*specAO;
   if(glass&&abs(n.y)>.86&&pt.z>2.13){
    float dots=(1.-smoothstep(.014,.024,abs(pt.z-3.412)))*(1.-smoothstep(.16,.25,length(fract(pt.xz*95.)-.5)))*detail;
    spec*=1.-.73*dots;
   }
 }
 vec3 rgb=(diffuse+spec*shine)*(1.-cut);
 if(lens){
   float radi=length((pt-lc)-n*dot(pt-lc,n));
   float rings=.5+.5*cos(1530.*radi);
   rgb=vec3(.54,.77,1.)*(.58+1.4*rings*detail+.84*exp(-radi*62.))+.2*hdr;
 }
 rgb*=lum;
 vec3 over=max(rgb-vec3(.64),vec3(0.));
 rgb=min(rgb,vec3(.64))+over/(1.+over/.361);
 vec3 res=sqrt(max(vec3(0.),rgb));
 res=mix(res,vec3(1.,.445,.096),chosen*(.345+.54*fr));
#ifdef INSPECT_ASSEMBLY
 float section=1.-smoothstep(.25,1.65,-cutDepth/edgeWidth);
 gl_FragColor=vec4(mix(res,vec3(1.,.47,.13),section),mix(shellAlpha,1.,section));
#else
 gl_FragColor=vec4(res,1.);
#endif
}`;
