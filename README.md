# SkyLab — Interactive Atmospheric and Cloud Simulator

SkyLab is a browser-based laboratory for learning how clouds form. Change the
temperature, humidity, pressure and stability of the air, lift a parcel of it,
and watch it expand, cool, saturate and build a cloud — with a running
plain-English explanation of **why** each thing happens.

It is written for beginners, especially sailors interested in coastal weather
around Galveston, Texas. It is a teaching tool, **not a forecast**, and must not
be used for navigation or safety decisions.

It opens in **Learn mode**, a game-like sequence of levels in five tracks. The
screen starts almost empty and gains one piece of information at a time.

| Track | Levels | What it covers |
|---|---|---|
| 1 · Cloud basics | 7 | Heating, lifting and pressure, temperature, dew point, cloud base, what pressure does and does not do, latent heat |
| 2 · Shaping clouds | 5 | Stability, forced versus buoyant lifting, inversions, moisture aloft, the tropopause |
| 3 · Cloud types | 7 | One level per cloud — fog, stratus, cumulus, stratocumulus, towering cumulus, cumulonimbus — then build them all |
| Wind | 7 | Why wind blows and turns, friction and gusts, sea and land breezes, a cold front, storm gust fronts |
| Sky + Wind | 3 | How clouds and wind connect, ending with "what happens next?" |

The three cloud tracks open in order. Wind is independent. Sky + Wind opens
when Cloud types and Wind are complete. The **Free Lab** has everything
available from the start.

## Running it

Requires Node.js 20 or newer.

```bash
npm install
```

```bash
npm run dev
```

Then open the address Vite prints (normally http://localhost:5173).

| Command | What it does |
|---|---|
| `npm run dev` | Start the development server |
| `npm test` | Run the physics and input-constraint tests (Vitest) |
| `npm run typecheck` | Strict TypeScript check |
| `npm run build` | Type-check and build to `dist/` |
| `npm run build:single` | Build one self-contained `dist/SkyLab.html` to share; it opens by double-clicking, with no server or install |
| `npm run preview` | Serve the production build locally |

Everything runs in the browser. There is no backend, account or weather API.
Saved experiments and preferences are kept in the browser's local storage.

## Learn mode (levels)

Each level introduces one idea, shows only the one or two controls it needs,
and sets **five challenges** that work the idea from different angles. Challenges
are checked against what the physics model actually produces (a cloud base below
500 m, a parcel warmer than its surroundings, an anvil at the tropopause).

- **Five challenges, in order.** Only the current challenge is checked, and a
  ticked one stays ticked. Later challenges stay locked, so their wording does
  not give away earlier answers. A level is complete when all five are done.
- **Different angles on one idea.** Challenges go the other way (warm the air
  back up, clear the fog), hit an exact target (put the cloud base at 1,500 m,
  cool the parcel by exactly 20 °C), change the situation (a drier day,
  tropical air, a scorching afternoon), or ask the learner to predict and then
  test ("double the pressure difference and the distance: what happens?").
- **New situations.** A challenge that changes the air shows a **Start
  challenge** button. Pressing it resets the controls to that situation and sends
  a new parcel up; until then the challenge is not checked, so nothing left over
  from the previous one can complete it. "Reset this challenge" restarts it.
- **Recipe drills.** In the cloud-type levels, each challenge breaks a different
  ingredient of the recipe (no lift, dry air, unstable air, a weak or high lid),
  and the last breaks them all, so the checklist is used five times over.
- **Borrowed controls.** A challenge can free a control for its own duration. In
  "What pressure does", temperature is unlocked for one challenge so the learner
  can compare the two directly.

- **Progressive disclosure.** Level 1 shows the picture, one slider and three
  numbers. Pressure, humidity, the cloud-base line, the graph, the surrounding
  air temperature, the inversion band, the tropopause and so on each appear in
  the level that teaches them, and stay from then on.
- **Rewards.** Finishing a level unlocks its variable, tool or cloud ("New
  variable unlocked!") and adds it to a toolkit that summarises what each one
  does.
- **Hints.** Every challenge has a "Need a hint?" button that reveals help one step
  at a time, ending with values that work.
- **"Why does this happen?" cards.** A level can explain something the learner
  will see while playing. The card sits under the challenges and opens on a
  click. "Where the cloud begins" gives a simple version of why the cloud
  switches from puffy heaps to a flat sheet as the dew point changes; the full
  lesson, with numbers, is in "Pushed, or floating?" (Shaping clouds).
- **"See what changed."** Moving a slider or changing a control makes the "What
  is happening, and why" box glow, with a "See what changed" tag by its heading,
  so the learner knows where to look. Where that box is below the picture
  (phones, narrower windows), a floating button scrolls to it.
- **Highlighted numbers.** While a control is being adjusted, every read-out
  and every number in the explanation that it changes turns amber, so the
  learner can see what that control is connected to. The comparison is with
  how the box read just before they started on that control, at the same
  parcel height (the parcel's own climb does not count). Switching to another
  control starts over, so only that control's effects are marked. The marks
  fade 3 seconds after the last change.
- **Fits the window.** When the window is at least 1280 px wide and 544 px
  tall (CSS pixels, so browser zoom counts), the page stops scrolling: the
  level and controls, the picture, and the explanation each fill the window's
  height and scroll on their own, and the picture grows or shrinks to fit.
  Smaller windows (phones, tablets, short laptop windows) keep the stacked,
  scrolling page. The breakpoint is the `desk` variant in `src/index.css`.
- **Recipe checklists.** Cloud-type levels list what that cloud needs, tick
  each ingredient live as the model satisfies it, and say what to change next.
- **Question challenges.** Some challenges are answered by observation rather
  than by a slider (for example, what happens to the cloud base when pressure
  changes). The controls stay live, so the learner can try it before choosing.

Levels are data in `src/learn/levels.ts`, `src/learn/curriculum.ts` and
`src/learn/windLevels.ts`; the challenge sequencing helpers are in
`src/learn/challenges.ts`. Tests prove that every level has exactly five
challenges, every challenge can be reached by the models from its own starting
point, no challenge is already met when it is handed out (anywhere along the
parcel's climb), every new situation is a valid scenario, every recipe is
satisfied by a solution, no level starts already solved, and the amount on
screen only ever grows.

### Wind track

| # | Level | New idea | Picture |
|---|---|---|---|
| 1 | Pressure makes wind | Pressure differences push air; closer isobars, stronger wind | Pressure map |
| 2 | Why the wind turns | Coriolis effect and Buys Ballot's law | Pressure map |
| 3 | The drag of the surface | Friction slows and backs the wind; gusts veer | Pressure map |
| 4 | The sea breeze | Daytime heating of land drives an onshore circulation | Coast cross-section |
| 5 | The land breeze | Night-time cooling reverses it, more weakly | Coast cross-section |
| 6 | A cold front arrives | The order of pressure, wind, temperature and sky changes | Front cross-section, barometer trace, and a top-down map of the same moment |
| 7 | The storm's gust front | Cold outflow outruns the rain | Storm cross-section |

### Sky + Wind track

| # | Level | Connection |
|---|---|---|
| 1 | Clouds that mark the breeze | The sea breeze's rising branch makes a cumulus line only if the cloud base is low enough |
| 2 | The storm's cold breath | The cloud model decides whether a storm forms; the dryness below it sets how fast the gust front travels |
| 3 | What happens next? | Five observed situations; choose what the weather will do |

## Using the Free Lab

- **Teaching scenario** (top bar): eight illustrative, physically consistent
  starting points. They are not observations of real weather.
- **Environment** (left): sliders and number boxes. Temperature, dew point and
  relative humidity are one relationship, so you choose which of dew point or
  humidity to control and the other is calculated. Cool the air below its dew
  point and SkyLab saturates it (fog) instead of allowing an impossible state.
- **Play / Pause / Restart / Speed / Parcel altitude**: animate or scrub the
  parcel's ascent.
- **Lifting: Forced or Buoyant.** Forced lifting carries the parcel to the
  height you choose, whether or not it is buoyant. Buoyant lifting lets it rise
  only while it is lighter than the surrounding air. The explanation always
  says which is happening, so a parcel you raised by hand is never presented
  as one that could have got there alone.
- **Beginner / Advanced**: Advanced adds surface heating, a temperature
  inversion, tropopause height, moisture aloft, wind aloft, and column
  stability figures (LFC, EL, CAPE, CIN).
- **Units**: °F/ft or °C/m; wind in knots (default), mph or m/s.

Every number and picture carries a label saying how far to trust it:
**Calculated**, **Approximation**, **Illustration**, **Heuristic**, or
**Set by you**.

## Project structure

```
src/
  physics/      Pure calculation engine — no React, no DOM
    constants.ts    Physical constants and their sources
    units.ts        Unit conversions
    moisture.ts     Saturation vapor pressure, dew point, RH, mixing ratio, LCL formulas
    atmosphere.ts   Environment temperature profile and hydrostatic pressure
    parcel.ts       Dry and moist adiabatic ascent/descent of a parcel
    stability.ts    Buoyancy, LFC, EL, CAPE, CIN, unassisted ascent
    clouds.ts       Cloud-form classification from model output
    model.ts        Scenario in → everything the UI needs out
    wind.ts         Wind: pressure-gradient and geostrophic wind, surface friction, breezes, outflow, conceptual front
    __tests__/      Vitest suites
  learn/        Levels, the three-track cloud curriculum (reveals, unlocks, hints, recipes), wind levels, progress storage
  scenario/     Scenario type, input limits and coupling rules, presets, local storage
  explain/      Plain-English narration built from the live numbers
  components/   React UI: canvas visualization, controls, charts, explanation
  ui/           Display formatting and the (user-set) wind profile
```

The physics engine knows nothing about the interface, so the model can be
improved without rewriting the UI.

## The physics model

### Environment (the surrounding air)

- **Temperature profile** — piecewise linear in height: the lapse rate you set
  through the troposphere, an optional 300 m thick inversion (with, optionally,
  a different lapse rate beneath it), then an isothermal layer 4 km deep above
  the tropopause and warming of 1 °C/km above that, patterned on the
  International Standard Atmosphere.
- **Pressure** — not an input above the surface. It is obtained by integrating
  the hydrostatic equation `dp/dz = −ρg` with the ideal gas law through that
  temperature profile, starting from your sea-level pressure. Each layer has an
  exact solution: `p = p₀ (T/T₀)^(g/RΓ)` for a constant lapse rate Γ and
  `p = p₀ exp(−gΔz/RT)` for an isothermal layer. A test checks that this
  reproduces the Standard Atmosphere.
- **Moisture aloft** — relative humidity at about 1, 4.5 and 10 km is *set by
  you* and interpolated. Surface humidity cannot tell you what is aloft.

### Moisture

- **Saturation vapor pressure** — Magnus form with the Alduchov & Eskridge
  (1996) coefficients: `es = 6.1094 exp(17.625 T / (T + 243.04))` hPa, T in °C.
  Documented accuracy about 0.4 % from −40 to 50 °C over liquid water.
- **Relative humidity** = `e / es(T)`, with `e = es(Td)`.
- **Mixing ratio** `r = ε e / (p − e)` is conserved by an unsaturated parcel.
  Because pressure falls as the parcel rises, its vapor pressure and therefore
  its **dew point fall too** (about 1.8 °C/km); the surface dew point is not
  reused at height.

### The parcel

- **Unsaturated**: cools at the dry adiabatic lapse rate `g/cp = 9.77 °C/km`
  rising, and warms at the same rate sinking.
- **Saturated**: cools at the moist adiabatic lapse rate
  `Γm = g (1 + Lv rs / Rd T) / (cp + Lv² rs ε / Rd T²)`,
  which depends on temperature and pressure (about 4 °C/km in very warm humid
  air, approaching the dry rate in very cold air). It is recomputed at every
  step, never treated as a constant. The difference from the dry rate is the
  latent heat released by condensation.
- Integration uses a midpoint (second-order) scheme in 20 m steps.
- **LCL / cloud base** — the model finds the height at which the lifted parcel
  first saturates by bisection. For comparison the panel also shows Bolton's
  (1980) formula and the 125 m per °C rule of thumb. All three estimate the
  condensation level of a lifted *surface* parcel, not the base of every cloud
  in a real sky.

### Stability

- **Buoyancy** `B = g (Tv,parcel − Tv,env) / Tv,env` using virtual temperature,
  so the lightness of water vapor is included. Parcel-to-environment density
  ratio is `Tv,env / Tv,parcel`.
- **LFC, EL, CAPE, CIN** — classical parcel theory.
- **Unassisted ascent (buoyant mode)** — an energy budget: positive buoyancy
  adds kinetic energy, negative buoyancy removes it, and the parcel stops when
  it runs out. Only 25 % of positive buoyant work is credited as kinetic energy
  (see approximations below). This is how an inversion or the tropopause caps
  a cloud in the model.

### Wind (Wind track only)

The cloud model is one column of air and cannot produce wind. The wind levels
use a separate module, `physics/wind.ts`, in which each scene supplies only the
horizontal difference it needs.

| Quantity | How it is obtained | Status |
|---|---|---|
| Pressure-gradient force | `Δp / (ρ Δx)` | Calculated |
| Wind aloft | Geostrophic balance, `V = PGF / f`, `f = 2Ω sin φ`, low pressure on the left (Northern Hemisphere) | Calculated |
| Surface wind | Guldberg–Mohn balance with linear drag `k`: speed `PGF / √(f² + k²)`, turned toward low pressure by `atan(k/f)`; `k` differs for sea and land | Approximation. It gives the right direction of the effect but loses less speed than real surface winds do |
| Sea / land breeze speed | Density-current scaling `0.5 √(g H ΔT / T)` | Approximation |
| Breeze depth `H`; whether an opposing wind holds the breeze off | Simple rules | Heuristic |
| Gust-front speed | Density-current scaling `0.7 √(g h ΔT / T)`, outflow 1 km deep | Approximation; not a gust forecast |
| Evaporative cooling of outflow | Temperature minus wet-bulb temperature (Stull 2011) | Approximation, an upper bound |
| Cold-front passage | Scripted typical sequence with illustrative numbers | Conceptual, not calculated |

Not modelled: curved flow around lows and highs, changing weather systems, the
turning of a sea breeze through the day, coastline shape, terrain, waves, and
actual gust speeds.

### Cloud form

Cloud **base and top are calculated**. The **name** (cumulus, stratocumulus,
towering cumulus, cumulonimbus, stratus, fog, and layered forms at higher
levels) is chosen by documented threshold rules in `physics/clouds.ts` on
depth, mean buoyancy, top temperature, capping, and surrounding humidity. It is
an illustrative classification.

## Approximations

| Item | Simplification |
|---|---|
| Latent heat `Lv` | Constant (0 °C value); really varies ~0.1 %/°C |
| Saturation over ice | Not modelled; the liquid-water curve is used at all temperatures, extrapolated below −40 °C |
| Hydrostatic integration | Uses actual, not virtual, temperature |
| Moist ascent | Reversible: condensed water stays in the parcel and re-evaporates on descent. The engine also supports rain-out (pseudo-adiabatic) ascent, used in tests and reserved for later phases |
| Buoyancy | Ignores the weight of condensed water |
| Updraft energy efficiency (25 %) | Empirical allowance for mixing, drag and pressure forces; observed updraft speeds are roughly half the parcel-theory value. Not derived |
| Inversion | Fixed 300 m thickness |
| Environment temperature | Floored at −90 °C as a numerical limit |
| Stratosphere | Standard-atmosphere shape attached to the chosen tropopause |
| Cloud names | Threshold rules, not physics |

## Known limitations

SkyLab is a **one-dimensional** model: one column of still air and one
idealised parcel.

- The cloud model has no horizontal motion. It cannot simulate real
  three-dimensional circulation, convergence or wind shear effects on storms.
  The Wind track's sea breeze, front and outflow are separate simplified
  models (see above), not a simulation of the atmosphere.
- No turbulence and no entrainment: the parcel does not mix with drier
  surrounding air, so real cloud tops are usually lower and real clouds less
  buoyant than parcel theory predicts. CAPE values are upper bounds.
- **In the cloud model and Free Lab, wind is not calculated.** A single pressure
  value cannot determine wind speed or direction; that needs horizontal
  pressure differences, the Earth's rotation and friction. Those arrows are
  drawn exactly as the user sets them and are labelled as such. Calculated
  wind exists only in the Wind track, from the pressure pattern you set there.
- No ice, rain, hail, lightning, downdrafts or gust fronts yet. When added
  (Phase 3) they will be labelled conceptual; SkyLab will not predict rainfall
  amounts, flash rates, gust speeds or storm severity.
- No radiation, no day/night cycle, no evolution of the environment in time.
  The environment does not respond to the parcel.
- Clouds aloft that are unrelated to the surface parcel (altocumulus, cirrus
  and so on) are not yet drawn.
- Cloud shapes, widths and the horizontal scale are artistic. The cloud view is
  drawn as a layered stage set with lighting, shadows and parallax; only the
  front plane (parcel, cloud face, marked levels) carries calculated heights.

## Tests

`npm test` runs 293 tests covering, among others:

- pressure decreases with altitude and matches the Standard Atmosphere;
- unsaturated rising air cools at about 9.8 °C/km and sinking air warms by compression;
- relative humidity rises as temperature approaches the dew point;
- raising the dew point at constant temperature lowers the LCL, and the model, Bolton and the rule of thumb agree;
- parcel dew point falls with pressure while mixing ratio is conserved;
- the moist lapse rate is below the dry rate, varies with temperature and pressure, and latent heat keeps a saturated parcel warmer;
- environmental stability changes parcel buoyancy;
- a strong inversion limits naturally buoyant ascent, and forced lifting is distinguished from it;
- each preset produces the cloud it describes;
- every learning level in every track has five challenges; each starts unsolved and can be reached from its own starting point;
- wind: geostrophic speed and direction, friction slowing and backing the wind, Buys Ballot's law, sea and land breezes, outflow speed and arrival, wet-bulb cooling;
- unit conversions, input limits, and the temperature/dew point/humidity coupling (including cooling below the dew point).

## References

- Alduchov, O. A., and R. E. Eskridge, 1996: Improved Magnus form approximation of saturation vapor pressure. *J. Appl. Meteor.*, **35**, 601–609.
- Bolton, D., 1980: The computation of equivalent potential temperature. *Mon. Wea. Rev.*, **108**, 1046–1053.
- American Meteorological Society, *Glossary of Meteorology* (moist-adiabatic lapse rate, virtual temperature, CAPE, CIN).
- Wallace, J. M., and P. V. Hobbs, 2006: *Atmospheric Science: An Introductory Survey*, 2nd ed.
- Holton, J. R., and G. J. Hakim, 2013: *An Introduction to Dynamic Meteorology*, 5th ed. (geostrophic balance; Guldberg–Mohn friction).
- Simpson, J. E., 1994: *Sea Breeze and Local Winds*; 1997: *Gravity Currents*, 2nd ed.
- Stull, R., 2011: Wet-bulb temperature from relative humidity and air temperature. *J. Appl. Meteor. Climatol.*, **50**, 2267–2269.
- ICAO, 1993: *Manual of the ICAO Standard Atmosphere* (Doc 7488).
- World Meteorological Organization, *International Cloud Atlas*.
