import { City } from "./city.js";
import { ABOVE, BELOW, QUIET, css, mix, ramp } from "./color.js";
import { flow } from "./flow.js";

const KIND = {
  multifamily: "Multifamily rental", small_residential: "One-to-three family", office: "Office",
  retail: "Retail", hotel: "Hotel", industrial: "Industrial", other: "Other",
};

const pct = (v, d = 0) => (100 * v).toFixed(d) + "%";
const signed = v => (v > 0 ? "+" : v < 0 ? "\u2212" : "") + Math.abs(Math.round(100 * v)) + "%";
const num = v => v.toLocaleString("en-US");
const $ = id => document.getElementById(id);

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
}

function row(name, sub, value) {
  const r = el("div", "row"), label = el("div", "name", name), plot = el("div", "plot");
  if (sub) label.append(el("small", "", sub));
  r.append(label, plot, el("div", "val", value));
  return [r, plot];
}

function fillNumbers(d) {
  const { records, scores, backtest: bt } = d;
  const values = {
    lots: num(d.city.lots), share: pct(records.usable / records.records, 1),
    ntrain: num(records.usable - scores.n_test), ntest: num(scores.n_test),
    model: pct(scores.median_error.model), comps: pct(scores.median_error.comps),
    within20: pct(scores.within_20), offhalf: pct(scores.off_by_half),
    btyears: bt.years.join(" to "), rho: bt.rank_corr.toFixed(2), rhoci: bt.ci95.map(v => v.toFixed(2)).join(" to "),
    asof: new Date(d.as_of + "T12:00").toLocaleDateString("en-US", { month: "long", year: "numeric" }),
  };
  for (const n of document.querySelectorAll("[data-n]")) n.textContent = values[n.dataset.n];
}

function drawFlow(rec) {
  const step = (n, label, cls) => {
    const li = el("li", cls);
    li.append(el("b", "", num(n)), el("span", "", label));
    $("steps").append(li);
    return li;
  };
  step(rec.records, "sale records, 2016 to 2025", "end");
  const items = rec.excluded.map(e => step(e.rows, e.label));
  step(rec.usable, "building sales left to work with", "end");
  flow($("flow"), rec).forEach((c, i) => { items[i].firstChild.style.color = c; });
}

// the lower half of the flowchart: usable -> learn / test -> result
function drawWires() {
  const svg = $("wires"), box = svg.getBoundingClientRect();
  const at = (id, side) => {
    const b = $(id).getBoundingClientRect();
    return [b.left - box.left + b.width / 2, (side === "top" ? b.top : b.bottom) - box.top];
  };
  const link = ([x1, y1], [x2, y2], cls) => {
    const p = document.createElementNS("http://www.w3.org/2000/svg", "path"), m = (y1 + y2) / 2;
    p.setAttribute("d", `M${x1} ${y1}C${x1} ${m} ${x2} ${m} ${x2} ${y2}`);
    if (cls) p.setAttribute("class", cls);
    return p;
  };
  const start = [$("flow").querySelector("canvas").clientWidth * 0.06 + 6, 0];
  svg.replaceChildren(
    link(start, at("learn", "top")), link(start, at("exam", "top")),
    link(at("learn", "bottom"), at("ours", "top")), link(at("exam", "bottom"), at("ours", "top")),
    link(at("exam", "bottom"), at("theirs", "top"), "plain"));
}

function drawClasses(rows) {
  const lo = 0.15, span = 0.4, x = v => pct((v - lo) / span, 2);
  for (const c of [...rows].sort((a, b) => b.n - a.n)) {
    const [r, plot] = row(KIND[c.asset_class], `${c.n} sales`, `${pct(c.model)} vs ${pct(c.comps)}`);
    const line = el("div", "line");
    line.style.left = x(Math.min(c.model, c.comps));
    line.style.width = pct(Math.abs(c.model - c.comps) / span, 2);
    plot.append(line);
    for (const k of ["comps", "model"]) {
      const dot = el("div", "dot " + k);
      dot.style.left = x(c[k]);
      plot.append(dot);
    }
    $("classes").append(r);
  }
}

function drawDrivers(rows) {
  const max = Math.max(...rows.map(d => d.move));
  for (const d of rows) {
    const [r, plot] = row(d.label[0].toUpperCase() + d.label.slice(1), "", pct(d.move));
    const bar = el("div", "fill");
    bar.style.width = pct(d.move / max, 2);
    bar.style.background = css(ramp(0.3 + 0.7 * d.move / max));
    plot.append(bar);
    $("drivers").append(r);
  }
}

function drawScale(hoods) {
  const prices = hoods.map(h => h.median_ppsf).filter(Boolean), lo = Math.min(...prices), hi = Math.max(...prices);
  // log scale, so half the price is the same step everywhere
  const t = v => Math.log(v / lo) / Math.log(hi / lo);
  const bar = el("i"), ends = el("div");
  bar.style.background = `linear-gradient(90deg, ${[0, .25, .5, .75, 1].map(v => css(ramp(v))).join(", ")})`;
  ends.append(el("span", "", `$${num(Math.round(lo / 10) * 10)} per sqft`), el("span", "", `$${num(Math.round(hi / 10) * 10)}`));
  $("scale").append(bar, ends);
  return i => hoods[i].median_ppsf ? ramp(t(hoods[i].median_ppsf)) : QUIET;
}

function drawGroups(d, city) {
  const max = Math.max(...d.groups.map(g => Math.abs(g.vs_comps)));
  const hoods = d.city.neighborhoods.map(h => h.name);
  const tint = v => mix(QUIET, v < 0 ? BELOW : ABOVE, 0.4 + 0.6 * Math.min(1, Math.abs(v) / 0.2));
  let shown;

  // only = one neighborhood to point at, or nothing for the whole map
  function paint(only) {
    const by = Object.fromEntries(shown.map(g => [g.neighborhood, g.vs_comps]));
    city?.paint(i => hoods[i] in by && (!only || only === hoods[i]) ? tint(by[hoods[i]]) : QUIET);
  }

  function show(kind) {
    shown = d.groups.filter(g => g.asset_class === kind);
    $("groups").replaceChildren(...shown.map(g => {
      const [r, plot] = row(g.neighborhood, "", signed(g.vs_comps));
      const w = 50 * Math.abs(g.vs_comps) / max, bar = el("div", "fill " + (g.vs_comps < 0 ? "below" : "above"));
      bar.style.width = w + "%";
      bar.style.left = (g.vs_comps < 0 ? 50 - w : 50) + "%";
      plot.append(bar, el("div", "zero"));
      r.tabIndex = 0;
      r.title = `${g.n} sales in 2025, median $${num(g.median_ppsf)} per sqft`;
      for (const e of ["pointerenter", "focus"]) r.addEventListener(e, () => paint(g.neighborhood));
      for (const e of ["pointerleave", "blur"]) r.addEventListener(e, () => paint());
      return r;
    }));
    for (const b of $("kinds").children) b.setAttribute("aria-pressed", b.dataset.kind === kind);
  }

  const count = {};
  d.groups.forEach(g => { count[g.asset_class] = (count[g.asset_class] || 0) + 1; });
  for (const k of Object.keys(count).sort((a, b) => count[b] - count[a])) {
    const b = el("button", "", KIND[k]);
    b.dataset.kind = k;
    b.addEventListener("click", () => { show(k); paint(); });
    $("kinds").append(b);
  }
  show($("kinds").firstChild.dataset.kind);
  return paint;
}

// bars grow when they come into view
function revealRows() {
  const seen = new IntersectionObserver(list => list.forEach(e => {
    if (e.isIntersecting) { e.target.classList.remove("wait"); seen.unobserve(e.target); }
  }), { threshold: 0.2 });
  for (const n of [$("drivers"), $("groups")]) { n.classList.add("wait"); seen.observe(n); }
}

// the 3D view shows behind the first and the last part, and flies over in between
function followScroll(city, scenes) {
  const parts = [...document.querySelectorAll("[data-scene]")];
  const check = () => {
    const mid = innerHeight / 2;
    const near = parts.find(p => { const b = p.getBoundingClientRect(); return b.top < innerHeight && b.bottom > 0; });
    city.visible = Boolean(near);
    if (!near) return;
    const name = near.dataset.scene, b = near.getBoundingClientRect();
    if (name !== city.scene && (name === "hero" || b.top < mid * 1.6)) {
      city.scene = name;
      scenes[name]();
    }
  };
  addEventListener("scroll", check, { passive: true });
  addEventListener("resize", check);
  check();
}

async function main() {
  const [json, bin] = await Promise.all(["data/manhattan.json", "data/city.bin"].map(u => fetch(u)));
  if (!json.ok) throw new Error(`data/manhattan.json: ${json.status}`);
  const d = await json.json();
  fillNumbers(d);
  drawFlow(d.records);
  drawClasses(d.scores.by_class);
  drawDrivers(d.drivers);
  const price = drawScale(d.city.neighborhoods);

  let city = null;
  try {
    city = new City($("city"), await bin.arrayBuffer(), d.city.size_m);
    city.paint(price);
  } catch (err) {
    console.warn("3D view off:", err.message);   // the page works without it
  }
  const showMap = drawGroups(d, city);
  if (city) followScroll(city, { hero: () => city.paint(price), map: () => showMap() });
  revealRows();
  drawWires();
  new ResizeObserver(drawWires).observe(document.querySelector(".split"));
}

main().catch(err => {
  console.error(err);
  document.querySelector(".lead").textContent = "The data file didn't load. Try again in a minute.";
});
