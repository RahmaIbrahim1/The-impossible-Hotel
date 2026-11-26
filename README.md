# The Impossible Hotel

A luxury hotel outside the laws of reality, built as an immersive WebGL site: Vite, vanilla JavaScript, Three.js, custom GLSL. You explore it instead of scrolling it. Five suites, each with its own physical law, camera behaviour and interaction, plus a working demo reservation system.

```powershell
npm install
```
```powershell
npm run dev
```
```powershell
npm test
```
```powershell
npm run build
```

Useful URL options: `?quality=low|medium|high` forces a render tier, `?debug` exposes `window.__hotel` in production builds, and `#gravity`, `#sky`, `#book`, `#suites` etc. deep-link to a space or a sheet.

## The experience

| Space | Law | Camera | Interaction |
|---|---|---|---|
| **Arrival** | A gate of two slabs and a lintel; a stepped tower rising toward its hanging twin, stopping short | Free-floating drift with inertia and pointer look | *Enter the hotel*: one continuous 15 s curve under the bridges, along the causeway, through the arch |
| **Grand Lobby** | A second lobby on the ceiling | Damped elliptical orbit, scroll to rise, WASD to step off into first-person walking with collisions | Five doors that show their rooms live; the lift; the **turning stair**, which rolls you 180° onto the ceiling |
| **01 Gravity** | Any surface may be the floor | Gravity-aligned frame that rolls onto the new surface | Choose a surface or tap a wall. Loose objects run rigid-body physics, a floating table group re-orients as one, the pendant swings to the new "up", and the coves relight |
| **02 Infinity** | The room does not end | First-person walk through an endless instanced enfilade | Every reflection differs (dawn light, a figure, a tree, an empty room). Some contain doors that lead to other suites |
| **03 Sky** | Nothing holds it up | One altitude curve: inside → terrace orbit → beneath the floor | Wind gusts drive the curtains, the sway and the volumetric clouds |
| **04 Tidal** | Water keeps its own rules | Orbit that descends through the waterline (underwater refraction and absorption) | GPU ripple simulation, floating lanterns, upward waterfall, ceiling pool, water passing through walls; draw the water down to reveal a sunken colonnade |
| **05 Time** | The hour is yours to set | Camera pose is a function of the hour | Drag the clock or timeline: sun, sky, louvers, sliding panels, a growing plant, ripening then decaying fruit, burning candle, dissolving furniture. All reversible |
| **The Lift** | It never moves; the building does | In-cab look | Each floor has its own ride programme: shaft, sideways, a gallery that exists on no plan, open sky |
| **Meridian / The Still** | Restaurant inside the lintel, with a table on the ceiling / seven floating thermal pools | Dolly along the table / spiral rise | Menu and table requests / treatments and booking |

**No cuts.** Every move between spaces is a real see-through portal: the destination is rendered through the doorway with an oblique clip plane, and the camera, including any path in progress, is carried across the plane by the portal transform. When no physical door is in reach (menus, deep links), a bronze *threshold* opens in the air ahead of you and you walk through it.

## Architecture

```
src/
  main.js                  boot, loop, deep links, WebGL fallback
  core/
    renderer.js            HDR MSAA pipeline: SSAO, volumetric cloud pass, fog, bloom, ACES, waterline, planar reflections
    director.js            zones, lazy loading + eviction, portal rendering, crossing detection, travel & thresholds
    zone.js                base class for a space
    materials.js           procedural stone/wood/metal finishes (object-space, no textures), planar/caustic/dissolve variants
    builder.js             merged architectural geometry, IBL environment
    noise.js, performance.js (tiering + adaptive resolution)
  camera/rig.js            the single camera: damped goals, keyframed paths, portal-safe transforms
  interaction/             pointer / touch / wheel / keyboard → inertial input + grab/tap hooks
  environment/             atmosphere (shared sky uniforms, day drift), clouds (raymarch), world.js (exterior + lobby zone)
  architecture/            exterior, lobby, portals, elevator
  suites/                  gravity, infinity, sky, tidal, time (+ common kit)
  hospitality/             restaurant, spa scenes; services.js (dining / spa / concierge request desk)
  booking/                 bookingData, dates, availability, pricing, bookingService (pure logic) · bookingUI (presentation)
  ui/                      overlay (captions, hotspots, sheets, controls), suiteDirectory, story
  audio/sound.js           synthesised ambience, per-zone layers and cues; off until the visitor turns it on
tests/booking.test.js      node:test coverage of validation, pricing, overlap, capacity, conflicts
```

All geometry is procedural and assets are generated at runtime. The only bundled resources are the open-licence fonts (Cormorant Garamond, Manrope; SIL OFL) and the title lettering, baked from Cormorant by `scripts/build-title.mjs`.

## Booking engine

`BookingService` validates and re-validates everything the UI sends: real calendar dates, no past arrivals, departure after arrival, a 21-night maximum, an 18-month horizon, guest count against suite capacity, contact details, and half-open `[in, out)` overlap against existing reservations. Prices are nights × rate, plus a per-night fee, plus 12 % tax on the room only, each shown separately. References look like `IH-XXXXXX`.

**This is a demo.** Inventory is seeded relative to today, reservations live in `localStorage`, and nothing is charged or sent anywhere. To connect a real system, replace `localAdapter()` with an adapter implementing `list()`, `save(r)` and `find(ref)` against your API. Nothing else changes.

## Performance and accessibility

- Three tiers (`low` on phones) control DPR, MSAA, SSAO, cloud resolution and steps, shadow size, planar reflections and how many doorways render live. A governor lowers internal resolution when frames run long.
- Suites are separate chunks, loaded when you approach their door, and evicted least-recently-used.
- Static sun shadows refresh a few times a second rather than every frame.
- Every space is reachable from the HTML navigation. Hotspots are real buttons, sheets trap focus and close on Esc, and `prefers-reduced-motion` shortens camera moves. Without WebGL the suites, reservations and concierge stay fully usable.
