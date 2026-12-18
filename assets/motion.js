"use strict";
/* Motion layer: Lenis smooth scroll, GSAP intro and scroll animations, Vanta NET
   behind the hero. Everything here is optional. With reduced motion, or if a
   library fails to load, the page is complete and static without it. */
(() => {
  const root = document.documentElement;
  const done = () => root.classList.remove("motion-pending");
  if (!root.classList.contains("motion") || !window.gsap || !window.ScrollTrigger) {
    root.classList.remove("motion");
    return done();
  }

  const q = (s, el = document) => [...el.querySelectorAll(s)];
  const fine = matchMedia("(pointer: fine)").matches;
  gsap.registerPlugin(ScrollTrigger, ...[window.SplitText, window.DrawSVGPlugin].filter(Boolean));
  gsap.defaults({ ease: "power3.out", duration: .9 });

  /* ---------- Lenis, driven by GSAP's ticker so ScrollTrigger stays in sync ---------- */
  if (window.Lenis) {
    const lenis = new Lenis({ lerp: .1, anchors: { offset: -72 }, autoRaf: false });
    lenis.on("scroll", ScrollTrigger.update);
    gsap.ticker.add(t => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
    window.lenis = lenis;
  }

  /* ---------- Hero intro ---------- */
  const split = (el, type, extra = {}) =>
    window.SplitText ? SplitText.create(el, { type, mask: "lines", linesClass: "sl", autoSplit: false, ...extra }) : null;

  const h1 = document.querySelector(".hero h1");
  const h1s = split(h1, "lines");
  if (h1s) h1.classList.add("is-split");

  const intro = gsap.timeline({ delay: .1, defaults: { ease: "expo.out", duration: 1.2 } });
  const heroBits = q(".hero .kicker, .hero .lede, .hero-cta .btn");
  gsap.set([...heroBits, ".book"], { autoAlpha: 0 });
  if (h1s) gsap.set(h1s.lines, { yPercent: 110, rotate: 2 });
  done();

  intro
    .to(".hero .kicker", { autoAlpha: 1, y: 0, startAt: { y: 12 }, duration: .8 })
    .to(h1s ? h1s.lines : h1, h1s ? { yPercent: 0, rotate: 0, stagger: .12 } : { autoAlpha: 1 }, "<.1")
    .to(".hero .lede", { autoAlpha: 1, y: 0, startAt: { y: 20 } }, "<.35")
    .to(".hero-cta .btn", { autoAlpha: 1, y: 0, startAt: { y: 16 }, stagger: .08 }, "<.15")
    .to(".book", { autoAlpha: 1, y: 0, scale: 1, startAt: { y: 48, scale: .96 }, duration: 1.3 }, "<-.5")
    .add(startVanta, "<.4");

  /* Hero drifts and fades as you scroll away from it. */
  gsap.timeline({ scrollTrigger: { trigger: ".hero", start: "top top", end: "bottom top", scrub: true } })
    .to(".hero-text", { yPercent: -12, autoAlpha: .2, ease: "none" }, 0)
    .to(".book", { yPercent: -8, ease: "none" }, 0)
    .to("#hero-bg", { yPercent: 25, autoAlpha: 0, ease: "none" }, 0);

  /* ---------- Vanta NET: a live unit-distance-ish graph behind the hero ---------- */
  let vanta = null, vantaOn = true;
  function startVanta() {
    const bg = document.getElementById("hero-bg");
    const saveData = navigator.connection && navigator.connection.saveData;
    if (!bg || innerWidth < 900 || saveData) return;
    const load = src => new Promise((ok, no) => {
      const s = Object.assign(document.createElement("script"), { src, onload: ok, onerror: no });
      document.head.appendChild(s);
    });
    load("assets/vendor/three.min.js")
      .then(() => load("assets/vendor/vanta.net.min.js"))
      .then(() => {
        vanta = VANTA.NET({
          el: bg, THREE: window.THREE,
          mouseControls: fine, touchControls: false, gyroControls: false,
          color: 0xf0a43a, backgroundColor: 0x0f0e0c, backgroundAlpha: 0,
          points: 9, maxDistance: 21, spacing: 17, showDots: true,
          scale: 1, scaleMobile: 1,
        });
        gsap.to(bg.querySelector("canvas"), { opacity: 1, duration: 2.4, ease: "power2.out" });
        // Stop rendering when the hero is off screen; WebGL is not free.
        ScrollTrigger.create({
          trigger: ".hero", start: "top top", end: "bottom top",
          onLeave: () => pause(true), onEnterBack: () => pause(false),
        });
        document.addEventListener("visibilitychange", () => pause(document.hidden || scrollY > innerHeight));
      })
      .catch(() => {}); // no WebGL or blocked script: the plain background is fine
  }
  function pause(off) {
    if (!vanta || off === !vantaOn) return;
    vantaOn = !off;
    if (off) cancelAnimationFrame(vanta.req);
    else vanta.animationLoop();
  }

  /* ---------- Section headings: lines rise out of a mask ---------- */
  q("main .section h2").forEach(h => {
    if (h.closest(".contact")) return;
    const s = split(h, "lines");
    gsap.from(s ? s.lines : h, {
      yPercent: s ? 105 : 0, autoAlpha: s ? 1 : 0, duration: 1.1, ease: "expo.out", stagger: .1,
      scrollTrigger: { trigger: h, start: "top 88%" },
    });
  });

  /* ---------- Generic reveals ---------- */
  const rise = (targets, trigger, vars = {}) => gsap.from(targets, {
    y: 36, autoAlpha: 0, stagger: .08, clearProps: "transform,opacity,visibility", ...vars,
    scrollTrigger: { trigger, start: "top 85%", ...(vars.scrollTrigger || {}) },
  });

  rise(".filters button", ".filters", { y: 12, stagger: .04, duration: .6 });
  ScrollTrigger.batch(".proj", {
    start: "top 92%", once: true,
    onEnter: els => gsap.from(els, { y: 40, autoAlpha: 0, stagger: .07, duration: .8, clearProps: "transform,opacity,visibility" }),
  });
  rise(".puzzle-text > :not(h2)", ".puzzle");
  rise(".research article", ".research", { y: 60, stagger: .12, duration: 1 });
  rise(".about-copy p", ".about-grid");

  /* Stats count up from zero, keeping their real value in the HTML. */
  q("[data-count]").forEach(el => {
    const to = +el.dataset.count, o = { v: 0 };
    gsap.to(o, {
      v: to, duration: 1.6, ease: "power2.out",
      onUpdate: () => { el.textContent = o.v.toFixed(3); },
      scrollTrigger: { trigger: el, start: "top 90%" },
      immediateRender: false,
      onStart: () => { el.textContent = "0.000"; },
    });
  });

  /* ---------- Moser spindle: edges draw themselves, then the dots pop in ---------- */
  const lines = q("#spindle line"), dots = q("#spindle circle");
  const spin = gsap.timeline({ scrollTrigger: { trigger: "#spindle", start: "top 75%" } });
  if (window.DrawSVGPlugin) spin.from(lines, { drawSVG: "50% 50%", duration: .9, stagger: .06, ease: "power2.inOut" });
  else spin.from(lines, { autoAlpha: 0, stagger: .05 });
  spin.from(dots, { attr: { r: 0 }, duration: .6, stagger: .05, ease: "back.out(3)", clearProps: "r" }, "-=.4");

  document.addEventListener("puzzle:clash", () =>
    gsap.fromTo("#spindle", { x: -8 }, { x: 0, duration: .7, ease: "elastic.out(1.1, .25)" }));

  /* ---------- Timeline: an accent line draws down as you scroll ---------- */
  gsap.fromTo(".timeline", { "--draw": 0 }, {
    "--draw": 1, ease: "none",
    scrollTrigger: { trigger: ".timeline", start: "top 75%", end: "bottom 60%", scrub: .6 },
  });
  rise(".timeline li", ".timeline", { x: -24, y: 0, stagger: .1 });

  /* ---------- Say hello: letters ride up with the scroll ---------- */
  const hello = document.querySelector(".contact h2");
  const hs = window.SplitText ? SplitText.create(hello, { type: "chars", autoSplit: false }) : null;
  gsap.from(hs ? hs.chars : hello, {
    yPercent: 80, autoAlpha: 0, rotate: 6, stagger: .04, ease: "none",
    scrollTrigger: { trigger: ".contact", start: "top 90%", end: "top 45%", scrub: .8 },
  });
  rise(".contact p, .contact .btn", ".contact .hero-cta", { y: 20, stagger: .06 });

  /* ---------- Order book: a fill nudges the card and the receipt slides in ---------- */
  document.addEventListener("book:fill", e => {
    gsap.fromTo("#fill", { y: 8, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: .45 });
    gsap.fromTo(".book", { x: e.detail.dir === "buy" ? 4 : -4 }, { x: 0, duration: .5, ease: "elastic.out(1, .4)" });
  });

  /* ---------- Nav tucks away on the way down, returns on the way up ---------- */
  const nav = document.querySelector(".nav");
  ScrollTrigger.create({
    start: "top -120",
    onUpdate: self => gsap.to(nav, { yPercent: self.direction > 0 ? -100 : 0, duration: .35, ease: "power2.out", overwrite: true }),
    onLeaveBack: () => gsap.to(nav, { yPercent: 0, duration: .35, overwrite: true }),
  });

  /* ---------- Magnetic buttons (mouse only) ---------- */
  if (fine) q(".btn").forEach(b => {
    const x = gsap.quickTo(b, "x", { duration: .4, ease: "power3.out" });
    const y = gsap.quickTo(b, "y", { duration: .4, ease: "power3.out" });
    b.addEventListener("pointermove", e => {
      const r = b.getBoundingClientRect();
      x((e.clientX - r.left - r.width / 2) * .25);
      y((e.clientY - r.top - r.height / 2) * .35);
    });
    b.addEventListener("pointerleave", () => { x(0); y(0); });
  });

  /* ---------- Keep triggers honest when the layout changes ---------- */
  document.getElementById("projects").addEventListener("transitionend", e => {
    if (e.propertyName === "grid-template-rows") ScrollTrigger.refresh();
  });
  addEventListener("load", () => ScrollTrigger.refresh());
  // Printing: jump every animation to its end so nothing prints half-hidden.
  addEventListener("beforeprint", () => ScrollTrigger.getAll().forEach(t => t.animation && t.animation.progress(1)));
})();
