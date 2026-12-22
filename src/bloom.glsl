#version 300 es
precision highp float;
uniform sampler2D uSource;
uniform int uFirst;
in vec2 vUv;
out vec4 fragColor;
vec3 take(vec2 d){
    vec3 c=texture(uSource,vUv+d).rgb;
    if(uFirst==1) {
       c=c*c*12.;
       c*=smoothstep(.13,1.3,max(c.x,c.z));
       return min(c,vec3(7.0));
    }
    return c*c*8.;
}
void main(){
    vec2 stepUV=1./vec2(textureSize(uSource,0));
    vec2 a=stepUV*vec2(1,1),b=stepUV*vec2(1,-1);
    vec3 half1=take(.78*a)+take(-.78*a)+take(.78*b)+take(-.78*b);
    vec3 half2=take(vec2(stepUV.x,0.)*1.76)+take(vec2(stepUV.x,0.)*-1.76)+take(vec2(0.,stepUV.y)*1.76)+take(vec2(0.,stepUV.y)*-1.76);
    fragColor=vec4(sqrt((half1*.18+half2*.07)/8.),1.);
}
