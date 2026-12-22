#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;
uniform sampler2D uScene,uSmall,uMid,uWide,uGlow,uHaze,uMist;
uniform vec2 uSize;
uniform float uExposure,uKinetic;
vec3 blur(sampler2D tex){
    vec2 pixel=.56/vec2(textureSize(tex,0));
    vec2 a=pixel,b=vec2(pixel.x,-pixel.y);
    vec3 c=texture(tex,vUv+a).rgb+texture(tex,vUv-a).rgb+texture(tex,vUv+b).rgb+texture(tex,vUv-b).rgb;
    return .5*c*c;
}
float dither(vec2 v) { return fract(52.982*fract(dot(v,vec2(.06711056,.00583715)))); }
void main(){
    vec2 d=vUv-.5;
    vec3 col=texture(uScene,vUv).rgb;
    col=12.*col*col;
    vec3 local=blur(uSmall)*.185+blur(uMid)*.14+blur(uWide)*.162;
    vec3 medium=blur(uGlow)*.197+blur(uHaze)*.183;
    vec3 far=blur(uMist)*.225;
    col+=local+medium*vec3(1.,.90,.73)+far*vec3(.86,.68,.46);
    col*=uExposure*(1.-.72*dot(d,d));
    col=1.-exp(-col);
    col=pow(max(col,vec3(0.)),vec3(.91,.94,.94));
    col+=vec3(.0015,.003,.006);
    col+=(dither(gl_FragCoord.xy)-.5)*(.008+.016*col.g);
    fragColor=vec4(col,1.);
}
