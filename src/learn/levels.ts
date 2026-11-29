/**
 * The Learn path: a sequence of levels that introduce one idea (and one or two
 * controls) at a time. A level is passed by reaching goals that are checked
 * against the physics model's actual output — never against slider positions.
 */
import type { CloudDiagnosis } from '../physics/clouds'
import { cloudAt, parcelAt, runModel, type ModelResult } from '../physics/model'
import { NEUTRAL_BAND_C, type ParcelLevel } from '../physics/parcel'
import { DEFAULT_SCENARIO } from '../scenario/constraints'
import { PRESETS } from '../scenario/presets'
import type { Scenario } from '../scenario/types'
import { fmtAlt, fmtPressure, fmtTemp, fmtTempDelta, type UnitSystem } from '../ui/format'

/** Controls a level may expose. */
export type ControlKey =
  | 'temp' | 'moistureMode' | 'dewPoint' | 'rh' | 'pressure' | 'lapse' | 'lift' | 'liftMode'
  | 'heating' | 'inversion' | 'tropopause' | 'moistureAloft' | 'wind'

export interface GoalContext {
  scenario: Scenario
  model: ModelResult
  /** Current parcel height, m. */
  zM: number
  /** Parcel and environment state at that height. */
  parcel: ParcelLevel
  cloud: CloudDiagnosis
  /** The cloud this atmosphere ends up with once the parcel has gone as far as it will. */
  finalCloud: CloudDiagnosis
}

export interface Goal {
  id: string
  text: (u: UnitSystem) => string
  check: (c: GoalContext) => boolean
  /** A change that achieves this goal (used by the tests to prove it is reachable). */
  demo: Partial<Scenario>
  /** Progressively more explicit help, shown one at a time on request. */
  hints?: string[]
  /** A question goal: completed by choosing the right answer instead of by the model. */
  ask?: { options: string[]; correct: number; because: string }
}

/** One requirement of a cloud "recipe", checked live against the model. */
export interface Ingredient {
  label: string
  ok: (c: GoalContext) => boolean
  /** What to change when this ingredient is missing. */
  tip: string
}

/** The reward for finishing a level. */
export interface Unlock {
  kind: 'variable' | 'cloud' | 'tool'
  name: string
  /** One sentence: what it is. */
  summary: string
  /** What changing it does. */
  effects: string[]
}

/** Pieces of on-screen information that are revealed gradually. */
export type HudKey =
  | 'pressure' | 'humidity' | 'lcl' | 'cloudForm' | 'cooling' | 'graph' | 'compare' | 'envTemp' | 'density'
  | 'development' | 'stability' | 'inversion' | 'rhGraph' | 'tropopause' | 'freezing' | 'stratosphere'
  | 'lclCompare' | 'wind'

export const ALL_HUD: HudKey[] = [
  'pressure', 'humidity', 'lcl', 'cloudForm', 'cooling', 'graph', 'compare', 'envTemp', 'density', 'development',
  'stability', 'inversion', 'rhGraph', 'tropopause', 'freezing', 'stratosphere', 'lclCompare', 'wind',
]

export interface Quiz {
  question: string
  options: string[]
  correct: number
  because: string
}

export interface Level {
  id: string
  title: string
  /** The new idea, in one line. */
  concept: string
  /** Short story paragraphs shown before the mission. */
  intro: string[]
  start: Scenario
  /** Controls shown in this level; 'all' shows everything. */
  controls: ControlKey[] | 'all'
  /** Controls shown for reference but held fixed. */
  locked?: ControlKey[]
  goals: Goal[]
  /** Shown once every goal is met. */
  debrief: string
  /** What this teaches you to see in a real sky. */
  skyTip: string
  quiz: Quiz
  showDryParcel?: boolean
  /** On-screen information first shown in this level (it stays on in later levels). */
  reveals?: HudKey[]
  unlock?: Unlock
  /** Live checklist of what this cloud needs. */
  recipe?: Ingredient[]
}

export const make = (o: Partial<Scenario>): Scenario => ({ ...DEFAULT_SCENARIO, ...o })
export const preset = (id: string): Scenario => PRESETS.find((p) => p.id === id)!.scenario
export const atTop = (c: GoalContext): boolean => c.zM >= c.model.targetTopM - 60

/** A sun-stirred layer of air under a lid: the classic setting for a thermal. */
export const SUNNY_DAY: Partial<Scenario> = {
  liftMode: 'buoyant', inversionEnabled: true, lowLevelLapseLinked: false, lowLevelLapse: 9.5,
}

export const LEVELS: Level[] = [
  {
    id: 'warm-air-rises',
    title: 'Warm air rises',
    concept: 'Heat makes air lighter, and lighter air floats upward.',
    intro: [
      'Everything in the sky starts at the ground. The sun does not warm the air much directly — it warms the land and water, and they warm the air touching them.',
      'Warm air takes up more room than cool air, so the same amount of it weighs less. A bubble of warmed air is like a cork held under water: let go and it floats up. Sailors and glider pilots call that rising bubble a thermal. Here it is called an air parcel.',
    ],
    start: make({ ...SUNNY_DAY, lowLevelLapse: 9, tempC: 30, dewPointC: 22, heatingExcessC: 0, inversionBaseKm: 2.5, inversionStrengthC: 12, lapseRate: 5, rhLow: 80 }),
    controls: ['heating'],
    goals: [
      {
        id: 'liftoff',
        text: () => 'Warm the air near the ground until the parcel is lighter than the air around it (it turns orange).',
        check: (c) => c.model.stability.naturalTopM > 0,
        demo: { heatingExcessC: 1.5 },
      },
      {
        id: 'cloud',
        text: () => 'Press Play and let it float up. Add enough warmth that it climbs high enough for a cloud to appear.',
        check: (c) => c.cloud.type !== 'none',
        demo: { heatingExcessC: 1.5 },
      },
    ],
    debrief:
      'You added heat, nothing else. The warmed parcel became less dense than its surroundings, so it rose by itself. As it climbed it cooled, and partway up the invisible water vapor inside it turned into droplets — a cloud. The next levels take that journey apart one step at a time.',
    skyTip: 'Puffy clouds popping up over land on a sunny day mark the tops of thermals. Over cooler water there are often none.',
    quiz: {
      question: 'Why did the heated parcel rise?',
      options: ['Heat always travels upward', 'It became less dense than the air around it', 'The wind pushed it up'],
      correct: 1,
      because: 'Warming made the parcel expand, so it weighed less than the same volume of surrounding air. Buoyancy did the rest.',
    },
  },
  {
    id: 'rising-air-cools',
    title: 'Rising air cools',
    concept: 'Air pressure falls with height, so rising air expands — and expanding air cools.',
    intro: [
      'Air has weight. At the surface the whole atmosphere is pressing down on you; higher up there is less air above, so the pressure is lower.',
      'A parcel moving upward into lower pressure swells, and swelling uses up some of its heat energy. Nothing takes the heat away — the parcel cools simply because it expands. Dry air cools about 9.8 °C for every kilometre it rises (5.4 °F per 1,000 ft), every time. This air is very dry, so no cloud will get in the way.',
    ],
    start: make({ tempC: 25, dewPointC: -5, liftMode: 'forced', liftHeightKm: 0, lapseRate: 6.5, rhLow: 20, rhMid: 15, rhHigh: 10 }),
    controls: ['lift'],
    goals: [
      {
        id: 'pressure',
        text: (u) => `Lift the parcel until the pressure around it has dropped to ${fmtPressure(800, u)} or less.`,
        check: (c) => c.parcel.pressureHpa <= 800,
        demo: { liftHeightKm: 2.2 },
      },
      {
        id: 'freezing',
        text: (u) => `Keep lifting until the parcel itself has cooled to freezing (${fmtTemp(0, u, 0)}). Watch it grow as it goes.`,
        check: (c) => c.parcel.tempC <= 0,
        demo: { liftHeightKm: 2.7 },
      },
    ],
    debrief:
      'The parcel left the ground at a warm 25 °C and reached freezing about 2.5 km up, purely by expanding. Bring it back down and it warms again as the higher pressure squeezes it. This dependable cooling is the engine behind every cloud: lift air far enough and it gets cold enough to make one.',
    skyTip: 'This is why mountain tops are cold and why clouds form where air is forced upward — over hills, along fronts, and above sun-heated land.',
    quiz: {
      question: 'A rising parcel cools mainly because…',
      options: ['it is moving away from the warm ground', 'it mixes with cold air higher up', 'it expands as the pressure around it drops'],
      correct: 2,
      because: 'In this model the parcel never mixes with anything. It cools because expansion against lower pressure uses its heat energy.',
    },
  },
  {
    id: 'invisible-water',
    title: 'The invisible water',
    concept: 'Cooler air has less room for water vapor. Cool it to its dew point and the vapor must come out.',
    intro: [
      'Air always carries some water as an invisible gas. How much it can carry depends on its temperature: warm air has lots of room, cold air very little.',
      'Relative humidity says how full the air is. The dew point is the temperature at which the air you have would be completely full. Here the dew point stays fixed — you will not add or remove a drop of water. Just cool the air and watch the humidity.',
    ],
    start: make({ tempC: 30, dewPointC: 18, moistureMode: 'dewpoint', liftMode: 'forced', liftHeightKm: 0, lapseRate: 5 }),
    controls: ['temp'],
    locked: ['dewPoint', 'rh'],
    goals: [
      {
        id: 'humid',
        text: () => 'Cool the air until its relative humidity reaches 90% — without adding any water.',
        check: (c) => c.model.surfaceRh >= 90,
        demo: { tempC: 19.5 },
      },
      {
        id: 'saturated',
        text: () => 'Cool it all the way to its dew point and see what happens at the surface.',
        check: (c) => c.model.surfaceRh >= 99.5,
        demo: { tempC: 18, dewPointC: 18 },
      },
    ],
    debrief:
      'The amount of water never changed, yet humidity climbed from about 49% to 100% just because the air cooled. At the dew point the air was full, the surplus vapor condensed into droplets, and fog formed. Fog is simply a cloud whose base is on the ground.',
    skyTip: 'When the air temperature and dew point in a forecast are within a degree or two, expect fog, mist or very low cloud — common over the Gulf when warm moist air crosses cooler water.',
    quiz: {
      question: 'The temperature is 20 °C and the dew point is 19 °C. The air is…',
      options: ['nearly saturated — fog or low cloud is likely', 'very dry', 'about half full of water vapor'],
      correct: 0,
      because: 'A small gap between temperature and dew point means the air is almost full. A little more cooling and it condenses.',
    },
  },
  {
    id: 'cloud-base',
    title: 'Where the cloud begins',
    concept: 'Lift air until it cools to its dew point and a cloud forms. More moisture means a lower cloud base.',
    intro: [
      'Put the last two levels together. Rising air cools; cooled far enough it reaches its dew point. The height where that happens is the cloud base — which is why the bottoms of puffy clouds are flat and all line up at the same height.',
      'Dry air has a long way to climb before it is cold enough. Humid air barely has to rise at all. Change how much water vapor is in the air (the dew point) and watch the dashed condensation line move.',
    ],
    start: make({ tempC: 28, dewPointC: 20, liftMode: 'forced', liftHeightKm: 3, lapseRate: 5.5 }),
    controls: ['dewPoint', 'lift'],
    locked: ['temp', 'rh'],
    goals: [
      {
        id: 'low',
        text: (u) => `Make a cloud whose base is below ${fmtAlt(500, u)}.`,
        check: (c) => c.cloud.type !== 'none' && c.model.lclM !== null && c.model.lclM < 500,
        demo: { dewPointC: 25 },
      },
      {
        id: 'high',
        text: (u) => `Now make one whose base is above ${fmtAlt(2000, u)}.`,
        check: (c) => c.cloud.type !== 'none' && c.model.lclM !== null && c.model.lclM > 2000,
        demo: { dewPointC: 10 },
      },
    ],
    debrief:
      'Cloud base depends on the gap between temperature and dew point. A handy rule: about 125 m of height for every °C of gap (roughly 230 ft per °F). A small gap gives low, heavy-looking cloud; a big gap gives high bases and good visibility underneath.',
    skyTip: 'Low, ragged cloud bases tell you the air near the surface is very humid. High, crisp bases tell you it is dry.',
    quiz: {
      question: 'The air warms during the afternoon while the dew point stays the same. Cloud bases will…',
      options: ['get lower', 'get higher', 'stay where they are'],
      correct: 1,
      because: 'Warming widens the gap between temperature and dew point, so a parcel must rise further before it is cold enough to condense.',
    },
  },
  {
    id: 'hidden-heat',
    title: 'The hidden heat',
    concept: 'Condensing water gives off heat, so air inside a cloud cools more slowly as it rises.',
    intro: [
      'It takes a lot of energy to evaporate water — that is why sweat cools you. The energy is not lost. It rides along hidden in the vapor and is handed back the moment the vapor condenses into droplets. It is called latent heat.',
      'So once a rising parcel starts making cloud, it is being warmed from the inside while expansion cools it. The dashed green line on the graph is an imaginary twin parcel with no water in it. Lift the real one into the cloud and watch the two part company.',
    ],
    start: make({ tempC: 30, dewPointC: 24, liftMode: 'forced', liftHeightKm: 0, lapseRate: 6 }),
    controls: ['lift'],
    showDryParcel: true,
    goals: [
      {
        id: 'saturate',
        text: () => 'Lift the parcel to its cloud base. Note its cooling rate in the live calculations as it crosses.',
        check: (c) => c.parcel.saturated && c.zM > 0,
        demo: { liftHeightKm: 1 },
      },
      {
        id: 'warmer',
        text: (u) => `Keep lifting until the cloudy parcel is ${fmtTempDelta(10, u, 0)} warmer than its dry twin.`,
        check: (c) => c.parcel.tempC - c.parcel.dryParcelTempC >= 10,
        demo: { liftHeightKm: 3.5 },
      },
    ],
    debrief:
      'Below cloud base the parcel cooled at the dry rate, about 9.8 °C per km. Inside the cloud that roughly halved, because condensation kept releasing heat. That extra warmth is what makes cloudy air buoyant — it is the fuel of every thunderstorm, and of hurricanes too.',
    skyTip: 'A cloud that keeps boiling upward with hard, cauliflower edges is feeding on latent heat. Soft, fraying edges mean the supply is running out.',
    quiz: {
      question: 'Why does air inside a cloud cool more slowly as it rises than clear air does?',
      options: ['Clouds block the cold', 'Condensation releases heat into the air', 'Cloudy air does not expand'],
      correct: 1,
      because: 'The air still expands and cools, but each bit of vapor that condenses hands back latent heat, offsetting part of the cooling.',
    },
  },
  {
    id: 'stable-unstable',
    title: 'Stable or unstable?',
    concept: 'Whether a cloud keeps growing depends on how the parcel compares with the air around it.',
    intro: [
      'So far you have looked only at the parcel. But it is surrounded by other air, and that air also gets colder with height — at its own rate, which changes from day to day. That rate is called the lapse rate.',
      'If the surroundings cool quickly with height, a rising parcel stays warmer than them and keeps floating up: the atmosphere is unstable. If they cool slowly, the parcel soon ends up colder and heavier and wants to sink back: stable. The parcel here is held at one height so you can change the air around it.',
    ],
    start: make({ tempC: 30, dewPointC: 20, liftMode: 'forced', liftHeightKm: 3, lapseRate: 6.8 }),
    controls: ['lapse'],
    goals: [
      {
        id: 'stable',
        text: (u) => `Make the atmosphere stable: get the parcel at least ${fmtTempDelta(2, u, 0)} colder than the air around it (blue, arrow down).`,
        check: (c) => atTop(c) && c.zM > 2500 && c.parcel.virtualExcessC <= -2,
        demo: { lapseRate: 5 },
      },
      {
        id: 'unstable',
        text: (u) => `Now make it unstable: get the parcel at least ${fmtTempDelta(2, u, 0)} warmer than its surroundings (orange, arrow up).`,
        check: (c) => atTop(c) && c.zM > 2500 && c.parcel.virtualExcessC >= 2,
        demo: { lapseRate: 8 },
      },
    ],
    debrief:
      'The parcel did exactly the same thing both times. Only the surrounding air changed. On the graph, wherever the orange parcel line is to the right of the blue environment line the parcel is warmer and buoyant. Stable air gives flat, layered cloud; unstable air gives towers.',
    skyTip: 'Flat sheets of cloud and hazy air mean a stable atmosphere. Tall, sharply outlined heaps mean an unstable one, and a day to keep watching the sky.',
    quiz: {
      question: 'On a day when the air aloft is unusually cold compared with the surface, clouds are likely to be…',
      options: ['flat and layered', 'tall and heaped', 'absent'],
      correct: 1,
      because: 'Cold air aloft means the surroundings cool quickly with height, so rising parcels stay warmer than them and keep climbing.',
    },
  },
  {
    id: 'push-or-float',
    title: 'Pushed, or floating?',
    concept: 'Air can be forced upward, or rise by itself. Sometimes a push is all it needs to take off.',
    intro: [
      'Not all rising air is buoyant. Wind running into a front, a line of converging breezes or a hill can shove air upward whether it wants to go or not.',
      'This parcel is in Buoyant mode and is going nowhere: it is not lighter than its surroundings. Switch to Forced and carry it up by hand. Keep an eye on its colour — there is a height above which it no longer needs you.',
    ],
    start: make({ tempC: 30, dewPointC: 22, liftMode: 'buoyant', liftHeightKm: 0, lapseRate: 6.5, heatingExcessC: 0 }),
    controls: ['liftMode', 'lift'],
    goals: [
      {
        id: 'forced-cloud',
        text: () => 'Switch Lifting to Forced and raise the parcel into its cloud. Notice it is still heavier than its surroundings.',
        check: (c) => c.scenario.liftMode === 'forced' && c.cloud.type !== 'none',
        demo: { liftMode: 'forced', liftHeightKm: 1.5 },
      },
      {
        id: 'lfc',
        text: () => 'Keep lifting until the parcel turns buoyant and could carry on by itself.',
        check: (c) => c.scenario.liftMode === 'forced' && c.parcel.saturated && c.parcel.virtualExcessC > NEUTRAL_BAND_C,
        demo: { liftMode: 'forced', liftHeightKm: 2.6 },
      },
    ],
    debrief:
      'Low down, the parcel was a reluctant passenger. Once inside the cloud, latent heat slowed its cooling until it became warmer than the air around it. That height is the level of free convection. Below it air must be pushed; above it, it runs away upward by itself. A lot of weather forecasting is working out whether anything will give that push.',
    skyTip: 'Storms often erupt along a boundary — a front, a sea-breeze line, the edge of another storm’s outflow. The boundary supplies the push; the unstable air above supplies the rest.',
    quiz: {
      question: 'Humid, unstable air sits under a layer it cannot rise through by itself. What could set off a storm?',
      options: ['Something that forces the air upward, such as a front or sea-breeze line', 'A rise in pressure', 'Nothing — storms are impossible'],
      correct: 0,
      because: 'A push to the level of free convection is all that is missing. Fronts and converging winds provide it.',
    },
  },
  {
    id: 'the-lid',
    title: 'The lid',
    concept: 'A layer of warmer air aloft — an inversion — stops rising parcels like a ceiling.',
    intro: [
      'Normally air gets colder as you go up. Sometimes a layer does the opposite and gets warmer with height. That is a temperature inversion, shown as an orange band.',
      'A rising parcel that arrives there suddenly finds itself colder and heavier than its surroundings, and stops. Cloud spreads out under the lid instead of growing. Here a heated, humid parcel is trapped under a strong one.',
    ],
    start: make({ ...SUNNY_DAY, tempC: 32, dewPointC: 24, heatingExcessC: 2, lowLevelLapse: 9, inversionBaseKm: 2.5, inversionStrengthC: 12, lapseRate: 6.5, rhLow: 60, tropopauseKm: 15 }),
    controls: ['inversion'],
    goals: [
      {
        id: 'capped',
        text: () => 'Press Play and watch the cloud rise until it hits the lid.',
        check: (c) => c.cloud.type !== 'none' && c.cloud.cappedByInversion && atTop(c),
        demo: {},
      },
      {
        id: 'break',
        text: (u) => `Weaken the inversion until the cloud breaks through and climbs above ${fmtAlt(9000, u)}.`,
        check: (c) => c.cloud.type !== 'none' && c.zM > 9000,
        demo: { inversionStrengthC: 0.5 },
      },
    ],
    debrief:
      'Same heat, same moisture — a small cumulus one moment and a storm-sized tower the next. The only thing that changed was the lid. A strong inversion keeps weather quiet however humid it is below. A weak one can hold all morning and then give way.',
    skyTip: 'Cloud tops all flattened at one height, or a sharp top to the haze, show you an inversion. If towers start punching through it in the afternoon, the lid is breaking.',
    quiz: {
      question: 'It is hot and very humid, but the cumulus stay small and flat-topped all day. The most likely reason is…',
      options: ['there is not enough moisture', 'an inversion aloft is capping them', 'the pressure is too low'],
      correct: 1,
      because: 'Moisture and heat are present; what is missing is a way through the warm layer aloft.',
    },
  },
  {
    id: 'grow-a-storm',
    title: 'Grow a thunderstorm',
    concept: 'Deep storms need three things together: moisture, instability, and something to start the air rising.',
    intro: [
      'You now have every ingredient. Moisture supplies the latent heat. An unstable atmosphere lets the heated cloud keep rising. Surface heating gives it the first push.',
      'This is a mild, fairly dry day and nothing much is happening. Change the surface air, the heating and the stability until the cloud grows all the way to the tropopause — the top of the weather layer — where it has to spread sideways into an anvil.',
    ],
    start: make({ ...SUNNY_DAY, tempC: 26, dewPointC: 14, heatingExcessC: 0.5, lowLevelLapse: 9, inversionBaseKm: 1.3, inversionStrengthC: 1, lapseRate: 5.2, rhLow: 70, rhMid: 50, rhHigh: 40, tropopauseKm: 15 }),
    controls: ['temp', 'dewPoint', 'heating', 'lapse'],
    locked: ['rh'],
    goals: [
      {
        id: 'cumulus',
        text: () => 'Get any buoyant cloud to form.',
        check: (c) => c.cloud.type !== 'none' && c.cloud.convective,
        demo: { tempC: 30, dewPointC: 22, heatingExcessC: 2 },
      },
      {
        id: 'towering',
        text: (u) => `Grow it into a towering cumulus at least ${fmtAlt(3000, u)} deep.`,
        check: (c) => c.cloud.convective && c.cloud.depthM >= 3000,
        demo: { tempC: 31, dewPointC: 23, heatingExcessC: 2, lapseRate: 6 },
      },
      {
        id: 'cb',
        text: () => 'Push it to the tropopause: a cumulonimbus with an anvil.',
        check: (c) => c.cloud.type === 'cumulonimbus' && c.cloud.anvil,
        demo: { tempC: 32, dewPointC: 24, heatingExcessC: 2, lapseRate: 6.4 },
      },
    ],
    debrief:
      'The storm stopped at the tropopause because the stratosphere above it is one enormous inversion. With nowhere to go, the rising air spread out flat. Take away any one ingredient — dry the air, stabilise it, or remove the heating — and the storm does not happen. (SkyLab does not yet model rain, lightning or gusts.)',
    skyTip: 'An anvil is a storm that has reached the top of the weather layer. It spreads downwind, so the anvil often arrives overhead well before the storm itself — an early warning at sea.',
    quiz: {
      question: 'Which change would most likely prevent this thunderstorm?',
      options: ['A much lower dew point', 'A slightly lower sea-level pressure', 'A wind from a different direction'],
      correct: 0,
      because: 'Less water vapor means a higher cloud base and far less latent heat, so the cloud loses its fuel.',
    },
  },
  {
    id: 'read-the-sky',
    title: 'Read the sky',
    concept: 'Every cloud is a message about the air it formed in. Now run it backwards: make the air that makes the cloud.',
    intro: [
      'This is the final level. All the controls are unlocked, including moisture aloft, the tropopause and wind. Build the atmosphere that produces each of these four skies, in any order.',
      'If you get stuck, think about what each one needs: how humid, how stable, how it is lifted, and whether there is a lid.',
    ],
    start: make({}),
    controls: 'all',
    goals: [
      {
        id: 'fog',
        text: () => 'Fog — cloud on the surface.',
        check: (c) => c.cloud.type === 'fog' || (c.model.surfaceRh >= 99.5 && c.zM < 400),
        demo: preset('coastal-fog'),
      },
      {
        id: 'cumulus',
        text: () => 'Fair-weather cumulus — small, buoyant, rising on its own (Buoyant mode).',
        check: (c) => c.cloud.type === 'cumulus' && c.scenario.liftMode === 'buoyant' && atTop(c),
        demo: preset('fair-weather-cumulus'),
      },
      {
        id: 'stratocumulus',
        text: () => 'Stratocumulus — a lumpy sheet spread out under a lid, in moist air.',
        check: (c) => c.cloud.type === 'stratocumulus' && atTop(c),
        demo: preset('stratocumulus'),
      },
      {
        id: 'cumulonimbus',
        text: () => 'Cumulonimbus with an anvil.',
        check: (c) => c.cloud.type === 'cumulonimbus' && c.cloud.anvil,
        demo: preset('deep-convection'),
      },
    ],
    debrief:
      'You can now read a sky in terms of causes. Fog: air cooled to its dew point. Small cumulus: thermals under a lid in dryish air. Stratocumulus: the same lid, but moist air that spreads out. Cumulonimbus: moisture, instability and a trigger with no lid until the tropopause. The Free Lab is yours for experiments of your own.',
    skyTip: 'Before you sail, look up and ask: how high are the bases, how tall are the tops, are they growing or flattening, and what is stopping them?',
    quiz: {
      question: 'Small cumulus in the morning are noticeably taller each time you look, with hard, bulging tops. You should expect…',
      options: ['fog by afternoon', 'steadily improving weather', 'possible showers or thunderstorms later'],
      correct: 2,
      because: 'Growing towers with crisp tops mean an unstable atmosphere with no effective lid — the ingredients for deep convection.',
    },
  },
]

/** Evaluate every goal of a level against the current state (question goals are always false here). */
export function evaluateGoals(level: Level, scenario: Scenario, zM: number, model: ModelResult = runModel(scenario)): boolean[] {
  const ctx = goalContext(scenario, zM, model)
  return level.goals.map((g) => (g.ask ? false : g.check(ctx)))
}

export function goalContext(scenario: Scenario, zM: number, model: ModelResult = runModel(scenario)): GoalContext {
  const z = Math.min(zM, model.targetTopM)
  return {
    scenario, model, zM: z,
    parcel: parcelAt(model, z),
    cloud: cloudAt(model, z),
    finalCloud: cloudAt(model, model.targetTopM),
  }
}
