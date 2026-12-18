"use strict";
// Film/TV filter and stat count-up for /watchlist/. Without JS every tile shows.
const tiles = [...document.querySelectorAll(".tile")];
const btns = [...document.querySelectorAll(".filters button")];
btns.forEach(b => b.addEventListener("click", () => {
  btns.forEach(x => { x.classList.toggle("on", x === b); x.setAttribute("aria-pressed", x === b); });
  tiles.forEach(t => { t.hidden = b.dataset.k !== "all" && t.dataset.kind !== b.dataset.k; });
}));

if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
  document.querySelectorAll("[data-n]").forEach(el => {
    const to = +el.dataset.n, dp = String(el.dataset.n).includes(".") ? 1 : 0, t0 = performance.now();
    const tick = now => {
      const k = Math.min(1, (now - t0) / 1100);
      el.textContent = (to * (1 - Math.pow(1 - k, 3))).toFixed(dp);
      if (k < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}
