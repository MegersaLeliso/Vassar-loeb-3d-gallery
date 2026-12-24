---
name: door-choreography-rig
description: Build and maintain the hinged 3D doors and the walk through them (hinge edge, leaf, handle, swing, pause, one-path camera walk, two-view handoff, and fallbacks). Use when implementing lobby portals or interior room doors.
---
# Door Choreography Rig
The code is the source of truth: `src/scene/passage.ts` (phases, timings, easing), `src/hooks/useRoomHandoff.ts` (which views are mounted), `src/scene/HingedDoor.tsx` (the leaf) and `src/scene/hall.ts` (`LEAF_OPEN`, `leafClearance`). Change a timing or angle there, not in a component.

- **Hinge:** turn the leaf about its hinge edge (offset group), never its center. Keep frame, threshold and handle aligned.
- **Clearance:** the leaf opens to `LEAF_OPEN`, past a right angle, so it leans away from the way through. No part of it, handles included, may enter the camera's path. Check any change of width or angle with `leafClearance`.
- **Order:** `turn` (square up to the door), `swing` (the leaf opens, the camera stands still), `beat` (a short pause with the next room in sight), `walk`, `crossed`, `arrived`. The door and the camera never move at the same time before the walk.
- **One path:** the walk is a single eased curve for position, height and lens, from the old view to the establishing pose of the new one. No FOV punch, near-plane clipping, white or blurred cover, or cut at the threshold.
- **Two views:** during a walk both views are mounted, the next one underneath and inert. It shows through a real hole in the old canvas. Both read the same `Passage` every frame. The old view is unmounted at `CROSSING`, so its GPU memory is freed.
- **Nothing shuts behind the visitor:** they enter from behind the establishing pose, so a closing leaf would swing in front of them. Do not add one.
- **One rig:** `HingedDoor` serves the lobby and all 5 rooms. `RoomDoors` adds the Rotunda and Next doors to a room.
- **Lock:** `go` ignores new destinations while a door is open.
- **Reduced motion:** cut straight to the next view, with no swing, walk or fade.
- **Fallback:** if a view cannot be drawn in time, or WebGL is lost, the page cross-fades (`fade`). A visitor is never left at an open door.
- **Out of scope:** the owner removed the rights system. Do not add `rights.json`, `rightsStatus`, or any rights check to doors, plaques or navigation.
- Verify: `npx tsc --noEmit && npm run build && npx playwright test tests/doors.spec.ts tests/camera.spec.ts` (desktop and mobile).
