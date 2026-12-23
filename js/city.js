// All lots as vertical lines, drawn with plain WebGL.
const VERT = `
attribute vec2 pos; attribute float floors; attribute float top; attribute float delay;
attribute vec3 colA; attribute vec3 colB;
uniform mat4 cam; uniform vec2 shift; uniform float grow, blend, tall, dpr;
varying vec4 col;
void main() {
  float g = clamp(grow * 2.2 - delay * 1.2, 0.0, 1.0);
  g = 1.0 - pow(1.0 - g, 3.0);
  float h = floors * tall * g;
  gl_Position = cam * vec4(pos.x, h * top, pos.y, 1.0);
  gl_Position.xy += shift * gl_Position.w;
  gl_PointSize = 1.6 * dpr;
  col = vec4(mix(colA, colB, blend), mix(0.22, 0.85, top) * min(1.0, g * 3.0));
}`;
const FRAG = `
precision mediump float; varying vec4 col;
void main() { gl_FragColor = vec4(col.rgb * col.a, col.a); }`;

const lerp = (a, b, t) => a + (b - a) * t;
const still = matchMedia("(prefers-reduced-motion: reduce)");

function perspective(fov, aspect, near, far) {
  const f = 1 / Math.tan(fov / 2);
  return [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, 2 * far * near / (near - far), 0];
}

function lookAt(e, t) {
  const norm = v => { const l = Math.hypot(...v); return v.map(x => x / l); };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const z = norm(e.map((v, i) => v - t[i])), x = norm(cross([0, 1, 0], z)), y = cross(z, x);
  return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, e), -dot(y, e), -dot(z, e), 1];
}

function mul(a, b) {
  const o = new Array(16).fill(0);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
  return o;
}

// distances in km, uptown is -z
const VIEWS = {
  hero: wide => wide
    ? { turn: -0.4, lift: 0.3, dist: 11.4, look: 4.4, shift: [0.42, -0.12], tall: 0.026 }
    : { turn: -0.34, lift: 0.4, dist: 19, look: 3.5, shift: [0.12, -0.5], tall: 0.026 },
  map: wide => wide
    ? { turn: 0.42, lift: 0.86, dist: 27, look: 0.2, shift: [-0.36, 0], tall: 0.014 }
    : { turn: 0.3, lift: 0.95, dist: 38, look: 0.5, shift: [0, 0.16], tall: 0.014 },
};

export class City {
  constructor(canvas, buffer, size) {
    const gl = canvas.getContext("webgl", { alpha: true, antialias: true, premultipliedAlpha: true });
    if (!gl) throw new Error("no webgl");
    this.canvas = canvas; this.gl = gl;
    const raw = new Uint16Array(buffer);
    this.n = raw.length / 4;
    this.hood = new Uint16Array(this.n);
    const [w, l] = size.map(v => v / 1000);
    const geo = new Float32Array(this.n * 2 * 5);
    for (let i = 0; i < this.n; i++) {
      const x = (raw[4 * i] / 65535 - 0.5) * w, up = raw[4 * i + 1] / 65535;
      this.hood[i] = raw[4 * i + 3];
      for (let top = 0; top < 2; top++) geo.set([x, (0.5 - up) * l, Math.max(raw[4 * i + 2], 1), top, up], (2 * i + top) * 5);
    }
    this.prog = this.link();
    gl.useProgram(this.prog);
    this.attributes(geo, [["pos", 2], ["floors", 1], ["top", 1], ["delay", 1]]);
    this.from = new Float32Array(this.n * 6);
    this.to = new Float32Array(this.n * 6);
    this.colors = ["colA", "colB"].map(name => {
      const buf = gl.createBuffer(), at = gl.getAttribLocation(this.prog, name);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.enableVertexAttribArray(at);
      gl.vertexAttribPointer(at, 3, gl.FLOAT, false, 0, 0);
      return buf;
    });
    this.u = Object.fromEntries(["cam", "shift", "grow", "blend", "tall", "dpr"].map(k => [k, gl.getUniformLocation(this.prog, k)]));
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.grow = still.matches ? 1 : 0;
    this.blend = 1;
    this.scene = "hero";
    this.now = null;
    this.visible = true;
    this.last = 0;
    requestAnimationFrame(t => this.frame(t));
  }

  link() {
    const gl = this.gl, p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    return p;
  }

  attributes(data, layout) {
    const gl = this.gl, stride = 4 * layout.reduce((s, [, n]) => s + n, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    let offset = 0;
    for (const [name, n] of layout) {
      const at = gl.getAttribLocation(this.prog, name);
      gl.enableVertexAttribArray(at);
      gl.vertexAttribPointer(at, n, gl.FLOAT, false, stride, offset);
      offset += 4 * n;
    }
  }

  // colorOf(neighborhood index) -> [r, g, b], fades over from whatever is on screen
  paint(colorOf) {
    const gl = this.gl, cache = {};
    for (let i = 0; i < this.from.length; i++) this.from[i] = lerp(this.from[i], this.to[i], this.blend);
    for (let i = 0; i < this.n; i++) {
      const c = cache[this.hood[i]] ||= colorOf(this.hood[i]);
      this.to.set(c, 6 * i);
      this.to.set(c, 6 * i + 3);
    }
    [this.from, this.to].forEach((d, k) => {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.colors[k]);
      gl.bufferData(gl.ARRAY_BUFFER, d, gl.DYNAMIC_DRAW);
    });
    this.blend = still.matches || !this.painted ? 1 : 0;
    this.painted = true;
  }

  frame(t) {
    const dt = Math.min(0.05, (t - this.last) / 1000);
    this.last = t;
    if (this.visible) this.draw(t, dt);
    requestAnimationFrame(s => this.frame(s));
  }

  draw(t, dt) {
    const { gl, canvas, u } = this;
    const dpr = Math.min(devicePixelRatio || 1, 2), w = canvas.clientWidth, h = canvas.clientHeight;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    const goal = VIEWS[this.scene](w > 760), ease = still.matches || !this.now ? 1 : 1 - Math.exp(-dt * 2.6);
    this.now ||= structuredClone(goal);
    for (const k of ["turn", "lift", "dist", "look", "tall"]) this.now[k] = lerp(this.now[k], goal[k], ease);
    this.now.shift = this.now.shift.map((v, i) => lerp(v, goal.shift[i], ease));
    this.grow = Math.min(1, this.grow + dt / 2.8);
    this.blend = Math.min(1, this.blend + dt / 0.7);

    const v = this.now, sway = still.matches || this.scene === "map" ? 0 : 0.09 * Math.sin(t / 5200);
    const a = v.turn + sway, flat = Math.cos(v.lift) * v.dist;
    const target = [0, 0, v.look], eye = [Math.sin(a) * flat, Math.sin(v.lift) * v.dist, v.look + Math.cos(a) * flat];
    const cam = mul(perspective(0.72, w / h, 0.5, 120), lookAt(eye, target));

    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniformMatrix4fv(u.cam, false, cam);
    gl.uniform2fv(u.shift, v.shift);
    gl.uniform1f(u.grow, this.grow);
    gl.uniform1f(u.blend, this.blend);
    gl.uniform1f(u.tall, v.tall);
    gl.uniform1f(u.dpr, dpr);
    gl.drawArrays(gl.LINES, 0, this.n * 2);
    gl.drawArrays(gl.POINTS, 0, this.n * 2);
  }
}
