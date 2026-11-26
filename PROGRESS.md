# Progress

_Last updated 26 Nov 2026._

## Done and verified in the browser
- Arrival scene (gate, hanging tower, twisted bridges, bronze title lettering standing in a raymarched cloud sea) and the continuous flight into the lobby.
- Lobby: orbit, rise, WASD walk with collisions, live portal doors, the turning stair onto the ceiling lobby.
- All five suites load through their doors, and each mechanic was exercised: gravity switch, infinity reflection door to another suite, sky altitude (inside / terrace / beneath), tidal descent underwater, time of day forward and back.
- Lift rides with per-floor programmes. Multi-hop travel (spa → lift → ride → lobby) works, including after the lift has been evicted from memory.
- Meridian and The Still.
- Booking: calendar → search → compare → select → validation errors → confirmation → find by reference; conflicting bookings are refused. Unit tests: 8/8.
- Mobile (375×812): portrait arrival composition, menu sheet, suite controls.
- No console errors across a sweep of every space; production build is clean.

## Not verified / known gaps
- Frame-rate figures: testing ran with the preview pane hidden (frames stepped manually), so real-device performance on the GTX 1060 and on phones still needs a hands-on pass.
- Audio is synthesised and was not listened to in this session.
- Restaurant / spa / concierge requests are a demo desk in `localStorage`, like reservations.

## Ideas for a next pass
- Replace the procedural furniture in hero spots with modelled GLB pieces (one consistent set).
- A real-time reflection probe for the Infinity smoked glass.
- A per-suite soundtrack pass with a listener.
- A backend adapter for `BookingService` (see README).
