/* Hero: a phone buzzes itself off a workbench. The bench is two renders of one scene (window light, lamp light).
   The phone, its shadow, the sawdust and the coffee ripples are drawn live in WebGL2. No libraries. */
(function () {
  "use strict";
  var hero = document.getElementById("catch"), cv = hero && hero.querySelector("canvas"); if (!cv) { return; }
  var hit = document.getElementById("grab"), say = document.getElementById("say"), again = document.getElementById("again"), snd = document.getElementById("snd"), bar = document.getElementById("rings");
  var calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  var VIEW = {
    wide: { vp: [3.111111,0,0,0,0.221907,3.221137,0.652799,0.652669,-0.257599,2.616449,-0.757795,-0.757643,3.576898,-0.195378,10.322371,10.520288], eye: [0.0,-6.6,8.2], w: 1600, h: 1200, mug: [1.62,2.25], y0: 2, top: 2.1, fx: 0.73 },
    tall: { vp: [6.111111,0,0,0,0,2.061601,0.635056,0.634929,0,1.717035,-0.772725,-0.772571,0,-1.159935,10.636785,10.834639], eye: [0.0,-6.6,8.6], w: 720, h: 1640, mug: [1.22,2.55], y0: 2, top: 2.1, fx: 0.5 }
  };
  var HX = .41, HY = .84, HZ = .046, RC = .125, LAND = -1.21, G = 30;
  var gl, view, name = "", W = 0, H = 0, dpr = 1, M, IM, prog = {}, tex = {}, mesh, sv, sg, st;
  var state = "ring", p = [0, 0, HZ], q = [0, 0, 0], v = [0, 0, 0], w = [0, 0], theta = 0, slide = 0, fell = "bench", contact = 0;
  var pan = 0, lamp = 0, buzz = 0, rings = 0, clock = 0, last = 0, raf = 0, seen = true, ready = false, drag = null, screenAt = -1, tsince = 0, home = [0, 1], jx = 0, jy = 0, rip = 0, slow = 0, acc = 0;

  /* ---------- small matrix kit (column major) ---------- */
  function mul(a, b) { var o = [], i, j, k, s; for (j = 0; j < 4; j++) { for (i = 0; i < 4; i++) { s = 0; for (k = 0; k < 4; k++) { s += a[k * 4 + i] * b[j * 4 + k]; } o[j * 4 + i] = s; } } return o; }
  function inv(m) {
    var a = [], i, j, k, t, r, f; for (i = 0; i < 4; i++) { a[i] = []; for (j = 0; j < 4; j++) { a[i][j] = m[j * 4 + i]; a[i][j + 4] = i === j ? 1 : 0; } }
    for (i = 0; i < 4; i++) { r = i; for (j = i; j < 4; j++) { if (Math.abs(a[j][i]) > Math.abs(a[r][i])) { r = j; } } t = a[i]; a[i] = a[r]; a[r] = t; t = a[i][i]; for (k = 0; k < 8; k++) { a[i][k] /= t; } for (j = 0; j < 4; j++) { if (j !== i) { f = a[j][i]; for (k = 0; k < 8; k++) { a[j][k] -= f * a[i][k]; } } } }
    var o = []; for (i = 0; i < 4; i++) { for (j = 0; j < 4; j++) { o[j * 4 + i] = a[i][j + 4]; } } return o;
  }
  function ap(m, x, y, z) { var o = [0, 0, 0, 0], i; for (i = 0; i < 4; i++) { o[i] = m[i] * x + m[4 + i] * y + m[8 + i] * z + m[12 + i]; } return o; }
  /* q = pitch about x (bottom edge dips when positive), yaw about z, roll about the long axis */
  function pose() {
    var a = q[0], b = q[1], c = q[2], ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), cc = Math.cos(c), sc = Math.sin(c);
    var Rz = [cb, sb, 0, 0, -sb, cb, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], Rx = [1, 0, 0, 0, 0, ca, sa, 0, 0, -sa, ca, 0, 0, 0, 0, 1], Ry = [cc, 0, -sc, 0, 0, 1, 0, 0, sc, 0, cc, 0, 0, 0, 0, 1];
    var m = mul(Rx, mul(Rz, Ry)); m[12] = p[0] + jx; m[13] = p[1] + jy; m[14] = p[2]; return m;
  }

  /* ---------- shaders ---------- */
  var COMMON = "#version 300 es\nprecision highp float;\nvec3 lin(vec3 c){return c*c*(c*.305306+.682171)+c*.012523;}\nvec3 film(vec3 x){x*=1.36;x=(x*(2.51*x+.03))/(x*(2.43*x+.59)+.14);return pow(clamp(x,0.,1.),vec3(1./2.2));}\n";
  var PLATE_V = "#version 300 es\nin vec2 a;out vec2 n;void main(){n=a;gl_Position=vec4(a,0.,1.);}";
  var PLATE_F = COMMON + "in vec2 n;out vec4 o;uniform sampler2D A,B;uniform mat4 IM,PH;uniform vec4 F;uniform vec3 eye;uniform vec2 K;uniform vec3 mug;uniform vec3 rip;uniform vec4 glow;uniform float land;\n" +
    "vec3 at(vec3 e,vec3 d,float z){return e+d*((z-e.z)/d.z);}\n" +
    "float box(vec2 q){vec2 d=abs(q)-vec2(" + (HX - RC) + "," + (HY - RC) + ");return length(max(d,0.))+min(max(d.x,d.y),0.)-" + RC + ";}\n" +
    "float sh(vec3 g,vec3 l,float k){vec3 N=PH[2].xyz,c=PH[3].xyz-N*" + HZ + ";float dn=dot(l,N);if(abs(dn)<.12)dn=.12*(dn<0.?-1.:1.);float t=dot(c-g,N)/dn;if(t<-.03)return 0.;t=max(t,0.);vec3 h=g+l*t-PH[3].xyz;float d=box(vec2(dot(h,PH[0].xyz),dot(h,PH[1].xyz)));float s=.012+k*t;return (1.-smoothstep(-s,s,d))/(1.+t*k*1.3);}\n" +
    "void main(){vec4 f=IM*vec4(n,1.,1.);vec3 d=normalize(f.xyz/f.w-eye);vec2 u=n*F.xy+F.zw;\n" +
    "vec3 c=at(eye,d,mug.z);vec2 r=c.xy-mug.xy;float R=length(r);float spec=0.;if(R<.52&&rip.x>.001){float e=smoothstep(.52,.44,R);float s=(sin(R*52.-rip.y)+.5*sin(R*83.-rip.y*1.7))*rip.x*e;u+=normalize(r+1e-4)*s*.0016;spec=max(0.,s)*.013*e;}\n" +
    "vec3 a=lin(texture(A,u).rgb),b=lin(texture(B,u).rgb);vec3 g=at(eye,d,0.);float bench=step(0.,g.y);if(bench<.5)g=at(eye,d,land);\n" +
    "float ok=bench>.5?1.:step(-2.6,g.y)*step(g.y,-.3);vec3 lc=normalize(vec3(-.78,.18,.72)),ll=normalize(vec3(2.6,4.6,6.6)-g);\n" +
    "float up=PH[3].z-g.z;float ao=sh(g,vec3(0.,0.,1.),.55);float sc=max(sh(g,lc,.34),0.)*.72,sl=sh(g,ll,.075)*.93;if(up<0.||(bench>.5&&PH[3].y<-.6)){sc=sl=ao=0.;}\n" +
    "a*=1.-ok*sc;b*=1.-ok*sl;a*=1.-ok*ao*.55;b*=1.-ok*ao*.35;\n" +
    "vec3 h=g-PH[3].xyz;float dd=max(0.,box(vec2(dot(h,PH[0].xyz),dot(h,PH[1].xyz))));vec3 alb=a/(dot(a,vec3(.33))+.02)*.33+.12;float gl=exp(-dd*2.6)*.6+exp(-dd*7.)*.7;\n" +
    "vec3 col=a*K.x+b*K.y+glow.rgb*glow.w*gl*alb*.09*ok+vec3(.6,.8,1.)*spec;\n" +
    "o=vec4(film(col),1.);}";
  var ENV = "vec3 env(vec3 d,vec2 K){float t=d.z*.5+.5;vec3 c=mix(vec3(.012,.014,.02),vec3(.10,.14,.21),smoothstep(.2,1.,t));vec3 w=normalize(vec3(-7.2,3.,6.));float a=dot(d,w);vec3 s=normalize(cross(vec3(0.,0.,1.),w)),q=cross(w,s);vec2 e=vec2(dot(d,s),dot(d,q))/max(a,.01);float pane=a>0.?smoothstep(.36,.33,abs(e.x))*smoothstep(.33,.30,abs(e.y))*smoothstep(.012,.03,abs(e.x))*smoothstep(.012,.03,abs(e.y)):0.;c+=vec3(.55,.75,1.)*pane*2.6;c+=vec3(.5,.7,1.)*.10*smoothstep(.55,.9,d.y+d.z*.4)*K.x;vec3 L=normalize(vec3(2.4,3.8,6.4));float m=max(0.,dot(d,L));c=c*K.x+K.y*(vec3(1.,.66,.34)*(pow(m,900.)*30.+pow(m,40.)*.9+.10*t)+vec3(.05,.03,.015));return c;}\n";
  var PHONE_V = "#version 300 es\nin vec3 a,b;uniform mat4 M,PH;out vec3 l,N,w;void main(){l=a;vec4 g=PH*vec4(a,1.);w=g.xyz;N=mat3(PH)*b;gl_Position=M*g;}";
  var PHONE_F = COMMON + ENV + "in vec3 l,N,w;out vec4 o;uniform sampler2D S;uniform vec3 eye;uniform vec2 K;uniform float al,pw,cool;\n" +
    "float box(vec2 q,vec2 b,float r){vec2 d=abs(q)-b+r;return length(max(d,0.))+min(max(d.x,d.y),0.)-r;}\n" +
    "void main(){vec3 n=normalize(N),V=normalize(eye-w),R=reflect(-V,n);float nv=max(0.,dot(n,V));vec3 c;\n" +
    "float top=step(" + (HZ - .0025) + ",l.z);float d=box(l.xy,vec2(" + (HX - .034) + "," + (HY - .034) + ")," + (RC - .03) + ");float aa=fwidth(d);\n" +
    "if(top>.5&&d<.012){float F=.04+.96*pow(1.-nv,5.);vec2 u=vec2(l.x/" + ((HX - .034) * 2) + ",-l.y/" + ((HY - .034) * 2) + ")+.5;vec3 e=lin(texture(S,u,-.6).rgb);float m=smoothstep(aa,-aa,d);\n" +
    "float cam=length(l.xy-vec2(0.," + (HY - .105) + "));e*=smoothstep(.026,.030,cam);vec3 r=env(R,K);c=vec3(.004)+e*m*pw+r*F*1.15+smoothstep(.014,.009,cam)*vec3(.01,.015,.03);\n" +
    "float sm=sin(l.x*9.+l.y*3.)*sin(l.y*7.-l.x*4.);c+=r*.012*smoothstep(.1,.9,sm);}\n" +
    "else{vec3 r=env(normalize(R+vec3(0.,0.,.1)),K);vec3 base=vec3(.34,.36,.40);c=base*(r*1.25+.05*K.x*(n.z*.5+.6)+vec3(1.,.66,.34)*K.y*.22*max(0.,dot(n,normalize(vec3(.35,.55,.8)))));\n" +
    "c+=vec3(.35,.5,.75)*K.x*.34*max(0.,dot(n,normalize(vec3(-.8,.2,.45))))*base;\n" +
    "if(n.y<-.6){float s=box(l.xz,vec2(.062,.016),.016);c*=smoothstep(-.002,.004,s)*.92+.08;for(int i=0;i<5;i++){float f=float(i)*.038+.13;c*=.15+.85*smoothstep(.006,.011,min(length(l.xz-vec2(f,0.)),length(l.xz+vec2(f,0.))));}}\n" +
    "if(abs(n.x)>.8){float s=box(l.yz-vec2(.28,0.),vec2(.11,.014),.012);c*=.35+.65*smoothstep(-.001,.006,abs(s));}}\n" +
    "o=vec4(film(c),al);}";
  var DUST_V = COMMON + "in vec2 a;in vec4 i;in vec4 j;uniform mat4 M;uniform sampler2D A,B;uniform vec4 F;uniform vec2 K;uniform float sh;out vec3 c;out float al;void main(){float s=sin(j.x),k=cos(j.x);vec2 r=vec2(a.x*j.y,a.y*j.y*j.z);r=mat2(k,s,-s,k)*r;vec3 g=vec3(i.xy+r,i.z+.006+a.x*j.w*.02);if(sh>.5){g.z=.003;g.xy+=vec2(.013,-.004)+vec2(.8,-.2)*i.z;}gl_Position=M*vec4(g,1.);vec4 q=M*vec4(i.xy,0.,1.);vec2 u=q.xy/q.w*F.xy+F.zw;vec3 L=lin(textureLod(A,u,4.).rgb)*K.x+lin(textureLod(B,u,4.).rgb)*K.y;float br=.75+1.1*j.w;c=sh>.5?vec3(0.):film(L*br*vec3(1.7,1.72,1.75)+.004);al=sh>.5?.38/(1.+i.z*9.):1.;}";
  var DUST_F = "#version 300 es\nprecision mediump float;in vec3 c;in float al;out vec4 o;void main(){o=vec4(c,al);}";

  function sp(n, vs, fs, at) {
    var P = gl.createProgram(); [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].forEach(function (s) { var x = gl.createShader(s[0]); gl.shaderSource(x, s[1]); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) { throw new Error(n + gl.getShaderInfoLog(x)); } gl.attachShader(P, x); });
    at.forEach(function (a, i) { gl.bindAttribLocation(P, i, a); }); gl.linkProgram(P); if (!gl.getProgramParameter(P, gl.LINK_STATUS)) { throw new Error(gl.getProgramInfoLog(P)); }
    var U = {}, k = gl.getProgramParameter(P, gl.ACTIVE_UNIFORMS), i, f; for (i = 0; i < k; i++) { f = gl.getActiveUniform(P, i).name; U[f] = gl.getUniformLocation(P, f); } prog[n] = { p: P, u: U };
  }
  function slab() {
    var pts = [], i, k, a, n = 12, vs = [], ix = [], prof = [], b = .034;
    for (k = 0; k < 4; k++) { for (i = 0; i <= n; i++) { a = (k + i / n) * Math.PI / 2; pts.push([Math.cos(a), Math.sin(a), (k === 0 || k === 3 ? 1 : -1) * (HX - RC), (k < 2 ? 1 : -1) * (HY - RC)]); } }
    for (i = 0; i <= 8; i++) { a = Math.PI / 2 - i / 8 * Math.PI; prof.push([RC - b * .55 + Math.cos(a) * b * .55, Math.sin(a) * HZ, Math.cos(a), Math.sin(a)]); }
    prof.forEach(function (r) { pts.forEach(function (t) { vs.push(t[2] + t[0] * r[0], t[3] + t[1] * r[0], r[1], t[0] * r[2], t[1] * r[2], r[3]); }); });
    var m = pts.length; for (k = 0; k < 8; k++) { for (i = 0; i < m; i++) { a = (i + 1) % m; ix.push(k * m + i, (k + 1) * m + i, k * m + a, k * m + a, (k + 1) * m + i, (k + 1) * m + a); } }
    [[0, 1], [8, -1]].forEach(function (e) { var s = vs.length / 6; vs.push(0, 0, e[1] * HZ, 0, 0, e[1]); pts.forEach(function (t) { vs.push(t[2] + t[0] * prof[e[0]][0], t[3] + t[1] * prof[e[0]][0], e[1] * HZ, 0, 0, e[1]); }); for (i = 0; i < m; i++) { a = (i + 1) % m; if (e[1] > 0) { ix.push(s, s + 1 + i, s + 1 + a); } else { ix.push(s, s + 1 + a, s + 1 + i); } } });
    var va = gl.createVertexArray(); gl.bindVertexArray(va); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(vs), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(ix), gl.STATIC_DRAW); mesh = { va: va, n: ix.length };
  }
  /* sawdust: real little flakes that hop when the bench shakes and get shoved by the phone */
  var ND = 900, dp = new Float32Array(ND * 4), dj = new Float32Array(ND * 4), dv = new Float32Array(ND * 3), dva, dbuf, seed = 5;
  function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
  function nor() { return Math.sqrt(-2 * Math.log(rnd() + 1e-9)) * Math.cos(6.283 * rnd()); }
  function dust() {
    var i, k, s; for (i = 0; i < ND; i++) { k = i * 4; s = i % 3; dp[k] = s === 0 ? nor() * .55 - .75 : s === 1 ? nor() * .5 + .85 : nor() * 1.6; dp[k + 1] = Math.abs(s === 0 ? 1.7 + nor() * .7 : s === 1 ? .9 + nor() * .5 : rnd() * 3.6) + .03; dp[k + 2] = 0; dj[k] = rnd() * 6.28; dj[k + 1] = .006 + .017 * Math.pow(rnd(), 2.5) + (i % 40 === 0 ? .03 : 0); dj[k + 2] = .25 + rnd() * .6; dj[k + 3] = rnd(); dv[i * 3] = dv[i * 3 + 1] = dv[i * 3 + 2] = 0; }
    dva = gl.createVertexArray(); gl.bindVertexArray(dva); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -.8, 1, -1, -.7, 1, 1, .8]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    dbuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, dbuf); gl.bufferData(gl.ARRAY_BUFFER, dp, gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(1, 1);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, dj, gl.STATIC_DRAW); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(2, 1); shove(true);
  }
  function shove(all) {
    if (fell !== "bench") { return; } var i, k, dx, dy, lx, ly, cb = Math.cos(-q[1]), sb = Math.sin(-q[1]), ex, ey;
    for (i = 0; i < ND; i++) { k = i * 4; if (dp[k + 2] > .09) { continue; } dx = dp[k] - p[0]; dy = dp[k + 1] - p[1]; lx = cb * dx - sb * dy; ly = sb * dx + cb * dy; ex = HX + .012 - Math.abs(lx); ey = HY + .012 - Math.abs(ly); if (ex > 0 && ey > 0) { if (ex < ey) { lx += lx < 0 ? -ex : ex; } else { ly += ly < 0 ? -ey : ey; } dp[k] = p[0] + cb * lx + sb * ly; dp[k + 1] = p[1] - sb * lx + cb * ly; if (!all) { dv[i * 3 + 2] += rnd() * .35; } } }
  }
  function flakes(dt) {
    var i, k, m, d; for (i = 0; i < ND; i++) {
      k = i * 4; m = i * 3; if (buzz > .1 && fell === "bench" && dp[k + 2] <= 0 && dp[k + 1] > 0) { d = Math.hypot(dp[k] - p[0], (dp[k + 1] - p[1]) * .6); if (d < 1.9 && rnd() < dt * 16 * (1.9 - d)) { dv[m + 2] = (.35 + rnd() * .9) * (2.1 - d) * .55; dv[m] = nor() * .10 + (dp[k] - p[0]) * .05; dv[m + 1] = nor() * .10 - .03; } }
      if (dp[k + 2] > 0 || dv[m + 2] > 0 || dp[k + 1] < 0) { dv[m + 2] -= 9 * dt; dp[k] += dv[m] * dt; dp[k + 1] += dv[m + 1] * dt; dp[k + 2] += dv[m + 2] * dt; if (dp[k + 1] > 0 && dp[k + 2] <= 0) { dp[k + 2] = 0; dv[m + 2] = 0; } if (dp[k + 2] < -6) { dp[k + 2] = -6; dv[m + 2] = 0; } }
    }
  }

  /* ---------- the phone's own screen, drawn as a picture ---------- */
  function rr(x, y, a, b, r) { sg.beginPath(); sg.moveTo(x + r, y); sg.arcTo(x + a, y, x + a, y + b, r); sg.arcTo(x + a, y + b, x, y + b, r); sg.arcTo(x, y + b, x, y, r); sg.arcTo(x, y, x + a, y, r); sg.closePath(); }
  function handset(x, y, s, rot) { sg.save(); sg.translate(x, y); sg.rotate(rot); sg.lineWidth = s * .30; sg.lineCap = "butt"; sg.strokeStyle = "#fff"; sg.beginPath(); sg.arc(0, s * .55, s * .92, Math.PI * 1.2, Math.PI * 1.8); sg.stroke(); sg.fillStyle = "#fff"; [-1, 1].forEach(function (d) { sg.save(); sg.translate(d * s * .72, s * .08); sg.rotate(d * .52); rr(-s * .24, -s * .24, s * .48, s * .46, s * .12); sg.fill(); sg.restore(); }); sg.restore(); }
  function word(t, y, size, wt, col) { sg.font = wt + " " + size + "px system-ui,-apple-system,'Segoe UI',Roboto,sans-serif"; sg.fillStyle = col; sg.fillText(t, 256, y); }
  function face() {
    var T = clock, k = Math.floor(T * 15) + state; if (k === screenAt) { return; } screenAt = k; var a, i, r, g;
    sg.textAlign = "center"; g = sg.createLinearGradient(0, 0, 160, 1024);
    if (state === "ring") { g.addColorStop(0, "#0b5f63"); g.addColorStop(.5, "#0a3a52"); g.addColorStop(1, "#0a1c33"); } else if (state === "live") { g.addColorStop(0, "#0c7a55"); g.addColorStop(.6, "#0a4d45"); g.addColorStop(1, "#08282c"); } else { g.addColorStop(0, "#1d2530"); g.addColorStop(1, "#0a0e15"); }
    sg.fillStyle = g; sg.fillRect(0, 0, 512, 1024);
    if (state === "ring") {
      word("Incoming call", 190, 42, 500, "#b9f3df"); word("New", 306, 112, 700, "#fff"); word("customer", 408, 104, 700, "#fff");
      a = buzz > .1 ? Math.sin(T * 34) * .16 : 0; for (i = 0; i < 3; i++) { r = ((T * .75 + i / 3) % 1); sg.beginPath(); sg.arc(256, 745, 92 + r * 92, 0, 6.3); sg.strokeStyle = "rgba(94,240,180," + (.55 * (1 - r)).toFixed(3) + ")"; sg.lineWidth = 7; sg.stroke(); }
      sg.beginPath(); sg.arc(256, 745, 94, 0, 6.3); sg.fillStyle = "#1fc777"; sg.fill(); handset(256, 738, 62, -.78 + a * 1.4); word("Tap to answer", 950, 46, 600, "#fff");
    } else if (state === "live") {
      word("Connected", 190, 42, 500, "#c5ffe4"); word("New", 306, 112, 700, "#fff"); word("customer", 408, 104, 700, "#fff"); i = Math.floor(tsince); word("0:" + (i < 10 ? "0" : "") + i % 60, 500, 58, 500, "#d9ffee");
      for (i = 0; i < 13; i++) { r = 20 + 110 * Math.abs(Math.sin(T * (3.1 + i % 4) + i * 1.7) * Math.sin(T * 1.3 + i * .6)) * (1 - Math.abs(i - 6) / 9); sg.fillStyle = "#7df5c0"; rr(76 + i * 29, 745 - r / 2, 15, r, 7); sg.fill(); }
    } else {
      word("Missed call", 215, 54, 600, "#ff9d92"); word("New", 326, 112, 700, "#fff"); word("customer", 428, 104, 700, "#fff"); sg.fillStyle = "rgba(255,255,255,.10)"; rr(46, 610, 420, 190, 34); sg.fill();
      sg.lineWidth = 11; sg.strokeStyle = "#dfe6ee"; [150, 214].forEach(function (x) { sg.beginPath(); sg.arc(x - 22, 705, 25, 0, 6.3); sg.stroke(); }); sg.beginPath(); sg.moveTo(128, 730); sg.lineTo(192, 730); sg.stroke(); sg.textAlign = "left"; sg.font = "600 44px system-ui,sans-serif"; sg.fillStyle = "#fff"; sg.fillText("Voicemail", 236, 720); sg.textAlign = "center";
    }
    sg.fillStyle = "rgba(255,255,255,.85)"; rr(176, 996, 160, 8, 4); sg.fill();
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, st); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sv); gl.generateMipmap(gl.TEXTURE_2D);
  }

  /* ---------- camera: the plate covers the stage, anchored on the bench edge ---------- */
  var F, zone = [0, 1], S = 1;
  function plateY(y, z) { var e = ap(view.vp, 0, y, z); return (.5 - e[1] / e[3] * .5) * view.h * S; }
  /* free area between the words and the buttons; the bench edge, the start point and the landing all fit inside it */
  function layout() {
    var r = hero.getBoundingClientRect(), t = hero.querySelector(".top").getBoundingClientRect(), a = hero.querySelector(".act").getBoundingClientRect(), y;
    S = Math.max(W / view.w, H / view.h); zone = name === "tall" ? [t.bottom - r.top + 8, a.top - r.top - 8] : [16, H - 16];
    var edge = name === "tall" ? zone[1] - 44 : H * .70, low = view.h * S - H;
    view.rest = Math.max(0, Math.min(low, plateY(0, 0) - edge)); view.low = Math.max(view.rest, plateY(-1.35, LAND) - (zone[0] + zone[1]) / 2); if (name === "wide") { view.low = Math.min(view.low, low + 80); }
    for (y = view.top; y > 1.15; y -= .05) { if (plateY(y + HY, .1) - view.rest > zone[0]) { break; } } view.y0 = y;
  }
  function frameUp() {
    var a = view.w, b = view.h, s = S, e = ap(view.vp, 0, 0, 0), ex = (e[0] / e[3] * .5 + .5) * a * s;
    var ox = Math.max(0, Math.min(a * s - W, ex - W * view.fx)), oy = view.rest + (view.low - view.rest) * pan;
    var sx = a * s / W, sy = b * s / H, tx = (a * s - 2 * ox) / W - 1, ty = 1 - (b * s - 2 * oy) / H;
    M = mul([sx, 0, 0, 0, 0, sy, 0, 0, 0, 0, 1, 0, tx, ty, 0, 1], view.vp); IM = inv(M); F = [.5 / sx, .5 / sy, .5 - tx * .5 / sx, .5 - ty * .5 / sy];
  }
  function px(x, y, z) { var c = ap(M, x, y, z); return [(c[0] / c[3] * .5 + .5) * W, (.5 - c[1] / c[3] * .5) * H]; }
  function onBench(cx, cy) { var r = cv.getBoundingClientRect(), a = (cx - r.left) / W * 2 - 1, b = 1 - (cy - r.top) / H * 2, f = ap(IM, a, b, 1), e = view.eye, d = [f[0] / f[3] - e[0], f[1] / f[3] - e[1], f[2] / f[3] - e[2]], t = -e[2] / d[2]; return [e[0] + d[0] * t, e[1] + d[1] * t]; }

  /* ---------- what happens ---------- */
  function reset() { state = "ring"; fell = "bench"; p = [0, view.y0, HZ]; q = [0, .10, 0]; v = [0, 0, 0]; w = [0, 0]; theta = 0; slide = 0; rings = 0; clock = 0; tsince = 0; buzz = 0; hero.dataset.state = "ring"; say.textContent = say.dataset.ring; }
  function catchIt() { if (state !== "ring") { return; } state = "live"; tsince = 0; home = [Math.max(-.5, Math.min(.5, p[0])) * .4, 1.0]; hero.dataset.state = "live"; say.textContent = say.dataset.live; hit.setAttribute("aria-label", "Call answered"); tone("up"); go(); }
  function lost() { state = "vm"; tsince = 0; hero.dataset.state = "vm"; say.textContent = say.dataset.vm; hit.setAttribute("aria-label", "Voicemail"); }
  function step(dt) {
    clock += dt; tsince += dt; var c, a, on = false, T, i;
    if (state === "ring") {
      T = (clock - .35) / 1.72; i = Math.floor(T); a = T - i; if (T >= 0 && fell === "bench") { on = a < .60; if (i + 1 !== rings) { rings = i + 1; marks(); } }
      if (fell === "air") { on = a < .60; }
    }
    c = on ? 1 : 0; buzz += (c - buzz) * Math.min(1, dt * 26); rip += (buzz - rip) * Math.min(1, dt * (buzz > rip ? 9 : 1.6));
    jx = buzz * .006 * Math.sin(clock * 610) + buzz * .004 * nor(); jy = buzz * .0045 * Math.cos(clock * 487);
    if (state === "live") {
      lamp += (1 - lamp) * Math.min(1, dt * 4.2); pan += (0 - pan) * Math.min(1, dt * 4);
      if (!drag) { a = Math.min(1, dt * 7); if (fell !== "bench") { p[2] += (.75 - p[2]) * a * 1.4; p[1] += (home[1] - p[1]) * a; p[0] += (home[0] - p[0]) * a; q[0] += (0 - q[0]) * a * 1.2; q[2] += (0 - q[2]) * a; if (p[1] > .55 && p[2] > .3) { fell = "bench"; } } else { p[0] += (home[0] - p[0]) * a * .6; p[1] += (home[1] - p[1]) * a * .6; p[2] += (HZ - p[2]) * a; q[0] += (0 - q[0]) * a; q[1] += (.05 - q[1]) * a * .5; q[2] += (0 - q[2]) * a; } }
    } else {
      lamp += (0 - lamp) * Math.min(1, dt * 5);
      if (state === "ring" && fell === "bench") {
        pan += (0 - pan) * Math.min(1, dt * 3);
        if (buzz > .05 && !drag) { /* stick-slip creep: tiny random hops with a bias toward the low edge */ slow += (rnd() - slow) * .22; p[1] -= buzz * dt * (.10 + 1.02 * slow * slow) * (view.y0 / 2.35) * 1.05; p[0] += buzz * dt * nor() * .10 - p[0] * dt * .06; q[1] += buzz * dt * (nor() * .55 - q[1] * .5); q[0] = Math.max(0, .34 - p[1]) * .05 * buzz * (1 + Math.sin(clock * 47)); if (p[1] < .02) { fell = "tip"; theta = q[0] + .02; w[0] = .25; slide = 0; } }
      } else if (fell === "tip") {
        w[0] += (2.0 + 11 * Math.sin(theta)) * dt; theta += w[0] * dt; v[1] += G * .42 * Math.sin(theta) * dt; slide += v[1] * dt; q[0] = theta; q[2] += dt * .12;
        p[1] = -slide * Math.cos(theta) - HZ * Math.sin(theta) - .02; p[2] = -slide * Math.sin(theta) + HZ * Math.cos(theta);
        if (theta > .98 || slide > HY) { fell = "air"; v = [.12, -v[1] * Math.cos(theta) - 1.0, -v[1] * Math.sin(theta)]; w[0] = Math.min(w[0], 1.1); }
        pan += (1 - pan) * Math.min(1, dt * 2.6);
      } else if (fell === "air") {
        v[2] -= G * .62 * dt; p[0] += v[0] * dt; p[1] += v[1] * dt; p[2] += v[2] * dt; q[0] += w[0] * dt; w[0] *= 1 - dt * 1.5; pan += (1 - pan) * Math.min(1, dt * 4);
        if (p[2] - HY * Math.sin(q[0]) <= LAND - .10) { fell = "flop"; contact = p[1] - HY * Math.cos(q[0]); contact = Math.max(-2.46, Math.min(-2.28, contact)); w[0] = -.6; v[2] = 0; w[1] = 0; lost(); tone("thud"); slide = p[1] - HY * Math.cos(q[0]) - contact; }
      } else if (fell === "flop") {
        w[0] -= 15 * Math.cos(q[0]) * dt; q[0] += w[0] * dt; if (q[0] < 0) { q[0] = 0; w[0] = Math.abs(w[0]) > .5 ? -w[0] * .24 : 0; } slide *= 1 - Math.min(1, dt * 9); q[2] *= 1 - Math.min(1, dt * 5);
        p[1] = contact + slide + HY * Math.cos(q[0]); a = LAND + HZ - .10 * Math.sin(Math.min(1.2, q[0])); p[2] = a + HY * Math.sin(q[0]); pan += (1 - pan) * Math.min(1, dt * 4);
      }
    }
    flakes(dt); shove(false); hum();
  }
  function marks() { var k = bar.children, i; for (i = 0; i < k.length; i++) { k[i].className = i < rings ? "on" : ""; } }

  /* ---------- drawing ---------- */
  function use(n) { gl.useProgram(prog[n].p); return prog[n].u; }
  function draw() {
    var u, PH = pose(), kc = 1 - lamp * .22, kw = lamp * .95, c;
    frameUp(); face(); gl.viewport(0, 0, cv.width, cv.height); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    u = use("plate"); gl.uniform1i(u.A, 0); gl.uniform1i(u.B, 1); gl.uniformMatrix4fv(u.IM, false, IM); gl.uniformMatrix4fv(u.PH, false, PH); gl.uniform4fv(u.F, F); gl.uniform3fv(u.eye, view.eye); gl.uniform2f(u.K, kc, kw); gl.uniform3f(u.mug, view.mug[0], view.mug[1], .90); gl.uniform3f(u.rip, rip * (state === "ring" ? 1 : .6), clock * 26, 0); gl.uniform1f(u.land, LAND);
    c = state === "live" ? [.25, 1, .6, .5] : state === "vm" ? [.5, .6, .8, .22] : [.15, .85, .8, .7 + .5 * buzz]; gl.uniform4fv(u.glow, c); gl.bindVertexArray(sg.q); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    u = use("dust"); gl.bindVertexArray(dva); gl.bindBuffer(gl.ARRAY_BUFFER, dbuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, dp); gl.uniform1i(u.A, 0); gl.uniform1i(u.B, 1); gl.uniformMatrix4fv(u.M, false, M); gl.uniform4fv(u.F, F); gl.uniform2f(u.K, kc, kw); gl.uniform1f(u.sh, 1); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, ND); gl.uniform1f(u.sh, 0); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, ND);
    u = use("phone"); gl.enable(gl.CULL_FACE); gl.bindVertexArray(mesh.va); gl.uniform1i(u.S, 2); gl.uniformMatrix4fv(u.M, false, M); gl.uniform3fv(u.eye, view.eye); gl.uniform2f(u.K, kc, kw); gl.uniform1f(u.pw, state === "vm" ? .62 : 1.0);
    gl.uniformMatrix4fv(u.PH, false, PH); gl.uniform1f(u.al, 1); gl.drawElements(gl.TRIANGLES, mesh.n, gl.UNSIGNED_SHORT, 0);
    if (buzz > .15) { PH[12] -= jx * 2.1; PH[13] -= jy * 2.1; gl.uniformMatrix4fv(u.PH, false, PH); gl.uniform1f(u.al, .45); gl.drawElements(gl.TRIANGLES, mesh.n, gl.UNSIGNED_SHORT, 0); }
    gl.disable(gl.CULL_FACE);
    /* keep the real button over the drawn phone */
    var m = pose(), x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; [[-HX, -HY], [HX, -HY], [HX, HY], [-HX, HY]].forEach(function (k) { var g = ap(m, k[0], k[1], HZ), s = px(g[0], g[1], g[2]); x0 = Math.min(x0, s[0]); x1 = Math.max(x1, s[0]); y0 = Math.min(y0, s[1]); y1 = Math.max(y1, s[1]); });
    hit.style.transform = "translate(" + x0.toFixed(1) + "px," + y0.toFixed(1) + "px)"; hit.style.width = (x1 - x0).toFixed(1) + "px"; hit.style.height = (y1 - y0).toFixed(1) + "px";
  }
  function size() {
    W = hero.clientWidth; H = hero.clientHeight; dpr = Math.min(W > 1500 ? 1.25 : 1.75, window.devicePixelRatio || 1); cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    var n = W / H < 1.0 ? "tall" : "wide"; if (n !== name) { name = n; view = VIEW[n]; layout(); reset(); ready = false; plates(n); } else { layout(); }
  }
  function plates(n) {
    var left = 2; ["cool", "lamp"].forEach(function (k, i) { var im = new Image(); im.decoding = "async"; im.onload = function () { if (name !== n) { return; } gl.activeTexture(i ? gl.TEXTURE1 : gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, i ? tex.b : tex.a); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, im); gl.generateMipmap(gl.TEXTURE_2D); if (--left === 0) { ready = true; dustReset(); if (calm) { still(); } else { go(); } } }; im.src = "/hero/" + n + "-" + k + ".webp"; });
  }
  function dustReset() { seed = 5; dust(); }
  function still() { p[1] = 1.0; q[1] = .06; shove(true); draw(); hero.classList.add("on"); }
  function tick(t) {
    raf = 0; if (!ready || !seen || document.hidden) { return; } var dt = Math.min(.05, Math.max(0, (t - last) / 1000)), n; last = t; acc = Math.min(.1, acc + dt); n = 0;
    while (acc >= 1 / 120 && n++ < 12) { step(1 / 120); acc -= 1 / 120; }
    draw(); hero.classList.add("on");
    if ((state === "vm" && tsince > 4) || (state === "live" && tsince > 40)) { return; } /* settled: stop drawing */
    raf = requestAnimationFrame(tick);
  }
  function go() { if (calm) { if (ready) { lamp = state === "live" ? 1 : 0; draw(); } return; } if (!raf && ready) { last = performance.now(); raf = requestAnimationFrame(tick); } }

  /* ---------- sound: only after the visitor switches it on ---------- */
  var ac, buzzGain, loud = false;
  function hum() { if (loud && buzzGain) { buzzGain.gain.setTargetAtTime(buzz > .3 && seen ? .16 * (.75 + .25 * rnd()) : 0, ac.currentTime, .012); } }
  function tone(k) { if (!loud || !ac) { return; } var o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime; o.connect(g); g.connect(ac.destination); o.frequency.setValueAtTime(k === "up" ? 520 : 120, t); o.frequency.exponentialRampToValueAtTime(k === "up" ? 780 : 45, t + .14); g.gain.setValueAtTime(k === "up" ? .07 : .3, t); g.gain.exponentialRampToValueAtTime(.001, t + .24); o.start(t); o.stop(t + .26); }
  function sound() {
    loud = !loud; snd.setAttribute("aria-pressed", String(loud)); snd.textContent = loud ? "Sound on" : "Sound off";
    if (loud && !ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); var o = ac.createOscillator(), r = ac.createOscillator(), m = ac.createGain(), f = ac.createBiquadFilter(); buzzGain = ac.createGain(); buzzGain.gain.value = 0; o.type = "sawtooth"; o.frequency.value = 158; r.frequency.value = 27; m.gain.value = 14; r.connect(m); m.connect(o.frequency); f.type = "bandpass"; f.frequency.value = 330; f.Q.value = .8; o.connect(f); f.connect(buzzGain); buzzGain.connect(ac.destination); o.start(); r.start(); } catch (e) { loud = false; } }
    if (!loud && buzzGain) { buzzGain.gain.setTargetAtTime(0, ac.currentTime, .02); }
    if (loud && ac) { ac.resume(); }
  }

  /* ---------- input ---------- */
  hit.addEventListener("pointerdown", function (e) { if (state === "vm" || fell !== "bench") { return; } var b = onBench(e.clientX, e.clientY); drag = { dx: p[0] - b[0], dy: p[1] - b[1] }; try { hit.setPointerCapture(e.pointerId); } catch (z) { /* fine */ } if (state === "ring") { catchIt(); } });
  hit.addEventListener("pointermove", function (e) { if (!drag || calm) { return; } var b = onBench(e.clientX, e.clientY), x = Math.max(-1, Math.min(.95, b[0] + drag.dx)), y = Math.max(.75, Math.min(2.5, b[1] + drag.dy)); q[1] += (Math.max(-.3, Math.min(.3, -(x - p[0]) * 2)) - q[1]) * .15; p[0] = x; p[1] = y; home = [x, y]; tsince = Math.min(tsince, 30); go(); });
  ["pointerup", "pointercancel", "lostpointercapture"].forEach(function (n) { hit.addEventListener(n, function () { drag = null; }); });
  hit.addEventListener("click", function () { if (state === "ring") { catchIt(); } });
  again.addEventListener("click", function () { hit.setAttribute("aria-label", "Answer the call"); reset(); marks(); dustReset(); if (calm) { still(); } else { go(); } hit.focus({ preventScroll: true }); });
  snd.addEventListener("click", sound);

  function boot() {
    try {
      gl = cv.getContext("webgl2", { antialias: true, alpha: false, powerPreference: "high-performance" }); if (!gl) { return; }
      sp("plate", PLATE_V, PLATE_F, ["a"]); sp("phone", PHONE_V, PHONE_F, ["a", "b"]); sp("dust", DUST_V, DUST_F, ["a", "i", "j"]); slab();
      sv = document.createElement("canvas"); sv.width = 512; sv.height = 1024; sg = sv.getContext("2d"); sg.q = gl.createVertexArray(); gl.bindVertexArray(sg.q); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      tex.a = gl.createTexture(); tex.b = gl.createTexture(); st = gl.createTexture(); var an = gl.getExtension("EXT_texture_filter_anisotropic");
      [tex.a, tex.b, st].forEach(function (t) { gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.MIRRORED_REPEAT); if (an && t === st) { gl.texParameteri(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 8); } });
      cv.addEventListener("webglcontextlost", function () { ready = false; hero.classList.remove("on"); });
      hero.classList.add("js-on"); size();
      new ResizeObserver(function () { var a = W, b = H; if (hero.clientWidth !== a || Math.abs(hero.clientHeight - b) > 1) { size(); if (ready) { draw(); } go(); } }).observe(hero);
      new IntersectionObserver(function (e) { seen = e[0].isIntersecting; if (seen) { go(); } else if (buzzGain) { buzzGain.gain.setTargetAtTime(0, ac.currentTime, .02); } }, { threshold: .05 }).observe(hero);
      document.addEventListener("visibilitychange", go);
    } catch (e) { hero.classList.remove("js-on", "on"); if (window.console) { console.warn("Hero stays still:", e.message); } }
  }
  if (document.readyState === "complete") { boot(); } else { addEventListener("load", boot); }
})();
