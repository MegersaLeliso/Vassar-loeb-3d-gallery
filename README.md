# Loeb 3D Gallery

A personal project: a 3D gallery for the browser. A round lobby leads to five rooms, which hold 24 works. One of them hangs in two rooms, so there are 25 places on the walls. Each work links to its source, and facts that are missing are marked as missing.

- **3D rooms:** walk through the doors, scroll round each room, and zoom in on any work.
- **Booklets:** "See close-ups" opens a work's close-ups, each with a short note and a small picture showing where it sits.
- **Plain pages:** every work has its own page, and one page lists them all. They need no 3D or JavaScript.
- **Addresses:** every room and work can be linked to, for example `/?room=cross-cultural&work=01-irises`.

It is built with Vite, React, React Three Fiber and Zod.
LIVE DEMO @ https://vassar-loeb-3d-gallery.vercel.app/
## Running it

You need Node 22.18 or later.

```bash
npm install
npm run dev
```

| Command | What it does |
|---|---|
| `npm run build` | Checks types, then builds the site and its plain pages |
| `npm run preview` | Serves the built site |
| `npm run validate:assets` | Checks every image against its recorded facts |
| `npm run thumbnails` | Makes the small copies of the images |
| `npm run test:qa` | Runs the browser tests, on desktop and phone sizes. The first time, run `npx playwright install chromium` |

## Research

Four reviews, on 27 and 28 December 2026, guided what was built. The full reports, with every source and its status, are in [`storm-reports`](storm-reports). They are web pages, so download them or open them from a local copy.

| Review | Question | Sources checked | Gallery claims retested |
|---|---|---|---|
| [1. 3D or flat pages](storm-reports/3d-galleries-vs-collection-pages-briefing.html) | Do 3D galleries beat ordinary online collection pages? | 23: 11 confirmed, 6 corrected, 6 demoted | None |
| [2. Updated gallery](storm-reports/updated-gallery-review-briefing.html) | What would a daily user, a software engineer and a designer change? | 26: 15 confirmed, 10 corrected, 1 demoted | 25: 21 confirmed, 4 corrected |
| [3. Seven reviewers](storm-reports/seven-persona-gallery-review-briefing.html) | What stands in the way of seven kinds of visitor and expert? | 33: 20 confirmed, 10 corrected, 3 demoted | 19: 13 confirmed, 6 corrected |
| [4. Booklets](storm-reports/booklet-gallery-review-briefing.html) | Do the booklets work, and are their notes right? | 33: 25 confirmed, 5 corrected, 3 demoted | 15: 12 confirmed, 3 corrected |

Some sources appear in more than one review, so the counts should not be added together.

### Methods

1. **Several viewpoints.** Each review looked at its question from different sides. The first used a practitioner, an academic, a skeptic, an economist and a historian. The second carried those five over and added three reviewers. The third and fourth used seven: a first-time visitor, a stress tester, a teaching curator, an accessibility specialist, a hardware skeptic, a registrar and a senior 3D engineer. **AI played all of them. None was a real person.**
2. **Comparing them.** Their claims were set side by side to find where they agreed, where they clashed, and which side had the better evidence.
3. **Testing the gallery.** From the second review on, claims about the gallery were measured on a local copy and then retested separately.
4. **Checking the sources.** Separate checks went back to the original sources and tried to prove each claim wrong. *Confirmed* means the source supports the claim. *Corrected* means a detail was wrong and was fixed. *Demoted* means the source was weak, disputed or could not be fully read.
5. **Scoring.** Each finding has a score from 1 to 10 for the quality of its evidence, not for how important it is.

### Findings

**3D compared with flat pages (review 1)**

- In a lab experiment with 126 people, moving through 3D rooms had no overall effect on sense of presence, opinion of the site or intention to return, compared with picking from menus. (7/10)
- In a four-week study of 890 people, visiting an on-screen gallery went with slightly higher well-being than reading about art. It did not compare 3D with flat images, so it cannot say that 3D was the reason. (7/10)
- No study was found showing that a 3D gallery in the browser teaches art better than a flat page. That does not prove the two are equal. (6/10)
- The same things keep breaking in 3D galleries: moving around, reading labels and seeing detail. (6/10)

So the honest claim is "another way to browse", not "a better way to learn".

**This gallery (reviews 2 to 4)**

These are the main findings, highest score first. The reports hold the rest.

| Finding | Score | Now |
|---|---|---|
| Rooms had no address, so Back, reload and sharing broke | 8/10 | Fixed: every room and work has an address |
| The list of works sent full-size images as thumbnails, about 3.8 MB on a desktop | 8/10 | Fixed: it uses small copies |
| At 400% zoom, the menus left the art a strip about 23 pixels high | 8/10 | Fixed: the art keeps most of the window |
| In a 1440 by 900 window, 53 of 75 close-ups are stretched beyond the detail in their files | 8/10 | Open |
| Turning a booklet page announced only its number to screen readers | 8/10 | Changed: titles are headings and are announced. Not tried with a real screen reader |
| The site greets visitors as the museum, and "Provenance" is not a history of ownership | 8/10 | Open |
| Of 99 pages of booklet notes, 5 were wrong and 4 doubtful, and nothing says that most were written with AI | 7/10 | Notes corrected. Who wrote them is still not shown |
| The walk through a door cannot be skipped, and may not finish on slow graphics | 7/10 | Open |
| Size is recorded for only 2 of 25 entries | 6/10 | Open |
| Nothing in the rooms said that booklets exist | 6/10 | Fixed: "See close-ups" is under every work |
| Visitors are not told where they are in the ring of works | 5/10 | Open |
| Nothing showed where a close-up sits in the whole picture | 5/10 | Fixed: a small picture marks the spot |

### Limits

- No real visitor took part, and one AI model played every reviewer. Where they agree, that is a strong hypothesis, not independent proof.
- No screen reader, real phone or low-cost laptop was used. Speed was measured on a fast Mac with artificial limits, and the tests run only in Chromium.
- No study was found of a gallery quite like this one, so applying the published research to it is a judgment.
- The gallery has not had a full accessibility audit, and nothing here shows that it improves learning.

### Still to find out

- When someone opens a link to a single work, do they go on to the 3D gallery, and do they then see more art?
- Can a newcomer find a named work, look at it closely, and say how big it really is?
- A week later, what do people remember from a booklet that they would not remember from the picture alone?
