---
name: loupe-and-spread-ui
description: Build high-DPI pan/zoom loupes, coordinate clamping, progressive image loading, provenance drawers, and flip-spread catalogue viewers. Use when editing inspection overlays.
---
# Loupe & Spread UI
- Clamp pan/zoom coordinates so images never detach into empty voids, and isolate pointer/wheel gestures (`touch-action: none`, `stopPropagation`) from 3D camera controls.
- Display natural-resolution awareness and warn when inspecting small/low-res files rather than claiming archival clarity.
- Render `captionCredit`, `captionCopyright`, `sourceUrl`, `sourcePageUrl`, and `reuseOf` faithfully, without synthetic copy. Credits are plain text: no rights status, badge, or audit view.
- Verify: Interactive UI check (drawer open/close, wheel/pinch/keyboard loupe zoom, catalogue page flips).
