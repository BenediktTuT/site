// Records falling through the checks. A dot's lane decides where it leaves, so the split is the real one.

const KEPT = "#12a594";
const SHADES = ["#84949e", "#74858f", "#637580", "#526470", "#3e515e", "#2b3f4d"];   // dropped records stay grey

const still = matchMedia("(prefers-reduced-motion: reduce)");

export function flow(box, { records, usable, excluded }) {
  const canvas = box.querySelector("canvas"), ctx = canvas.getContext("2d");
  const rows = [...box.querySelectorAll("li")];
  // lanes run left to right: usable first, then the last check, the first check takes the rightmost
  let left = 1;
  const exits = excluded.map((e, i) => {
    const hi = left;
    left -= e.rows / records;
    return { lo: left, hi, color: SHADES[i % SHADES.length] };
  });
  const keep = usable / records;
  let W, H, x0, wide, ys, dots = [], seen = false, last = 0;

  function size() {
    const dpr = Math.min(devicePixelRatio || 1, 2), top = box.getBoundingClientRect().top;
    W = canvas.clientWidth; H = canvas.clientHeight;
    canvas.width = W * dpr; canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ys = rows.map(r => { const b = r.getBoundingClientRect(); return b.top - top + b.height / 2; });
    wide = Math.min(W * 0.62, 260);
    x0 = Math.max(6, W * 0.06);
  }

  const lane = t => x0 + t * wide;

  const TURN = 38;

  // the path of lane t inside exit e: down, a quarter turn, then out to the label
  function bend(e, t, i) {
    const flat = ys[i + 1] + ((e.lo + e.hi) / 2 - t) * Math.max(wide * 0.3, 3 / (e.hi - e.lo));
    return { x: lane(t), y: flat - TURN, flat };
  }

  // where a dot in lane t is after travelling s pixels
  function place(t, s) {
    const i = exits.findIndex(e => t >= e.lo);
    if (i < 0) return s > H ? null : [lane(t), s, KEPT];
    const e = exits[i], b = bend(e, t, i), arc = TURN * Math.PI / 2;
    if (s < b.y) return [b.x, s, e.color];
    if (s < b.y + arc) {
      const a = (s - b.y) / TURN;
      return [b.x + TURN * (1 - Math.cos(a)), b.y + TURN * Math.sin(a), e.color];
    }
    const x = b.x + TURN + s - b.y - arc;
    return x > W ? null : [x, b.flat, e.color];
  }

  function band(i) {
    const e = exits[i], a = bend(e, e.lo, i), b = bend(e, e.hi, i);
    ctx.beginPath();
    ctx.moveTo(a.x, 0);
    ctx.lineTo(a.x, a.y);
    ctx.arc(a.x + TURN, a.y, TURN, Math.PI, Math.PI / 2, true);
    ctx.lineTo(W, a.flat);
    ctx.lineTo(W, b.flat);
    ctx.lineTo(b.x + TURN, b.flat);
    ctx.arc(b.x + TURN, b.y, TURN, Math.PI / 2, Math.PI);
    ctx.lineTo(b.x, 0);
    ctx.globalAlpha = 0.13;
    ctx.fillStyle = e.color;
    ctx.fill();
  }

  function draw(dt) {
    ctx.clearRect(0, 0, W, H);
    exits.forEach((_, i) => band(i));
    ctx.globalAlpha = 0.16;
    ctx.fillStyle = KEPT;
    ctx.fillRect(lane(0), 0, Math.max(3, keep * wide), H);
    const rate = still.matches ? 0 : 620 * dt;
    for (let k = 0; k < rate; k++) dots.push({ t: Math.random(), s: -10 * Math.random(), v: 190 + 70 * Math.random() });
    ctx.globalAlpha = 0.9;
    dots = dots.filter(d => {
      d.s += d.v * dt;
      const p = place(d.t, d.s);
      if (!p) return false;
      const kept = d.t < keep;
      ctx.fillStyle = p[2];
      ctx.beginPath();
      ctx.arc(p[0], p[1], kept ? 3.4 : 2.1, 0, 7);
      ctx.fill();
      return true;
    });
  }

  function frame(now) {
    const dt = Math.min(0.04, (now - last) / 1000);
    last = now;
    if (seen) draw(dt);
    requestAnimationFrame(frame);
  }

  size();
  new ResizeObserver(size).observe(box);
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; }).observe(box);
  if (still.matches) dots = Array.from({ length: 1500 }, () => ({ t: Math.random(), s: H * Math.random(), v: 0 }));
  else for (let k = 0; k < 1500; k++) dots.push({ t: Math.random(), s: 1.4 * H * Math.random(), v: 190 + 70 * Math.random() });
  requestAnimationFrame(frame);
  return exits.map(e => e.color);
}
