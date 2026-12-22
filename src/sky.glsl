#version 300 es
precision highp float;
precision highp int;

in vec2 vUv;
out vec4 fragColor;

const float PI = 3.14159265359;
const float DUST_LIGHT = 1.38;
const float STAR_LIGHT = 1.50;
const vec3 STEEL = vec3(0.43, 0.68, 0.98);
const vec3 OCHRE = vec3(1.0, 0.74, 0.46);

vec4 random4(uvec4 h) {
    h = (h ^ (h >> 16u)) * 0x7feb352du;
    h = (h ^ (h >> 15u)) * 0x846ca68bu;
    return vec4(h ^ (h >> 16u)) * (1.0 / 4294967296.0);
}

// Interpolate two planes of a 3D lattice. All dust follows the unit sphere.
float latticeNoise(vec3 p) {
    uvec3 i = uvec3(ivec3(floor(p)));
    vec3 f = fract(p);
    f = f*f*(3.0 - 2.0*f);
    uint k = i.x + 15731u*i.y + 789221u*i.z;
    uvec4 h = k + uvec4(0u, 1u, 15731u, 15732u);
    vec4 v = mix(random4(h), random4(h + 789221u), f.z);
    vec2 b = mix(v.xy, v.zw, f.y);
    return 2.0*mix(b.x, b.y, f.x) - 1.0;
}

float clouds(vec3 p) {
    const mat3 turn = mat3(0.00, 0.80, 0.60, -0.80, 0.36, -0.48, -0.60, -0.48, 0.64);
    float s = 0.0, a = 0.72;
    for (int i = 0; i < 6; ++i) {
        s += a*latticeNoise(p);
        p = turn*p*2.07 + 13.4;
        a *= 0.66;
    }
    return s;
}

float bell(float x) { return exp2(-x*x); }
float patchLight(vec3 offset, float falloff) { return exp2(-falloff*dot(offset, offset)); }

// Integer columns wrap at the meridian. Shorter polar rows keep the angular
// density steady. A separate horizontal offset per row breaks up alignments.
vec3 stars(vec2 uv, float rows, float chance, float peak, float scale) {
    float y = uv.y*rows;
    float row = min(floor(y), rows-1.0);
    float cols = max(1.0, floor(2.0*rows*sin(PI*(row+0.5)/rows) + 0.5));
    float x = uv.x*cols + fract(row*0.61803399);
    uint id = uint(mod(floor(x), cols)) + uint(row)*8191u + uint(rows)*971239u;
    vec4 r = random4(id + uvec4(0u, 199u, 3371u, 9157u));
    if (r.z > chance) return vec3(0.0);

    vec2 p = (vec2(fract(x), y-row) - 0.5 - (r.xy-0.5)*0.62) * (2048.0*scale/rows);
    float d2 = dot(p,p);
    float t = fract(r.w*147.7);
    vec3 tint = mix(vec3(0.60, 0.78, 1.0), vec3(1.0), smoothstep(0.0, 0.66, t));
    tint = mix(tint, vec3(1.0, 0.68, 0.40), smoothstep(0.72, 1.0, t));
    float light = peak*(0.18 + 0.82*pow(r.w, 4.0));
    float core = exp2(-d2/(0.22 + 0.18*light));
    float rays = bell(p.x*2.4) + bell(p.y*2.4);
    float flare = smoothstep(0.56, 1.24, light)
                * (0.12*exp2(-0.38*d2) + 0.066*rays*exp2(-0.09*d2));
    return tint*(light*core + flare);
}

void main() {
    vec2 a = (vUv-0.5)*vec2(2.0*PI, PI);
    vec3 d = vec3(cos(a.y)*sin(a.x), sin(a.y), cos(a.y)*cos(a.x));
    vec3 g = vec3(mat2(0.917, -0.399, 0.399, 0.917)*d.xy, d.z);
    float east = patchLight(d - vec3(0.445, 0.223, 0.867), 17.0);
    float west = patchLight(d - vec3(-0.54, -0.20, 0.818), 20.0);
    float rim = patchLight(d - vec3(-0.535, 0.233, 0.812), 33.0);

    vec3 p = g*vec3(4.2, 7.0, 4.2) + vec3(5.8, -1.7, 4.9);
    vec3 warp = vec3(latticeNoise(p), latticeNoise(p+48.2), latticeNoise(p-31.1));
    warp += 0.42*vec3(latticeNoise(3.1*p+7.6), latticeNoise(3.1*p), latticeNoise(3.1*p-5.1));
    float gas = clouds(2.2*p + 0.78*warp);
    float veil = clouds(3.9*p - 1.15*warp + 15.8);
    float threads = clouds(p*vec3(2.6, 6.9, 3.7) + 1.83*warp + gas);
    float grain = latticeNoise(d*384.0);

    float h = g.y - 0.026*g.z + 0.053*warp.x + 0.021*gas;
    float halo = bell(h/0.191);
    float spine = bell((h + 0.032*veil)/(0.054 + 0.034*east));
    float lane = bell((h - 0.022 + 0.052*veil + 0.013*threads)/0.018);
    float opacity = smoothstep(-0.24, 0.54, veil + 0.34*threads);
    float transmission = (1.0 - 0.78*lane)*(1.0 - 0.76*opacity);
    float strand = exp2(-9.0*abs(threads + 0.5*veil + 0.11));
    float mist = rim*bell((d.y + 0.33*d.x - 0.055 + 0.066*warp.y + 0.032*threads)/0.075);
    float band = (0.24*halo + 0.76*spine)*(0.39 + 0.78*east + 0.45*west);
    float mass = (band + 0.49*mist)*transmission;
    float emission = mass*(0.157 + 0.060*strand)*exp2(1.36*gas + 0.53*threads + 0.16*grain);
    float warm = smoothstep(0.04, 0.90, 0.64*west + 0.38*mist + 0.43*warp.z + 0.38*veil);
    vec3 sky = vec3(0.005, 0.009, 0.017) + vec3(0.003, 0.006, 0.009)*(gas + 0.22*grain);
    sky += DUST_LIGHT*(mix(STEEL, OCHRE, warm)*emission
         + vec3(0.016, 0.032, 0.042)*halo*transmission*(0.66 + 0.5*gas));

    float density = clamp(mass*(1.0 + 0.65*gas), 0.0, 1.0);
    float scale = clamp(inversesqrt(2048.0*abs(dFdy(vUv.y))), 0.5, 1.0);
    vec3 points = stars(vUv, floor(401.0*scale), 0.115 + 0.56*density, 0.31, scale)
                + stars(vUv, floor(203.0*scale), 0.165 + 0.36*density, 0.65, scale)
                + stars(vUv, floor( 89.0*scale), 0.143 + 0.12*density, 1.32, scale);
    fragColor = vec4(clamp(sky + STAR_LIGHT*points, 0.0, 1.0), 1.0);
}
