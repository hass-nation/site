# hass-nation.github.io/site

My personal site: **https://hass-nation.github.io/site/**

Plain HTML, CSS and JavaScript. No build step, no framework. GitHub Pages serves the repo as-is.

Motion uses [GSAP](https://gsap.com) (ScrollTrigger, SplitText, Flip, DrawSVG), [Lenis](https://lenis.darkroom.engineering) for smooth scrolling and [Vanta.js](https://www.vantajs.com) NET behind the hero. They're stored in `assets/vendor/` (see its README), not loaded from a CDN.

```
index.html          the page
assets/style.css    styles
assets/main.js      order book demo, project list, colouring puzzle, nav
assets/motion.js    GSAP animations, Lenis, Vanta (optional: the page works without it)
assets/vendor/      third-party libraries, unmodified
cv/index.html       printable CV
work/<project>/     one case-study page per project, written from that project's repo
assets/case.js      case-study pages: reveals, pet sprites, IBAN checker
404.html            not-found page
```

To preview locally:

```bash
python3 -m http.server 5500
```

then open http://localhost:5500.

The order book at the top is a toy version of [LOB Lab](https://github.com/hass-nation/lob-lab). The puzzle is the Moser spindle, the 7-vertex graph behind the lower bound of 4 for the chromatic number of the plane.

Instrument Serif is under the SIL Open Font License.
