"use strict";
/* Case-study pages: Lenis + GSAP reveals (optional), pet sprites, IBAN checker. */
(() => {
  const q = (s, el = document) => [...el.querySelectorAll(s)];
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- PC Pet: two-frame sprites ---------- */
  q(".sprite[data-frames]").forEach((img, i) => {
    const frames = img.dataset.frames.split(" ");
    if (reduced || frames.length < 2) return;
    let k = 0;
    setTimeout(() => setInterval(() => { k ^= 1; img.src = frames[k]; }, 420), i * 140);
  });

  /* ---------- IBAN checker: same rules as the API's validator ---------- */
  const form = document.getElementById("iban-form");
  if (form) {
    const input = document.getElementById("iban-in"), out = document.getElementById("iban-out");
    const L = window.IBAN_LENGTHS || {};
    const check = raw => {
      const s = raw.replace(/\s+/g, "").toUpperCase();
      if (!s) return ["empty_input", "Type an IBAN first."];
      if (s.length < 5) return ["too_short", "Too short: an IBAN has at least 15 characters."];
      const cc = s.slice(0, 2);
      if (!/^[A-Z]{2}$/.test(cc)) return ["invalid_country_code", "The first two characters must be a country code."];
      if (!(cc in L)) return ["unsupported_country", `${cc} isn't in the ISO 13616 table.`];
      if (!/^[A-Z0-9]+$/.test(s)) return ["invalid_characters", "Only letters and digits are allowed."];
      if (s.length !== L[cc]) return ["invalid_length", `${cc} IBANs are ${L[cc]} characters; this is ${s.length}.`];
      let r = 0;
      for (const ch of s.slice(4) + s.slice(0, 4)) {
        const d = ch >= "A" ? String(ch.charCodeAt(0) - 55) : ch;
        for (const c of d) r = (r * 10 + +c) % 97;
      }
      if (r !== 1) return ["checksum_invalid", `Checksum fails: remainder ${r}, not 1. A digit is probably wrong.`];
      return [null, `Valid ${cc} IBAN. Check digits ${s.slice(2, 4)}, BBAN ${s.slice(4)}.`];
    };
    const run = () => {
      const [err, msg] = check(input.value || input.placeholder);
      out.textContent = err ? `${err}: ${msg}` : msg;
      out.className = "iban-out " + (err ? "bad" : "good");
    };
    form.addEventListener("submit", e => { e.preventDefault(); run(); });
    input.addEventListener("input", () => { if (input.value.replace(/\s/g, "").length >= 15) run(); });
  }

  /* ---------- Motion (skipped with reduced motion or missing libraries) ---------- */
  if (!document.documentElement.classList.contains("motion") || !window.gsap || !window.ScrollTrigger) return;
  gsap.registerPlugin(ScrollTrigger, ...[window.SplitText].filter(Boolean));
  gsap.defaults({ ease: "power3.out", duration: .7 });

  if (window.Lenis) {
    const lenis = new Lenis({ lerp: .1, autoRaf: false });
    lenis.on("scroll", ScrollTrigger.update);
    gsap.ticker.add(t => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
  }

  const h1 = document.querySelector(".case-head h1");
  const s = window.SplitText ? SplitText.create(h1, { type: "lines", mask: "lines", linesClass: "sl", autoSplit: false }) : null;
  gsap.timeline({ defaults: { ease: "expo.out", duration: 1 } })
    .from(".case-head .back, .case-head .kicker", { autoAlpha: 0, y: 10, stagger: .06, duration: .6 })
    .from(s ? s.lines : h1, { yPercent: s ? 105 : 0, autoAlpha: s ? 1 : 0 }, "<.1")
    .from(".case-head .lede", { autoAlpha: 0, y: 18 }, "<.3")
    .from(".facts > div, .case-stats > div", { autoAlpha: 0, y: 18, stagger: .05, clearProps: "transform,opacity,visibility" }, "<.15");

  q(".case-stats b[data-n]").forEach(el => {
    const to = +el.dataset.n, dp = (el.dataset.n.split(".")[1] || "").length, final = el.textContent, o = { v: 0 };
    gsap.to(o, { v: to, duration: 1.4, delay: .5, ease: "power2.out",
      onUpdate: () => { el.textContent = o.v.toLocaleString("en-GB", { minimumFractionDigits: dp, maximumFractionDigits: dp }); },
      onComplete: () => { el.textContent = final; } });
  });

  q(".case-sec").forEach(sec => gsap.from(sec.querySelectorAll("h2, .prose > *, .steps li"), {
    autoAlpha: 0, y: 22, stagger: .05, clearProps: "transform,opacity,visibility",
    scrollTrigger: { trigger: sec, start: "top 96%" },
  }));
  gsap.from(".case-next a", { autoAlpha: 0, y: 20, stagger: .08, clearProps: "transform,opacity,visibility", scrollTrigger: { trigger: ".case-next", start: "top bottom" } });
  // Lazy images change the page height after the first layout; keep triggers in step.
  let t;
  new ResizeObserver(() => { clearTimeout(t); t = setTimeout(() => ScrollTrigger.refresh(), 120); }).observe(document.body);
  addEventListener("beforeprint", () => ScrollTrigger.getAll().forEach(t => t.animation && t.animation.progress(1)));
})();
