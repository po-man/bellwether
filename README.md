# Bellwether

**Seven days. One shelter.**

A small paper-cut management game about the north wing of a fictional animal shelter. You have seven days, ten dog kennels, twelve cat kennels, and three foster homes. The city thinks of itself as kind. Prove it.

The game is playable in 10–15 minutes. It is enjoyable first and informative second: the arithmetic behind the animals is estimated from **10,050 matched intake and outcome records** from a large no-kill shelter, but the game never leads with that. You find it in the case files, the night report, and the archive.

![Bellwether: the north wing on the first morning](docs/screenshot.jpg)

---

## Run it

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # domain tests
npm run build      # static build in dist/
npm run calibrate  # re-fetch the source data and rebuild src/data/calibration.json
```

`npm run calibrate` needs network access to `data.austintexas.gov`. The generated `calibration.json` is committed, so the game builds without it.

Set the public game URL at build time so the report poster, its QR code and the share text point at the deployed game:

```bash
VITE_GAME_URL=https://your-domain.example/bellwether/ npm run build
```

In local development the URL falls back to the current page. Copy `.env.example` to `.env` if you prefer a file.

An explicit seed in the URL starts a fresh run and overrides localStorage, e.g. `?seed=16`. Bird seeds for day one include 16, 28, 34, 43, 44 and 49; birds live in S1/S2, so switch the phone camera to **Small**.

---

## The week

- **Morning:** 4–6 animals arrive. They are placed into kennels; if there is no room, they go to the corridor and their stress climbs.
- **Day:** two staff actions. Foster, clinic, partner transfer, or a new bio. Putting an animal on the adoption floor is free.
- **Adopters:** 3–6 people arrive with species, age, breed and colour preferences. You introduce one animal per visit. A bad introduction walks out.
- **Night:** stress, walk-in adoptions, owner reclaims (returned to owner), partner transfers, and the occasional outbreak resolve. Then the *Bellwether Ledger* prints a report.
- **Sunday:** the front page. Your week against the real 2024 aggregates.

There is no single score. The report card has four honest lines: lives moved out, median stay, welfare incidents, and budget.

---

## Architecture

The game is deliberately MVC with a strict view boundary, so the visuals can be replaced without touching the rules.

```
Intent ──▶ Controller ──▶ Model (pure TS) ──▶ ViewModel ──▶ View
                │               ▲                              ├─ React (UI)
                │        calibration.json                     └─ PixiJS (stage)
                └──────── scenario.json
```

```
src/
  contracts.ts          shared types only (no logic)
  domain/               pure model: state, reducer, hazards, matching, reports
  application/          controller, store, selectors, browser ports
  i18n/                 typed English / 繁體（香港） catalogs and locale helpers
  view/
    api.ts              the only surface the view may call
    theme.ts            palette and paper-cut tokens
    dom/                React screens, panels, modals
    stage/              PixiJS scene, paper animals, room
    share.ts            canvas poster share/download
  data/
    calibration.json    generated from the source data
    scenario.json       Bellwether's world and copy
  main.tsx              composition root

data-pipeline/          reproducible calibration script + methodology
```

Rules:

- `domain/` imports only `contracts.ts` and other domain files. It has no DOM, canvas, React, or storage access. It runs headless in Vitest.
- `application/` imports `domain/` and ports. It never imports `view/`.
- `view/` imports `contracts.ts`, `view/api.ts`, and its own theme/stage. It never imports `domain/` or `application/`.
- `main.tsx` is the only place that wires the controller to the React app.

The view receives a serializable `GameViewModel` plus a list of domain events for animation. The model does not know a canvas exists. Swapping the paper-cut stage for another renderer means a new `StageView` and a new theme, not a rewrite of the simulation.

### Renderer choice

- **React + PixiJS**: DOM for cards, modals, reports, accessibility and responsive text; PixiJS for the cutaway shelter, animals, lighting and future effects.
- **No game engine**: Phaser/Unity want to own the loop and state. This is a turn-based management game; a renderer is enough, and keeping the model portable matters more than built-in scenes.
- **Pure Canvas 2D** was the fallback if the dependency budget mattered more than UI speed. It did not.

---

## Data

### Source

- Intakes: `https://data.austintexas.gov/resource/wter-evkm.json` (2013-10-01 → 2025-05-04)
- Outcomes: `https://data.austintexas.gov/resource/9t4d-g238.json` (same window)
- Current feeds after the 2025-05-05 system change: `pyqf-r2dc`, `gsvs-ypi7`
- Kaggle mirror (convenience, stale): `aaronschlegel/austin-animal-center-shelter-intakes-and-outcomes`

### Calibration (2024 window)

- 11,817 intake rows; 10,804 animals with exactly one intake.
- 10,050 matched to an outcome (**93.0%**).
- 252 full profile cells, 44 species+age+condition cells, 12 species+age, 4 species.
- 420 spring intake samples used by the game's intake generator.

The pipeline:

1. Fetch intakes and outcomes for 2024.
2. Keep animals with exactly one intake in the window (removes ambiguous joins).
3. Match each intake to the first outcome at or after intake.
4. Derive species, age group, breed group, colour group, condition, intake type, outcome type, and length of stay.
5. Aggregate at four fallback levels: full profile → species+age+condition → species+age → species → global.
6. Compute outcome shares, length-of-stay quantiles, and 30-day daily hazard arrays with Beta smoothing.

The game samples daily hazards from the profile. It is an empirical survival model, not a classifier and not a forecast. Every animal in Bellwether is a fictional composite; the case-file footer tells you how many records share its profile.

### What the data says

| Metric | 2024 |
|---|---|
| Dog adoption | 63.5% |
| Cat adoption | 61.6% |
| Dog euthanasia | 2.4% |
| Cat euthanasia | 2.4% |
| Median stay, dog | 9.2 days |
| Median stay, cat | 8.9 days |
| Pit-type dogs | 55.4% adopted, 13.9-day median |
| Other dogs | 65.5% adopted, 8.8-day median |
| Black cats | 58.3% adopted |
| Other cats | 62.6% adopted |
| Owner surrender | 76.5% adopted |
| Stray | 60.8% adopted |
| Neonatal | 70.3% transferred |
| Daily intake | median 30, p90 48 |
| Median stay, left within 7 days | 2.9 days |

The archive in the game shows these numbers, with the caveat that Austin is a large, largely no-kill shelter and its outcome mix is not universal.

### Why the game is scaled down

A real shelter takes in a median of 30 animals a day. The game runs **one wing** with 4–6 intakes a day so a week fits in 10–15 minutes. The night report says this explicitly: *"In the 2024 records, a shelter like this took in a median of 30 animals a day. You are running one wing."*

---

## Design notes

- **Paper-cut risograph:** layered paper shapes, halftone grain, letterpress labels, ledger lines. Palette: ink, paper, rust, sage, amber. The stage is SVG-like geometry drawn in Pixi, so it stays crisp and can be re-skinned.
- **Responsive:** desktop three columns; tablet a full-width stage with tabbed panels; phone a pinned stage with a compact `All / Dogs / Cats / Small` + value/label counts bar and a bottom tab bar. The lists remain the reliable place for names and actions.
- **Enjoyable first:** no tutorial wall, no stat dump. Three numbers on the HUD, everything else diegetic. The first morning is playable immediately.
- **Weekly report:** a wide newspaper on desktop; on phones a single 3:4 poster with a shelter crest, an enlarged outcome mosaic and a seven-day ribbon. **Save and Share** exports that same 1080×1440 image, with no buttons inside the poster. The poster carries the build-time game QR code; the sources and caveat sit below the report buttons. The share text includes the URL too. Where file sharing is unavailable, the button downloads the PNG.
- **The data reveal ladder:**
  1. Texture: case numbers, intake dates, `STRAY` stamps, found locations.
  2. Pattern: pit-type dogs linger; neonates need a bottle-feeder; owner surrenders move faster.
  3. Confirmation: the animal card's *"Case # · N similar records"* opens a note that the animal is a composite and the odds are real.
  4. Depth: the Sunday front page has a Sources box; the archive has the aggregates, method and caveats.

No landing-page disclaimer. The truth is earned.

---

## Tests

```bash
npm test
```

The domain suite covers:

- deterministic day one for a seed,
- a full seven-day autoplay without budget/loop breakage,
- determinism of the full run,
- species mismatch handling,
- action gating when no staff actions remain,
- the temporary lifetime of the new-bio lift.

The simulation is pure and headless; the tests do not mount Pixi or React.

---

## Languages

- **English** and **繁體中文（香港）** are supported.
- The game detects `zh-HK`, `zh-Hant`, `zh-TW` and `zh-MO` browsers; otherwise it starts in English.
- `?lang=zh-HK` or `?lang=en` overrides detection for a link.
- The `EN / 繁` switch is in the topbar, the intro, and the help modal. The choice persists in `localStorage`.
- All UI, logs, reports, poster and share copy are localised. Animal names remain in English in both languages. Breed names, street names and the source name also stay in English; ages, colours and generic labels are localised.
- Chinese memos are adapted to a Hong Kong voice rather than translated literally.

The catalogs live in `src/i18n/messages.ts`; the Chinese catalog is typed so a missing key fails the build.

## Deploy

`npm run build` produces a static `dist/`; set `VITE_GAME_URL` to the deployed URL so the report, share text and absolute Open Graph image URL point at the deployed game.

The social card is `public/og-image.png` (1200×630). Its layout source is `docs/og-image.svg`; the dog and cat are rendered from the gameplay `PaperAnimal` by `docs/og-render.html`. `base: "./"` makes it work from a GitHub Pages project path or any static host. There is no backend, no runtime API, and no telemetry. Saves live in `localStorage`; share links use `?seed=`.

### GitHub Pages

Pushing a `release.*` tag, or running the workflow manually, executes `.github/workflows/deploy.yml`: it installs with `npm ci`, runs the tests, builds the static site, and publishes `dist/` through GitHub Pages.

The workflow asks GitHub Pages to enable itself if needed. If organisation policy blocks that, enable Pages once under **Settings → Pages → Source → GitHub Actions**. The workflow reads the Pages base URL and passes it as `VITE_GAME_URL`, so the report QR, share text and Open Graph image resolve against the deployed site.

If you add analytics, wire `application/ports.ts` rather than touching the view.

---

## Known limits / next steps

- The stage is a single wide room, laid out for 10 dog / 12 cat / 2 small kennels. A different capacity needs a layout config in `StageView`. On phones the pinned species camera makes each section readable; the foster room and full-room overview live under `All`. The corridor bench shows four animals; beyond that the count turns red and the stage shows `+N`. The lists remain the source of truth for names and actions.
- No audio yet.
- The adopter flow is one visit per person. A second "meet another animal" beat would soften the match failure rate.
- The intake pool is spring-only. A seasonal scenario switch (kitten season vs winter) is a natural next scenario.
- The calibration is Austin 2024. The `scenario.json` + `calibration.json` pair is designed to be swapped for a partner shelter with a day's work.
- The final report shows adoption rate, median stay and euthanasia against the real aggregates. A per-profile comparison (pit-type, black cats, seniors) would make the systemic point sharper.

---

## Credits

- Data: City of Austin, Austin Animal Center, via `data.austintexas.gov`. Public open data; see the source for terms. The game is not affiliated with the City of Austin.
- Code: MIT (see `LICENSE`).
- Bellwether is fictional. The arithmetic is not.
