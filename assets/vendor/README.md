# Vendored libraries

Copied unmodified from npm so the site keeps working with no build step and no CDN.

| File | Package | Version | Licence |
|---|---|---|---|
| gsap.min.js, ScrollTrigger.min.js, SplitText.min.js, Flip.min.js, DrawSVGPlugin.min.js | gsap | 3.15.1 | [GSAP Standard "no charge" licence](https://gsap.com/standard-license) |
| lenis.min.js | lenis | 1.3.31 | MIT (licenses/lenis.LICENSE); source-map comment removed |
| three.min.js | three | 0.134.0 | MIT (licenses/three.LICENSE). Vanta needs r134 |
| vanta.net.min.js | vanta | 0.5.24 | MIT (licenses/vanta.LICENSE) |

To upgrade: `npm pack <package>@<version>`, copy the same files from `dist/` (`build/` for three), and update this table.
