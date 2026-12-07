/* ---- Shaders ------------------------------------------------ */
const GLSL_HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
`;
// The plate itself. Everything (particles and surfaces) reads the same field.
const GLSL_FIELD = `
uniform int u_shape, u_fam, u_nmix;
uniform float u_n, u_m, u_edge, u_harm, u_symN, u_wtime, u_warp, u_wscale, u_sgn, u_wa, u_wb, u_ph1, u_ph2, u_R, u_fill;
uniform vec2 u_ext, u_ms;          // plate half-extents; per-axis mode scale (keeps cells square when the plate fills a wide/tall frame)
uniform vec4 u_mix[6];             // organic patterns: (d-n, d-m, amplitude, phase/sign)
const float PI = 3.14159265;
float sqt(float a, float b, vec2 q, float e){ return cos(a*u_ms.x*PI*q.x - e)*cos(b*u_ms.y*PI*q.y - e); }
float circm(float nn, float kr, float r, float th, float e){
  float x = max(kr*r, 0.9);
  float env = clamp(x/(0.55*nn + 1.1), 0., 1.); env = env*env*(3. - 2.*env);   // J_n(0)=0: fade the centre for higher orders
  return cos(x - nn*PI*0.5 - PI*0.25 + e)*cos(nn*th)*1.5/sqrt(x)*env;
}
float krOf(float nn, float m){ return (m*0.3 + nn*0.5 + 0.25)*PI; }
float circmix(float x, float m, float r, float th, float e){
  float a = floor(x), t = x - a;
  return mix(circm(a, krOf(a, m), r, th, e), circm(a + 1., krOf(a + 1., m), r, th, e), t);
}
float ringm(float k, vec2 p, float ph){
  float s = 0.;
  for (int i = 0; i < 12; i++){ if (float(i) >= u_symN) break; float a = float(i)*PI/u_symN; s += cos(k*dot(vec2(cos(a), sin(a)), p) + ph); }
  return s*1.6/u_symN;
}
vec2 warpP(vec2 p){
  if (u_warp <= 0.) return p;
  float t = u_wtime, s = u_wscale;
  return p + u_warp*0.12*vec2(sin(p.y*s + t*1.3) + 0.5*sin(p.x*s*1.7 - t), sin(p.x*s*1.1 - t*0.9) + 0.5*sin(p.y*s*1.9 + t*1.1));
}
float field(vec2 p){
  p = warpP(p);
  float f, e = u_edge*1.5708;
  if (u_shape == 0){
    vec2 q = (p/u_ext + 1.)*.5;
    float n = u_n, m = u_m;
    if (u_fam == 0){                                   // classic: the symmetric / antisymmetric pair of cosine products
      f = .5*(sqt(n, m, q, e) + u_sgn*sqt(m, n, q, e));
      if (u_harm > 0.) f += u_harm*.35*(sqt(n + 2., m + 1., q, e) + u_sgn*sqt(m + 1., n + 2., q, e));
    } else if (u_fam == 1){                            // wavy parallel lines
      f = cos(m*u_ms.y*PI*q.y - e + u_wa*sin(n*u_ms.x*PI*q.x + u_ph1));
      if (u_harm > 0.) f += u_harm*.5*cos((m + 2.)*u_ms.y*PI*q.y + u_wa*sin((n + 1.)*u_ms.x*PI*q.x + u_ph2));
    } else if (u_fam == 2){                            // wavy grid: two families of lines crossing
      float A = cos(m*u_ms.y*PI*q.y + u_wa*sin(n*.5*u_ms.x*PI*q.x + u_ph1));
      float B = cos(n*u_ms.x*PI*q.x + u_wb*sin(m*.5*u_ms.y*PI*q.y + u_ph2));
      f = A*B;
    } else {                                           // organic: several nearby modes superposed
      float s = 0., w = 0.;
      for (int i = 0; i < 6; i++){
        if (i >= u_nmix) break;
        vec4 t = u_mix[i];
        float ni = max(.5, n + t.x), mi = max(.5, m + t.y);
        s += t.z*.5*(sqt(ni, mi, q, e) + (t.w > 0. ? 1. : -1.)*sqt(mi, ni, q, e)); w += t.z*t.z;
      }
      f = s/sqrt(w);
    }
  } else if (u_shape == 1){
    p /= u_R;
    float r = length(p), th = atan(p.y, p.x);
    if (u_fam == 0){                                   // bessel: spokes + rings
      f = circmix(u_n, u_m, r, th, e);
    } else if (u_fam == 1){                            // rings that wobble
      float nn = max(2., u_n);
      float a = floor(nn), t = nn - a;
      float wob = mix(circm(a, krOf(a, u_m*.5), r, th, e), circm(a + 1., krOf(a + 1., u_m*.5), r, th, e), t);
      f = circm(0., krOf(0., u_m), r, th, e) + .35*u_wa*wob;
    } else {                                           // organic
      float s = 0., w = 0.;
      for (int i = 0; i < 6; i++){
        if (i >= u_nmix) break;
        vec4 t = u_mix[i];
        s += t.z*circmix(max(0., u_n + t.x), u_m + t.y, r, th + t.w, e); w += t.z*t.z;
      }
      f = s/sqrt(w);
    }
    if (u_harm > 0.) f += u_harm*.6*circmix(u_n + 2., u_m, r, th, e);
  } else {
    p /= u_R;
    float k1 = u_m*1.7, k2 = u_n*1.7;
    vec2 p2 = p;
    if (u_fam == 1){ float c = cos(u_ph1), sn = sin(u_ph1); p2 = vec2(c*p.x - sn*p.y, sn*p.x + c*p.y); }
    f = .5*(ringm(k1, p, e*2.) + ringm(k2, p2, 0.));
    if (u_harm > 0.) f += u_harm*.4*ringm((u_m + u_n)*1.7, p, 1.);
  }
  return f;
}
vec3 fieldG(vec2 p){
  float e = 0.003;
  float f0 = field(p);
  float fx = field(p + vec2(e, 0.)) - field(p - vec2(e, 0.));
  float fy = field(p + vec2(0., e)) - field(p - vec2(0., e));
  return vec3(f0, fx/(2.*e), fy/(2.*e));
}
float maskSd(vec2 p){ if (u_fill > .5) return -1000.; return u_shape == 0 ? max(abs(p.x) - u_ext.x, abs(p.y) - u_ext.y) : length(p) - u_R; }
float hash21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x*p.y); }
`;

const VS_FULL = GLSL_HEAD + `
out vec2 v_uv;
void main(){ vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); v_uv = p; gl_Position = vec4(p*2. - 1., 0., 1.); }`;

/* Particle physics: grains slide down the gradient of f² toward the nodal lines;
   they're thrown about in proportion to |f| (the plate is moving most at antinodes). */
const FS_UPDATE = GLSL_HEAD + GLSL_FIELD + `
uniform sampler2D u_state, u_orient;     // u_orient: (angle, spin, hop timer, rock phase) per piece — used by the mirror tiles
uniform float u_dt, u_amp, u_jit, u_settle, u_seed, u_loose, u_massK, u_seek, u_bug, u_crawl, u_wander, u_time;
uniform float u_disco, u_spin, u_flip, u_beat, u_hop;
uniform vec2 u_grav;
uniform vec4 u_ptr;
layout(location = 0) out vec4 o;
layout(location = 1) out vec4 o2;
// smooth value noise, and a drifting curl field from it (divergence-free: it stirs without bunching things up)
float vnoise(vec2 p){
  vec2 i = floor(p), f = fract(p), u = f*f*(3. - 2.*f);
  return mix(mix(hash21(i), hash21(i + vec2(1., 0.)), u.x), mix(hash21(i + vec2(0., 1.)), hash21(i + vec2(1., 1.)), u.x), u.y);
}
float swirlN(vec2 p, float t){ return vnoise(p*2.2 + vec2(t*.13, -t*.11)) + .5*vnoise(p*4.7 - vec2(t*.17, t*.07)); }
vec2 curlN(vec2 p, float t){
  float e = .04;
  vec2 c = vec2(swirlN(p + vec2(0., e), t) - swirlN(p - vec2(0., e), t), -(swirlN(p + vec2(e, 0.), t) - swirlN(p - vec2(e, 0.), t)))/(2.*e);
  return c/max(1., length(c));
}
void main(){
  ivec2 id = ivec2(gl_FragCoord.xy);
  vec4 s = texelFetch(u_state, id, 0);
  vec2 p = s.xy, v = s.zw;
  vec3 g = fieldG(p);
  float gg = dot(g.yz, g.yz);
  float k = min(0.0015*u_settle, 0.8/(gg + 1.))*u_dt*60.;
  vec2 step_ = -g.x*g.yz*k*u_seek;                 // seek +1: down the slope to the nodal lines; -1: up it to the antinodes (the middle of each cell)
  vec2 rnd = vec2(hash21(gl_FragCoord.xy + u_seed), hash21(gl_FragCoord.yx*1.7 + u_seed*1.3)) - .5;
  float kick = u_jit*u_amp*clamp(abs(g.x), 0., 1.2);
  if (u_bug > .5){
    // Bugs are alive: they crawl. Herded onto the lines by the plate, they keep walking along them in streams, wander on
    // smooth noise (never white noise: that reads as twitching) and are stirred by a slow curl field. A beat scatters them.
    float rn = hash21(vec2(float(id.x), float(id.y)) + 0.5);
    float rm = hash21(vec2(float(id.y), float(id.x))*1.3 + 7.1);          // the same seed the sprite uses for size
    float glen = sqrt(gg);
    vec2 nrm = g.yz/(glen + 1e-5), tng = vec2(-nrm.y, nrm.x);           // tangent: along the lines of equal f, so along the nodal line itself
    float sd = dot(tng, v), dirS = abs(sd) > 1e-7 ? sign(sd) : (rn < .5 ? -1. : 1.);   // keep going the way it already walks
    float onLine = 1. - smoothstep(.15, .9, abs(g.x));                  // out in a cell it circles loosely; on a line it follows it
    float tw = smoothstep(.02, .3, glen);                               // at a crossing there is no single line: it wanders and picks a branch
    vec2 wn = vec2(vnoise(vec2(rn*97.1, u_time*.8)), vnoise(vec2(rn*53.7 + 11., u_time*.8)))*2. - 1.;
    float spd = u_crawl*.3*mix(1.25, .55, rm*rm*rm)*(.55 + .9*vnoise(vec2(rn*41.3, u_time*.45)));   // plate units/s: small ones scurry, big ones lumber; all pause and surge
    vec2 dir = tng*dirS*tw*mix(.35, 1., onLine) + (curlN(p, u_time)*.6 + wn*.8)*u_wander;
    vec2 tgt = dir*spd*u_dt + step_ + wn*kick*.004*u_dt*60. + rnd*u_hop*.006*u_dt*60. + u_grav*0.0008*u_dt*60.;   // a beat makes them skitter
    v = mix(tgt, v, u_loose*mix(.86, .975, rm*rm));                    // inertia: a big bug carries its momentum round the bends
  } else {
  step_ += rnd*kick*0.05*u_dt*60.*(0.4 + 0.6*clamp(kick, 0., 1.));
  // dance: every grain hops on the beat, wherever it sits (the kick above barely moves grains already on a nodal line),
  // then the plate pulls it back. Bigger grains hop less.
  float hm = 1. - .5*hash21(vec2(float(id.y), float(id.x))*1.3 + 7.1);
  step_ += rnd*u_hop*hm*.016*u_dt*60.;
  if (u_loose > .001){
    // loose: the gradient flow acts as a force on a damped mass, so pieces carry momentum, overshoot the lines and settle slowly
    // mass: a big bead keeps its momentum and rolls on (same size distribution as the sprite); small ones stop quickly
    float rm = hash21(vec2(float(id.y), float(id.x))*1.3 + 7.1);
    float dmp = u_loose*mix(.93, mix(.86, .975, rm*rm), u_massK);
    v = v*dmp + (step_ + u_grav*0.0008*u_dt*60.)*(1. - dmp);
  } else {
    v = v*0.9 + u_grav*0.0008*u_dt*60.;
  }
  }
  if (u_ptr.z > 0.){
    vec2 d = p - u_ptr.xy; float L = length(d);
    if (L < u_ptr.w){ float w = 1. - L/u_ptr.w; v += (d/(L + 1e-4))*u_ptr.z*w*0.02 + rnd*u_ptr.z*w*0.04; }
  }
  if (u_loose > .001 || u_bug > .5) p += v; else p += step_ + v;
  if (u_fill > .5){
    // an infinite plate: leaving the frame means coming back as the mirror image (the pattern is mirror-symmetric across its edges),
    // so pieces bounce with no loss and never pile up against a wall
    if (u_shape == 0){
      if (abs(p.x) > u_ext.x){ p.x = sign(p.x)*(2.*u_ext.x - abs(p.x)); v.x = -v.x; }
      if (abs(p.y) > u_ext.y){ p.y = sign(p.y)*(2.*u_ext.y - abs(p.y)); v.y = -v.y; }
      p = clamp(p, -u_ext, u_ext);
    } else {
      float r = length(p);
      if (r > u_R){ vec2 nr = p/r; p = nr*max(2.*u_R - r, 0.); v -= 2.*dot(v, nr)*nr; }
    }
  } else if (u_shape == 0){
    if (abs(p.x) > u_ext.x){ p.x = sign(p.x)*u_ext.x; v.x *= -0.3; }
    if (abs(p.y) > u_ext.y){ p.y = sign(p.y)*u_ext.y; v.y *= -0.3; }
  } else {
    float r = length(p); if (r > u_R){ p *= u_R/r; v *= 0.3; }
  }
  vec4 ori = texelFetch(u_orient, id, 0);
  if (u_disco > .5){
    // A mirror tile is a rigid body. It turns as it skids (it drags on an off-centre point), squares up to the line once it comes to rest
    // there, rocks on its own rhythm, and a beat can throw it up so it hops, turns and lands.
    float rn = hash21(vec2(float(id.x), float(id.y)) + 0.5);
    float h1 = hash21(vec2(rn*17.3, 3.1)), h2 = hash21(vec2(rn*5.9, 8.7));
    float sp = length(v)/max(u_dt, 1e-3);                                 // plate units per second
    float glen = length(g.yz); vec2 tng = vec2(-g.z, g.y)/(glen + 1e-5);
    float rest = (1. - smoothstep(.1, .6, abs(g.x)))*smoothstep(.02, .3, glen)*(1. - smoothstep(.03, .3, sp));
    float w = ori.y;
    w += (h1*2. - 1.)*sp*u_spin*40.*u_dt;
    w += -sin(4.*(ori.x - atan(tng.y, tng.x) - (h2 - .5)*.35))*16.*rest*u_dt;   // sin 4x: any of the four edges may lie along the line; each lands a little askew
    w *= exp(-u_dt*(2.5 + 7.*rest));                                      // friction, more of it once settled
    float z = max(ori.z - u_dt*2.2, 0.);                                  // hop timer: 1 at take-off, 0 when landed
    if (u_beat > .7 && z < .05 && hash21(vec2(rn*31.7, floor(u_time*10.))) < u_flip*.14*(.3 + .7*clamp(abs(g.x)*2., 0., 1.))){
      z = 1.; w += (h2 - .5)*30.; v += (vec2(h1, h2) - .5)*.004;          // the antinodes throw hardest
    }
    ori = vec4(mod(ori.x + w*u_dt, 6.2832), w, z, ori.w + u_dt*(3.8 + 9.*h2));
  }
  o = vec4(p, v); o2 = ori;
}`;

