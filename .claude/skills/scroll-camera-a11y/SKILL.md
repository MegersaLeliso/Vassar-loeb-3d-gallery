---
name: scroll-camera-a11y
description: Implement scroll-scrubbed camera paths, damped transitions, roving tabindex, keyboard shortcuts (1-5, arrows, Esc), focus restoration, and prefers-reduced-motion parity. Use when modifying navigation, drawers, or transitions.
---
# Scroll Camera & Accessibility
- Replace abrupt artwork, portal, and room jumps with damped spline/arc camera interpolation (both `position` and `lookAt`/target easing) so adjacent bays and doors feel continuous.
- **Anti-snap:** only the camera rig's `useFrame` may write the camera. Room, slot, scroll and door changes set goals; damped values carry position and speed from one goal to the next, so rapid scrolls or clicks blend instead of restarting. Never assign a pose directly after the first frame.
- **Anti-snap, angles:** unwrap each new heading against the previous heading, not the camera, and cap the turning speed. Wrapping past the last bay must not reverse or whip the camera.
- **Anti-snap, views:** door swing, pause, walk and arrival run on frame time as one sequence, with both views mounted and no cover between them (see `door-choreography-rig`). Never show the CSS fallback for a moment before the WebGL hall. Context loss still falls back at once.
- **Rooms are one track:** wheel and touch move a continuous place round the ring, and the camera eases after it and rests wherever the visitor stops, between works too. Never add a snap or detent there. Only Index, Previous, Next, keys and opening a work go to a bay. Any wheel, press or touch ends those from the camera's own place and speed (`free` in `src/hooks/useRingScroll.ts`). The lobby still settles on a door.
- **Center anchor:** the lobby and every room open on an establishing pose near the middle of the room, clear of the wall behind, with the flanking doors in sight. The lobby holds it until the visitor acts. A room holds it briefly, then glides to the inspected bay. Any input ends the hold.
- Support roving `tabIndex`, `ArrowLeft`/`ArrowRight`, `1-5` room focus, `Enter`/`Space` entry, and `Esc` step-back with focus restoration.
- Cancel pending transition timers and tweens on unmount so rapid clicks or scroll reversals never race.
- Bypass continuous orbit/zoom lerping and door-swing delays with instant-cut parity when `prefers-reduced-motion: reduce` is active.
- Verify: Manual keyboard + scroll audit across lobby, room orbit, Index drawer, and Return to Rotunda.
