---
name: door-choreography-rig
description: Build and maintain reusable hinged 3D door rigs (pivot edge, leaf, handle, swing-open timeline, home/next-room routing, and transition locks). Use when implementing lobby portals or interior room doors.
---
# Door Choreography Rig
- Anchor rotation on the hinge edge (offset group), never the center of the door leaf, and keep frame/threshold/handle geometry aligned.
- Run a two-stage sequence on activation: lock conflicting input briefly, swing the door leaf open (~85–90°), traverse the camera through the threshold, then settle/close behind.
- Reuse a single shared `RoomDoors` / `HingedDoor` rig across the lobby and all 5 rooms, parameterized by `targetRoom`, `label`, and `variant` (`home` | `next`).
- Respect `prefers-reduced-motion: reduce` by skipping the swing delay and completing navigation cleanly.
- Verify: `npx tsc --noEmit && npm run build` plus interactive door-ope  clear
clear
/cleat
