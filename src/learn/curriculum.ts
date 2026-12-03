/**
 * The cloud curriculum: three tracks that open one after another.
 *
 *   1. Cloud basics   — temperature, humidity, pressure and how a cloud forms
 *   2. Shaping clouds — the atmosphere around the parcel: stability, lifting, lids, moisture aloft
 *   3. Cloud types    — one level per cloud, each with the recipe that makes it
 *
 * Every level reveals a little more on screen (`reveals`) and awards something
 * to keep (`unlock`). Levels with a `recipe` show a live checklist of what the
 * cloud needs, so there is always a next step.
 */
import { fmtAlt, fmtPressure, fmtTemp, type UnitSystem } from '../ui/format'
import {
  ALL_HUD, atTop, byUnits, LEVELS, make, preset, SUNNY_DAY,
  type GoalContext, type HudKey, type Ingredient, type Level, type Unlock,
} from './levels'

const base = (id: string): Level => LEVELS.find((l) => l.id === id)!
const extend = (id: string, extra: Partial<Level> & { hints?: string[][] }): Level => {
  const { hints, ...rest } = extra
  const level = { ...base(id), ...rest }
  return hints ? { ...level, goals: level.goals.map((g, i) => ({ ...g, hints: hints[i] ?? g.hints })) } : level
}

// ---------------------------------------------------------------- shared recipe ingredients
const lcl = (c: GoalContext): number => c.model.lclM ?? Infinity
const rises: Ingredient = {
  label: 'The parcel is lighter than the air around it, so it rises on its own',
  ok: (c) => c.model.stability.naturalTopM > 0,
  tip: 'Nothing is lifting off yet. Add surface heating to give the parcel a head start.',
}
const reachesBase: Ingredient = {
  label: 'It climbs high enough to reach its cloud base',
  ok: (c) => c.model.stability.naturalTopM > lcl(c),
  tip: 'The thermal runs out of lift before it condenses. Raise the dew point to bring the cloud base down, or add more surface heating.',
}

// ---------------------------------------------------------------- Track 1: Cloud basics
const dewPointLevel: Level = {
  id: 'dew-point',
  title: 'Dew point: how much water',
  concept: 'The dew point tells you how much water vapor is actually in the air. Relative humidity compares that with how much the air could hold.',
  intro: [
    'In the last level you changed the temperature and the humidity followed. This time the temperature stays put and you change the water itself.',
    'Adding water vapor raises the dew point. Because the air’s capacity has not changed, it is now a bigger fraction full, so relative humidity goes up too. The dew point can never be higher than the air temperature: at that point the air is completely full.',
  ],
  start: make({ tempC: 28, dewPointC: 8, moistureMode: 'dewpoint', liftMode: 'forced', liftHeightKm: 0, lapseRate: 5 }),
  controls: ['dewPoint'],
  locked: ['temp', 'rh'],
  goals: [
    {
      id: 'moisten',
      text: () => 'Add water vapor: raise the dew point until relative humidity reaches 60%.',
      check: (c) => c.model.surfaceRh >= 60,
      demo: { dewPointC: 20 },
      hints: ['Only the dew point slider moves. Slide it to the right and watch the relative humidity box below it.', 'You need the dew point within about 8–9 °C (15 °F) of the air temperature.'],
    },
    {
      id: 'dry',
      text: () => 'Now dry the air out until relative humidity is below 25%.',
      check: (c) => c.model.surfaceRh < 25,
      demo: { dewPointC: 4 },
      hints: ['Lower the dew point. The bigger the gap between temperature and dew point, the lower the humidity.'],
    },
    {
      id: 'half',
      text: () => 'Make the air exactly half full: relative humidity between 48% and 52%.',
      check: (c) => c.model.surfaceRh >= 48 && c.model.surfaceRh <= 52,
      demo: { dewPointC: 16.5 },
      hints: ['Raise the dew point slowly and watch the relative humidity box.', 'A dew point about 11–12 °C (20–21 °F) below the air temperature: around 61–62 °F (16–17 °C).'],
    },
    {
      id: 'cool-full',
      setup: { tempC: 15, dewPointC: 2 },
      text: (u) => `A cool day: ${fmtTemp(15, u, 0)}. Add water vapor until the air is completely full (100%). How high can the dew point go?`,
      check: (c) => c.model.surfaceRh >= 99.5,
      demo: { dewPointC: 15 },
      hints: ['Slide the dew point all the way to the right.', 'It stops at the air temperature, 59 °F (15 °C). The air cannot hold any more: extra vapor would condense.'],
    },
    {
      id: 'hot-muggy',
      setup: { tempC: 35, dewPointC: 10 },
      text: (u) => `A hot afternoon: ${fmtTemp(35, u, 0)}. Make it muggy by raising relative humidity to 60%. Compare the dew point you need with challenge 1.`,
      check: (c) => c.model.surfaceRh >= 60,
      demo: { dewPointC: 26.5 },
      hints: ['Hot air has much more room for vapor, so it takes far more water to fill 60% of it.', 'You need a dew point near 80 °F (26.5 °C). At 82 °F (28 °C) it took only about 68 °F (20 °C).'],
    },
  ],
  debrief:
    'Temperature, dew point and relative humidity are one relationship with three faces. Temperature sets how much vapor the air could hold. Dew point says how much it does hold. Relative humidity is the ratio. The same 60% needed a dew point of about 20 °C at 28 °C but 26 °C at 35 °C, and on the cool day the dew point stopped at the air temperature. Know any two and you know the third — which is why the app only ever lets you move two of them.',
  skyTip: 'Dew point is the number to watch on a forecast. On the Gulf coast a dew point above about 21 °C (70 °F) feels oppressive and means there is plenty of fuel for clouds and storms; below 13 °C (55 °F) the air is dry and the sky usually clear.',
  quiz: {
    question: (u) => `Morning: ${fmtTemp(20, u, 0)} with a dew point of ${fmtTemp(18, u, 0)}. Afternoon: ${fmtTemp(30, u, 0)}, dew point still ${fmtTemp(18, u, 0)}. What changed?`,
    options: ['The air lost water vapor', 'Relative humidity fell, but the amount of water vapor is the same', 'Relative humidity rose'],
    correct: 1,
    because: 'An unchanged dew point means the same amount of vapor. Warmer air could hold more, so it is a smaller fraction full.',
  },
  unlock: {
    kind: 'variable',
    name: 'Dew point',
    summary: 'How much water vapor is in the air, given as the temperature at which that air would be saturated.',
    effects: ['Raise it: more moisture, higher relative humidity, lower cloud base.', 'Lower it: drier air, lower relative humidity, higher cloud base.', 'It can never exceed the air temperature.'],
  },
}

const pressureLevel: Level = {
  id: 'what-pressure-does',
  title: 'What pressure does (and does not)',
  concept: 'Pressure at the surface is the weight of all the air above. By itself it changes cloud formation very little.',
  intro: [
    'You have seen pressure fall as the parcel climbs. The number at the bottom of that scale — sea-level pressure — is what a barometer reads. It goes up and down by a few percent as weather systems pass.',
    'Many people expect low pressure to make clouds directly. Test it. The parcel here is held in its cloud. Change the sea-level pressure across its whole range and keep your eye on the cloud base.',
  ],
  start: make({ tempC: 28, dewPointC: 20, liftMode: 'forced', liftHeightKm: 3, lapseRate: 5.5, pressureHpa: 1030 }),
  controls: ['pressure'],
  locked: ['temp', 'dewPoint'],
  goals: [
    {
      id: 'low',
      text: () => 'Drop the sea-level pressure from a strong high (1030 hPa) to a deep low (995 hPa or less).',
      check: (c) => c.scenario.pressureHpa <= 995,
      demo: { pressureHpa: 990 },
      hints: ['Slide sea-level pressure to the left. Watch the dashed cloud-base line and the cloud itself while you do it.'],
    },
    {
      id: 'q',
      text: () => 'Slide the pressure back and forth a few times. What happens to the cloud base?',
      check: () => false,
      demo: {},
      ask: {
        options: ['It drops a long way as pressure falls', 'It hardly moves', 'The cloud disappears in high pressure'],
        correct: 1,
        because: byUnits(
          'A 40 hPa swing — as large as real weather produces — moves the cloud base by less than 100 ft. Temperature and dew point matter far more.',
          'A 40 hPa swing — as large as real weather produces — moves the cloud base by only a few tens of metres. Temperature and dew point matter far more.',
        ),
      },
    },
    {
      id: 'aloft',
      setup: { pressureHpa: 1013 },
      text: (u) => `The slider controls sea-level pressure (down at the water), not the pressure at the parcel. Sea-level pressure is the weight of all the air above, so changing it shifts the pressure at every height, including around the parcel ${fmtAlt(3000, u)} up. Set it so the parcel’s pressure is between ${fmtPressure(700, u)} and ${fmtPressure(705, u)}. Read the parcel’s pressure in the box on the right of the screen (below the picture on a phone): the “Pressure” line under “Live numbers”.`,
      check: (c) => atTop(c) && c.zM > 2900 && c.parcel.pressureHpa >= 700 && c.parcel.pressureHpa <= 705,
      demo: { pressureHpa: 997 },
      hints: ['Keep your eye on the “Pressure” line in the box on the right while you move the Sea-level pressure slider. Lowering the slider lowers the pressure up at the parcel too.', 'A sea-level pressure of about 993–1000 hPa does it.'],
    },
    {
      id: 'compare',
      controls: ['temp'],
      text: (u) => `Temperature is unlocked for this challenge. Bring the cloud base down by at least ${fmtAlt(300, u)}, to below ${fmtAlt(700, u)}. Which slider can do it?`,
      check: (c) => c.cloud.type !== 'none' && c.model.lclM !== null && c.model.lclM < 700,
      demo: { tempC: 25.5 },
      hints: ['Try the pressure slider first, from one end to the other. Then try the temperature.', 'Cool the air by about 2.5 °C (5 °F), to around 77 °F (25 °C).'],
    },
    {
      id: 'q-alone',
      setup: { liftHeightKm: 0.9 },
      text: (u) => `Now the air is pushed up only ${fmtAlt(900, u)}, just short of its cloud base, so there is no cloud. Try to make one using the pressure slider alone. Can you?`,
      check: () => false,
      demo: {},
      ask: {
        options: ['Yes: low pressure brings the cloud base down to the parcel', 'Yes: high pressure squeezes a cloud out of the air', 'No: the cloud base hardly moves, so the parcel never reaches it'],
        correct: 2,
        because: 'Across the whole range of sea-level pressure the cloud base stays put. This cloud needs cooler or moister air, or more lifting — and more lifting is exactly what the air flowing into a real low provides.',
      },
    },
  ],
  debrief:
    'A 3 °C change of temperature moved the cloud base hundreds of metres; the whole range of sea-level pressure hardly moved it at all. So why do lows bring cloud and highs clear sky? Not because of the pressure value itself, but because of what the air is doing. Around a low, air flows inward and is forced to rise — and rising air makes cloud. Under a high, air sinks, warms and dries. Pressure is a clue about vertical motion and about wind, which is the subject of the Wind track.',
  skyTip: 'Do not read a barometer for its number; read it for its trend. Steady or rising usually means settled weather. A steady fall means air is converging and rising somewhere near you, and wind and cloud are on the way.',
  quiz: {
    question: 'Why is the weather usually cloudier near a low-pressure centre?',
    options: ['Low pressure squeezes water out of the air', 'Air converges on the low and is forced to rise', 'Low pressure makes the air warmer'],
    correct: 1,
    because: 'Rising air cools to its dew point and condenses. The low matters because it makes air rise, not because of the pressure reading.',
  },
  unlock: {
    kind: 'variable',
    name: 'Sea-level pressure',
    summary: 'The weight of the whole atmosphere above the surface — what a barometer reads.',
    effects: ['Sets the pressure at every height above (pressure aloft is calculated from it).', 'Changing it barely moves the cloud base.', 'Its change over time and from place to place is what matters: that drives rising air and wind.'],
  },
}

export const BASICS: Level[] = [
  extend('warm-air-rises', {
    hints: [
      ['There is only one slider: “Parcel warming from surface heating”. Move it to the right until the round parcel turns orange.'],
      ['Press the blue Play button under the picture.', 'If the parcel stops before any cloud appears, it ran out of lift. Add more heating (try 3 °F / 1.5 °C or more) and press Play again.'],
    ],
    unlock: {
      kind: 'variable',
      name: 'Surface heating',
      summary: 'How much warmer the ground has made the parcel than the air around it.',
      effects: ['Raise it: the parcel is lighter and rises more readily.', 'At zero the parcel has no reason to leave the ground.', 'It adds heat but no moisture.'],
    },
  }),
  extend('rising-air-cools', {
    reveals: ['pressure'],
    hints: [
      ['Move “Parcel lifting height” to the right. The parcel goes with it. Watch the pressure in the live calculations.', 'Pressure reaches 800 hPa at roughly 2 km (6,600 ft).'],
      ['Keep raising the lifting height and watch the parcel temperature fall.', 'Freezing is reached around 2.6 km (8,500 ft).'],
    ],
    unlock: {
      kind: 'variable',
      name: 'Lifting height',
      summary: 'How high the parcel is carried. Higher means lower pressure around it.',
      effects: ['Raise it: pressure falls, the parcel expands and cools about 9.8 °C per km (5.4 °F per 1,000 ft).', 'Lower it: the parcel is compressed and warms at the same rate.'],
    },
  }),
  extend('invisible-water', {
    reveals: ['humidity'],
    hints: [
      ['Move the Temperature slider to the left. Dew point is locked, so no water is being added or removed.', 'Humidity passes 90% when the temperature is within about 2 °C (3 °F) of the dew point.'],
      ['Keep cooling until the temperature equals the dew point: 18 °C (64 °F).'],
    ],
    unlock: {
      kind: 'variable',
      name: 'Temperature',
      summary: 'How warm the air is — which sets how much water vapor it has room for.',
      effects: ['Raise it: more room for vapor, so relative humidity falls and the cloud base rises.', 'Lower it: relative humidity rises. At the dew point the air is saturated and fog forms.'],
    },
  }),
  dewPointLevel,
  extend('cloud-base', {
    reveals: ['lcl', 'cloudForm'],
    hints: [
      ['Raise the dew point. The dashed white line is the cloud base; watch it come down.', 'You need the dew point within about 4 °C (7 °F) of the temperature.'],
      ['Lower the dew point to open up the gap between it and the temperature.', 'A dew point 16 °C (29 °F) or more below the temperature puts the base above 2 km. If the cloud vanishes, the parcel is not being lifted high enough: raise “Parcel lifting height”.'],
    ],
    unlock: {
      kind: 'tool',
      name: 'Cloud-base line',
      summary: 'The height where a lifted parcel cools to its dew point (the lifting condensation level, LCL).',
      effects: ['Small gap between temperature and dew point: low cloud base.', 'Big gap: high cloud base.', 'Rule of thumb: about 125 m per °C of gap (230 ft per °F).'],
    },
  }),
  pressureLevel,
  extend('hidden-heat', {
    reveals: ['cooling', 'graph', 'compare'],
    hints: [
      ['Raise “Parcel lifting height” until the parcel passes the dashed cloud-base line, at about 750 m (2,500 ft).'],
      ['Keep lifting. On the graph, the orange line (your parcel) pulls away from the dashed green line (the dry twin).', 'The difference reaches 10 °C (18 °F) at roughly 3 km (10,000 ft).'],
    ],
    unlock: {
      kind: 'tool',
      name: 'Temperature graph',
      summary: 'Temperature plotted against height, with a comparison parcel that never condenses.',
      effects: ['Below cloud base the parcel cools at the fast dry rate.', 'Inside cloud, latent heat slows its cooling to roughly half.', 'That extra warmth is what keeps clouds growing.'],
    },
  }),
]

// ---------------------------------------------------------------- Track 2: Shaping clouds
const moistureAloftLevel: Level = {
  id: 'moisture-aloft',
  title: 'Moisture aloft',
  concept: 'Whether a trapped cloud stays as separate puffs or spreads into a sheet depends on how humid the air around it is.',
  intro: [
    'Until now the only moisture you set was at the surface. But the air higher up has its own humidity, and you cannot tell what it is from the ground.',
    'It matters when a cloud is stopped by a lid. The cloud tries to spread sideways into the surrounding air. If that air is dry, the edges evaporate and you keep separate cumulus with blue sky between them. If it is moist, the cloud survives, spreads, and merges into a lumpy sheet: stratocumulus.',
    'This parcel is already trapped under an inversion. Change only the humidity of the air around the cloud.',
  ],
  start: make({ ...preset('stratocumulus'), rhLow: 60 }),
  controls: ['moistureAloft'],
  goals: [
    {
      id: 'spread',
      text: () => 'Moisten the low-level air until the trapped cloud spreads into a layer (stratocumulus).',
      check: (c) => c.cloud.type === 'stratocumulus' && atTop(c),
      demo: { rhLow: 90 },
      hints: ['Use the “Low levels (≈1 km)” slider under Moisture aloft. The cloud sits at about 1 km, so that is the one that matters.', 'Raise it to 75% or more.'],
    },
    {
      id: 'separate',
      text: () => 'Now dry that air below 45% and watch the sheet break back into separate cumulus.',
      check: (c) => c.cloud.type === 'cumulus' && c.scenario.rhLow <= 45 && atTop(c),
      demo: { rhLow: 40 },
      hints: ['Lower the same “Low levels” slider to 45% or less.'],
    },
    {
      id: 'only-low',
      text: () => 'Does the air far above matter for this cloud? Make the middle and high levels very humid (90% or more) while keeping the separate cumulus.',
      check: (c) => atTop(c) && c.cloud.type === 'cumulus' && c.scenario.rhMid >= 90 && c.scenario.rhHigh >= 90,
      demo: { rhLow: 40, rhMid: 95, rhHigh: 95 },
      hints: ['Leave “Low levels” dry and raise the other two sliders. Press Replay.', 'The cloud top is only about 1 km up, so only the low-level humidity decides whether it spreads.'],
    },
    {
      id: 'muggy',
      setup: { dewPointC: 17, rhLow: 35, rhMid: 25, rhHigh: 15 },
      text: () => 'Muggy at the surface: relative humidity down there is about 94%. Yet the clouds above are separate puffs. Turn them into a sheet.',
      check: (c) => atTop(c) && c.cloud.type === 'stratocumulus',
      demo: { rhLow: 85 },
      hints: ['Surface humidity is not the humidity at cloud level. Which slider sets the air around the cloud?', 'Raise “Low levels (≈1 km)” to 75% or more and press Replay.'],
    },
    {
      id: 'edge',
      setup: { rhLow: 95 },
      text: () => 'A thick sheet in very moist air. Dry the air at cloud level as far as you can while the sheet survives — below 80% — to find the edge where it breaks into puffs.',
      check: (c) => atTop(c) && c.cloud.type === 'stratocumulus' && c.scenario.rhLow < 80,
      demo: { rhLow: 77 },
      hints: ['Lower “Low levels” a few percent at a time and press Replay after each change.', 'The sheet survives down to 75%; one step lower and it breaks up.'],
    },
  ],
  debrief:
    'Same heating, same surface air, same lid — a broken field of small cumulus in dry surroundings, an overcast lumpy sheet in moist ones. Only the humidity at the cloud’s own level counted: muggy surface air or a humid sky far above made no difference. (SkyLab uses a simple threshold of 75% for this; in the real atmosphere the change is gradual.)',
  skyTip: 'Cumulus with clean edges and deep blue between them means dry air aloft and usually a fine day. Cumulus that flatten and merge into a grey sheet by midday means moist air trapped under a lid.',
  quiz: {
    question: 'Small cumulus form in the morning, then spread out and merge into a grey sheet. The air at cloud level is…',
    options: ['very dry', 'moist, beneath a stable layer', 'unstable all the way up'],
    correct: 1,
    because: 'Spreading needs a lid to stop upward growth and moist surroundings so the spreading cloud does not evaporate.',
  },
  reveals: ['rhGraph'],
  unlock: {
    kind: 'variable',
    name: 'Moisture aloft',
    summary: 'Relative humidity of the surrounding air at low, middle and high levels.',
    effects: ['Moist air around a trapped cloud: it spreads into a layer.', 'Dry air around it: it stays as separate puffs or evaporates.', 'Surface humidity tells you nothing about it.'],
  },
}

const tropopauseLevel: Level = {
  id: 'the-tropopause',
  title: 'The ceiling of the weather',
  concept: 'The tropopause is where the atmosphere stops cooling with height. It is the highest lid of all, and it sets how tall a storm can grow.',
  intro: [
    'Climb high enough and the air stops getting colder. Above that level — the tropopause — lies the stratosphere, where temperature holds steady and then rises. To a rising parcel that is an enormous inversion.',
    'Its height is not fixed. Over warm tropical air it is around 16 km; over cold polar air, nearer 9 km. This storm is growing with nothing to stop it lower down. Move the tropopause and watch the top of the storm follow.',
  ],
  start: make({ ...preset('deep-convection'), tropopauseKm: 12 }),
  controls: ['tropopause'],
  goals: [
    {
      id: 'low',
      text: (u: UnitSystem) => `Lower the tropopause until the storm tops out below ${fmtAlt(11000, u)}.`,
      check: (c) => c.cloud.type !== 'none' && atTop(c) && c.zM > 5000 && c.zM < 11000,
      demo: { tropopauseKm: 9 },
      hints: ['Move “Tropopause altitude” to the left, then press Replay to watch the cloud grow to its new top.', 'Try about 9 km (30,000 ft).'],
    },
    {
      id: 'high',
      text: (u: UnitSystem) => `Now raise it until the storm reaches above ${fmtAlt(14000, u)}. Then keep raising it: does the storm keep following?`,
      check: (c) => c.cloud.type !== 'none' && atTop(c) && c.zM > 14000,
      demo: { tropopauseKm: 16 },
      hints: ['Move “Tropopause altitude” well to the right and press Replay.', 'Try 15–16 km (49,000–52,000 ft).'],
    },
    {
      id: 'q-limit',
      text: (u) => `With the tropopause raised above about ${u === 'us' ? '49,000 ft' : '15 km'}, the storm top stopped following it. What is stopping the storm now?`,
      check: () => false,
      demo: {},
      ask: {
        options: ['The tropopause, as before', 'The parcel itself: it has cooled to the temperature of its surroundings and run out of buoyancy', 'The wind blows the top off'],
        correct: 1,
        because: byUnits(
          'A storm grows to the tropopause or to the height its own warmth can carry it, whichever is lower. This parcel runs out of buoyancy at about 48,000 ft, so a higher tropopause makes no difference.',
          'A storm grows to the tropopause or to the height its own warmth can carry it, whichever is lower. This parcel runs out of buoyancy at about 14.7 km, so a higher tropopause makes no difference.',
        ),
      },
    },
    {
      id: 'weak',
      setup: { tempC: 28, dewPointC: 20 },
      text: () => 'A weaker storm, growing in cooler, drier air. Raise the tropopause until this storm no longer reaches it: it stops on its own, with no anvil.',
      check: (c) => atTop(c) && c.cloud.convective && c.zM > 5000 && !c.cloud.anvil,
      demo: { tropopauseKm: 15 },
      hints: ['Raise “Tropopause altitude” and press Replay. Watch whether the top keeps following.', 'Anything above about 13 km (43,000 ft) leaves this storm short of it.'],
    },
    {
      id: 'tropical',
      setup: { tempC: 35, dewPointC: 27 },
      text: (u: UnitSystem) => `Steamy tropical air, where the tropopause is high. Grow the tallest storm of the level, with a top above ${fmtAlt(17000, u)}.`,
      check: (c) => atTop(c) && c.cloud.type === 'cumulonimbus' && c.zM > 17000,
      demo: { tropopauseKm: 17.5 },
      hints: ['This air can carry a storm far higher. Give it room: raise the tropopause, then press Replay. Tick “Show the stratosphere” to see the whole storm.', 'Try 17–18 km (56,000–59,000 ft).'],
    },
  ],
  debrief:
    'The storm’s top followed the tropopause up — until about 14.7 km, where it stopped following. Above that the tropopause was no longer the limit: the parcel had simply used up its own warmth and matched its surroundings. A weaker storm fell short of a high tropopause, and steamy tropical air carried one above 17 km. A storm grows to the tropopause or to the height its heat and moisture can carry it, whichever is lower. The freezing level and the tropopause are now marked on the picture.',
  skyTip: 'The flat top of an anvil shows you where the tropopause is. A dome poking above the anvil is an updraft strong enough to overshoot it — the mark of a powerful storm.',
  quiz: {
    question: 'Why does a thunderstorm’s top spread into a flat anvil?',
    options: ['It runs out of moisture', 'It reaches air that no longer cools with height, so it can rise no further and spreads sideways', 'Wind blows the top off'],
    correct: 1,
    because: 'At the tropopause the rising air is suddenly colder and heavier than its surroundings. With nowhere to go but sideways, it spreads.',
  },
  reveals: ['tropopause', 'freezing', 'stratosphere'],
  unlock: {
    kind: 'variable',
    name: 'Tropopause height',
    summary: 'The top of the weather layer, above which the air stops cooling with height.',
    effects: ['Higher tropopause: taller storms.', 'Lower tropopause: storms flatten out sooner.', 'Nothing rising from the surface gets far above it.'],
  },
}

export const SHAPING: Level[] = [
  extend('stable-unstable', {
    reveals: ['envTemp', 'density', 'development'],
    hints: [
      ['Move the lapse-rate slider to the left: the surrounding air then cools slowly with height, so the parcel ends up colder than it.', 'Try 5 °C/km (2.7 °F per 1,000 ft) or less.'],
      ['Move it to the right: the surroundings then cool quickly with height.', 'Try 8 °C/km (4.4 °F per 1,000 ft) or more.'],
    ],
    unlock: {
      kind: 'variable',
      name: 'Lapse rate (stability)',
      summary: 'How quickly the surrounding air gets colder with height.',
      effects: ['Small value: stable. Rising parcels become colder than their surroundings and sink back. Flat, layered cloud.', 'Large value: unstable. Parcels stay warmer and keep rising. Tall, heaped cloud.', 'The coloured strip on the left of the picture now shows the surrounding air temperature.'],
    },
  }),
  extend('push-or-float', {
    reveals: ['stability'],
    hints: [
      ['Under the picture, switch Lifting from Buoyant to Forced. Then raise “Parcel lifting height” past the dashed cloud-base line.'],
      ['Keep raising the lifting height and watch the parcel’s colour and face.', 'It turns orange at about 2.1 km (6,900 ft).'],
    ],
    unlock: {
      kind: 'variable',
      name: 'Lifting mode',
      summary: 'Whether the parcel is carried up by something else (Forced) or rises only by its own buoyancy (Buoyant).',
      effects: ['Forced: fronts, converging winds and terrain push air up even when it is heavy.', 'Buoyant: the parcel stops wherever it is no longer lighter than its surroundings.', 'A push to the level of free convection can release air that then rises on its own.'],
    },
  }),
  extend('the-lid', {
    reveals: ['inversion'],
    hints: [
      ['Just press Play.'],
      ['Lower “Inversion strength” and press Replay.', 'Even a small weakening is enough here: it breaks through at about 10 °C (18 °F) or weaker.'],
    ],
    unlock: {
      kind: 'variable',
      name: 'Inversion (the lid)',
      summary: 'A layer where the air gets warmer with height instead of colder.',
      effects: ['Stronger: stops more energetic parcels.', 'Lower base: clouds are capped while still shallow.', 'A weak lid can hold for hours and then break.'],
    },
  }),
  moistureAloftLevel,
  tropopauseLevel,
]

// ---------------------------------------------------------------- Track 3: Cloud types
const cloudUnlock = (name: string, summary: string, effects: string[]): Unlock => ({ kind: 'cloud', name, summary, effects })

const fogLevel: Level = {
  id: 'type-fog',
  title: 'Fog',
  concept: 'Fog is a cloud whose base is on the ground. It needs no lifting at all — only air cooled to its dew point at the surface.',
  intro: [
    'Recipe: get the surface air temperature down to its dew point, or its dew point up to its temperature. Either way the gap between them closes and the air saturates where it sits.',
    'On the Gulf coast the common kind is sea fog: warm, humid air drifting over cooler water and being chilled from below.',
  ],
  start: make({ tempC: 17, dewPointC: 15, liftMode: 'forced', liftHeightKm: 0, lapseRate: 4, rhLow: 70 }),
  controls: ['temp', 'dewPoint'],
  locked: ['rh'],
  recipe: [
    { label: 'Temperature and dew point are equal (relative humidity 100%)', ok: (c) => c.model.surfaceRh >= 99.5, tip: 'Close the gap between them: cool the air, add moisture, or both, until relative humidity reads 100%.' },
  ],
  goals: [
    {
      id: 'fog',
      text: () => 'Make fog.',
      check: (c) => c.model.surfaceRh >= 99.5,
      demo: { tempC: 15, dewPointC: 15 },
      hints: ['Lower the temperature to the dew point, or raise the dew point to the temperature.'],
    },
    {
      id: 'clear',
      hideRecipe: true,
      text: () => 'Now clear it by warming the air until relative humidity is below 80%.',
      check: (c) => c.model.surfaceRh < 80 && c.scenario.tempC - c.scenario.dewPointC >= 3,
      demo: { tempC: 22, dewPointC: 15 },
      hints: ['Raise the temperature a few degrees above the dew point. This is how morning fog “burns off”.'],
    },
    {
      id: 'sea-fog',
      setup: { tempC: 24, dewPointC: 22 },
      text: (u) => `Sea fog: warm, humid Gulf air (${fmtTemp(24, u, 0)}, dew point ${fmtTemp(22, u, 0)}) drifts over cooler water, which chills it from below. Make fog by cooling it, without adding any water.`,
      check: (c) => c.model.surfaceRh >= 99.5 && c.scenario.dewPointC <= 22.5,
      demo: { tempC: 22 },
      hints: ['Lower only the temperature.', 'It saturates at its dew point, 72 °F (22 °C).'],
    },
    {
      id: 'steam-fog',
      setup: { tempC: 8, dewPointC: 2 },
      text: (u) => `Steam fog: cold air (${fmtTemp(8, u, 0)}) flows over much warmer water, which evaporates into it. Make fog by adding water vapor, without cooling the air.`,
      check: (c) => c.model.surfaceRh >= 99.5 && c.scenario.tempC >= 7.5,
      demo: { dewPointC: 8 },
      hints: ['Raise only the dew point.', 'Bring it all the way up to the temperature: 46 °F (8 °C).'],
    },
    {
      id: 'dry-out',
      setup: { tempC: 15, dewPointC: 15 },
      hideRecipe: true,
      text: (u) => `Thick fog at ${fmtTemp(15, u, 0)}, and a dry north wind arrives. Clear the fog without warming the air: bring relative humidity below 80%.`,
      check: (c) => c.model.surfaceRh < 80 && c.scenario.tempC <= 15.5,
      demo: { dewPointC: 11 },
      hints: ['Lower the dew point: drier air is replacing the moist air.', 'About 4 °C (7 °F) below the temperature: around 52 °F (11 °C).'],
    },
  ],
  debrief: 'Fog forms when the gap between temperature and dew point closes at the surface — by cooling the air (sea fog) or by adding moisture to it (steam fog) — and clears when the gap opens again, by the sun warming the air or drier air arriving.',
  skyTip: 'Check the gap between temperature and dew point before you leave the dock. Air temperature within 1–2 °C (2–4 °F) of the dew point, light wind, and water colder than the dew point: expect fog.',
  quiz: {
    question: (u) => `Warm, humid air with a dew point of ${fmtTemp(18, u, 0)} drifts over water at ${fmtTemp(15, u, 0)}. Expect…`,
    options: ['clear skies', 'sea fog', 'thunderstorms'],
    correct: 1,
    because: 'The water chills the air below its dew point, so it saturates at the surface.',
  },
  unlock: cloudUnlock('Fog', 'Cloud resting on the surface.', ['Needs: temperature equal to dew point at the surface.', 'No lifting required.', 'Clears when the air warms or dries.']),
}

const stratusLevel: Level = {
  id: 'type-stratus',
  title: 'Stratus',
  concept: 'Stratus is a flat, grey, featureless layer. It forms when stable air is lifted gently to its cloud base and has no urge to rise further.',
  intro: [
    'Recipe: moist air, a low cloud base, something pushing the air upward (Forced lifting), and a stable atmosphere so the lifted air does not turn buoyant and bubble up.',
    'The key is stability. If the cloudy parcel is warmer than its surroundings it will build cumulus instead. In stable air it just sits there as a sheet.',
  ],
  start: make({ tempC: 20, dewPointC: 16, liftMode: 'forced', liftHeightKm: 0.2, lapseRate: 7.5, rhLow: 80 }),
  controls: ['lift', 'lapse', 'dewPoint'],
  recipe: [
    { label: 'The air is pushed up past its cloud base (Forced lifting)', ok: (c) => c.scenario.liftMode === 'forced' && c.scenario.liftHeightKm * 1000 > lcl(c), tip: 'Raise “Parcel lifting height” above the dashed cloud-base line.' },
    { label: 'The cloud base is low (below 2 km / 6,600 ft)', ok: (c) => lcl(c) < 2000, tip: 'Raise the dew point to bring the cloud base down.' },
    { label: 'Stable: inside the cloud the parcel is colder than its surroundings', ok: (c) => c.finalCloud.type !== 'none' && !c.finalCloud.convective, tip: 'The cloudy air is buoyant, which makes cumulus. Lower the lapse rate to make the atmosphere more stable (try 5 °C/km or less).' },
  ],
  goals: [
    {
      id: 'stratus',
      text: () => 'Make stratus.',
      check: (c) => c.cloud.type === 'stratus' && atTop(c),
      demo: { liftHeightKm: 1.2, lapseRate: 4.5 },
      hints: ['Follow the recipe checklist from the top; the first unticked line tells you what to change.'],
    },
    {
      id: 'unstable',
      setup: { liftHeightKm: 1.5, lapseRate: 8.5 },
      text: () => 'The lifted air turns buoyant and bubbles up into cumulus. Make it stratus again.',
      check: (c) => c.cloud.type === 'stratus' && atTop(c),
      demo: { lapseRate: 5 },
      hints: ['Which line of the recipe is unticked?', 'Lower the lapse rate to about 5 °C/km (2.7 °F per 1,000 ft) or less.'],
    },
    {
      id: 'dry',
      setup: { dewPointC: 2, liftHeightKm: 2, lapseRate: 4.5 },
      text: () => 'Dry air: lifted 2 km and still no cloud, because its cloud base is higher than that. Make stratus.',
      check: (c) => c.cloud.type === 'stratus' && atTop(c),
      demo: { dewPointC: 12 },
      hints: ['Stratus is a low cloud. Lifting this air higher would only make a higher layer (altostratus).', 'Raise the dew point to about 54 °F (12 °C).'],
    },
    {
      id: 'low-ceiling',
      text: (u) => `A low ceiling: make stratus with its base below ${fmtAlt(300, u)} — the murky kind that brings drizzle.`,
      check: (c) => c.cloud.type === 'stratus' && atTop(c) && c.model.lclM !== null && c.model.lclM < 300,
      demo: { dewPointC: 18, liftHeightKm: 1 },
      hints: ['A lower base needs a smaller gap between temperature and dew point.', 'With the air at 68 °F (20 °C), a dew point of about 64–66 °F (18–19 °C).'],
    },
    {
      id: 'scratch',
      setup: { dewPointC: 2, liftHeightKm: 0, lapseRate: 8.5 },
      text: () => 'From scratch: dry, unstable air with nothing lifting it. Build stratus using the whole recipe.',
      check: (c) => c.cloud.type === 'stratus' && atTop(c),
      demo: { dewPointC: 14, liftHeightKm: 1.5, lapseRate: 4.5 },
      hints: ['Work down the recipe from the top: the push, then the moisture, then the stability.', 'One combination: lifting height 5,000 ft (1.5 km), dew point 57 °F (14 °C), lapse rate 2.5 °F per 1,000 ft (4.5 °C/km).'],
    },
  ],
  debrief: 'Stratus is what you get when lifting makes the cloud but stability denies it any life of its own. It needs all three ingredients: take away the push and it has no reason to exist, dry the air and the layer forms too high to be stratus, destabilise the air and it turns into cumulus.',
  skyTip: 'A low, even grey ceiling with no shape to it means stable air. Expect drizzle at most, poor visibility, steady wind, and no sudden changes.',
  quiz: {
    question: 'A uniform grey overcast with no visible lumps tells you the air is…',
    options: ['unstable', 'stable', 'very dry'],
    correct: 1,
    because: 'Lumps and towers are rising parcels. Their absence means the cloudy air is not buoyant.',
  },
  unlock: cloudUnlock('Stratus', 'A flat, featureless low layer.', ['Needs: moist air, forced lifting, a stable atmosphere.', 'Unstable air turns it into cumulus instead.']),
}

const cumulusLevel: Level = {
  id: 'type-cumulus',
  title: 'Fair-weather cumulus',
  concept: 'Small cumulus are the tops of thermals: heated air that rises on its own to its cloud base and is then stopped before it gets deep.',
  intro: [
    'Recipe: surface heating to launch thermals, enough moisture for them to reach their cloud base, and a lid not far above to keep the cloud shallow.',
    'Each one has a flat base at the condensation level and a rounded top where the thermal ran out of lift. Dry air around them keeps them separate.',
  ],
  start: make({ ...preset('fair-weather-cumulus'), heatingExcessC: 0, dewPointC: 17 }),
  controls: ['heating', 'dewPoint', 'inversion'],
  recipe: [
    rises,
    reachesBase,
    { label: 'Something stops it while it is still shallow (less than 1.5 km / 4,900 ft deep)', ok: (c) => c.finalCloud.type !== 'none' && c.finalCloud.depthM < 1500, tip: 'The cloud is growing too deep. Strengthen the inversion, or lower its base so it sits closer above the cloud base.' },
  ],
  goals: [
    {
      id: 'cumulus',
      text: () => 'Make fair-weather cumulus that rise on their own.',
      check: (c) => c.cloud.type === 'cumulus' && c.scenario.liftMode === 'buoyant' && atTop(c),
      demo: { heatingExcessC: 1.5, dewPointC: 22 },
      hints: ['Work down the recipe checklist. After changing a slider, press Play (or Replay) to send a new parcel up.'],
    },
    {
      id: 'no-lid',
      setup: { heatingExcessC: 1.5, dewPointC: 22, inversionBaseKm: 4 },
      text: (u) => `Nothing stops the thermals for ${fmtAlt(4000, u)}, and they shoot up into a storm. Keep them small.`,
      check: (c) => c.cloud.type === 'cumulus' && c.scenario.liftMode === 'buoyant' && atTop(c),
      demo: { inversionBaseKm: 2.4 },
      hints: ['Check the recipe: the cloud is far too deep. Bring the lid down.', 'Lower “Inversion base altitude” to about 7,900 ft (2.4 km).'],
    },
    {
      id: 'dry',
      setup: { heatingExcessC: 1.5, dewPointC: 14 },
      text: () => 'A dry day: the thermals rise, but never high enough to reach their cloud base. Make cumulus.',
      check: (c) => c.cloud.type === 'cumulus' && c.scenario.liftMode === 'buoyant' && atTop(c),
      demo: { dewPointC: 22 },
      hints: ['More heat will not help here: it also raises the cloud base. What brings the base down?', 'Raise the dew point to about 72 °F (22 °C).'],
    },
    {
      id: 'no-sun',
      setup: { heatingExcessC: 0, dewPointC: 22 },
      text: () => 'An overcast morning: the moisture and the lid are in place, but the ground is not being heated. Make cumulus.',
      check: (c) => c.cloud.type === 'cumulus' && c.scenario.liftMode === 'buoyant' && atTop(c),
      demo: { heatingExcessC: 1.5 },
      hints: ['Thermals need a head start from the sun-warmed ground.', 'Add about 3 °F (1.5 °C) of surface heating and press Play.'],
    },
    {
      id: 'scratch',
      setup: { heatingExcessC: 0, dewPointC: 14, inversionBaseKm: 4.5 },
      text: () => 'From scratch: no heating, dry air and no lid for 4.5 km. Build fair-weather cumulus using the whole recipe.',
      check: (c) => c.cloud.type === 'cumulus' && c.scenario.liftMode === 'buoyant' && atTop(c),
      demo: { heatingExcessC: 1.5, dewPointC: 22, inversionBaseKm: 2.4 },
      hints: ['Work down the recipe: heat to launch thermals, moisture so they reach the cloud base, a lid to keep them small.', 'One combination: heating 3 °F (1.5 °C), dew point 72 °F (22 °C), inversion base 7,900 ft (2.4 km).'],
    },
  ],
  debrief: 'Heating started it, moisture let it reach condensation, and the lid kept it small. Lose the lid and it towers; lose the moisture and the thermals stay invisible; lose the heating and nothing rises. Together they make a classic settled summer day.',
  skyTip: 'Small cumulus with flat bases that appear late morning and stay about as tall as they are wide mean fair weather. Their base height tells you how dry the air is.',
  quiz: {
    question: 'Fair-weather cumulus all have their flat bases at the same height because…',
    options: ['the wind levels them', 'that is where rising air cools to its dew point', 'there is an inversion at that height'],
    correct: 1,
    because: 'The base is the condensation level, which is the same for all the thermals rising from similar surface air.',
  },
  unlock: cloudUnlock('Cumulus', 'Small, separate, flat-based heaps.', ['Needs: heating, enough moisture to reach the cloud base, and a lid close above.', 'Dry surroundings keep them separate.']),
}

/** A stratocumulus recipe with every ingredient in place; each challenge then breaks one. */
const SC_READY = { heatingExcessC: 1, dewPointC: 16, inversionBaseKm: 1, inversionStrengthC: 7, rhLow: 90 }

const stratocumulusLevel: Level = {
  id: 'type-stratocumulus',
  title: 'Stratocumulus',
  concept: 'Stratocumulus is cumulus that hit a lid and spread out: a low, lumpy sheet. It needs a lid close above the cloud base and moist air for the cloud to spread into.',
  intro: [
    'Recipe: start exactly as for small cumulus — heated air rising to a low cloud base. Then add two things: a strong inversion only a little way above the base, and humid air at that level so the trapped cloud spreads instead of evaporating.',
    'There are four sliders’ worth of ingredients here, so use the checklist. It ticks each one off as you get it right and tells you what to change next.',
  ],
  start: make({
    ...SUNNY_DAY, tempC: 20, dewPointC: 13, heatingExcessC: 0, lowLevelLapse: 8.5, lapseRate: 5.5,
    inversionBaseKm: 3, inversionStrengthC: 2, rhLow: 50, rhMid: 25, rhHigh: 15, tropopauseKm: 13, pressureHpa: 1022,
  }),
  controls: ['heating', 'dewPoint', 'inversion', 'moistureAloft'],
  recipe: [
    rises,
    reachesBase,
    {
      label: 'A lid sits close above the cloud base (within about 1 km / 3,300 ft)',
      ok: (c) => c.model.env.inversion !== null && c.model.env.inversion.baseM > lcl(c) && c.model.env.inversion.baseM - lcl(c) <= 1100,
      tip: 'Lower “Inversion base altitude” until the orange band is just above the dashed cloud-base line.',
    },
    { label: 'The lid is strong enough to hold the cloud down', ok: (c) => c.finalCloud.type !== 'none' && c.finalCloud.cappedByInversion && c.finalCloud.depthM <= 1200, tip: 'The cloud is punching through. Raise “Inversion strength” (try 6 °C / 11 °F or more).' },
    {
      label: 'The air at cloud level is moist (75% or more), so the cloud spreads',
      ok: (c) => { const inv = c.model.env.inversion; return inv !== null && c.model.env.relativeHumidity(inv.baseM) >= 75 },
      tip: 'Raise “Low levels (≈1 km)” under Moisture aloft to 80% or more.',
    },
  ],
  goals: [
    {
      id: 'stratocumulus',
      text: () => 'Make stratocumulus.',
      check: (c) => c.cloud.type === 'stratocumulus' && atTop(c),
      demo: { heatingExcessC: 1, dewPointC: 16, inversionBaseKm: 1, inversionStrengthC: 7, rhLow: 90 },
      hints: [
        'Work down the recipe checklist; the first unticked line says what to change. Press Play or Replay after each change.',
        'One combination that works: heating about 2 °F (1 °C), dew point 61 °F (16 °C), inversion base 3,300 ft (1 km), inversion strength 13 °F (7 °C), low-level moisture 90%.',
      ],
    },
    {
      id: 'dry-air',
      setup: { ...SC_READY, rhLow: 40 },
      text: () => 'Dry air at cloud level: the trapped cloud breaks into separate cumulus. Make the sheet.',
      check: (c) => c.cloud.type === 'stratocumulus' && atTop(c),
      demo: { rhLow: 85 },
      hints: ['Which line of the recipe is unticked?', 'Raise “Low levels (≈1 km)” to 80% or more.'],
    },
    {
      id: 'weak-lid',
      setup: { ...SC_READY, inversionStrengthC: 0.5 },
      text: () => 'A feeble lid: the cloud punches through it and towers. Hold it down.',
      check: (c) => c.cloud.type === 'stratocumulus' && atTop(c),
      demo: { inversionStrengthC: 5 },
      hints: ['Strengthen the inversion and press Replay.', 'About 9 °F (5 °C) or more.'],
    },
    {
      id: 'high-lid',
      setup: { ...SC_READY, inversionBaseKm: 2.2 },
      text: () => 'The lid is too high: the cloud grows tall before it gets there. Make the sheet.',
      check: (c) => c.cloud.type === 'stratocumulus' && atTop(c),
      demo: { inversionBaseKm: 1 },
      hints: ['The lid must sit within about 1 km (3,300 ft) above the cloud base.', 'Lower “Inversion base altitude” to about 3,300 ft (1 km).'],
    },
    {
      id: 'no-thermals',
      setup: { ...SC_READY, heatingExcessC: 0, dewPointC: 10 },
      text: () => 'The lid and the moist air are ready, but nothing rises to fill them: no heating, and dry air at the surface. Make the sheet.',
      check: (c) => c.cloud.type === 'stratocumulus' && atTop(c),
      demo: { heatingExcessC: 1, dewPointC: 16 },
      hints: ['Two ingredients are missing: thermals, and enough moisture for them to reach a cloud base below the lid.', 'Heating about 2 °F (1 °C) and a dew point about 61 °F (16 °C).'],
    },
  ],
  debrief: 'Stratocumulus is two ideas stacked: convection underneath, a lid on top. The lumps are the tops of thermals; the sheet is what happens when they cannot go up and the air is too humid for them to evaporate. Every ingredient counted: a weak or high lid let the cloud tower, dry air broke it into puffs, and without thermals there was nothing to spread.',
  skyTip: 'A low, grey-and-white lumpy sheet, often with brighter breaks, means moist air trapped under an inversion. It is common over cool water and behind fronts. It rarely gives more than a spit of drizzle, but it can last all day.',
  quiz: {
    question: 'What turns a field of small cumulus into a sheet of stratocumulus?',
    options: ['Stronger surface heating', 'A lid close above them, with moist air at that level', 'Lower sea-level pressure'],
    correct: 1,
    because: 'The lid stops them growing upward and the moist surroundings let them spread and merge.',
  },
  unlock: cloudUnlock('Stratocumulus', 'A low, lumpy sheet.', ['Needs: thermals reaching a low cloud base, a strong lid within about 1 km above it, and moist air at cloud level.', 'Dry air at cloud level gives separate cumulus instead.']),
}

const toweringLevel: Level = {
  id: 'type-towering-cumulus',
  title: 'Towering cumulus',
  concept: 'Lift the lid and cumulus grows into a tower: buoyant all the way up through a deep unstable layer, but stopped before it becomes a thunderstorm.',
  intro: [
    'Recipe: the same heated, humid start, but with room to grow — no lid for several kilometres — and a surrounding atmosphere that cools quickly enough with height for the cloudy parcel to stay warmer than it.',
    'You are starting from small capped cumulus. The lid is the thing in the way.',
  ],
  start: make({ ...preset('towering-cumulus'), inversionBaseKm: 2, inversionStrengthC: 10, heatingExcessC: 2.5 }),
  controls: ['inversion', 'heating', 'dewPoint'],
  recipe: [
    rises,
    reachesBase,
    { label: 'The cloud is deep: at least 1.5 km (4,900 ft) from base to top', ok: (c) => c.finalCloud.depthM >= 1500, tip: 'The lid is too close to the cloud base. Raise “Inversion base altitude” to give the cloud room to grow.' },
    { label: 'It stops before becoming a thunderstorm (top warmer than −20 °C / −4 °F)', ok: (c) => c.finalCloud.type !== 'cumulonimbus', tip: 'It has grown into a cumulonimbus. Bring the inversion base down to the middle levels (around 4–5 km), or strengthen it.' },
  ],
  goals: [
    {
      id: 'tcu',
      text: () => 'Grow a towering cumulus.',
      check: (c) => c.cloud.type === 'towering-cumulus' && atTop(c),
      demo: { inversionBaseKm: 4.5 },
      hints: ['Raise “Inversion base altitude” and press Replay. Use the checklist to see whether it is too shallow or has gone too far.', 'An inversion base around 4.5 km (15,000 ft) works.'],
    },
    {
      id: 'too-far',
      setup: { inversionBaseKm: 7 },
      text: (u) => `No lid until ${fmtAlt(7000, u)}: the tower keeps going and becomes a thunderstorm. Stop it at the towering stage.`,
      check: (c) => c.cloud.type === 'towering-cumulus' && atTop(c),
      demo: { inversionBaseKm: 4.5 },
      hints: ['Check the recipe: it has grown too far. Bring the lid down to the middle levels.', 'An inversion base around 15,000 ft (4.5 km).'],
    },
    {
      id: 'dry',
      setup: { inversionBaseKm: 4.5, dewPointC: 16 },
      text: () => 'Dry air: the thermals rise but never reach their cloud base. Grow the tower.',
      check: (c) => c.cloud.type === 'towering-cumulus' && atTop(c),
      demo: { dewPointC: 23 },
      hints: ['Raise the dew point to bring the cloud base down to where the thermals can reach it.', 'Back up to about 73 °F (23 °C).'],
    },
    {
      id: 'no-sun',
      setup: { inversionBaseKm: 4.5, heatingExcessC: 0 },
      text: () => 'A cloudy morning with no sun heating the ground. Grow the tower.',
      check: (c) => c.cloud.type === 'towering-cumulus' && atTop(c),
      demo: { heatingExcessC: 2.5 },
      hints: ['Add surface heating and press Play.', 'About 4.5 °F (2.5 °C).'],
    },
    {
      id: 'tallest',
      text: (u) => `The tallest tower: a towering cumulus whose top is above ${fmtAlt(7000, u)}, without becoming a thunderstorm.`,
      check: (c) => c.cloud.type === 'towering-cumulus' && atTop(c) && c.zM > 7000,
      demo: { inversionBaseKm: 6, heatingExcessC: 2.5 },
      hints: ['Raise the lid a little at a time and press Replay each time. The recipe’s last line warns you if it has become a thunderstorm.', 'An inversion base of about 18,000–20,000 ft (5.5–6 km).'],
    },
  ],
  debrief: 'Where the lid sat decided almost everything. With a few kilometres of unstable air to climb through, the same thermal built a tower; with the lid at 7 km it became a thunderstorm. Without moisture or heating there was no tower at all. The tallest towers stop just short of the cold that turns them into storms.',
  skyTip: 'Cumulus that are clearly taller than they are wide, with hard cauliflower tops, are towering cumulus. They can produce showers and sharp gusts, and they are the stage just before a thunderstorm. Watch whether their tops are still climbing.',
  quiz: {
    question: 'Late morning: the cumulus are now taller than they are wide and still growing. That tells you…',
    options: ['a strong lid is in place', 'there is deep unstable air and little to stop them', 'the air is drying out'],
    correct: 1,
    because: 'Vertical growth means the cloudy parcels are staying warmer than their surroundings through a deep layer.',
  },
  unlock: cloudUnlock('Towering cumulus', 'A tall cumulus tower, not yet a storm.', ['Needs: heating, moisture, and several kilometres of unstable air above the cloud base.', 'Stopped by a stable layer in the middle levels.']),
}

const cumulonimbus: Level = extend('grow-a-storm', {
  title: 'Cumulonimbus',
  recipe: [
    rises,
    reachesBase,
    { label: 'The cloud is very deep: at least 5 km (16,400 ft)', ok: (c) => c.finalCloud.depthM >= 5000, tip: 'It stops too soon. Raise the dew point for more latent heat, and raise the lapse rate so the surroundings cool faster with height.' },
    { label: 'Its top is far below freezing (−20 °C / −4 °F or colder)', ok: (c) => c.finalCloud.depthM > 0 && c.finalCloud.topTempC <= -20, tip: 'The top is not high enough to be that cold yet. Make the atmosphere less stable (higher lapse rate).' },
    { label: 'It reaches the tropopause and spreads into an anvil', ok: (c) => c.finalCloud.type === 'cumulonimbus' && c.finalCloud.anvil, tip: 'Nearly there. A little more moisture or instability will take it to the tropopause.' },
  ],
  hints: [
    ['Follow the recipe checklist. Start with surface heating and a higher dew point.'],
    ['Raise the lapse rate so the surroundings cool faster with height, and keep the dew point high.'],
    ['One combination that works: temperature 90 °F (32 °C), dew point 75 °F (24 °C), heating 3.6 °F (2 °C), lapse rate 3.5 °F per 1,000 ft (6.4 °C/km).'],
  ],
  unlock: cloudUnlock('Cumulonimbus', 'The thunderstorm cloud, with an anvil.', ['Needs: abundant moisture, an unstable atmosphere, a trigger, and no lid below the tropopause.', 'Remove any one and it does not form.']),
})

const readTheSky: Level = extend('read-the-sky', {
  reveals: ['lclCompare', 'wind'],
  hints: [
    ['Fog recipe: temperature equal to dew point at the surface. Nothing else is needed.'],
    ['Stratus recipe: Forced lifting just past a low cloud base, and a stable atmosphere (lapse rate about 4.5 °C/km, 2.5 °F per 1,000 ft).', 'From the starting air: lapse rate 4.5 °C/km and lifting height 1.5 km (5,000 ft).'],
    ['Cumulus recipe: Buoyant lifting, some surface heating, enough dew point to reach the cloud base, and a lid within about 1.5 km above the base. Turn on an inversion and, under it, “Different lapse rate below the inversion” at about 8.5–9 °C/km.', 'The preset “Hot afternoon with fair-weather cumulus” in the Free Lab is one working example.'],
    ['Stratocumulus recipe: as for cumulus, but with the lid within 1 km of the cloud base, strong (7 °C / 13 °F), and low-level moisture at 80% or more.'],
    ['Cumulonimbus recipe: hot and humid (32 °C / 90 °F with a 24 °C / 75 °F dew point), heating about 2 °C, lapse rate about 6.4 °C/km, and no strong inversion.'],
  ],
  unlock: { kind: 'tool', name: 'Free Lab mastery', summary: 'You can build any of the model’s clouds from a blank atmosphere.', effects: ['Everything is unlocked in the Free Lab.', 'The Wind track covers what moves the air sideways.'] },
})

export const TYPES: Level[] = [fogLevel, stratusLevel, cumulusLevel, stratocumulusLevel, toweringLevel, cumulonimbus, readTheSky]

export type CloudTrackId = 'basics' | 'shaping' | 'types'
export const CLOUD_TRACKS: Array<{ id: CloudTrackId; label: string; blurb: string; levels: Level[] }> = [
  { id: 'basics', label: 'Cloud basics', blurb: 'Temperature, humidity, pressure and how a cloud forms', levels: BASICS },
  { id: 'shaping', label: 'Shaping clouds', blurb: 'Stability, lifting, lids and moisture aloft', levels: SHAPING },
  { id: 'types', label: 'Cloud types', blurb: 'The recipe for each cloud', levels: TYPES },
]
export const ALL_CLOUD_LEVELS: Level[] = [...BASICS, ...SHAPING, ...TYPES]

/** Everything on screen by the time the learner reaches `levelId` (inclusive). */
export function hudFor(levelId: string): Set<HudKey> {
  const hud = new Set<HudKey>()
  for (const level of ALL_CLOUD_LEVELS) {
    for (const k of level.reveals ?? []) hud.add(k)
    if (level.id === levelId) break
  }
  return hud
}
export const FULL_HUD: Set<HudKey> = new Set(ALL_HUD)

/** Unlocks earned so far, in curriculum order. */
export function earnedUnlocks(completed: string[]): Unlock[] {
  return ALL_CLOUD_LEVELS.filter((l) => l.unlock && completed.includes(l.id)).map((l) => l.unlock!)
}
