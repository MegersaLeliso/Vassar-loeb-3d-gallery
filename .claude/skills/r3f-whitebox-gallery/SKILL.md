---
name: r3f-whitebox-gallery
description: Build and maintain the React Three Fiber curved white-box rotunda, track lighting, recessed portals, aspect-ratio frames, GPU disposal, and webglcontextlost fallback. Use when editing 3D scene or lobby/room shell components.
---
# R3F White-Box Gallery
- Start the lobby camera centered with enough radius/FOV for an establishing architectural shot before moving closer to the walls; keep generous clearance between the camera orbit path and curved plaster walls.
- Render **two interior doors per room** (one back to Home/Rotunda, one to the Next Room in sequence) with real wall/floor clearance and non-overlapping sightlines.
- Treat `hero-pavilion.webp` as a subtle entry/vista reference rather than a harsh cutout.
- Compute frame proportions from `meta.json` dimensions with a natural-aspect fallback when dimensions are `null`.
- Reference-count shared textures (for `reuseOf` works) and explicitly dispose geometries, materials, and textures on room switch/unmount.
- Include a `webglcontextlost` recovery handler and a non-WebGL manifest fallback.
- Verify: `npm run build`
