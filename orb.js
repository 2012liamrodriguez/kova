// KOVA's living orb, the same as on the PC. It draws behind the page and watches what KOVA is doing:
//   ready    -> a calm sphere of light with three orbits
//   sending  -> your words fly into the orb and it bursts
//   thinking -> the sphere opens into a spinning galaxy
//   writing  -> the sphere pulses with each word and sends light to the answer
// It sits where the #orb box is (style.css moves that box), and rests when the app is hidden.
(() => {
  if (window.kovaOrb) return;
  window.kovaOrb = true;

  const canvas = document.createElement("canvas");
  canvas.id = "kova-orb";
  canvas.setAttribute("aria-hidden", "true");
  document.body.prepend(canvas);
  const gl = canvas.getContext("webgl", { alpha: true, antialias: false, powerPreference: "low-power", premultipliedAlpha: true });
  if (!gl) return; // the simple orb from style.css stays
  document.body.classList.add("kv-orb");

  const VERT = `
    attribute vec3 a_pos; attribute vec4 a_rnd;
    uniform float u_kind, u_t, u_r, u_px, u_think, u_talk, u_burst, u_flow, u_flowT;
    uniform vec2 u_res, u_center, u_from, u_to, u_mouse;
    uniform vec3 u_c1, u_c2, u_c3;
    varying vec3 v_col; varying float v_a;
    mat2 rot(float a){ float s=sin(a), c=cos(a); return mat2(c,-s,s,c); }
    void main(){
      vec2 at; float size, a; vec3 col; float t=u_t;
      if (u_kind > 2.5) {                      // light flowing between the orb and the words
        float k = fract(a_rnd.x + u_flowT);
        float e = k*k*(3.0-2.0*k);
        vec2 d = u_to-u_from; vec2 n = vec2(-d.y,d.x)/max(length(d),1.0);
        float arc = sin(k*3.14159);
        at = u_from + d*e + n*arc*(length(d)*0.10*(a_rnd.y-0.5) + 26.0*sin(t*2.0+a_rnd.z*6.28)*(a_rnd.w-0.3));
        size = 1.2 + 2.4*a_rnd.w; a = u_flow*arc*(0.35+0.65*a_rnd.z); col = mix(u_c1,u_c2,k);
      } else if (u_kind > 1.5) {               // far dust across the whole page
        at = (a_pos.xy*0.5+0.5)*u_res + u_mouse*(8.0+22.0*a_rnd.w);
        at.y = mod(at.y - t*(1.5+4.0*a_rnd.z), u_res.y);
        size = 1.0 + 1.7*a_rnd.w; a = (0.16+0.45*a_rnd.y)*(0.6+0.4*sin(t*(0.4+a_rnd.x)+a_rnd.z*6.28)); col = mix(vec3(0.8,0.85,1.0),u_c2,a_rnd.x*0.6);
      } else {
        vec3 p; float bright = 1.0;
        if (u_kind > 0.5) {                    // three thin orbits around the sphere
          float ring = floor(a_pos.z+0.5);
          float ang = a_rnd.x*6.28318 + t*(0.10+0.07*ring)*(mod(ring,2.0)< 0.5?1.0:-1.0) ;
          float rad = 1.24 + 0.13*ring + 0.02*sin(ang*3.0+t) + u_talk*0.05*sin(ang*8.0-t*7.0);
          p = vec3(cos(ang)*rad, 0.0, sin(ang)*rad);
          p.yz = rot(0.5+0.55*ring)*p.yz; p.xy = rot(0.35-0.6*ring)*p.xy;
          float head = fract(a_rnd.x - t*(0.05+0.03*ring+0.22*u_think));
          bright = 0.30 + 2.4*pow(head,14.0);
        } else {
          float n = sin(a_pos.x*3.1+t*0.7)+sin(a_pos.y*4.3-t*0.9+1.7)+sin(a_pos.z*3.7+t*0.6+4.0);
          float wave = sin(dot(a_pos,vec3(9.0,5.0,7.0))-t*7.0)*sin(dot(a_pos,vec3(-6.0,10.0,4.0))+t*5.0);
          float r = a_rnd.w< 0.22 ? 0.42+0.12*a_rnd.y : 1.0;
          r *= 1.0 + 0.013*n + u_talk*(0.15*wave+0.07);
          vec3 ball = a_pos*r;
          float g = sqrt(a_rnd.y); float gr = 0.10+1.42*g;
          float arm = floor(a_rnd.x*3.0)*2.0944;
          float ga = arm + gr*3.4 + (fract(a_rnd.x*3.0)-0.5)*(1.5-0.75*g) - t*(1.9/(0.45+gr));
          vec3 disc = vec3(cos(ga)*gr, (a_rnd.z-0.5)*0.20*(1.4-g), sin(ga)*gr);
          disc.yz = rot(-0.62)*disc.yz; disc.xy = rot(0.22)*disc.xy;
          float k = smoothstep(a_rnd.z*0.55, a_rnd.z*0.55+0.45, u_think);
          p = mix(ball, disc, k);
          p *= 1.0 + u_burst*(0.15+1.1*a_rnd.w*a_rnd.w);
          float spin = t*0.22*(1.0-k);
          p.xz = rot(spin)*p.xz;
          bright = mix(a_rnd.w< 0.22?0.8:1.0, 0.55+1.1*(1.0-g), k);
        }
        p.xz = rot(u_mouse.x*0.35)*p.xz; p.yz = rot(-0.28+u_mouse.y*0.3)*p.yz;
        float s = 1.0/(1.0-p.z*0.24);
        at = u_center + p.xy*s*u_r;
        float depth = clamp(p.z*0.5+0.5,0.0,1.0);
        size = (1.15+1.6*a_rnd.z)*(0.65+0.6*depth)*(0.55+u_r/420.0)*(1.0+0.35*u_talk);
        a = (0.16+0.95*depth*depth)*bright;
        col = mix(u_c1,u_c2,clamp(p.y*0.55+0.5,0.0,1.0));
        col = mix(col,u_c3,clamp(0.75*smoothstep(0.1,1.1,p.x-p.y*0.4)+0.25*a_rnd.x,0.0,1.0)*0.75);
      }
      vec2 c = at/u_res*2.0-1.0;
      gl_Position = vec4(c.x,-c.y,0.0,1.0);
      gl_PointSize = max(size*u_px*1.7,1.5); v_col = col; v_a = a;
    }`;
  const FRAG = `
    precision mediump float; varying vec3 v_col; varying float v_a;
    void main(){
      float d = length(gl_PointCoord-0.5);
      float a = v_a*smoothstep(0.5,0.12,d);
      gl_FragColor = vec4(v_col*a, a*0.55);
    }`;

  const shader = (type, src) => {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error("KOVA orb:", gl.getShaderInfoLog(s));
    return s;
  };
  const prog = gl.createProgram();
  gl.attachShader(prog, shader(gl.VERTEX_SHADER, VERT));
  gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(prog); gl.useProgram(prog);
  const U = {};
  for (const n of ["kind","t","r","px","think","talk","burst","flow","flowT","res","center","from","to","mouse","c1","c2","c3"])
    U[n] = gl.getUniformLocation(prog, "u_" + n);
  const aPos = gl.getAttribLocation(prog, "a_pos"), aRnd = gl.getAttribLocation(prog, "a_rnd");
  gl.enableVertexAttribArray(aPos); gl.enableVertexAttribArray(aRnd);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);

  const cloud = (count, place) => {
    const data = new Float32Array(count * 7);
    for (let i = 0; i !== count; i++) {
      const p = place(i, count);
      data.set([p[0], p[1], p[2], Math.random(), Math.random(), Math.random(), Math.random()], i * 7);
    }
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    return { buf, count };
  };
  const SMALL = Math.min(screen.width, screen.height) < 700; // phones: fewer points, the same look
  const golden = Math.PI * (3 - Math.sqrt(5));
  const sphere = cloud(SMALL ? 8000 : 13000, (i, n) => { const y = 1 - 2 * (i + .5) / n, r = Math.sqrt(1 - y * y), a = i * golden; return [Math.cos(a) * r, y, Math.sin(a) * r]; });
  const orbits = cloud(SMALL ? 1800 : 2400, (i) => [0, 0, i % 3]);
  const dust = cloud(SMALL ? 260 : 420, () => [Math.random() * 2 - 1, Math.random() * 2 - 1, 0]);
  const flow = cloud(SMALL ? 240 : 320, () => [0, 0, 0]);
  const draw = (c, kind) => {
    gl.bindBuffer(gl.ARRAY_BUFFER, c.buf);
    gl.vertexAttribPointer(aPos, 3, gl.FLOAT, false, 28, 0);
    gl.vertexAttribPointer(aRnd, 4, gl.FLOAT, false, 28, 12);
    gl.uniform1f(U.kind, kind); gl.drawArrays(gl.POINTS, 0, c.count);
  };

  // colors for each mood: bottom, top, side. You pick the set on the Settings page.
  const COLORS = {
    cosmic: {
      ready:    [[.30, .78, 1.0], [.52, .38, 1.0], [1.0, .42, .82]],
      thinking: [[.62, .30, 1.0], [1.0, .36, .72], [1.0, .68, .42]],
      writing:  [[.16, .95, .82], [.28, .66, 1.0], [.70, .52, 1.0]],
    },
    ice: {
      ready:    [[.45, .85, 1.0], [.75, .92, 1.0], [.35, .60, 1.0]],
      thinking: [[.25, .48, 1.0], [.55, .75, 1.0], [.90, .97, 1.0]],
      writing:  [[.55, 1.0, .95], [.85, .97, 1.0], [.40, .75, 1.0]],
    },
    emerald: {
      ready:    [[.10, .90, .60], [.50, 1.0, .75], [.20, .75, .90]],
      thinking: [[.75, 1.0, .30], [.20, .95, .55], [1.0, .95, .45]],
      writing:  [[.30, 1.0, .85], [.60, 1.0, .70], [.20, .80, 1.0]],
    },
    sunset: {
      ready:    [[1.0, .62, .25], [1.0, .38, .45], [1.0, .30, .70]],
      thinking: [[1.0, .35, .60], [.80, .35, 1.0], [1.0, .70, .30]],
      writing:  [[1.0, .85, .40], [1.0, .60, .35], [1.0, .45, .60]],
    },
    ruby: {
      ready:    [[1.0, .25, .35], [.85, .15, .40], [1.0, .50, .45]],
      thinking: [[1.0, .15, .50], [1.0, .45, .30], [.90, .30, .90]],
      writing:  [[1.0, .50, .50], [1.0, .30, .40], [1.0, .75, .65]],
    },
  };
  let palette = COLORS.cosmic;
  const color = palette.ready.map((c) => c.slice());
  const now = { x: innerWidth / 2, y: innerHeight * .38, r: 10, think: 0, talk: 0, burst: 0, flow: 0, mx: 0, my: 0 };
  const goal = { x: now.x, y: now.y, r: 200, mx: 0, my: 0 };
  let mood = "ready", sentAt = -9, energy = 0, clock = 0, flowClock = 0, last = performance.now(), lastLook = 0, tail = null;
  addEventListener("pointermove", (e) => { if (e.pointerType === "mouse") { goal.mx = e.clientX / innerWidth * 2 - 1; goal.my = e.clientY / innerHeight * 2 - 1; } }, { passive: true });
  // On a phone, tilting it moves the orb a little, like moving the mouse on the PC
  addEventListener("deviceorientation", (e) => {
    if (e.gamma == null) return;
    goal.mx = Math.max(-1, Math.min(1, e.gamma / 40)); goal.my = Math.max(-1, Math.min(1, (e.beta - 45) / 50));
  }, { passive: true });

  const $ = (q) => document.querySelector(q);
  const box = (q) => { const e = $(q); return e ? e.getBoundingClientRect() : null; };
  const has = (name) => document.body.classList.contains(name);

  // ---- fresh words glow, then cool down to white
  const GLOW = 6, canGlow = window.Highlight && CSS.highlights;
  const glow = canGlow ? Array.from({ length: GLOW }, (_, i) => { const h = new Highlight(); CSS.highlights.set("kova-" + i, h); return h; }) : [];
  let born = [], seen = 0, writing = null;
  const words = (time) => {
    const live = $(".kova.live .words");
    if (canGlow) glow.forEach((h) => h.clear());
    if (!live) { born = []; seen = 0; tail = null; writing = null; return; }
    if (live !== writing) { writing = live; born = []; seen = 0; }
    const nodes = []; let total = 0;
    const walk = document.createTreeWalker(live, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) { nodes.push([walk.currentNode, total]); total += walk.currentNode.length; }
    if (seen > total) { born = []; seen = 0; }
    if (total > seen) { born.push([seen, total, time]); energy = Math.min(1, energy + .22 + (total - seen) * .01); seen = total; }
    born = born.filter((b) => 0.9 > time - b[2]);
    const span = (from, to, use) => nodes.forEach(([node, start]) => {
      const a = Math.max(from - start, 0), b = Math.min(to - start, node.length);
      if (b > a) { const r = new Range(); r.setStart(node, a); r.setEnd(node, b); use(r); }
    });
    if (canGlow) born.forEach(([from, to, at]) => span(from, to, (r) => glow[Math.min(GLOW - 1, Math.floor((time - at) / .9 * GLOW))].add(r)));
    // where the last letter is, so the light knows where to land
    for (let i = nodes.length - 1; i >= 0; i--) {
      const end = nodes[i][0].data.trimEnd().length;
      if (!end) continue;
      const r = new Range(); r.setStart(nodes[i][0], end - 1); r.setEnd(nodes[i][0], end);
      const b = r.getBoundingClientRect();
      if (b.width || b.height) tail = b;
      break;
    }
  };

  const look = () => {
    const next = has("kv-writing") ? "writing" : has("kv-thinking") ? "thinking" : "ready";
    if (next === "thinking" && mood !== "thinking") { sentAt = clock; now.burst = Math.max(now.burst, .9); }
    mood = next;
    palette = COLORS[Object.keys(COLORS).find((name) => has("kv-color-" + name))] || COLORS.cosmic;
    const spot = box("#orb");
    if (spot && spot.width) { goal.x = spot.left + spot.width / 2; goal.y = spot.top + spot.height / 2; goal.r = spot.width * .34; }
  };

  const resize = () => {
    const px = Math.min(devicePixelRatio || 1, 3); // the screen's full sharpness (phones are often 2.5x to 3.5x)
    canvas.width = Math.round(innerWidth * px); canvas.height = Math.round(innerHeight * px);
    gl.viewport(0, 0, canvas.width, canvas.height); gl.uniform1f(U.px, px); gl.uniform2f(U.res, innerWidth, innerHeight);
  };
  addEventListener("resize", resize); resize();
  look(); now.x = goal.x; now.y = goal.y;

  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  let lastPaint = 0;
  const frame = (ms) => {
    requestAnimationFrame(frame);
    if (document.hidden) { last = ms; return; } // nobody is looking: no work for the battery
    if (ms - lastLook > 80) { lastLook = ms; look(); }
    const still = has("kv-still") || calm.matches, speed = still ? 0 : 1;
    if (still && ms - lastPaint < 250) return; // a still orb only needs a few pictures a second
    // While KOVA thinks or writes, a phone draws about 30 pictures a second, so the brain gets more of the graphics chip
    // (With the Online brain the phone's chip is free, so the ball stays smooth)
    if (SMALL && !has("kv-online") && mood !== "ready" && ms - lastPaint < 30) return;
    const dt = Math.min((ms - last) / 1000, .1); last = ms;
    lastPaint = ms;
    clock += dt * speed;
    words(ms / 1000);
    const ease = (k) => 1 - Math.exp(-(still ? .25 : dt) * k);
    for (const k of ["x", "y", "r", "mx", "my"]) now[k] += (goal[k] - now[k]) * ease(k === "mx" || k === "my" ? 3 : 3.4);
    now.think += ((mood === "thinking" ? 1 : 0) - now.think) * ease(mood === "thinking" ? 1.9 : 3.2);
    energy *= Math.exp(-dt * 2.2);
    now.talk += ((mood === "writing" ? .35 + .65 * energy : 0) - now.talk) * ease(7);
    now.burst *= Math.exp(-dt * 2.6);
    palette[mood].forEach((c, i) => c.forEach((v, j) => { color[i][j] += (v - color[i][j]) * ease(2.4); }));

    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform1f(U.t, clock); gl.uniform1f(U.r, now.r); gl.uniform2f(U.center, now.x, now.y);
    gl.uniform1f(U.think, now.think); gl.uniform1f(U.talk, still ? 0 : now.talk); gl.uniform1f(U.burst, still ? 0 : now.burst);
    gl.uniform2f(U.mouse, still ? 0 : now.mx, still ? 0 : now.my);
    gl.uniform3fv(U.c1, color[0]); gl.uniform3fv(U.c2, color[1]); gl.uniform3fv(U.c3, color[2]);
    if (!has("kv-dark")) draw(dust, 2);
    draw(orbits, 1); draw(sphere, 0);

    // light that travels: your message to the orb, then the orb to the answer
    const since = clock - sentAt;
    let want = 0;
    if (!still && now.r > 30) {
      if (1.3 > since) {
        want = 1; flowClock += dt * 1.1;
        const mine = [...document.querySelectorAll("#messages .me")].pop(), b = mine ? mine.getBoundingClientRect() : box("#ask");
        if (b) { gl.uniform2f(U.from, b.left + 12, b.top + b.height / 2); gl.uniform2f(U.to, now.x, now.y); }
      } else if (mood === "writing" && tail) {
        want = .75; flowClock += dt * .75;
        const dx = tail.right - now.x, dy = tail.bottom - 8 - now.y, d = Math.hypot(dx, dy) || 1;
        gl.uniform2f(U.from, now.x + dx / d * now.r * .8, now.y + dy / d * now.r * .8); gl.uniform2f(U.to, tail.right, tail.bottom - 8);
      }
    }
    now.flow += (want - now.flow) * ease(6);
    gl.uniform1f(U.flow, now.flow); gl.uniform1f(U.flowT, flowClock);
    if (now.flow > .02) draw(flow, 3);
  };
  requestAnimationFrame(frame);
})();
