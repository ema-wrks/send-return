const FS_TRAIL = GLSL_HEAD + `
in vec2 v_uv; out vec4 o;
uniform sampler2D u_scene, u_prev; uniform float u_trail, u_melt, u_ftime, u_zfb;
void main(){
  vec2 pu = v_uv;
  if (u_melt > 0.){
    // melt: the history drips down in columns of different speeds and swells slightly, so trails run like wet paint
    float col = fract(sin(floor(v_uv.x*70.)*12.9898)*43758.5453);
    vec2 d = vec2(sin(v_uv.y*14. + u_ftime*1.3)*.0015, .0015 + col*.0045)*u_melt;
    pu = (v_uv - .5)*(1. - .004*u_melt) + .5 + d;
  }
  if (u_zfb > 0.){                                   // zoom tunnel: the history is pulled in toward the centre and turns a little
    vec2 q = pu - .5; float cz = cos(.012*u_zfb), sz = sin(.012*u_zfb);
    pu = vec2(cz*q.x - sz*q.y, sz*q.x + cz*q.y)*(1. - .025*u_zfb) + .5;
  }
  vec3 a = texture(u_scene, v_uv).rgb, b = texture(u_prev, pu).rgb*u_trail; o = vec4(max(a, b), 1.); }`;

const FS_BLUR = GLSL_HEAD + `
in vec2 v_uv; out vec4 o;
uniform sampler2D u_tex; uniform vec2 u_dir; uniform float u_thresh;
void main(){
  float w[5] = float[5](.2270270, .1945946, .1216216, .0540540, .0162162);
  vec3 c0 = texture(u_tex, v_uv).rgb;
  if (u_thresh > 0.) c0 = max(c0 - u_thresh, 0.);
  vec3 c = c0*w[0];
  for (int i = 1; i < 5; i++){
    vec3 a = texture(u_tex, v_uv + u_dir*float(i)).rgb, b = texture(u_tex, v_uv - u_dir*float(i)).rgb;
    if (u_thresh > 0.){ a = max(a - u_thresh, 0.); b = max(b - u_thresh, 0.); }
    c += (a + b)*w[i];
  }
  o = vec4(c, 1.);
}`;

const FS_FINAL = GLSL_HEAD + `
in vec2 v_uv; out vec4 o;
uniform sampler2D u_tex, u_bloomA, u_bloomB;
uniform float u_bloom, u_chroma, u_grain, u_vig, u_exposure, u_time; uniform vec2 u_res;
// filters
uniform float u_liquid, u_lscale, u_ltime, u_disp, u_prism, u_irid, u_psyche, u_ptime; uniform vec3 u_shake;
uniform float u_kal, u_mir, u_mos, u_half, u_post, u_glitch, u_strobe, u_gmap, u_fbeat; uniform vec3 u_pal[5];
float h(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3. - 2.*f);
  return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1)), f.x), f.y); }
float fbm(vec2 p){ float s = 0., a = .5; for (int i = 0; i < 3; i++){ s += a*vn(p); p = p*2.03 + vec2(1.7, 9.2); a *= .5; } return s/.875; }
vec3 cospal(float t){ return .5 + .5*cos(6.28318*(t + vec3(0., .33, .67))); }
vec3 spec(float t){ return clamp(vec3(1.5 - abs(4.*t - 3.), 1.5 - abs(4.*t - 2.), 1.5 - abs(4.*t - 1.)), 0., 1.); }
const vec3 LW = vec3(.299, .587, .114);
// luminance averaged over a ~3px ring: colour decisions use this, so hue varies smoothly across a line
// instead of flipping grain by grain (that per-pixel flipping is what reads as low-res)
float lumS(vec2 p){ vec2 r = 3./u_res; float s = dot(texture(u_tex, p).rgb, LW)*.2;
  for (int i = 0; i < 8; i++){ float a = float(i)*.7854; s += dot(texture(u_tex, p + r*vec2(cos(a), sin(a))).rgb, LW)*.1; } return s; }
float ign(vec2 p){ return fract(52.9829189*fract(dot(p, vec2(.06711056, .00583715)))); }   // interleaved gradient noise, for dithering
void main(){
  float asp = u_res.x/u_res.y;
  // shake + liquid both push the image around, so zoom in a touch to keep the frame edges out of view
  vec2 uv = v_uv;
  // mirror: fold the frame onto itself (1 sides, 2 top-bottom, 3 both)
  if (u_mir > .5){ if (u_mir < 1.5 || u_mir > 2.5) uv.x = .5 - abs(uv.x - .5); if (u_mir > 1.5) uv.y = .5 - abs(uv.y - .5); }
  // kaleidoscope: wedges of the frame mirrored round the centre, turning slowly
  if (u_kal > .5){
    vec2 kp = (uv - .5)*vec2(asp, 1.); float kr = length(kp), seg = 6.28318/u_kal;
    float ka = mod(atan(kp.y, kp.x) + u_ptime*.15, seg); ka = abs(ka - seg*.5);
    uv = vec2(cos(ka), sin(ka))*kr/vec2(asp, 1.) + .5;
  }
  // VHS glitch: bands of lines tear sideways, more on the beat
  if (u_glitch > 0.){
    float band = floor(uv.y*48.), tq = floor(u_time*14.);
    float hb = h(vec2(band, tq));
    if (hb < .08*u_glitch*(1. + 3.*u_fbeat)) uv.x += (h(vec2(band + 7., tq)) - .5)*.12*u_glitch;
    uv.x += sin(uv.y*900. + u_time*40.)*.0006*u_glitch;
  }
  // mosaic: chunkier on the beat
  if (u_mos > 0.){ vec2 bs = vec2(mix(2., 48., u_mos*u_mos)*(1. + .6*u_fbeat))/u_res; uv = (floor(uv/bs) + .5)*bs; }
  uv = (uv - .5)*(1. - u_shake.z - u_liquid*.1) + .5 + u_shake.xy;
  if (u_liquid > 0.){
    // twice domain-warped noise: a slow, molten flow field
    vec2 q = vec2((uv.x - .5)*asp, uv.y - .5)*u_lscale;
    vec2 w = vec2(fbm(q + vec2(0., u_ltime)), fbm(q + vec2(5.2, 1.3) - vec2(u_ltime*.7, 0.)));
    w = vec2(fbm(q + 3.*w + vec2(1.7, 9.2) + u_ltime*.3), fbm(q + 3.*w + vec2(8.3, 2.8) - u_ltime*.2));
    uv += (w - .5)*u_liquid*vec2(.2/asp, .2);
  }
  vec2 c = uv - .5;
  vec2 off = c*u_chroma*.03;
  vec3 col = vec3(texture(u_tex, uv + off).r, texture(u_tex, uv).g, texture(u_tex, uv - off).b);
  if (u_disp > 0.){
    // lens dispersion: radial taps across the spectrum instead of a three-way RGB split
    // 16 taps, dithered per pixel so the spectrum is a smooth smear rather than stepped copies
    vec3 acc = vec3(0.), ws = vec3(0.); float jt = ign(gl_FragCoord.xy)/15.;
    for (int i = 0; i < 16; i++){ float t = clamp(float(i)/15. + jt - .5/15., 0., 1.); vec3 wt = spec(t); acc += texture(u_tex, .5 + c*(1. + (t - .5)*u_disp*.08)).rgb*wt; ws += wt; }
    col = mix(col, acc/ws, clamp(u_disp*3., 0., 1.));
  }
  vec3 bl = texture(u_bloomA, uv).rgb*.5 + texture(u_bloomB, uv).rgb*.7;
  if (u_prism > 0.){
    float a = atan(c.y, c.x*asp)/6.28318 + length(c)*1.5 - u_ptime*.15;
    bl = mix(bl, dot(bl, LW)*cospal(a)*2.2, u_prism);
  }
  col += bl*u_bloom;
  col *= u_exposure;
  float ls = (u_psyche > 0. || u_irid > 0.) ? lumS(uv)*u_exposure*1.8 : 0.;
  if (u_psyche > 0.){
    // gradient-map the luminance through a cycling rainbow over a slow flowing colour field; the forms stay brightest
    float l = clamp(dot(col, LW), 0., 1.2), lh = clamp(ls, 0., 1.2);
    float fl = fbm(uv*vec2(asp, 1.)*2.2 + vec2(u_ptime*.12, -u_ptime*.07));
    vec3 g = cospal(lh*.9 + u_ptime*.25 + fl*.7)*(.3 + .95*smoothstep(0., .9, mix(lh, l, .6)));
    col = mix(col, g, u_psyche);
  }
  if (u_irid > 0.){
    // thin-film sheen: hue follows brightness and the local slope of the image, like oil on chrome
    vec2 sl = vec2(dFdx(ls), dFdy(ls))*4.;                // slope of the smoothed image: a pseudo surface normal
    float l = dot(col, LW);
    vec3 sheen = cospal(ls*1.2 + dot(sl, vec2(.7, .4)) + length(c)*.8 + u_ptime*.08);
    float edge = smoothstep(.02, .25, length(sl));
    col = mix(col, col*(.45 + sheen*1.1), u_irid*smoothstep(.1, .7, ls)) + sheen*edge*u_irid*.12*smoothstep(.05, .5, ls);
  }
  // film-like shoulder: over-bright colour bleeds toward white instead of clipping saturated (that clipping is what reads as neon)
  float mx = max(col.r, max(col.g, col.b)), lm = dot(col, LW);
  col = mix(col, vec3(max(lm, mx*.92)), smoothstep(.8, 2.4, mx)*.85);
  col = col/(1. + max(col - .8, 0.)*.7);
  if (u_glitch > 0.){                                // colour slip and scanlines
    vec2 sl = vec2(.006*u_glitch*(1. + 2.*u_fbeat), 0.);
    col = mix(col, vec3(texture(u_tex, uv + sl).r, col.g, texture(u_tex, uv - sl).b)*u_exposure, u_glitch);
    col *= 1. - .22*u_glitch*(.5 + .5*sin(gl_FragCoord.y*3.14159));
  }
  if (u_gmap > 0.){                                  // gradient map: the whole frame re-coloured through the palette
    float l = clamp(dot(col, LW), 0., 1.)*4.;
    vec3 gm = l < 1. ? mix(u_pal[0], u_pal[1], l) : l < 2. ? mix(u_pal[1], u_pal[2], l - 1.) : l < 3. ? mix(u_pal[2], u_pal[3], l - 2.) : mix(u_pal[3], u_pal[4], l - 3.);
    col = mix(col, gm, u_gmap);
  }
  if (u_post > 0.){ float lv = mix(14., 3., u_post); col = mix(col, floor(col*lv + .5)/lv, smoothstep(0., .25, u_post)); }
  if (u_half > 0.){
    // riso halftone, part of the motion: two inks from the palette, each its own dot screen at its own angle, overprinting on a
    // paper ground. The screens turn and drift slowly and flow with a soft liquid warp; dots swell on the beat and the second ink
    // slips out of register on a kick, then settles.
    float cell = 7.*u_res.y/1080.*(1. + .12*u_fbeat);
    vec2 fc = gl_FragCoord.xy;
    vec2 wq = fc/u_res.y*2.5;
    vec2 warp = (vec2(fbm(wq + vec2(u_ltime*.3, 0.)), fbm(wq + vec2(4.1, -u_ltime*.25))) - .5)*cell*3.;   // the screens flow
    // separation as a riso would: the darker ink carries the shadows, the brighter ink the saturated mid-tones; highlights stay paper
    vec3 inkA = u_pal[1], inkB = u_pal[3];
    if (dot(inkA, LW) < dot(inkB, LW)){ vec3 tmp = inkA; inkA = inkB; inkB = tmp; }
    vec3 paper = mix(u_pal[0], vec3(.95, .93, .89), .55 + .3*step(.5, dot(u_pal[0], LW)));
    float lum = clamp(dot(col, LW), 0., 1.), dk = 1. - lum;
    float sat = max(col.r, max(col.g, col.b)) - min(col.r, min(col.g, col.b));
    float amtB = smoothstep(.3, .95, dk);
    float amtA = clamp(sat*1.4 + .35*smoothstep(.15, .6, dk), 0., 1.)*(1. - .45*amtB);
    float swell = 1. + .18*u_fbeat;
    float angA = .26 + u_ptime*.02, angB = 1.31 - u_ptime*.015;
    vec2 mis = vec2(cos(u_ptime*.7), sin(u_ptime*.5))*1.5 + vec2(1., -.6)*u_fbeat*cell*.9;         // misregistration
    vec2 pa = mat2(cos(angA), -sin(angA), sin(angA), cos(angA))*(fc + warp)/cell + vec2(u_ltime*.15, 0.);
    vec2 pb = mat2(cos(angB), -sin(angB), sin(angB), cos(angB))*(fc + warp + mis)/cell - vec2(0., u_ltime*.12);
    float aa = 1.2/cell;
    float dA = 1. - smoothstep(-aa, aa, length(fract(pa) - .5) - sqrt(amtA)*.6*swell);
    float dB = 1. - smoothstep(-aa, aa, length(fract(pb) - .5) - sqrt(amtB)*.6*swell);
    vec3 riso = paper*mix(vec3(1.), inkA*.92, dA)*mix(vec3(1.), inkB*.92, dB);           // inks overprint
    col = mix(col, riso, u_half);
  }
  if (u_strobe > 0.) col = mix(col, 1. - col, u_strobe*step(.72, u_fbeat));   // a flash of negative on a kick
  col *= 1. - u_vig*smoothstep(.35, .95, length(v_uv - .5)*1.3);
  col += (h(gl_FragCoord.xy + fract(u_time)*91.) - .5)*u_grain*.12;
  col += (ign(gl_FragCoord.xy) - .5)/255.;   // sub-bit dither: the dark gradients (vignette, bloom falloff) stop banding when quantised to 8 bits. Fixed in place, not re-rolled each frame: moving noise costs a video encoder bits and blocks it up
  o = vec4(clamp(col, 0., 1.), 1.);
}`;

/* Supersample resolve: filters a k x tile of the scene down to the output (Mitchell–Netravali, B = C = 1/3: sharp, no visible ringing,
   unlike a box or the browser's drawImage). gl_FragCoord is the output pixel; the taps are exact texel fetches, edge-clamped to the frame. */
const FS_RESOLVE = GLSL_HEAD + `
out vec4 o;
uniform sampler2D u_src;      // the supersampled tile
uniform vec2 u_k;             // supersampled px per output px (x, y)
uniform vec2 u_org;           // the tile's origin in the supersampled frame, px
uniform vec2 u_ssz;           // the whole supersampled frame, px
float mitchell(float x){
  x = abs(x);
  if (x < 1.) return (7.*x*x*x - 12.*x*x + 16./3.)/6.;
  if (x < 2.) return (-7./3.*x*x*x + 12.*x*x - 20.*x + 32./3.)/6.;
  return 0.;
}
void main(){
  vec2 c = gl_FragCoord.xy*u_k;                                  // this pixel's centre in the supersampled frame
  ivec2 lo = ivec2(floor(c - 2.*u_k)), hi = ivec2(ceil(c + 2.*u_k));
  ivec2 fmax = ivec2(u_ssz) - 1, org = ivec2(u_org);
  vec4 acc = vec4(0.);
  for (int y = lo.y; y <= hi.y; y++){
    float wy = mitchell((float(y) + .5 - c.y)/u_k.y);
    if (wy == 0.) continue;
    for (int x = lo.x; x <= hi.x; x++){
      float w = wy*mitchell((float(x) + .5 - c.x)/u_k.x);
      acc += vec4(texelFetch(u_src, clamp(ivec2(x, y), ivec2(0), fmax) - org, 0).rgb*w, w);
    }
  }
  o = vec4(max(acc.rgb/acc.a, 0.), 1.);
}`;
