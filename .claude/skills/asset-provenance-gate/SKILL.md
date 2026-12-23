---
name: asset-provenance-gate
description: Normalize gallery assets, verify pixel dimensions and reuseOf parity, and enforce zero invented metadata. Use when touching public/assets/, meta.json, or validate-assets.mjs.
---
# Asset Provenance Gate
- Keep all files under `public/assets/lobby/` and `public/assets/rooms/room-01-...` through `room-05-...` with no double extensions or spaces.
- Never invent accession numbers, credit lines, copyright statements, dimensions, or URLs. Leave an unknown fact `null`; the drawer then says "Not confirmed".
- The owner removed the rights-verification system. Do not bring back `rights.json`, `rightsStatus`, status badges, an audit view, or any check that warns or blocks on rights. The old records are in `docs/archive/rights-records/`, for reference only.
- `captionCredit` and `captionCopyright` are wording copied from the caption on `sourcePageUrl`, for display only. Copy it exactly or leave the field out.
- Preserve `reuseOf` parity on `room-05-scale-space` slot `03` (`Kenji Nakahashi, Time – (B), 2022.42.15`). `01-voyage-of-life-youth.jpg` and `01-toeki-screen.jpg` were replaced and are archived in `docs/archive/replaced-works/`; do not restore them without a museum record.
- `validate:assets` checks only that files exist, sizes and formats match, the manifests agree, and `reuseOf` parity holds. It has no warnings and no `--strict` option; keep it that way.
- Verify: `npm run validate:assets`
