---
name: webgl-perf-playwright
description: Audit texture budgets, lazy room loading, bundle splitting, and Playwright desktop/mobile captures plus console/network error checks. Use before releases or performance passes.
---
# WebGL Perf & Playwright QA
- Load textures lazily per active room instead of decoding all 25+ gallery assets at startup.
- There is one build. Do not add a staging mode, a rights flag, or a rights gate.
- Verify zero `console.error`, zero `pageerror`, and zero failed `/assets/...` requests on desktop and mobile viewports.
- Verify: `npm run validate:assets && npx tsc --noEmit && npm run build` plus your Playwright spec against `vite preview`.
