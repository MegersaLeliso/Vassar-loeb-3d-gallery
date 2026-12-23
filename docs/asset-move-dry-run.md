# Asset move dry run

Written 2026-12-23, before any file was moved. 31 images, no destination conflicts.

Room slugs come from the matching door filenames. To undo, move each file from `to` back to `from` using `asset-move-map.json`.

| From | To | Renamed |
|---|---|---|
| `door-01-landscape.png` | `public/assets/lobby/door-01-landscape.png` |  |
| `door-02-light-lens.jpeg` | `public/assets/lobby/door-02-light-lens.jpeg` |  |
| `door-03-bodies-memory.jpg .jpeg` | `public/assets/lobby/door-03-bodies-memory.jpg` | yes |
| `door-04-cross-cultural.jpg` | `public/assets/lobby/door-04-cross-cultural.jpg` |  |
| `door-05-monumental.jpg` | `public/assets/lobby/door-05-monumental.jpg` |  |
| `hero-pavilion.webp` | `public/assets/lobby/hero-pavilion.webp` |  |
| `room1/01-voyage-of-life-youth.png` | `public/assets/rooms/room-01-landscape/01-voyage-of-life-youth.png` |  |
| `room1/02-church-horizon.jpg` | `public/assets/rooms/room-01-landscape/02-church-horizon.jpg` |  |
| `room1/03-poughkeepsie-infra.jpg` | `public/assets/rooms/room-01-landscape/03-poughkeepsie-infra.jpg` |  |
| `room1/04-urban-terrain.jpg` | `public/assets/rooms/room-01-landscape/04-urban-terrain.jpg` |  |
| `room1/05-climate-study.jpg` | `public/assets/rooms/room-01-landscape/05-climate-study.jpg` |  |
| `room2/01-photo-design.jpg` | `public/assets/rooms/room-02-light-lens/01-photo-design.jpg` |  |
| `room2/02-end-of-photo.jpg .jpg` | `public/assets/rooms/room-02-light-lens/02-end-of-photo.jpg` | yes |
| `room2/03-atelier-print.jpg` | `public/assets/rooms/room-02-light-lens/03-atelier-print.jpg` |  |
| `room2/04-grid-illusion.jpg` | `public/assets/rooms/room-02-light-lens/04-grid-illusion.jpg` |  |
| `room2/05-data-lens.jpg` | `public/assets/rooms/room-02-light-lens/05-data-lens.jpg` |  |
| `room3/01-dine-weaving.jpg` | `public/assets/rooms/room-03-bodies-memory/01-dine-weaving.jpg` |  |
| `room3/02-gees-bend.jpg` | `public/assets/rooms/room-03-bodies-memory/02-gees-bend.jpg` |  |
| `room3/03-pueblo-vessel.jpg` | `public/assets/rooms/room-03-bodies-memory/03-pueblo-vessel.jpg` |  |
| `room3/04-sewing-sampler.jpg` | `public/assets/rooms/room-03-bodies-memory/04-sewing-sampler.jpg` |  |
| `room3/05-portrait-study.jpg` | `public/assets/rooms/room-03-bodies-memory/05-portrait-study.jpg` |  |
| `room4/01-toeki-screen.jpg` | `public/assets/rooms/room-04-cross-cultural/01-toeki-screen.jpg` |  |
| `room4/02-bunmei-kaika.jpg` | `public/assets/rooms/room-04-cross-cultural/02-bunmei-kaika.jpg` |  |
| `room4/03-tibetan-work.jpg` | `public/assets/rooms/room-04-cross-cultural/03-tibetan-work.jpg` |  |
| `room4/04-east-asian-paper.jpg` | `public/assets/rooms/room-04-cross-cultural/04-east-asian-paper.jpg` |  |
| `room4/05-chronostasia-global.jpg` | `public/assets/rooms/room-04-cross-cultural/05-chronostasia-global.jpg` |  |
| `room5/01-institutional-critique.jpg` | `public/assets/rooms/room-05-monumental/01-institutional-critique.jpg` |  |
| `room5/02-civic-space.jpg .jpg` | `public/assets/rooms/room-05-monumental/02-civic-space.jpg` | yes |
| `room5/03-multi-part-form.jpg .jpg` | `public/assets/rooms/room-05-monumental/03-multi-part-form.jpg` | yes |
| `room5/04-environmental-water.jpg` | `public/assets/rooms/room-05-monumental/04-environmental-water.jpg` |  |
| `room5/05-collective-horizon.jpg` | `public/assets/rooms/room-05-monumental/05-collective-horizon.jpg` |  |

After the move, `door-01-landscape.png` and `01-voyage-of-life-youth.png` were renamed to `.jpg` because they are JPEG files. `asset-move-map.json` has the final names.

Later, on 2026-12-23, the `room-05-monumental` folder was renamed to `room-05-scale-space`. `asset-move-map.json` has the final paths.
