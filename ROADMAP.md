# SkyLab development roadmap

Guiding rule for every phase: behaviour shown on screen must come from the
model, and anything that does not must be labelled Illustration or Heuristic.

## Phase 1 — Working atmospheric laboratory (done)

- Adjustable temperature, dew point / relative humidity (coupled), sea-level pressure, lapse rate, lifting height
- Hydrostatic pressure, dry and moist adiabatic ascent, LCL (model, Bolton, rule of thumb)
- Animated atmospheric column with rising parcel, cloud tied to calculated base and top
- Temperature-versus-altitude graph, optional humidity graph, dry-parcel comparison overlay
- Live calculations and plain-English explanation
- Beginner / Advanced modes, US / metric units, tooltips on every parameter
- Play, pause, restart, speed, altitude scrubbing
- Eight teaching presets, saved experiments in local storage
- Physics engine separated from UI, with automated tests

Already included from Phase 2: inversion (with separate sub-inversion lapse
rate), adjustable tropopause and stratosphere, buoyancy with virtual
temperature, LFC / EL / CAPE / CIN, forced versus buoyant lifting, cloud forms
(fog, stratus, stratocumulus, cumulus, towering cumulus, cumulonimbus with
anvil, layered forms from forced lifting).

## Learn mode (done, brought forward from Phase 5)

- Cloud curriculum in three tracks (basics, shaping clouds, cloud types; 19 levels), each level introducing one idea and one or two controls, with five model-checked challenges (some starting from a new situation), debrief, real-sky tip and optional quiz
- Progressive disclosure of on-screen data, unlock rewards and toolkit, hints on every challenge, live recipe checklists for cloud types
- Level unlocking and progress saved in local storage
- Wind track (7 levels) with its own physics module and four scenes: pressure map, coast cross-section, cold front, storm outflow
- Sky + Wind track (3 levels) linking the cloud model to the wind scenes
- Still to add: curved flow around lows and highs on a movable map, veering and backing as a low passes, tide and wind-against-current, warm fronts, fog advection with wind, a free-play wind lab

Note: the wind scenes cover much of what Phase 4 (Coastal Weather Lab) describes. Phase 4 now means turning them into an open sandbox with a map of the upper Texas coast.

## Phase 2 — Atmospheric stability and cloud behaviour (remaining)

- Entraining parcel: mix in environmental air at an adjustable rate, replacing the fixed 25 % energy efficiency with a physical dilution
- Layer clouds diagnosed from the environmental moisture profile itself (altocumulus, altostratus, cirrus, cirrostratus, nimbostratus), independent of the surface parcel
- Ice: saturation over ice, glaciation level, cirrus appearance
- Editable multi-layer temperature profile (drag points on the graph); adjustable inversion thickness
- Wind at several user-set levels; cloud drift and tilt with shear (labelled illustration)
- Skew-T / log-p view as an optional advanced graph
- Rain-out (pseudo-adiabatic) versus reversible ascent toggle in the UI

## Phase 3 — Storm development mode

- Time-stepped life cycle: cumulus → towering cumulus → mature cumulonimbus → dissipation
- Surface heating that builds buoyancy over time
- Conceptual precipitation, evaporative cooling, downdraft, surface outflow and gust front
- Anvil spreading and overshooting top at the equilibrium level
- Simplified lightning shown only when the model has deep convection with a mixed-phase layer (roughly 0 to −40 °C) containing cloud
- All of the above labelled conceptual / heuristic; no rainfall amounts, flash rates, gust speeds or severity

## Phase 4 — Coastal Weather Lab

- Separate module with Galveston and the Gulf as the illustrative setting
- Sea breeze: adjustable land and sea surface temperatures, rising air over land, return flow, onshore breeze under weak large-scale flow
- Land breeze at night
- Conceptual cold-front passage across the Texas coast: temperature, pressure, wind shift, cloud sequence
- Thunderstorm outflow spreading over water with wind shift ahead of the rain
- Clear separation of user-set wind vectors from any wind the module derives from a stated horizontal temperature or pressure difference
- Labelled educational demonstrations, not operational forecasts; knots by default

## Phase 5 — Learning platform

- Guided Experiments mode with the eight experiments (making a cloud, lowering the cloud base, stability, inversion, evaporation versus condensation, coastal fog, growing a thunderstorm, the tropopause), each with introduction, starting conditions, instructions naming the slider to move, live result, explanation and an optional comprehension question
- Progress tracking in local storage
- Import / export of saved experiments as files; shareable links
- Glossary linked from the explanation text
- Accessibility pass: full keyboard operation of the visualization, reduced-motion mode, screen-reader summaries of chart data

## Engineering backlog

- Code-split the charting library to shrink the initial bundle
- Component tests and a browser smoke test in CI
- Move the model to a Web Worker if time-stepped storm mode makes it heavy
