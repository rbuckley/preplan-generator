# Handoff: RBFD Pre-Plan Builder

## Start prompt for Claude Code

> Read `HANDOFF.md` and `CLAUDE.md`, run the app, and pick up at "Next steps". Ask me before changing the core flow.

---

## What this is

A web app for building fire pre-plans for Redondo Beach Fire Department, made for Rob Buckley (probationary firefighter). Rob is tidying the station's laminated pre-plan wall and wants a faster way to make new pre-plans.

**Rob's core flow (his words, 2026-12-15):**
1. Put up the overhead Google view of the site.
2. Walk the site and add icons and notes.

Everything else (forms, print sheet, export) supports those two steps. On the walk, Rob is on his **phone**, so mobile UX comes first.

## Current state (v0, scaffolded 2026-12-15)

Vite + React 19 + TypeScript. Local-only storage (IndexedDB). `npm run build` passes clean. I tested it in a headless browser at phone width (412 px) and on the print page.

**Works:**
- **Pre-plan list.** Starts empty. The San Simeon example seed was removed on 2026-12-16 so no real site data ships in this public repo or on GitHub Pages. `src/seed.ts` and `public/seed/` stay on Rob's PC only (gitignored).
- **Overhead view, two modes**
  - **Uploaded image (primary).** Upload a Google Maps satellite screenshot and pin icons on it. Pin positions are 0–1 fractions of the image, so they hold at any screen or print size.
  - **Live map (fallback).** Aerial tiles (no API key), with an **Imagery** picker saved per plan: Esri World Imagery (recent, native zoom 20) or LA County LARIAC6 winter 2020 (~10 cm/px, LA County only, the sharpest free source). Zoom steps in quarter levels (pinch/wheel) and half levels (+/- buttons), up to 22 with overzoom past each source's native max. Google tiles are ruled out: their terms forbid printed output. Also has "Find address" (Nominatim geocoding) and **"Drop at my location"** (GPS) for the walk.
- **Icons:** FDC, hydrant, Knox, stairwell, standpipe, FACP, elevator, gas, electric, water, roof access, gate, entry, note. Workflow: pick a type, then tap to drop it. The new icon is auto-selected. An editor panel sits under the map with type, **label** (prints on the sheet), **notes** and a **photo** (camera on phones). Drag the selected icon to move it. A list of icons appears below the map.
- **Form sections:** site, building, fire protection, access, stairwells, buildings and floors (unit locator), utilities, hazards, notes, open items, photos, sources. Autosaves 500 ms after the last edit.
- **Print sheet:** letter landscape, in the station's layout (see Look & feel). Optional second page holds the details.
- **Export:** Obsidian markdown (`.md`) plus photo downloads, and a JSON backup/restore of all plans.

**Not verified:**
- Live tiles and geocoding. The build sandbox blocked those hosts, so test them on a real network.
- GPS accuracy at a real site.
- An actual paper print.

## Look & feel: match the station's pre-plans

Rob sent photos of three current wall pre-plans. They're in `docs/reference/` on Rob's PC only (gitignored: real RBFD pre-plans stay out of the public repo):
- `seascape-1-210-250-the-village.png`
- `seascape-2-110-160-the-village.png`
- `seascape-3-310-360-the-village.png`

`docs/reference/app-print-sheet-v0.png` is where the app is now. **Make the print sheet look like the station sheets.**

What the station sheets have:
- **Landscape aerial photo fills most of the page.** It has a thin black border, and NORTH/SOUTH/EAST/WEST are printed on the four edges *outside* the photo. The photo is **not always north-up**: Seascape II and III have WEST at the top. ✅ Done: there's a "North is" setting, and the compass words follow it.
- **Bottom band:**
  - Icon legend on the left in 2 columns, listing only the icons used on that sheet.
  - Site name and address range centered and large. ("SEASCAPE I / 210-250 The Village".)
  - Short bullet notes on the right, in small text.
  - ✅ Done. The bullets are the "Sheet notes" field.
- **Icons:** ✅ Done in `markers.ts`.
  - Red square with a white glyph: hydrant, FDC/wharfhead, interior standpipe, elevator, stairwell.
  - **Green** square: exterior standpipe.
  - Red triangle with "K": Knox Box.
  - Outlined red box reading "FCP" (also labeled F.A.P.): fire alarm panel.
  - Red chevron reading "FD": FD access.
- **Date stamp** in the bottom-right corner of the photo. ✅ Done.
- **Still to build** (these need new drawing tools in the editor):
  1. **Building outlines.** Blue polygon outlines around each building, with a big building number inside ("210", "230"). Tap the corners to draw.
  2. **Highlighted access route.** A thick translucent **yellow** path for fire roads and access routes (Seascape I). Draw a polyline by tapping.
  3. **Free text labels** on the photo: street names in blue ("N. CATALINA AVE", which can be rotated to run along the street), plus "POOL", "GATE", "GARAGE ACCESS A", "FIRE ACCESS ROAD", and unit-number ranges.
  4. **Rotate / crop** the uploaded photo so the site fills the frame. Station sheets use a **landscape** aerial. The San Simeon screenshot is portrait, which is why the v0 sheet has white space on both sides.
  5. Icon size on print: station icons are about 0.2 in. Check this on a real print.
- The details page (building facts, stairs, floors) is **optional** (a checkbox on the print screen). The station sheets don't have one. Keep the facts in the app and the `.md` export.

## Hard rules

- **No made-up facts.** Pre-plan content comes only from what Rob records: the site walk, signs, RBFD documents, captains. The app must never auto-fill building facts.
- Plain language, mobile-first, big tap targets (gloves, sunlight).
- Rob's vault is Obsidian: `C:\Users\rob\Documents\Obsidian Vault\Redondo Beach Fire Department\Pre-Plans\`. The markdown export should match `San Simeon Condominium Complex.md` there.

## Next steps (suggested order, confirm with Rob)

1. **Google overhead image without a manual screenshot.** Options:
   - a. Google **Maps Static API** (satellite, `maptype=satellite`, scale=2). Needs a Google Cloud key restricted to the app's origin. Check the terms on storing or caching images: Google's terms limit offline storage, so check before saving.
   - b. Keep upload but add a **"Paste image"** button (clipboard), so it's screenshot → paste.
   - c. Keep the Esri live map and add a "Freeze as image" capture of the current view (leaflet-image or html-to-image; tile CORS needs checking).

   Ask Rob which he wants. Option b is the cheapest.
2. **Drawing tools** from the "Still to build" list above: outlines, yellow access path, text labels, crop/rotate. This is the biggest gap from the station sheets.
3. **Installable PWA + offline** (service worker; tiles cached for the site). Garages and stairwells have no signal.
4. **Sync between phone and PC.** Right now data lives in one browser only. Options: a hosted backend (Supabase/Firebase), or write markdown straight into the vault folder (File System Access API on desktop Chrome). Rob asked for neither yet, so discuss it first.
5. **Print polish:** pin labels on the image, two-page option for big sites, a numbered-pin key.
6. **Other sheet styles.** Seascape I-III all use the layout above. Ocean Plaza (531 Esplanade) has a text-heavy sheet: occupancy, construction type, year, stories, units, stairs, FDC(s), standpipe type and pump, fire control room, keys by color/number, Knox location, garage levels, water shutoff, elevator control room. Ask Rob if he wants that format too.
7. ~~**Deploy**~~ Done 2026-12-16: GitHub Pages via `.github/workflows/deploy.yml` on every push to `main`. The workflow sets `BASE_PATH=/<repo>/`; `vite.config.ts` reads it.

## File map

| File | What |
|---|---|
| `src/types.ts` | Data model (`PrePlan`, `MapMarker` with lat/lng *or* x/y) |
| `src/markers.ts` | Icon set modeled on the station sheets (SVG glyphs) |
| `src/components/Icon.tsx` | Renders an icon |
| `docs/reference/` | Photos of current station pre-plans + current app output (local only) |
| `src/components/SiteMap.tsx` | Overhead image board + live map, drop/drag/edit icons, GPS |
| `src/components/Editor.tsx` | Form sections |
| `src/components/PrintView.tsx` | One-page print sheet |
| `src/markdown.ts` | Obsidian export |
| `src/storage.ts` | IndexedDB (swap here for a backend) |
| `src/App.tsx` | List / edit / print views, autosave, backup |

## Run

```
npm install
npm run dev        # http://localhost:5173
npm run dev -- --host   # to open on the phone over the same Wi-Fi
npm run build
```
GPS and the camera need HTTPS or localhost. On the phone, use a deployed HTTPS URL, or `vite --host` with a tunnel.
