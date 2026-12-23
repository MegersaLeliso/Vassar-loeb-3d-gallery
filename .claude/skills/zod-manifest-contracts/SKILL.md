---
name: zod-manifest-contracts
description: Maintain Zod schemas for room meta.json files and typed LOBBY_MANIFEST / room loaders. Use when editing src/data/roomSchema.ts or src/data/manifest.ts.
---
# Zod Manifest Contracts
- Validate all room manifests with `RoomMetaSchema` / `parseRoomMeta` and reject unknown fields unless explicitly modeled (such as `reuseOf`, `inspectionMode`, or `captionCredit`).
- Keep unconfirmed facts nullable. Do not add `rightsStatus` or a `rights.json` schema; that system was removed.
- Resolve room asset URLs through `manifest.ts` helpers rather than hardcoding raw paths in components.
- Verify: `npx tsc --noEmit`
