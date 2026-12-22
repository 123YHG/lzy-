#version 300 es
precision highp float;
precision highp sampler2D;
in vec2 vUv;
out vec4 fragColor;
uniform sampler2D uTable,uDust,uSky;
uniform vec2 uSize,uCenter;
uniform float uScale,uAz,uEl,uRoll,uTime,uCurve;
const float PI=3.1415926536, TAU=6.283185307, CRIT=2.598076211;
float sat(float a){return clamp(a,0.,1.);}
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
float grit(vec2 p,float level){return textureLod(uDust,p/512.,max(0.,level)).r;}

float noise2(vec2 p,float ld){
    vec2 f=fract(p);
    return grit(floor(p)+f*f*(3.-2.*f)+.5, ld);
}
// A fixed angular winding runs periodically around the disc. The matter
// moves faster toward the centre. Each octave has its own transport speed.

vec3 disc(float r,vec3 p,float order,float incidence,float px,float dop,out float alpha){
    alpha=0.;
    if(r<2.22 || r>29.)return vec3(0.);
    float h=log(r/2.3);
    float velocity=pow(3.0/r,1.5);
    float a=atan(p.z,p.x);
    float spin=velocity*(.45*sin(uTime*.38)+1.1);
    vec2 v=rot((.27*uTime)+spin)*normalize(p.xz+vec2(.000001));
    vec2 w=rot(-.086*uTime+spin*.5)*v;
    float lod=log2(max(px/r,.00002))+.43;
    vec2 uv=vec2(33.*v.x+12.*v.y,h*53.+v.x*2.5+v.y*2.);
    float arm=sin(a*3.0+9.5*h-0.33*uTime+v.x*1.7);
    float lump=noise2(w*3.8+vec2(0.,h*6.),lod+3.);
    float warp=noise2(v*7.0+vec2(h*12.,0.),lod+4.);
    float braid=noise2(uv*vec2(.23,.55)+warp*.9,lod+5.);
    float H=h+.0085*arm+.017*(warp-.5)+.007*(braid-.5);
    float l=H*77.;
    float rb=noise2(vec2(l*.34,31.+.35*v.y),lod+5.);
    float f1=noise2(vec2(l*1.05+v.x*.54,v.y*7.+v.x*3.),lod+6.6);
    float f2=noise2(vec2(l*2.6+.5*f1,v.x*12.+v.y*11.),lod+8.);
    float f3=noise2(vec2(l*5.65+f2,v.y*42.+v.x*12.+h*60.),lod+9.2);
    float f4=grit(vec2(l*14.+f3*2.,v.x*73.+v.y*54.),lod+10.3);
    float f5=grit(vec2(l*31.+f4*1.2,v.x*81.-v.y*123.),lod+11.4);
    float f6=grit(vec2(l*63.,v.x*401.+v.y*213.),lod+12.5);
    float stream=(f1-.5)*1.24+(f2-.5)*1.15+(f3-.5)*1.+(f4-.5)*.84+(f5-.5)*.68+(f6-.5)*.6;
    float clouds=(lump-.5)*1.33+(warp-.5)*1.22+(braid-.5)*1.35+(rb-.5)*1.38;
    float structure=exp(stream*.96+clouds*.71+arm*.16);
    float body=smoothstep(.0,.22,H)*exp(-3.08*H);
    float vein=exp(-abs(H-.155)*23.)*.12+exp(-abs(H-.35)*24.)*.056;
    float edge=smoothstep(.004,.074,H)*(1.-smoothstep(1.2,2.0,H));
    float g=pow(1.0-.36*dop*sqrt(2.9/r),-1.6);
    float flux= (body*2.62+vein+.012)*edge*structure*g;
    float t=sat(1.02-.80*h+.12*dop+.08*clouds+.095*stream);
    vec3 cold=vec3(.82,.16,.036);
    vec3 warm=vec3(1.,.52,.186);
    vec3 hot=vec3(1.00,.914,.71);
    vec3 tint=mix(cold,warm,smoothstep(.0,.54,t));
    tint=mix(tint,hot,smoothstep(.5,1.05,t));
    tint=mix(tint,vec3(.48,.77,1.5),.85*smoothstep(.79,1.23,t+.21*dop));
    // Grazing lines of sight look through more material.
    flux*=min(1.62,1.0/sqrt(.32+incidence))*(order<.5?1.:.26);
    flux*=mix(1.42,1.,smoothstep(-1.,.6,dop));
    alpha=sat((1.-exp(-flux*1.86))*.87+.13*edge);
    return tint*flux;
}
vec3 sky(vec3 ray,float b,float footprint){
    float lon=atan(ray.x,ray.z);
    float lat=asin(clamp(ray.y,-1.,1.));
    vec2 coord=vec2(lon/TAU,lat/PI)+.5;
    float lod=log2(max(1.,footprint*float(textureSize(uSky,0).y)/PI));
    vec3 s=textureLod(uSky,coord,min(5.,lod*.84)).rgb;
    return s*(1.04+max(s.b,s.r)*1.45);
}
void main(){
    vec2 rel=(vUv-uCenter)*uSize;
    float px=CRIT/uScale;
    vec2 p=rot(-uRoll)*rel*px;
    float b=max(length(p),.0001);
    vec2 dir=p/b;
    float v=abs(uEl)<.0015?.0015:uEl;
    float c=cos(uAz),s=sin(uAz);
    vec3 cam=vec3(s*cos(v),sin(v),-c*cos(v));
    vec3 right=vec3(c,0.,s),up=cross(right,cam);
    vec3 e=right*dir.x+up*dir.y;
    float az=atan(abs(cam.y),-e.y*sign(cam.y));
    // Change the lens strength while retaining a unit absorbing sphere.
    float mass=max(.001,uCurve);
    float crit=max(1.,CRIT*mass);
    float u=b/(b+4.*mass);
    float stride=(1.-1./float(textureSize(uTable,0).x));
    u=u*stride+.5*(1.-stride);
    float base=.5/float(textureSize(uTable,0).y);
    vec4 info=texture(uTable,vec2(u,base+az/(3.*PI)*(1.-2.*base)));
    vec2 skyDir=rot(-atan(b*.127))*info.gb;
    vec3 ray=normalize(cam*skyDir.x+e*skyDir.y);
    float foot=max(length(dFdx(ray)),length(dFdy(ray)));
    float visible=smoothstep(-px*.6,px*.6,b-crit);
    vec3 bg=visible*sky(ray,b,foot);
    vec3 contact=cam*cos(az)+e*sin(az);
    float dop=dir.x*cos(v);
    float inc=abs(sin(v));
    float magnify=1./max(.04,abs(b-crit));
    
    vec3 col=bg;
    // The far side is seen again through successively thinner images.
    for(int i=2;i>=0;--i){
        
        float ord=float(i);
        float a=az+ord*PI;
        float invR=i==0?info.x:textureLod(uTable,vec2(u,base+a/(3.*PI)*(1.-2.*base)),0.).x;
        
        invR/=mass;
        if(b<1. && a>1.5708)continue;
        if(invR<.0344 || invR>.455)continue;
        float r=1./invR;
        float blend;
        float footprint=i==0 ? px * mix(min(21.,.61/max(.022,inc)),2.45,smoothstep(.1,1.68,a)) : px * max(9.,magnify*3.);
        vec3 light=disc(r,(i==1?-1.:1.)*contact,ord,inc,footprint,dop,blend);
        if(i==0) {
            float fading=mix(smoothstep(0.,.028,inc),1.,smoothstep(.5,1.6,az));
            blend*=fading; light*=fading;
        }
        light*=i==0?mix(1.9,.74,smoothstep(.38,2.12,az)):1.;
        col=col*(1.-blend)+light;
    }
    float ring=abs(b-crit);
    float aa=max(.0035,px*.8);
    float hot=exp(-ring/aa)*min(1.,.012/aa)*1.08+exp(-ring/.053)*.25+exp(-ring/.214)*.052;
    col+=hot*smoothstep(.36,.60,uCurve)*mix(vec3(1.,.65,.29),vec3(1.04,.94,.76),.47+.42*dop);
    float band=abs(p.y)/(.072+abs(p.x)*inc);
    float kick=exp(-abs(p.y)*10.)*exp(-.22*b);
    col+=vec3(1.,.64,.29)*(.028*exp(-band*1.35)*smoothstep(.6,2.7,b)+kick*.035*exp(-inc*28.));
    float flare=exp(-2.3*abs(p.y+b*inc))*exp(-.4*length(vec2(p.x-1.6,p.y*2.)));
    col+=vec3(.14,.095,.038)*flare*exp(-inc*4.);
    col*=1.07;
    fragColor=vec4(sqrt(clamp(col,0.,12.)/12.),1.);
}
