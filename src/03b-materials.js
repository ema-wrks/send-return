/* ---- Material shaders. Surfaces are shaded from the Blender-baked atlas (matcaps);
   normals are analytic (no screen-space derivatives), so nothing is quantised to pixels. ---- */
const GLSL_MC = `
uniform sampler2D u_mc;
uniform float u_rot, u_tilt, u_envmix;
vec3 mcap(int t, vec3 n){
  vec2 uv = n.xy; float l = length(uv); if (l > 0.97) uv *= 0.97/l;
  uv = uv*0.5 + 0.5;
  vec2 o = vec2(float(t - 4*(t/4)), float(1 - t/4));
  return textureLod(u_mc, (o + uv)/vec2(4., 2.), 0.).rgb;
}
// chrome: dark cinematic strips <-> pale studio with black flags (envmix); low gloss falls back to satin silver
vec3 chromeEnv(vec3 n, float gloss){
  vec3 sharp = mix(mcap(0, n), mcap(6, n), u_envmix);
  return mix(mcap(7, n), sharp, smoothstep(0., .55, gloss));
}
vec3 tiltN(vec3 n){ float c = cos(u_tilt), s = sin(u_tilt); return normalize(vec3(n.x, n.y*c + n.z*s, -n.y*s + n.z*c)); }
vec2 rotv(vec2 v){ float c = cos(u_rot), s = sin(u_rot); return vec2(c*v.x - s*v.y, s*v.x + c*v.y); }
vec2 rotvi(vec2 v){ float c = cos(u_rot), s = sin(u_rot); return vec2(c*v.x + s*v.y, -s*v.x + c*v.y); }
float luma(vec3 c){ return dot(c, vec3(.299, .587, .114)); }
float hsh21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x*p.y); }
`;

const VS_PARTICLE = GLSL_HEAD + GLSL_FIELD + `
uniform sampler2D u_state, u_orient;
uniform int u_S, u_kind;     // kind 0 sand, 1 glitter
uniform mat3 u_Hinv;
uniform float u_psz, u_sparkle, u_phase, u_rock, u_bwob, u_dtv, u_fine;
uniform vec3 u_pal[5];
out vec3 v_alb; out float v_a, v_k, v_lit, v_th; out vec2 v_rn, v_tilt;
void main(){
  ivec2 id = ivec2(gl_VertexID % u_S, gl_VertexID / u_S);
  vec4 s = texelFetch(u_state, id, 0);
  vec3 h = u_Hinv*vec3(s.xy, 1.);
  gl_Position = vec4(h.xy/h.z, 0., 1.);
  float rn = hash21(vec2(float(id.x), float(id.y)) + 0.5);
  float rn2 = hash21(vec2(float(id.y), float(id.x))*1.3 + 7.1);
  float settled = 1. - smoothstep(0., 0.25, abs(field(s.xy)));
  float persp = 3.2/h.z;
  vec3 base = rn < .34 ? u_pal[1] : (rn < .67 ? u_pal[2] : u_pal[3]);
  v_rn = vec2(rn, rn2); v_k = float(u_kind); v_tilt = vec2(0.); v_th = 0.;
  if (u_kind == 0){
    v_alb = base*(0.72 + 0.5*rn2); v_a = mix(0.45, 0.97, settled); v_lit = 1.;
    gl_PointSize = u_psz*persp*(0.8 + 0.5*rn2);
  } else if (u_kind == 1){
    v_alb = mix(base, vec3(1.), 0.25); v_a = 1.; v_lit = 0.3 + 0.7*settled;
    gl_PointSize = u_psz*persp*(1.0 + rn2*1.4 + u_sparkle*0.8);
  } else if (u_kind == 2){                             // chrome droplets: mostly small, a few fat ones
    v_alb = mix(vec3(1.), base, .12); v_a = 1.; v_lit = 1.;
    gl_PointSize = u_psz*persp*(.5 + 6.5*rn2*rn2*rn2)*1.35;   // a spread from fine beads to fat pearls; the sprite is 1.35x the bead so its shadow fits
  } else if (u_kind == 5){                             // bugs: organic bodies, fine to very large, stretched along their own motion
    float spd = length(s.zw);
    float h5 = hash21(vec2(rn2*13.1, rn*2.9));
    float big = smoothstep(.06, .5, rn2*rn2*rn2);                      // fine ones stay near-round; only bigger ones stretch and tail
    float mv = min(spd/max(u_dtv, 1e-3)*4., 1.);                       // 0 resting .. 1 crawling briskly (per second, so the frame rate doesn't change the look)
    float stretch = min(1. + (.9*h5*h5 + .45*mv)*(.08 + .92*big), 2.1);   // motion lengthens a body a little; the lobes still have to read
    // a crawl is a slow peristaltic pulse: the body lengthens and gathers itself, faster for small bugs, stronger when moving
    stretch = clamp(stretch*(1. + .14*u_bwob*sin(u_phase*mix(.55, .3, big)*(.8 + .4*rn) + rn*6.2832)*(.35 + .65*mv)), .8, 2.4);
    float ang = spd > 1e-6 ? atan(s.w, s.z) : rn*6.2832;               // the motion is smooth now, so even a slow bug's heading is steady
    v_tilt = vec2(cos(ang), sin(ang));
    v_a = stretch; v_alb = mix(vec3(1.), base, .22); v_lit = rn2*rn2*rn2;
    gl_PointSize = min(u_psz*persp*(.4 + 10.5*rn2*rn2*rn2)*1.72*max(1., .55*stretch + .45), 480.);     // the sprite grows with the stretch so a long blob still fits
  } else {                                             // mirrored glass tiles
    // a tile's lean: a random propping that turns with the tile (most lie nearly flat), its own rocking — each tile on its own rhythm,
    // hardest where the plate moves most — the plate's slope under it, its skid, and a hop when a beat throws it
    vec4 ori = texelFetch(u_orient, id, 0);
    float hop = sin(clamp(ori.z, 0., 1.)*3.1416);
    float lean = .04 + .45*rn2*rn2, la = rn*6.2832 + ori.x;
    vec3 gs = fieldG(s.xy);
    float shake = u_rock*(.05 + .3*clamp(abs(gs.x), 0., 1.));
    v_tilt = lean*vec2(cos(la), sin(la)) + shake*vec2(sin(ori.w), sin(ori.w*1.37 + rn*6.2832)) - gs.yz*sin(ori.w)*u_rock*.002 - s.zw*9.
           + hop*.9*vec2(cos(rn2*40.), sin(rn2*40.));
    // confetti: tiny foil pieces flutter, each on its own rhythm, so they flash in turn as they catch the lamps; a hop tumbles them
    v_tilt += u_fine*(.5*vec2(sin(u_phase*(.3 + .5*rn) + rn2*6.2832), sin(u_phase*(.25 + .45*rn2) + rn*6.2832)) + hop*.8*vec2(cos(rn*40.), sin(rn*40.)));
    v_alb = base; v_a = hop; v_lit = 1.; v_th = ori.x;
    gl_PointSize = u_psz*persp*(.85 + .35*hash21(vec2(rn*3.1, rn2*5.7)))*2.5*(1. + .25*hop);   // a tile is ~0.4 of its sprite; the rest holds the edge face and shadow
  }
}`;

const FS_PARTICLE = GLSL_HEAD + GLSL_MC + `
in vec3 v_alb; in float v_a, v_k, v_lit, v_th; in vec2 v_rn, v_tilt;
uniform float u_time, u_sparkle, u_glow, u_gloss, u_pnorm, u_prism, u_psz, u_bwob, u_shard, u_fine;
uniform int u_pass;          // mirror tiles draw in two passes: 0 every shadow, then 1 every tile, so a pile reads as a stack
uniform vec3 u_pal[5];
vec3 rampP(float t){
  t = fract(t)*3.;
  if (t < 1.) return mix(u_pal[1], u_pal[2], smoothstep(0., 1., t));
  if (t < 2.) return mix(u_pal[2], u_pal[3], smoothstep(0., 1., t - 1.));
  return mix(u_pal[3], u_pal[1], smoothstep(0., 1., t - 2.));
}
vec2 planeAB(vec2 q, vec3 n, vec3 ax, vec3 bx){ vec3 P = vec3(q, -(n.x*q.x + n.y*q.y)/n.z); return vec2(dot(P, ax), dot(P, bx)); }
// What a mirror sees. Lying flat it shows the dark room above the plate; tipped, it catches one of the lights hung around it —
// a white key and three lamps in the palette colours — so a field of tiles is mostly dark glass with flashes moving through it.
vec3 mirrorEnv(vec3 nn){
  vec3 nt = tiltN(nn);
  vec3 r = vec3(2.*nt.z*nt.xy, 2.*nt.z*nt.z - 1.);                     // the view ray, reflected
  float pl = luma(u_pal[0]);
  vec3 col = mix(u_pal[0]*mix(.5, .28, smoothstep(.2, .7, pl)) + .015, vec3(.16, .17, .18)*mix(1., .55, pl), smoothstep(.95, .3, r.z))*(.6 + 1.2*u_envmix);   // a light plate still has a darker room above it: mirrors must keep their contrast
  for (int i = 0; i < 4; i++){
    float a = float(i)*1.5708 + .6, el = i == 0 ? .78 : .62 + .1*float(i), se = sqrt(1. - el*el);
    float c = dot(r, vec3(cos(a)*se, sin(a)*se, el));
    vec3 lc = i == 0 ? vec3(1., .97, .93)*1.6 : mix(u_pal[i], vec3(1.), .25)*1.25;
    col += lc*(smoothstep(.976, .99, c) + .25*smoothstep(.86, .985, c));  // a crisp lamp and its soft halo
  }
  col = mix(col, chromeEnv(nt, 1.), .14 + .18*u_envmix);              // a little of the baked studio for richness
  return col*vec3(.93, .98, .96);                                       // mirror glass is faintly green
}
// A tile's outline: five half-planes. As a rectangle the fifth cuts nothing; toward 'shards' they swing and pull in to an irregular
// broken piece. Returns the inset distance (> 0 inside) and the outward normal of the nearest edge.
float shapeE(vec2 q, float hx, float hy, float rn, float rn2, out vec2 en){
  float e = 1e5; en = vec2(1., 0.);
  for (int i = 0; i < 5; i++){
    float fi = float(i);
    float aR = i == 4 ? .785 : fi*1.5708, oR = i == 4 ? 2. : ((i == 1 || i == 3) ? hy : hx);
    float aS = (fi + (hsh21(vec2(rn*13.1 + fi, rn2*7.7)) - .5)*.7)*1.2566, oS = (.18 + .2*hsh21(vec2(rn2*5.3 + fi, rn*3.9)))*1.15;
    float a = mix(aR, aS, u_shard), off = mix(oR, oS, u_shard);
    vec2 nr = vec2(cos(a), sin(a));
    float di = off - dot(q, nr);
    if (di < e){ e = di; en = nr; }
  }
  return e;
}
out vec4 o;
void main(){
  vec2 c = gl_PointCoord*2. - 1.; c.y = -c.y;
  float r2 = dot(c, c);
  if (v_k > 3.5){
    // A bug: an organic body of black lacquer. A smooth, lopsided outline (more irregular as it gets bigger) that slowly reshapes itself,
    // stretched along its own motion with a teardrop tail, and thinner as it stretches (it keeps its volume).
    float stretch = v_a, ek = max(1., .55*stretch + .45), rb = .58/ek;
    vec2 q0 = c/rb;
    vec2 dirS = rotv(v_tilt), perp = vec2(-dirS.y, dirS.x);
    vec2 L = normalize(vec2(-.5, .7));
    float amp = (.28 + v_lit*1.6)*(.75 + .5*u_bwob);                             // bigger blobs are more irregular; wobble makes them lumpier
    float h3 = hsh21(vec2(v_rn.x*17.3, v_rn.y*3.1)), h4 = hsh21(vec2(v_rn.y*11.7, v_rn.x*5.3)), h5 = hsh21(vec2(v_rn.x*7.9 + 1.7, v_rn.y*19.1));
    float tt = u_time*(.25 + .45*h4)*u_bwob;                                     // the lobes drift round the body: it never holds one shape
    // outline radius as a function of angle; Q in blob units; gives r/edge (< 1 inside) and the position normalised by the edge
    #define DROPD(Q, OUTD, OUTQ) { vec2 qq = vec2(dot(Q, dirS), dot(Q, perp)); qq.x /= stretch; qq.y *= pow(stretch, .15); float rr = length(qq), th = atan(qq.y, qq.x); \
      float ed = 1. + amp*(.11*h5*sin(th + 6.28*h4 + tt) + .20*h3*sin(2.*th + 6.28*h4 - tt*.7) + .16*h4*sin(3.*th + 6.28*h5 + tt*.5) + .07*h5*sin(4.*th + 6.28*h3 - tt*.3)); \
      ed += .42*clamp(stretch - 1., 0., 1.5)*max(0., -cos(th))*exp(-pow(sin(th)*1.5, 2.)); ed = max(ed, .4); OUTD = rr/ed; OUTQ = qq/ed; }
    float d; vec2 nq;
    DROPD(q0, d, nq)
    // two shadows: a tight dark contact right under the body, and a soft cast shadow thrown away from the light
    float dc, ds; vec2 dq;
    DROPD(q0 - vec2(.08, -.11), dc, dq)
    DROPD(q0 - vec2(.24, -.33)*(.8 + .2*stretch), ds, dq)
    float sh = max((1. - smoothstep(.92, 1.14, dc))*.62, (1. - smoothstep(.25, 1.3, ds))*.4);
    if (d <= 1.){
      float rr = length(nq);
      // a convex dome with a couple of soft swells drifting over it, like a skin over something moving underneath
      vec2 nl = vec2(nq.x/stretch, nq.y)*.95;
      nl += .11*(.4 + .6*u_bwob)*vec2(sin(nq.x*3.1 + h3*6.28 + tt*.8), sin(nq.y*2.7 + h5*6.28 - tt*.6))*(1. - rr);
      vec3 n = normalize(vec3(dirS*nl.x + perp*nl.y, sqrt(max(1. - dot(nl, nl), .04))));
      float fres = .04 + .96*pow(1. - n.z, 4.);
      vec3 env = chromeEnv(tiltN(n), 1.);
      vec3 shell = vec3(.012) + v_alb*.02;                                                // black lacquer whatever the ground colour
      vec3 irid = rampP(.62 + .5*(1. - n.z) + .15*v_rn.x)*fres*.95*u_prism;                 // a shell flashes blue-green-violet toward its rim
      // the key light is a window, so lacquer shows it as a soft-cornered rectangle, not a dot; it slides over the body as it moves
      vec3 rv = vec3(2.*n.z*n.xy, 2.*n.z*n.z - 1.);                                        // the view ray reflected (view = +z)
      vec2 wc = rv.xy - L*(.36 + .12*h3), wr = vec2(dot(wc, L), dot(wc, vec2(-L.y, L.x)));
      float win = (1. - smoothstep(.04, .17, abs(wr.x)))*(1. - smoothstep(.08, .26, abs(wr.y)))*.75;
      float sheen = pow(max(dot(n, normalize(vec3(L*.5, 1.))), 0.), 24.)*.35;              // the broad soft sheen of the room around the window
      float back = pow(max(dot(n, normalize(vec3(-L*.6, 1.))), 0.), 160.)*.7;              // a small second light behind
      float rimL = pow(1. - n.z, 5.)*max(0., dot(normalize(n.xy + 1e-5), -L))*.4*smoothstep(.45, .08, luma(u_pal[0]));   // a cool rim from behind, only on a dark plate (on a light one it reads as an outline)
      vec3 col = shell + env*(.2 + 1.5*fres)*(.55 + .7*u_gloss) + irid + (win + sheen + back)*u_gloss*vec3(1., .98, .95) + rimL*mix(vec3(.75, .85, 1.), u_pal[4], .5);
      col *= 1. - .35*smoothstep(.85, 1., rr);
      // the soft edge of the body sits over its own shadow, not over the bare plate (that showed as a pale outline)
      float a = 1. - smoothstep(.93, 1., d), A = a + sh*(1. - a);
      o = vec4(col*a/max(A, 1e-4), A);
    } else {
      if (sh <= .01) discard;
      o = vec4(0., 0., 0., sh);
    }
  } else if (v_k > 2.5){
    // a tile of mirrored glass ~2 mm thick: a flat mirror face with a chamfered edge, a visible edge face, and a soft shadow.
    // Its turn comes from the simulation (it spins as it skids and squares up to the line), plus the plate's own rotation.
    float rn = v_rn.x, rn2 = v_rn.y, hop = v_a;
    float ar = .85 + .4*hsh21(vec2(rn*9. + .3, rn2*7. + .2)), hx = .38*ar, hy = .38/ar;
    float th = v_th + u_rot, ct = cos(th), st = sin(th);
    vec2 tl = rotv(v_tilt);
    vec3 n = normalize(vec3(tl, 1.));
    vec3 u1 = normalize(vec3(n.z, 0., -n.x)), u2 = cross(n, u1);
    vec3 ax = ct*u1 + st*u2, bx = -st*u1 + ct*u2;
    vec2 en;
    if (u_pass == 0){
      // shadows, all drawn before any tile: the higher it sits (leaning, or mid-hop) the further and softer it falls
      float lift = min(.6 + length(tl)*2. + hop*1.2, 2.2);
      vec2 sv = planeAB(c - vec2(.2, -.28)*lift, n, ax, bx);
      float al = (.4 - .15*hop)*(1. - .85*u_fine)*smoothstep(-.14 - .1*hop, .05, shapeE(sv, hx, hy, rn, rn2, en));   // foil barely shadows
      if (al <= 0.) discard;
      o = vec4(0., 0., 0., al);
    } else {
      vec2 ab = planeAB(c, n, ax, bx);
      float e = shapeE(ab, hx, hy, rn, rn2, en);
      float fw = max(fwidth(e), 1e-4);                   // anti-aliased outline: tiny pieces stay crisp instead of stair-stepped
      if (e > -fw){                                      // top face
        float bw = .05;
        vec3 nn = n + (ab.x*ax + ab.y*bx)*.08;           // a slight bow across the face
        if (e > 0. && e < bw) nn += (en.x*ax + en.y*bx)*.75*(1. - e/bw)*(1. - u_fine);   // the chamfer turns the surface toward the edge: it catches the lamps first
        nn = normalize(nn);
        vec3 col = mirrorEnv(nn)*mix(vec3(1.), (.35 + v_alb*1.3)*.5, .75*u_fine);        // confetti is faintly tinted foil, quiet until it catches a lamp
        col += .3*(1. - smoothstep(0., .012, e))*(1. - u_fine);                          // the arris of a thick tile is a hairline of light
        vec3 nf = normalize(nn + u_fine*.35*vec3(sin(rn*91.), sin(rn2*77.), 0.));        // each foil piece is crinkled its own way
        float gl = pow(max(dot(nf, normalize(vec3(-.35, .45, 1.))), 0.), 140.) + .6*pow(max(dot(nf, normalize(vec3(.5, -.2, 1.))), 0.), 220.);   // two lamps
        col += gl*u_fine*4.*mix(vec3(1.), v_alb, .25);                                     // a piece flashes as its flutter turns it to a lamp
        o = vec4(col, smoothstep(-fw, fw, e));
      } else {
        if (u_fine > .5) discard;                        // foil is too thin to show an edge face
        bool hit = false; vec2 en2;
        for (int k = 1; k <= 5; k++){                    // sweep the outline along the thickness: that is the edge face
          if (shapeE(planeAB(c + float(k)/5.*.07*(1. - u_fine)*n.xy, n, ax, bx), hx, hy, rn, rn2, en2) > 0.){ hit = true; break; }
        }
        if (!hit) discard;
        vec3 oe = normalize(en.x*ax + en.y*bx);
        o = vec4(mix(vec3(.10, .22, .19), mirrorEnv(oe), .55)*(.55 + .45*clamp(oe.z + .5, 0., 1.)) + .06, 1.);   // glass edge: green-teal, reflecting the room
      }
    }
  } else if (v_k > 1.5){
    // a bead of mercury: a little mirror sphere in the same studio, with a soft shadow on the plate
    vec2 cs = c/.74;
    float rs = dot(cs, cs);
    if (rs <= 1.){
      vec3 n = vec3(cs, sqrt(1. - rs)); n.xy = rotv(n.xy);
      o = vec4(chromeEnv(tiltN(n), u_gloss)*v_alb*(.9 + .3*u_gloss), smoothstep(1., .88, sqrt(rs)));
    } else {
      float sh = 1. - smoothstep(.15, 1., length((cs - vec2(.16, -.22))/.95));
      if (sh <= 0.) discard;
      o = vec4(0., 0., 0., sh*.42);
    }
  } else if (v_k < .5){
    // a grain is a little rough sphere lit by the baked studio
    if (r2 > 1.) discard;
    vec3 n = vec3(c, sqrt(1. - r2));
    n.xy = rotv(n.xy);
    vec3 m = mcap(3, tiltN(n));
    o = vec4(v_alb*m*1.3, v_a*smoothstep(1., .72, sqrt(r2)));
  } else {
    // a flake is a tiny mirror whose facet rolls with the vibration; it only lights when it faces a softbox
    float ang = v_rn.x*6.2832 + u_time*(0.4 + v_rn.y*2.2)*(0.3 + u_sparkle*2.);
    vec2 tv = (v_rn - .5)*1.5 + 0.55*u_sparkle*vec2(cos(ang), sin(ang));
    vec3 m = mcap(4, tiltN(normalize(vec3(rotv(tv), 0.9))));
    float a2 = v_rn.y*6.2832, ca = cos(a2), sa = sin(a2);
    vec2 q = vec2(ca*c.x - sa*c.y, sa*c.x + ca*c.y);
    float body = 1. - smoothstep(.62, .95, max(abs(q.x), abs(q.y)));
    float glint = pow(max(luma(m) - .3, 0.), 1.4)*u_sparkle;
    float cross_ = max(0., 1. - abs(c.x)*4.)*max(0., 1. - abs(c.y)) + max(0., 1. - abs(c.y)*4.)*max(0., 1. - abs(c.x));
    vec3 col = v_alb*m*v_lit*.42*body + vec3(1.)*glint*cross_*.95;
    o = vec4(col*u_glow*u_pnorm, 1.);              // additive: u_pnorm keeps the total light the same however many flakes are drawn
  }
}`;

const FS_MATERIAL = GLSL_HEAD + GLSL_FIELD + GLSL_MC + `
in vec2 v_uv; out vec4 o;
uniform mat3 u_H;
uniform int u_mat, u_colMode;
uniform float u_time, u_phase, u_amp, u_thick, u_gloss, u_glow, u_ripple, u_trans, u_flow, u_outline, u_contrast, u_pxs, u_prism, u_rings, u_bead, u_kk;
uniform int u_nspl;
uniform float u_beat, u_bass, u_high, u_level, u_beatAge, u_bubSize, u_pop, u_cSize, u_cDens, u_spread;
uniform int u_beatN;                      // counts beats: picks which bubbles pop
uniform vec4 u_spl[16], u_spl2[16];      // splash events: (x, y, age, strength) and (size, seed)
uniform vec3 u_pal[5];
vec3 ramp(float t){
  t = fract(t)*3.;
  if (t < 1.) return mix(u_pal[1], u_pal[2], smoothstep(0., 1., t));
  if (t < 2.) return mix(u_pal[2], u_pal[3], smoothstep(0., 1., t - 1.));
  return mix(u_pal[3], u_pal[1], smoothstep(0., 1., t - 2.));
}
float tcol(float f, float d, vec2 p){
  if (u_colMode == 0) return f*.5 + .5;
  if (u_colMode == 1) return clamp(d*5., 0., 1.);
  if (u_colMode == 2) return atan(p.y, p.x)/6.2832 + length(p)*.5 + u_time*.02;
  return 0.;
}
// the studio behind the quartz: the plate colour as a soft gradient from shadow to a cool light
vec3 quartzBg(vec2 p){
  vec3 b = u_pal[0];
  return mix(mix(b, vec3(.02, .025, .035), .5), mix(b, vec3(.75, .8, .88), .35), smoothstep(-1.5, 1.6, p.y*.8 - p.x*.3));
}
// Voronoi facets: returns (distance to the nearest seam, in cell units; offset to the facet's centre) and the facet's id
vec3 facetV(vec2 x, out vec2 cid){
  vec2 ip = floor(x), fp = fract(x), mr = vec2(0.), mg = vec2(0.); float md = 9.;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++){
    vec2 g = vec2(float(i), float(j)), o = vec2(hash21(ip + g), hash21(ip + g + 7.3))*.85 + .075, r = g + o - fp;
    float dd = dot(r, r); if (dd < md){ md = dd; mr = r; mg = g; }
  }
  float ed = 9.;
  for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++){
    vec2 g = mg + vec2(float(i), float(j)), o = vec2(hash21(ip + g), hash21(ip + g + 7.3))*.85 + .075, r = g + o - fp;
    if (dot(mr - r, mr - r) > 1e-5) ed = min(ed, dot(.5*(mr + r), normalize(r - mr)));
  }
  cid = ip + mg; return vec3(ed, mr);
}
vec3 pastel(vec3 c){ return mix(c, vec3(1.), .62); }
// the plate under the soap bubbles: a pale pastel wash with the pattern drawn in soft chalk (dl = distance to a line, in line widths)
vec3 soapBg(vec2 p){
  // a drifting peach / lilac / mint wash (pastel whatever the palette), lightly tinted by the palette
  vec3 w = .885 + .075*cos(6.2832*(p.y*.16 + p.x*.07 + u_time*.008 + vec3(0., .36, .68)));
  return mix(w, mix(pastel(u_pal[1]), pastel(u_pal[2]), smoothstep(-1.4, 1.4, p.y + .35*p.x)), .3);
}
// An exact integer hash of a grid cell: the same answer on every GPU. (A float hash of large cell numbers rounds differently from
// one loop iteration to the next on some GPUs, so neighbouring rows disagreed about which cells held bubbles: straight cuts.)
float chash(vec2 cell, float seed){
  uvec2 q = uvec2(ivec2(mod(cell, 1024.)) + ivec2(int(seed)*131 + 7, int(seed)*977 + 13));
  q = q*1597334677u ^ q.yx*3812015801u; uint n = (q.x ^ (q.y >> 15u))*1597334677u;
  return float(n >> 8u)/16777215.;
}
// one floating bubble per grid cell (or none): its centre, radius and phase at this moment
bool soapCell(vec2 cell, float fl, float occ, float tf, out vec2 cc, out float R, out float hh, out float ph){
  hh = chash(cell, fl*3. + 1.); float h2 = chash(cell, fl*3. + 2.);
  ph = tf*(.35 + .4*h2) + hh*6.2832;
  cc = cell + .5 + (vec2(h2, chash(cell, fl*3. + 3.)) - .5)*.35 + vec2(.13*sin(ph), .06*sin(ph*1.3 + 1.)*(1. + 1.5*u_bass));
  R = (.22 + .2*h2)*(1. + .12*u_level)*(1. + .05*u_beat);
  return hh <= occ;                                                    // most cells are empty air
}
float bead(float x){ float t = max(1. - x*x, 0.); return t*sqrt(t); }            // rounded bead profile, (1-x²)^1.5
float beadD(float x){ return -3.*x*sqrt(max(1. - x*x, 0.)); }                   // its slope
float vn2(vec2 p){ vec2 i = floor(p), f = fract(p), u = f*f*(3. - 2.*f);
  return mix(mix(hash21(i), hash21(i + vec2(1., 0.)), u.x), mix(hash21(i + vec2(0., 1.)), hash21(i + vec2(1., 1.)), u.x), u.y); }
// Slime beads: noise that slides along the strands (two phases cross-faded, so it can flow for ever without smearing out)
float gooN(vec2 q, vec2 t, float ft){
  float a = fract(ft), b = fract(ft + .5), wa = 1. - abs(2.*a - 1.);
  return mix(vn2(q - t*b*1.6 + 17.3), vn2(q - t*a*1.6), wa);
}
void main(){
  vec2 ndc = v_uv*2. - 1.;
  vec3 q = u_H*vec3(ndc, 1.);
  float valid = step(0.01, q.z);
  vec2 p = q.xy/max(q.z, 0.01);
  float pu = max(length(fwidth(p)), 1e-5);   // plate units per device pixel (edge AA)
  float pw = pu*u_pxs;                        // plate units per css pixel: line weights stay proportional at any export size
  float sd = maskSd(p);
  float inside = 1. - smoothstep(-pu, pu, sd);
  vec3 bg = u_pal[0];
  vec3 platec = mix(bg, vec3(1.), 0.028);
  vec3 g = fieldG(p);
  float f = g.x; vec2 gp = g.yz;
  float gm = length(gp) + 1e-3, d = abs(f)/gm, sg = f >= 0. ? 1. : -1.;
  vec2 gdir = rotv(gp/gm);                     // screen-space direction of increasing |f|
  float cph = cos(u_phase), sph = sin(u_phase);
  float tc = tcol(f, d, p);

  // the plate is a satin slab with a faint, even studio sheen. (It used to tilt with the field's slope as the plate vibrated, which drew
  // the pattern's contours — concentric rings on a disc — as a swaying overlay under every particle material.)
  platec += mcap(5, tiltN(vec3(0., 0., 1.)))*.085;
  vec3 col = platec;

  if (u_mat == 0){
    // particle materials: just the plate
  } else if (u_mat == 1){
    // Slime: a translucent goo that collects wherever the plate is nearly still. It is one smooth surface — a band of the field itself,
    // |f| small — not a tube drawn round each line, so where strands bend or meet they fuse in a smooth fillet (no creases, no holes)
    // and it is naturally fatter where the plate is calm and thinner where it is busy. A thread of it breaks into beads that slide
    // along the strands (Plateau–Rayleigh); it is deep in colour where thick, clear where thin, and it jiggles with the plate.
    float tw = smoothstep(.1, .4, gm/u_kk);                             // how well defined the strand direction is here
    vec2 tng = vec2(-gp.y, gp.x)/gm*tw;                                 // along the strand, plate frame (continuous across the line)
    float w0 = u_thick*9.*pw;                                           // base half-width, plate units
    float qs = 1./(w0*3.2), ft = u_time*u_flow*.22;
    float bn = gooN(p*qs, tng*.35, ft), e = .25/qs;
    vec2 gb = vec2(gooN((p + vec2(e, 0.))*qs, tng*.35, ft) - bn, gooN((p + vec2(0., e))*qs, tng*.35, ft) - bn)/e;
    float bk = u_bead*1.1, bw = 1. + bk*(bn - .5);
    float jig = 1. + .1*u_ripple*sin(u_phase*.5 + bn*4.) + .1*u_amp*sph;
    float wpl = w0*bw*jig;
    vec2 gw = wpl*bk*gb/bw;                                             // how the width changes across the plate (beads)
    float eps = u_kk*.7*wpl;                                            // the band: |f| below this is goo
    float x = abs(f)/eps;
    vec3 col0 = col;
    if (x < 1.){
      float g1 = bead(x);
      vec2 gx = sg*gp/eps - x*gw/wpl;                                   // exact: the band is a smooth function of the field
      vec2 gH = gw*g1 + wpl*beadD(x)*gx;                                // height = width × profile: a fat bead stands taller
      gH *= min(1., 2.5/(length(gH) + 1e-5));                           // no surface is steeper than a wall (the disc's centre is singular)
      vec3 n = normalize(vec3(-rotv(gH)*.9 - rotv(gp)*cph*u_ripple*.0022, 1.));
      vec3 nt = tiltN(n);
      float T = g1*wpl/w0;                                              // thickness, relative to a plain strand
      float absorb = 1. - exp(-T*2.2);
      float ts = u_colMode == 0 ? .5 + f*.1 + (bn - .5)*.3 : tc;       // field colouring: goo colour drifts along the strand, not split across it
      vec3 thin = mix(ramp(ts + .08), vec3(1.), .12)*1.1, deep = ramp(ts)*.32;
      vec3 body = mix(thin, deep, absorb*(.35 + .65*(1. - u_trans)));
      vec3 m = mcap(1, nt);
      vec3 goo = body*(.3 + .95*m) + ramp(ts + .22)*u_trans*.4*(1. - absorb)*(1. - nt.z*.3);   // light passing through the thin parts
      vec2 L = normalize(vec2(-.5, .7));
      vec3 rv = vec3(2.*nt.z*nt.xy, 2.*nt.z*nt.z - 1.);
      vec2 wc = rv.xy - L*.4, wr = vec2(dot(wc, L), dot(wc, vec2(-L.y, L.x)));
      float win = (1. - smoothstep(.05, .2, abs(wr.x)))*(1. - smoothstep(.1, .3, abs(wr.y)));
      float spec = pow(max(dot(nt, normalize(vec3(L*.45, 1.))), 0.), 220.);
      goo += (win*.9 + spec*1.4 + .25*smoothstep(.75, 1., luma(m)))*u_gloss*mix(vec3(1.), u_pal[4], .35);
      float cover = 1. - exp(-T*7.);                                    // the meniscus is nearly clear: no hard edge
      col = mix(col0, goo, cover);
    }
    col *= 1. - .22*smoothstep(2.4, 1., x)*step(1., x);                // the plate is damp just around the goo
  } else if (u_mat == 4){                      // light — a real source: tight falloff, warm-white core, palette only tints it
    float w = u_thick*1.4*pw;
    float core = exp(-pow(d/w, 2.));
    float halo = .22/(1. + pow(d/(w*5.), 2.)) + .06*exp(-d/(w*24.));
    float pulse = .86 + .14*sin(length(p)*9. - u_time*3.*u_flow + atan(p.y, p.x)*2.);
    vec3 lc = mix(ramp(tc), vec3(1., .96, .9), .38);
    col = platec*.5 + lc*(core*1.1*pulse + halo*.5)*u_glow + u_pal[4]*core*core*.9*u_glow;
    col += ramp(tc + .5)*.02*smoothstep(0., 1., abs(f))*(.5 + .5*cph)*u_amp;
    // the beam also falls on the satin plate as a soft reflection
    col += mcap(5, tiltN(normalize(vec3(-rotv(gp)*.02, 1.))))*lc*halo*.35*u_glow;
  } else if (u_mat == 5){
    // Water in a shallow dish on the plate (cymatics). The plate drives the whole surface into its own pattern, rising and falling with
    // the vibration; where it moves hardest, fine crossing Faraday ripples stand on it at half the drive frequency. You see it two ways:
    // a ring light and the palette lamps reflected in it, broken into a network of lines, and the light it focuses onto the plate below.
    // currents: the surface is carried by a slow, smooth flow, so its lines meander and sway locally instead of the whole pattern rescaling
    float tf = u_time*u_flow;
    vec2 cur = (vec2(vn2(p*1.4 + vec2(tf*.06, 3.1)), vn2(p*1.4 + vec2(7.3, -tf*.05))) - .5)*.09
             + (vec2(vn2(p*3.1 - vec2(tf*.09, 1.7)), vn2(p*3.1 + vec2(4.9, tf*.08))) - .5)*.03;
    vec3 gW = fieldG(p + cur*u_ripple);
    float f = gW.x; vec2 gp = gW.yz;                                                // this block's own (carried) surface
    float af = abs(f);
    float H0 = u_ripple*.3/max(u_kk, 1.);                                         // standing-wave height: slopes stay similar for any mode number, and steep
                                                                                    // enough that most of the surface is past the ring light (only thin contours catch it)
    // the swell breathes slowly and never passes through flat (flat would collapse every reflected line at once: that read as a flicker)
    float wb = .82 + .06*cos(u_time*u_flow*1.25);                                   // ~one breath every 5 s at flow 1, shallow: the lines drift, nothing flashes
    vec2 S = H0*wb*gp;                                                              // slope of the water surface, plate frame
    float Hs = H0*wb*f;                                                             // height
    float kr = u_rings*1.2, sph2 = sin(u_time*u_flow*.9), env2 = smoothstep(.35, .9, af)*u_ripple*.13;   // the fine ripples shimmer slowly too
    float ta = u_time*u_flow*.05;
    for (int i = 0; i < 3; i++){                                                    // three plane waves 60° apart: a crossing (hexagonal) lattice
      float a = float(i)*2.0944 + ta + .4;
      vec2 dv = vec2(cos(a), sin(a));
      float ph = kr*dot(p, dv) + float(i)*1.7;
      S += -sin(ph)*kr*dv*env2*sph2*.03/kr*4.;
      Hs += cos(ph)*env2*sph2*.004;
    }
    float foam = 0.;
    // 2. splashes: a white crown, a jet and a spray at the start, then rings that travel outward across the pattern and fade
    for (int i = 0; i < 16; i++){
      if (i >= u_nspl) break;
      vec4 ev = u_spl[i], ev2 = u_spl2[i];
      vec2 dv = p - ev.xy; float r = length(dv) + 1e-4, tau = ev.z, am = ev.w, sz = ev2.x;
      float lam = .085*sz, R = .42*tau*sqrt(sz);
      float dist = r - R, wdt = lam*(dist < 0. ? 4.5 : 1.2);
      float wp = exp(-pow(dist/wdt, 2.)), ph = 6.2832*dist/lam;
      float decay = am*exp(-tau*1.3)/(1. + r*8.)*smoothstep(0., .08, tau)*.35;      // a splash ruffles the pattern; it doesn't drown it
      float dr = decay*(-sin(ph)*6.2832/lam*wp + cos(ph)*wp*(-2.*dist/(wdt*wdt)));
      S += .008*dr*dv/r;
      Hs += decay*cos(ph)*wp*.05;
      if (tau < .5){                                                                 // the impact itself: a brief bloom of foam, no drawn crown
        float kf = 1. - tau/.5;
        foam += exp(-pow(r/((.025 + .05*tau)*sz), 2.))*kf*kf*.9;
      }
    }
    S *= min(1., .6/(length(S) + 1e-5));                                           // the disc's centre is singular: no slope steeper than this
    vec3 n = normalize(vec3(-rotv(S), 1.));
    vec3 nt = tiltN(n);
    // reflection: what the surface mirrors. A ring light round the lens (dark in its middle: that is the camera), a key lamp, and palette lamps.
    float dd = .015*u_prism;
    vec3 refl = vec3(0.);
    for (int c = 0; c < 3; c++){                                                    // three slightly different slopes per channel: dispersion fringes
      vec3 nc = normalize(vec3(nt.xy*(1. + dd*(float(c) - 1.)), nt.z));
      vec3 r = vec3(2.*nc.z*nc.xy, 2.*nc.z*nc.z - 1.);
      float ringL = smoothstep(.993, .9946, r.z)*(1. - smoothstep(.9956, .997, r.z));   // a thin ring of light about 5° off the lens, edges softened a little
      float key = smoothstep(.993, .9975, dot(r, normalize(vec3(-.35, .5, .8))));
      vec3 e = ringL*1.1*mix(vec3(1.), u_pal[4], .6) + key*1.2;
      for (int i = 1; i < 4; i++){
        float a = float(i)*2.0944 + .9, el = .62 + .08*float(i), se = sqrt(1. - el*el);
        e += mix(u_pal[i], vec3(1.), .3)*smoothstep(.988, .996, dot(r, vec3(cos(a)*se, sin(a)*se, el)))*.8;
      }
      e += mcap(2, nc).rgb*.05*(.5 + u_envmix);                                     // the room, faintly
      refl[c] = e[c];
    }
    refl *= (.45 + .9*u_gloss)*mix(vec3(1.), ramp(.15 + Hs*20.), .2);
    // the plate seen through the water: the curved surface focuses light into caustics that move with the pattern
    float caus = clamp(1./max(.3, 1. - wb*H0*u_kk*u_kk*f*.12), .55, 1.8);        // the surface's curvature (its Laplacian is -k²h for a standing wave)
    vec3 body = u_pal[0]*1.04 + .012;
    float pl = luma(u_pal[0]);
    vec3 floorc = body*mix(1., caus, mix(.5, .25, pl)) + ramp(tc + .1)*mix(.1, .03, pl)*u_glow*clamp(caus - 1., 0., 1.);
    float Fr = .03 + .97*pow(1. - nt.z, 5.);
    col = floorc*(1. - Fr) + refl + foam*vec3(1., .97, .93)*u_glow*.8;
  } else if (u_mat == 6){
    // Quartz: a vein of clear crystal along the nodal lines, with points growing out of it like a geode. The vein's width wanders and its
    // outline is jagged facet by facet; its surface is faceted at two scales (big facets broken into smaller ones: a fractal cluster).
    // Points grow from its edges, fanning outward at organic angles; the vein covers their roots. Everything is clear: it refracts the
    // backdrop, catches the studio on its faces, draws hairline seams with a little spectral fire and is frosted toward the roots.
    // The key light circles slowly so whole facets flash in turn; the level grows the points and the beat flashes the glints.
    float tf = u_time*u_flow;
    col = quartzBg(p);
    vec3 Lh = normalize(normalize(vec3(cos(tf*.25)*.55, sin(tf*.25)*.55 + .25, 1.)) + vec3(0., 0., 1.));   // half vector to the key light
    float Wv = u_thick*.05*u_cSize;                                          // the vein's base half-width
    // 1. points, big and small, rooted at the vein's edge
    for (int s = 0; s < 2; s++){
      float fs = float(s), cs = u_cSize*(s == 0 ? .11 : .2);
      float dens = u_cDens*(s == 0 ? .85 : .6);
      vec2 sp = p/cs + fs*17.3, ip = floor(sp);
      for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++){
        vec2 cell = ip + vec2(float(i), float(j));
        float hh = hash21(cell + fs*41.7), h2 = hash21(cell*1.31 + 2.9 + fs), h3 = hash21(cell*.77 + 5.3 + fs*3.);
        if (hh > dens) continue;
        vec2 bp = (cell + .5 + (vec2(h2, h3) - .5)*.8 - fs*17.3)*cs;
        if (length(p - bp) > cs*2.35) continue;                              // cheap reject before touching the field
        vec3 g = fieldG(bp); float gl = length(g.yz) + 1e-4;
        float Wb = Wv*(.75 + .5*vn2(bp*2.5 + 3.1));
        if (abs(g.x)/gl > Wb + .35*cs) continue;                            // only seeds near a vein grow
        vec2 nd = g.yz/gl*(h3 < .5 ? -1. : 1.);
        vec2 root = bp - g.x*g.yz/(gl*gl) + nd*Wb*.55;                      // rooted just inside the vein's edge
        float ang = (hh/max(dens, 1e-3) - .5)*2.*u_spread + (h2 - .5)*.5;     // organic: each fans its own way
        vec2 dir = vec2(cos(ang)*nd.x - sin(ang)*nd.y, sin(ang)*nd.x + cos(ang)*nd.y), pr = vec2(-dir.y, dir.x);
        float L = cs*(.45 + .5*h2*h2)*(.85 + .2*u_level), w = L*(.2 + .1*h3), T = w*1.45;
        vec2 dd = p - root; float u = dot(dd, dir), v = dot(dd, pr);
        float ww = w*clamp((L + T - u)/T, 0., 1.);
        float sd = max(abs(v) - ww, max(-u, u - (L + T)));
        float cov = 1. - smoothstep(-pw, pw, sd);
        if (cov <= 0.) continue;
        float a = v/max(ww, 1e-5), fa = a < -.5 ? -1. : (a > .5 ? 1. : 0.);
        vec3 N = tiltN(normalize(vec3(rotv(dir*(u > L ? .55 : 0.) + pr*fa*.8), 1.)));
        float fres = .05 + .95*pow(1. - N.z, 3.);
        vec3 thru = mix(col, quartzBg(p - N.xy*cs*.25), .6)*(.9 + .07*fa);
        float spec = pow(max(dot(N, Lh), 0.), 60.)*(1. + 2.5*u_beat);
        float ePx = min(abs(abs(a) - .5)*ww, ww - abs(v))/pw, rPx = abs(u - L)/pw;
        float edge = exp(-ePx*ePx*.5) + .6*exp(-rPx*rPx*.5)*step(abs(v), ww);
        vec3 fire = .5 + .5*cos(6.2832*(u/cs*2. + hh*3. + vec3(0., .33, .67)));
        vec3 qc = thru + chromeEnv(N, .2)*fres*.22 + spec*vec3(1., .98, .95)*u_gloss + edge*(.34 + .25*fres)*mix(vec3(1.), fire, .6*u_prism);
        qc = mix(qc, vec3(.86, .88, .92)*(.7 + .3*luma(thru)), (1. - smoothstep(0., .4*L, u))*.4);   // frosted root
        col = mix(col, qc, cov);
      }
    }
    // 2. the vein: a faceted crystal mass with a jagged outline
    {
      float k1 = 9./u_cSize, k2 = k1*2.4;
      vec2 c1, c2; vec3 F1 = facetV(p*k1, c1), F2 = facetV(p*k2 + 11.7, c2);
      float W = Wv*(.75 + .5*vn2(p*2.5 + 3.1))*(.8 + .45*hash21(c1 + 9.1));  // each big facet sets its own reach: a jagged edge
      float x = d/W;
      float cover = 1. - smoothstep(1. - 1.5*pw/W, 1., x);
      if (cover > 0.){
        vec2 gd = sg*gp/gm;                                                  // the slope across the vein (a low faceted dome)
        vec2 dome = -beadD(min(x, .999))*gd*.12;
        vec2 tilt = (vec2(hash21(c1 + 1.1), hash21(c1 + 2.7)) - .5)*1.1 + (vec2(hash21(c2 + .3), hash21(c2 + 5.9)) - .5)*.45;
        vec3 N = tiltN(normalize(vec3(rotv(dome + tilt), 1.)));             // flat facets: each catches the light whole
        float fres = .05 + .95*pow(1. - N.z, 3.);
        vec3 thru = mix(col, quartzBg(p - N.xy*.06), .7)*.96;
        float spec = pow(max(dot(N, Lh), 0.), 70.)*.55*(1. + 1.2*u_beat);   // a facet flashes, but stays glass, not paint
        float e1 = F1.x/k1/pw, e2 = F2.x/k2/pw;                              // pixels to the nearest seam, big and small
        float edge = exp(-e1*e1*.4)*.5 + exp(-e2*e2*.5)*.22 + exp(-pow((1. - x)*W/pw, 2.)*.4)*.4;   // seams and the outline
        vec3 fire = .5 + .5*cos(6.2832*(dot(p, vec2(3.1, 1.7)) + hash21(c1)*3. + vec3(0., .33, .67)));
        vec3 qc = thru + chromeEnv(N, .2)*fres*.16 + spec*vec3(1., .98, .95)*u_gloss + edge*mix(vec3(1.), fire, .55*u_prism)*(.4 + .3*fres);   // clear: little reflection, the facets and seams carry it
        qc = mix(qc, vec3(.86, .88, .92)*(.7 + .3*luma(thru)), (1. - smoothstep(0., .6, x))*.18);   // milky at the heart of the vein
        qc += vn2(p*k2*.7 + hash21(c1)*20.)*.04;                             // faint veils inside
        col = mix(col, qc, cover);
      }
    }
  } else if (u_mat == 7){
    // Soap bubbles: clear, pastel bubbles floating at three depths above a pale pastel plate. Each layer rises at its own speed
    // (parallax); the bubbles sway, bob with the bass and wobble. Each casts a faint cool shadow on the plate, offset by its height,
    // with a bright caustic inside it. A bubble only tints what is behind it; pastel interference colour gathers toward the rim.
    // Every bubble covering a pixel is drawn (overlaps blend; picking only the nearest one cut a straight seam between them).
    // On a beat some pop and re-form.
    float tf = u_time*u_flow, ring = 0.;
    col = soapBg(p);
    vec2 L2 = vec2(.32, -.48);                                        // the light throws shadows this way, per unit of height
    vec2 cc; float R, hh, ph;
    for (int l = 0; l < 3; l++){                                       // pass 1: every layer's shadows fall on the plate
      float fl = float(l), cs = u_bubSize*(l == 0 ? .13 : (l == 1 ? .21 : .36)), rise = (.022 + .03*fl)*u_flow, hgt = .07 + .13*fl;
      float occ = l == 0 ? .3 : (l == 1 ? .22 : .13), blur = l == 1 ? 0. : (l == 0 ? .05 : .1);
      vec2 ss = p/cs + vec2(fl*13.7, -mod(u_time*rise/cs, 1024.)) - L2*hgt/cs, is_ = floor(ss);
      float sh = 0., caus = 0.;
      for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++){
        vec2 cell = is_ + vec2(float(i), float(j));
        if (!soapCell(cell, fl, occ, tf, cc, R, hh, ph)) continue;
        if (chash(cell, float(u_beatN)*4. + fl + 20.) < u_pop*.35 && u_beatAge < 1.5) R *= smoothstep(.2, 1.5, u_beatAge);
        if (R < .02) continue;
        float rs = length(ss - cc)/R;
        sh = max(sh, (1. - smoothstep(.3, 1.15 + 2.5*blur, rs))*smoothstep(.05, .45, rs));   // a soft ring of shade, lit in the middle
        caus = max(caus, exp(-pow((rs - .5)/(.16 + blur), 2.)));
      }
      col = mix(col, col*vec3(.9, .88, .95), sh*(.55 + .25*fl));        // a clear bubble's shadow is faint and cool...
      col += caus*(.09 + .04*fl)*mix(vec3(1.), pastel(u_pal[4]), .5);    // ...with the light it focuses bright inside it
    }
    for (int l = 0; l < 3; l++){                                       // pass 2: the bubbles, far layer to near
      float fl = float(l), cs = u_bubSize*(l == 0 ? .13 : (l == 1 ? .21 : .36)), rise = (.022 + .03*fl)*u_flow;
      float occ = l == 0 ? .3 : (l == 1 ? .22 : .13), blur = l == 1 ? 0. : (l == 0 ? .05 : .1);
      vec2 sp = p/cs + vec2(fl*13.7, -mod(u_time*rise/cs, 1024.)), ip = floor(sp);
      for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++){
        vec2 cell = ip + vec2(float(i), float(j));
        if (!soapCell(cell, fl, occ, tf, cc, R, hh, ph)) continue;
        if (chash(cell, float(u_beatN)*4. + fl + 20.) < u_pop*.35 && u_beatAge < 1.5){       // popped on the last beat
          float rr = length(sp - cc)/min(R*(1. + u_beatAge*2.2), .62);   // capped: the ring never leaves the searched cells
          ring += exp(-pow((rr - 1.)*6., 2.))*max(0., 1. - u_beatAge*2.5)*(.5 + .25*fl);
          R *= smoothstep(.2, 1.5, u_beatAge);
        }
        if (R < .02) continue;
        vec2 dq = sp - cc; float wb = .045*sin(ph*2.3);
        vec2 q = dq*vec2(1. + wb, 1. - wb)/R;                          // the skin breathes as it floats
        float r = length(q), ew = 1.5*pw/(cs*R) + blur;                // edge: anti-aliasing plus depth of field
        float cov = 1. - smoothstep(1. - ew, 1. + ew, r);
        if (cov <= 0.) continue;
        vec2 qq = q*min(1., .995/max(r, 1e-4));
        vec3 n = vec3(qq, sqrt(max(1. - dot(qq, qq), 0.))); n.xy = rotv(n.xy); n = tiltN(n);
        float fres = pow(1. - n.z, 2.);
        float th = .4 + .3*(1. - qq.y) + .4*vn2(qq*2.2 + hh*20. + vec2(tf*.2, -tf*.15)) + .15*vn2(qq*5. - tf*.3);
        th /= .45 + .55*max(n.z, .2);                                  // the path through the skin lengthens toward the rim
        vec3 film = mix(.5 + .5*cos(6.2832*(th*1.4 + vec3(0., .33, .67))), ramp(th), .4*(1. - u_prism));   // interference colour
        vec3 rv = vec3(2.*n.z*n.xy, 2.*n.z*n.z - 1.);                  // reflected view ray
        vec2 w1c = rv.xy - vec2(-.36, .42), w2c = rv.xy - vec2(.42, -.34);
        float win = (1. - smoothstep(.07, .15, abs(w1c.x)))*(1. - smoothstep(.09, .19, abs(w1c.y)))*.85
                  + (1. - smoothstep(.02, .07, length(w2c)))*.55;       // a softbox and a small lamp
        float skin = exp(-pow((r - .975)/.035, 2.));                   // the skin seen edge-on: a fine line
        // clear: the skin only tints what is behind it (including bubbles further back); toward the rim it darkens a little
        vec3 bub = col*mix(vec3(1.), .5 + .55*film, min(fres*1.05*(.7 + .3*u_glow), 1.))*(1. - .2*fres);
        bub += (film*.6 + .4)*fres*fres*.24*u_glow + win*(.5 + .5*u_gloss)*(1. - blur*4.);
        bub += chromeEnv(n, u_gloss)*fres*.05;
        bub = mix(bub, bub*(.72 + .25*film), skin*.6);
        col = mix(col, bub, cov*(l == 0 ? .8 : 1.));
      }
    }
    col += mix(vec3(1.), pastel(ramp(tc)), .5)*ring*.5*u_glow;
  }
  col = (col - .5)*u_contrast + .5;
  col = max(col, 0.);
  col = mix(bg, col, inside*valid);
  float ol = (1. - smoothstep(0., pu*1.6, abs(sd)));
  col += u_pal[4]*.55*ol*u_outline;
  o = vec4(col, 1.);
}`;

