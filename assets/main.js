"use strict";
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));

/* ================= Order book =================
   Prices are integer ticks (1 tick = 0.01), so no float ever touches a price.
   Each level is a FIFO queue of order sizes: fills follow price-time priority. */
const Book = () => {
  const side = { bid: new Map(), ask: new Map() };
  const hist = [];
  const best = s => {
    const k = [...side[s].keys()];
    return s === "bid" ? Math.max(...k) : Math.min(...k);
  };
  const add = (s, p, q) => { if (!side[s].has(p)) side[s].set(p, []); side[s].get(p).push(q); };
  const mid = () => (best("bid") + best("ask")) / 2;

  for (let i = 1; i <= 14; i++) {
    add("bid", 10000 - i, rnd(20, 60 + i * 8));
    add("ask", 10000 + i, rnd(20, 60 + i * 8));
  }

  // A market order walks the opposite side, oldest order first at each price.
  function market(dir, qty) {
    const s = dir === "buy" ? "ask" : "bid", m = side[s], fills = [];
    let left = qty;
    while (left > 0 && m.size > 4) {
      const p = best(s), q = m.get(p), take = Math.min(left, q[0]);
      q[0] -= take; left -= take; fills.push([p, take]);
      if (q[0] === 0) q.shift();
      if (!q.length) m.delete(p);
    }
    return fills;
  }

  function replenish() {
    for (const [s, d] of [["bid", -1], ["ask", 1]]) {
      while (side[s].size < 12) {
        const k = [...side[s].keys()];
        add(s, (d < 0 ? Math.min(...k) : Math.max(...k)) + d * rnd(1, 2), rnd(20, 120));
      }
    }
  }

  function step() {
    const r = Math.random(), bb = best("bid"), ba = best("ask");
    if (r < 0.5) {
      // new limit order: usually joins a queue, sometimes improves the spread
      const s = Math.random() < 0.5 ? "bid" : "ask", d = s === "bid" ? -1 : 1;
      let p = (s === "bid" ? bb : ba) + d * rnd(0, 4);
      if (ba - bb > 1 && Math.random() < 0.4) p = (s === "bid" ? bb : ba) - d;
      p = s === "bid" ? Math.min(p, ba - 1) : Math.max(p, bb + 1);
      add(s, p, rnd(5, 70));
    } else if (r < 0.78) {
      // cancel the newest order at a random level
      const s = Math.random() < 0.5 ? "bid" : "ask", k = [...side[s].keys()];
      const p = k[rnd(0, k.length - 1)], q = side[s].get(p);
      q.pop();
      if (!q.length) side[s].delete(p);
    } else {
      market(Math.random() < 0.5 ? "buy" : "sell", rnd(5, 35));
    }
    replenish();
    record();
  }

  function record() { hist.push(mid()); if (hist.length > 140) hist.shift(); }

  const levels = (s, n) => [...side[s].entries()]
    .map(([p, q]) => [p, q.reduce((a, b) => a + b, 0)])
    .sort((a, b) => s === "bid" ? b[0] - a[0] : a[0] - b[0])
    .slice(0, n);

  return { step, market, replenish, record, levels, mid, hist, best };
};

const book = Book();
const px = p => (p / 100).toFixed(2);
const asksEl = $("#asks"), bidsEl = $("#bids"), midEl = $("#mid"),
      spreadEl = $("#spread"), fillEl = $("#fill"), spark = $("#spark");
let prevMid = book.mid();
const flash = new Set();

function drawBook() {
  const asks = book.levels("ask", 7).reverse(), bids = book.levels("bid", 7);
  const max = Math.max(...asks.map(x => x[1]), ...bids.map(x => x[1]));
  const row = ([p, q]) => `<div class="lvl${flash.has(p) ? " flash" : ""}" style="--w:${(q / max * 100).toFixed(1)}%"><span>${px(p)}</span><span>${q}</span></div>`;
  asksEl.innerHTML = asks.map(row).join("");
  bidsEl.innerHTML = bids.map(row).join("");
  flash.clear();

  const m = book.mid();
  midEl.textContent = (m / 100).toFixed(m % 1 ? 3 : 2);
  midEl.className = "mid" + (m > prevMid ? " up" : m < prevMid ? " down" : "");
  prevMid = m;
  const sp = book.best("ask") - book.best("bid");
  spreadEl.textContent = `spread ${sp} tick${sp > 1 ? "s" : ""}`;
  drawSpark();
}

function drawSpark() {
  const dpr = devicePixelRatio || 1, w = spark.clientWidth, h = 56;
  if (!w) return;
  if (spark.width !== Math.round(w * dpr)) { spark.width = Math.round(w * dpr); spark.height = h * dpr; }
  const c = spark.getContext("2d");
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.clearRect(0, 0, w, h);
  const d = book.hist;
  if (d.length < 2) return;
  const lo = Math.min(...d) - 1, hi = Math.max(...d) + 1;
  const X = i => i / (d.length - 1) * w, Y = v => h - 4 - (v - lo) / (hi - lo) * (h - 8);
  const col = d[d.length - 1] >= d[0] ? "#5fd394" : "#f2726b";
  c.beginPath();
  d.forEach((v, i) => i ? c.lineTo(X(i), Y(v)) : c.moveTo(X(i), Y(v)));
  c.strokeStyle = col; c.lineWidth = 1.5; c.lineJoin = "round"; c.stroke();
  c.lineTo(w, h); c.lineTo(0, h); c.closePath();
  const g = c.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, col + "38"); g.addColorStop(1, col + "00");
  c.fillStyle = g; c.fill();
}

$$(".trade button").forEach(b => b.addEventListener("click", () => {
  const dir = b.dataset.side, fills = book.market(dir, 40);
  book.replenish(); book.record();
  const qty = fills.reduce((a, f) => a + f[1], 0);
  const avg = fills.reduce((a, f) => a + f[0] * f[1], 0) / qty;
  const walk = Math.abs(fills[fills.length - 1][0] - fills[0][0]);
  fills.forEach(f => flash.add(f[0]));
  const nl = new Set(fills.map(f => f[0])).size;
  fillEl.innerHTML = `${dir === "buy" ? "Bought" : "Sold"} <b>${qty}</b> at an average of <b>${(avg / 100).toFixed(4)}</b> across ${nl} price level${nl > 1 ? "s" : ""}` +
    (walk ? `, moving ${walk} tick${walk > 1 ? "s" : ""} through the book.` : ", all at the best price.");
  drawBook();
  document.dispatchEvent(new CustomEvent("book:fill", { detail: { dir } }));
}));

for (let i = 0; i < 60; i++) book.step();
drawBook();
if (!reduced) setInterval(() => { if (!document.hidden) { book.step(); drawBook(); } }, 520);
addEventListener("resize", drawSpark);

/* ================= Projects ================= */
const projects = [
  { t: "Keystone", slug: "keystone", f: ["ai"], stack: "Python · WebSocket · LLM agents",
    sub: "An agent harness for a long engineering benchmark.",
    body: "The agent works in stages: survey, plan, build, verify, repair. Document parsing and building the deliverables both happen inside the harness container, so every step can be checked.",
    url: "https://github.com/hass-nation/keystone-agent" },
  { t: "Document Intelligence Agent", slug: "document-intelligence-agent", f: ["ai"], stack: "Python · LangGraph · Qdrant · FastAPI",
    sub: "Question answering over financial filings full of tables.",
    body: "Hybrid dense and BM25 retrieval, a cross-encoder reranker and a bounded self-correction loop. Every citation is checked against the pages that were actually retrieved. An ablation benchmark shows what each stage adds.",
    url: "https://github.com/hass-nation/agentic-rag-and-automated-eval-sys" },
  { t: "LOB Lab", slug: "lob-lab", f: ["markets"], stack: "Python · pytest · GitHub Actions", when: "Jan 2026 –",
    sub: "A limit-order-book laboratory. The demo at the top is a tiny version.",
    body: "Exact-decimal matching engine with price-time priority, deterministic replay, execution analytics and a Gymnasium environment for training execution agents. Research software, not connected to a real exchange.",
    url: "https://github.com/hass-nation/lob-lab" },
  { t: "FPGA Trading Infrastructure", slug: "fpga-trading", f: ["markets"], stack: "C++20 · SystemVerilog · Yosys · nextpnr · cocotb", when: "Dec 2026 –",
    sub: "A simulated trading system, from the exchange down to the hardware.",
    body: "A C++20 matching engine, a simulated data-centre network and a SystemVerilog pipeline that scores and ranks arbitrage opportunities. The hardware is checked bit for bit against the C++. Clock speeds are tool estimates; it hasn't run on a physical board.",
    url: "https://github.com/hass-nation/fpga-trading-infrastructure" },
  { t: "Hadwiger–Nelson", slug: "hadwiger-nelson", f: ["maths"], stack: "Python · SAT · DRAT",
    sub: "A unit-distance graph that can't be coloured with 4 colours.",
    body: "509 vertices and 2,241 edges. Exact geometry checks every edge has length 1, a DRAT certificate proves 4 colours fail, and a valid 5-colouring comes with it. Try the small version in the puzzle below.",
    url: "https://github.com/hass-nation/hadwiger-nelson-progress" },
  { t: "Latch", slug: "latch", f: ["markets", "hack"], stack: "Aiken · MeshJS · Cardano",
    sub: "Fixed-term lending on Cardano, with no one holding the funds.",
    body: "Built at the Cardano DevX Hackathon. Lenders lock ADA in escrow, borrowers lock a Cardano native token as collateral, and the contract settles repayment or default on-chain.",
    url: "https://github.com/hass-nation/latch-protocol" },
  { t: "Second Opinion", slug: "second-opinion", f: ["ai", "hack"], stack: "Python · FastAPI · SSE · Fetch.ai",
    sub: "Agents that argue with each other before giving you an answer.",
    body: "Built at NERDCONF. An advocate, a skeptic, a researcher and an analyst cross-examine a claim and check the evidence. The verdict comes back with the dissent and the open questions left in.",
    url: "https://github.com/hass-nation/second-opinion" },
  { t: "ProofLingo", slug: "prooflingo", f: ["ai", "hack"], stack: "TypeScript", when: "Nov 2026", badge: "2nd place",
    sub: "Localises UK product listings for Germany and flags unsupported claims.",
    body: "Built in 24 hours by a team of five at the IEEE Hackathon at City St George's; I did the slides and the pitch. It came second.",
    url: "https://github.com/Theanesh-J/IceBeak_AI" },
  { t: "Solana Swipe", slug: "solana-swipe", f: ["hack"], stack: "TypeScript · React Native · Solana Pay · NFC", when: "Dec 2026", badge: "2nd place",
    sub: "Pay someone by holding your phone near theirs. It settles on Solana.",
    body: "Team build for Android at the ALFRD Hackathon. It came second. The receiving phone acts as a contactless tag holding a Solana Pay request, so any phone running the app can be the card or the terminal. Payments are real signed transactions on devnet, paid with test SOL. Nothing touches mainnet.",
    url: "https://github.com/ejaz4/bug-free-guide" },
  { t: "PC Pet", slug: "pc-pet", f: ["hack"], stack: "React · Flask · Snowflake Cortex", when: "2025",
    sub: "A student planner with a desktop pet that keeps you honest.",
    body: "Team build for the Gen City First Year Hack: tasks, a calendar, focus streaks and a chat companion running on Snowflake Cortex.",
    url: "https://github.com/hass-nation/GenCityFirstYearHack", demo: "https://hass-nation.github.io/GenCityFirstYearHack/" },
  { t: "IBAN API", slug: "iban-api", f: ["tools"], stack: "Python · FastAPI",
    sub: "Validates IBANs for 64 countries and finds the bank behind them.",
    body: "Checks ISO 13616 structure and check digits, then resolves the bank and BIC.",
    url: "https://github.com/hass-nation/iban-api" },
  { t: "Linux Audio Mixer", slug: "linux-audio-mixer", f: ["tools"], stack: "Python · PySide6 · PipeWire",
    sub: "Per-app volume and routing for Linux, because I wanted one.",
    body: "A Qt 6 front end over PipeWire and WirePlumber, packaged as a Fedora RPM.",
    url: "https://github.com/hass-nation/linux-audio-routing" },
];

const list = $("#projects");
list.innerHTML = projects.map((p, i) => `
  <li class="proj" data-f="${p.f.join(" ")}">
    <button class="proj-row" aria-expanded="false">
      <span class="n">${String(i + 1).padStart(2, "0")}</span>
      <span><h3>${p.t}${p.badge ? `<span class="badge">${p.badge}</span>` : ""}</h3><span class="sub">${p.sub}</span></span>
      <span class="tags">${p.when ? p.when + "<br>" : ""}${p.f.map(x => ({ ai: "AI", markets: "Markets", maths: "Maths", hack: "Hackathon", tools: "Tools" })[x]).join(" · ")}</span>
      <span class="plus" aria-hidden="true">+</span>
    </button>
    <div class="proj-body"><div><div class="proj-inner">
      <p>${p.body}</p>
      <p class="stack">${p.stack}</p>
      <p><a class="case-link" href="work/${p.slug}/">Read the case study →</a> &nbsp; <a href="${p.url}">Code ↗</a>${p.demo ? ` &nbsp; <a href="${p.demo}">Live demo ↗</a>` : ""}</p>
    </div></div></div>
  </li>`).join("");

list.addEventListener("click", e => {
  const row = e.target.closest(".proj-row");
  if (!row) return;
  const li = row.parentElement, open = !li.classList.contains("open");
  li.classList.toggle("open", open);
  row.setAttribute("aria-expanded", open);
});

$$(".filters button").forEach(b => b.addEventListener("click", () => {
  $$(".filters button").forEach(x => x.classList.toggle("on", x === b));
  const f = b.dataset.f, items = $$(".proj");
  const state = window.Flip && !reduced ? Flip.getState(items) : null;
  items.forEach(li => li.classList.toggle("hide", f !== "all" && !li.dataset.f.split(" ").includes(f)));
  if (state) Flip.from(state, {
    duration: .55, ease: "power3.inOut", stagger: .03, absolute: true,
    onEnter: els => gsap.fromTo(els, { autoAlpha: 0, y: 24 }, { autoAlpha: 1, y: 0, duration: .5, stagger: .04 }),
    onLeave: els => gsap.to(els, { autoAlpha: 0, duration: .25 }),
    onComplete: () => window.ScrollTrigger && ScrollTrigger.refresh(),
  });
}));

/* ================= Moser spindle =================
   Two rhombi of unit equilateral triangles share vertex A; their far tips
   are rotated apart until they are exactly 1 apart. 7 vertices, 11 edges. */
(() => {
  const svg = $("#spindle"), NS = "http://www.w3.org/2000/svg";
  const a = 2 * Math.asin(1 / (2 * Math.sqrt(3))), t = Math.PI / 6;
  const P = th => [Math.cos(th), -Math.sin(th)];
  const B1 = P(a / 2 - t), C1 = P(a / 2 + t), B2 = P(-a / 2 - t), C2 = P(-a / 2 + t);
  const V = [[0, 0], B1, C1, [B1[0] + C1[0], B1[1] + C1[1]], B2, C2, [B2[0] + C2[0], B2[1] + C2[1]]];
  const E = [[0, 1], [0, 2], [1, 2], [1, 3], [2, 3], [0, 4], [0, 5], [4, 5], [4, 6], [5, 6], [3, 6]];
  const COLS = ["#f0a43a", "#6aa8ff", "#e07bd6", "#5fd394"];
  const col = Array(7).fill(-1);
  let tries = 0;

  const lines = E.map(([i, j]) => {
    const l = document.createElementNS(NS, "line");
    l.setAttribute("x1", V[i][0]); l.setAttribute("y1", V[i][1]);
    l.setAttribute("x2", V[j][0]); l.setAttribute("y2", V[j][1]);
    svg.appendChild(l); return l;
  });
  const dots = V.map(([x, y], i) => {
    const c = document.createElementNS(NS, "circle");
    c.setAttribute("cx", x); c.setAttribute("cy", y); c.setAttribute("r", .06);
    c.setAttribute("tabindex", 0); c.setAttribute("role", "button");
    c.setAttribute("aria-label", `Vertex ${i + 1}`);
    const go = () => { const k = $("#p-four").checked ? 4 : 3; col[i] = col[i] + 1 >= k ? -1 : col[i] + 1; tries++; update(); };
    c.addEventListener("click", go);
    c.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(); } });
    svg.appendChild(c); return c;
  });

  const status = $("#p-status"), why = $("#p-why");
  let lastClash = 0;
  function update() {
    dots.forEach((d, i) => d.style.fill = col[i] < 0 ? "" : COLS[col[i]]);
    let clash = 0;
    E.forEach(([i, j], k) => { const bad = col[i] >= 0 && col[i] === col[j]; lines[k].classList.toggle("clash", bad); clash += bad; });
    if (clash > lastClash) document.dispatchEvent(new CustomEvent("puzzle:clash"));
    lastClash = clash;
    const done = col.filter(c => c >= 0).length;
    status.className = "p-status";
    if (done === 7 && !clash) { status.textContent = "Valid. With a 4th colour it works."; status.classList.add("good"); }
    else if (clash) { status.textContent = `${clash} line${clash > 1 ? "s" : ""} joining matching colours.`; status.classList.add("bad"); }
    else status.textContent = `${done} of 7 coloured.`;
    if ((done === 7 && !$("#p-four").checked) || tries > 24) why.hidden = false;
  }
  $("#p-reset").addEventListener("click", () => { col.fill(-1); tries = 0; why.hidden = true; update(); });
  $("#p-four").addEventListener("change", e => { if (!e.target.checked) col.forEach((c, i) => { if (c > 2) col[i] = -1; }); update(); });
  update();
})();

/* ================= Scroll effects ================= */
const nav = $(".nav");
addEventListener("scroll", () => nav.classList.toggle("scrolled", scrollY > 10), { passive: true });

const navLinks = $$(".nav-links a[href^='#']");
const spy = new IntersectionObserver(es => es.forEach(e => {
  if (e.isIntersecting) navLinks.forEach(a => a.classList.toggle("here", a.getAttribute("href") === "#" + e.target.id));
}), { rootMargin: "-45% 0px -50% 0px" });
$$("main section[id]").forEach(s => spy.observe(s));
