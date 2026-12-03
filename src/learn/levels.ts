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

/** Text that may depend on the learner's units: plain, or a function of the unit system. */
export type Words = string | ((u: UnitSystem) => string)
export const say = (w: Words, u: UnitSystem): string => (typeof w === 'function' ? w(u) : w)
/** The same sentence written for °F and feet, and for °C and metres. */
export const byUnits = (us: string, metric: string): Words => (u) => (u === 'us' ? us : metric)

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
  ask?: { options: Words[]; correct: number; because: Words }
  /**
   * A fresh situation for this challenge, laid over the level's start when the
   * learner presses Start. Without one, the challenge carries on from the
   * learner's current settings.
   */
  setup?: Partial<Scenario>
  /** Extra controls the learner may use during this challenge only (locked ones are freed). */
  controls?: ControlKey[]
  /** Hide the recipe checklist during this challenge (for example, when the task is to clear the cloud). */
  hideRecipe?: boolean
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
  question: Words
  options: Words[]
  correct: number
  because: Words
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
  /** Explains something the learner will see happen while playing the level, offered beside the challenges. */
  why?: Why
}

/** A question the learner is likely to ask while playing, and its answer. */
export interface Why {
  question: Words
  answer: Words[]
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
      {
        id: 'blue-thermal',
        setup: { dewPointC: 16, heatingExcessC: 0 },
        text: (u) => `A drier day, so the cloud base is higher. Launch a thermal that climbs at least ${fmtAlt(300, u)} but never makes a cloud. Glider pilots call it a blue thermal.`,
        check: (c) => atTop(c) && c.zM >= 300 && c.cloud.type === 'none',
        demo: { heatingExcessC: 0.7 },
        hints: [
          'Add only a little heating, then press Play. Too much and a cloud forms; too little and the parcel barely leaves the ground.',
          'Try about 1–1.5 °F (0.5–0.8 °C).',
        ],
      },
      {
        id: 'dry-cloud',
        text: () => 'Same dry day. Now add just enough heat for the thermal to reach its cloud base and make a cloud.',
        check: (c) => c.cloud.type !== 'none',
        demo: { heatingExcessC: 1.2 },
        hints: [
          'Raise the heating a little at a time and press Play after each change.',
          'About 2 °F (1 °C) is enough here: roughly four times what the humid day needed.',
        ],
      },
      {
        id: 'hazy',
        setup: { lowLevelLapse: 8, heatingExcessC: 0 },
        text: () => 'A hazy, muggy afternoon. The air higher up is warmer than usual, so a rising parcel stays lighter than its surroundings for less of its climb. Make a cloud anyway.',
        check: (c) => c.cloud.type !== 'none',
        demo: { heatingExcessC: 1.6 },
        hints: [
          'The parcel only keeps rising while it is lighter than the air around it. Here that air is warmer aloft, so the parcel needs a bigger head start.',
          'Try about 3 °F (1.6 °C) of heating, then press Play.',
        ],
      },
    ],
    debrief:
      'You added heat, nothing else. The warmed parcel became less dense than its surroundings, so it rose by itself. As it climbed it cooled, and partway up the invisible water vapor inside it turned into droplets — a cloud. On a drier day the same thermal can rise without ever making a cloud, and when the air around it is warmer aloft it needs a bigger head start. The next levels take that journey apart one step at a time.',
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
      {
        id: 'sink',
        text: (u) => `Now let it sink. Lower the parcel until it has warmed back up to ${fmtTemp(15, u, 0)} or more.`,
        check: (c) => c.parcel.tempC >= 15,
        demo: { liftHeightKm: 1 },
        hints: [
          'Move “Parcel lifting height” back to the left. Sinking air is squeezed by the rising pressure, and squeezing warms it at the same rate it cooled.',
          'About 1 km (3,000–3,300 ft) up, it is back to 15 °C (59 °F).',
        ],
      },
      {
        id: 'hot-freeze',
        setup: { tempC: 35, liftHeightKm: 0 },
        text: (u) => `A scorching day: the parcel sets off at ${fmtTemp(35, u, 0)}. Lift it until it reaches freezing again. Does it need to go higher or lower than before?`,
        check: (c) => c.parcel.tempC <= 0,
        demo: { liftHeightKm: 3.7 },
        hints: [
          'It cools at the same rate as before, but it starts 10 °C (18 °F) warmer, so it has further to go.',
          'Freezing comes at about 3.6 km (12,000 ft).',
        ],
      },
      {
        id: 'rule',
        text: (u) => `Put the rule to work: rising air cools about ${u === 'us' ? '5.4 °F per 1,000 ft' : '9.8 °C per km'}. Set the parcel where it is ${fmtTempDelta(20, u, 0)} colder than when it set off (give or take ${fmtTempDelta(1, u, 0)}).`,
        check: (c) => c.zM > 0 && Math.abs(c.model.parcelStartTempC - c.parcel.tempC - 20) <= 1,
        demo: { liftHeightKm: 2.05 },
        hints: [
          'Work out the height first, then check the parcel temperature in the live calculations: 20 °C of cooling is about 2 km (36 °F is about 6,600 ft).',
          'Between 2.0 and 2.1 km (6,500–7,000 ft).',
        ],
      },
    ],
    debrief:
      'The parcel left the ground at a warm 25 °C and reached freezing about 2.5 km up, purely by expanding. Brought back down, it warmed again as the higher pressure squeezed it. Starting at 35 °C it had to climb about 3.6 km to freeze: the same rate of cooling, just further to go. This dependable cooling, about 10 °C per kilometre, is the engine behind every cloud: lift air far enough and it gets cold enough to make one.',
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
      {
        id: 'warm-again',
        text: () => 'Now warm the air back up until relative humidity is below 50%, still without adding or removing any water.',
        check: (c) => c.model.surfaceRh < 50,
        demo: { tempC: 30 },
        hints: [
          'Move the Temperature slider back to the right. Warmer air has more room, so the same water fills a smaller fraction of it.',
          'Around 86 °F (30 °C) does it.',
        ],
      },
      {
        id: 'three-quarters',
        text: () => 'Now make the air about three-quarters full: relative humidity between 72% and 78%.',
        check: (c) => c.model.surfaceRh >= 72 && c.model.surfaceRh <= 78,
        demo: { tempC: 22.7 },
        hints: [
          'Cool it slowly from where it is and watch the relative humidity box.',
          'About 4–5 °C (8–9 °F) above the dew point.',
        ],
      },
      {
        id: 'desert',
        setup: { tempC: 35, dewPointC: 5 },
        text: (u) => `Desert-dry air: ${fmtTemp(35, u, 0)} with a dew point of only ${fmtTemp(5, u, 0)}. Can even this air make fog? Cool it until it saturates.`,
        check: (c) => c.model.surfaceRh >= 99.5,
        demo: { tempC: 5 },
        hints: [
          'Keep moving the Temperature slider left. It is a long way, but the dew point tells you exactly where it ends.',
          'The air saturates when the temperature reaches the dew point: 41 °F (5 °C).',
        ],
      },
    ],
    debrief:
      'The amount of water never changed, yet humidity climbed from about 49% to 100% just because the air cooled, and fell again when it warmed. At the dew point the air was full, the surplus vapor condensed into droplets, and fog formed. Even desert air saturates if it is cooled to its dew point; it just has a long way to go. Fog is simply a cloud whose base is on the ground.',
    skyTip: 'When the air temperature and dew point in a forecast are within a degree or two, expect fog, mist or very low cloud — common over the Gulf when warm moist air crosses cooler water.',
    quiz: {
      question: (u) => `The temperature is ${fmtTemp(20, u, 0)} and the dew point is ${fmtTemp(19, u, 0)}. The air is…`,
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
      'What sets the height is the gap: how far the air temperature is above the dew point. Rule of thumb: every °F of gap puts the cloud base about 230 ft higher (every °C, about 125 m).',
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
      {
        id: 'aim',
        text: (u) => `Use the rule of thumb to aim: put the cloud base at ${fmtAlt(1500, u)}, give or take ${fmtAlt(120, u)}.`,
        check: (c) => c.cloud.type !== 'none' && c.model.lclM !== null && Math.abs(c.model.lclM - 1500) <= 120,
        demo: { dewPointC: 16 },
        hints: [
          'Each °C between the temperature and the dew point puts the cloud base about 125 m higher (each °F, about 230 ft). 1,500 m (4,900 ft) needs the dew point about 12 °C (22 °F) below the temperature.',
          'With the air at 82 °F (28 °C), set the dew point near 61 °F (16 °C).',
        ],
      },
      {
        id: 'gap',
        setup: { tempC: 18, dewPointC: 14 },
        text: (u) => `A cooler, damp morning: the air is ${fmtTemp(18, u, 0)} and the dew point ${fmtTemp(14, u, 0)}. Put the cloud base at ${fmtAlt(1500, u)} again (give or take ${fmtAlt(120, u)}). Last time a dew point of about ${fmtTemp(16, u, 0)} did it. Does that same dew point work this morning, or do you need the same gap between the air temperature and the dew point?`,
        check: (c) => c.cloud.type !== 'none' && c.model.lclM !== null && Math.abs(c.model.lclM - 1500) <= 120,
        demo: { dewPointC: 6 },
        hints: [
          'The same height needs the same gap between temperature and dew point, about 12 °C (22 °F), whatever the temperature.',
          'With the air at 64 °F (18 °C), set the dew point near 43 °F (6 °C).',
        ],
      },
      {
        id: 'lift-it',
        setup: { dewPointC: 13, liftHeightKm: 1 },
        text: (u) => `This air is pushed up only ${fmtAlt(1000, u)}, and no cloud has formed. Without adding any water vapor, make a cloud appear.`,
        check: (c) => c.cloud.type !== 'none' && c.model.lclM !== null && c.model.lclM > 1700,
        demo: { liftHeightKm: 2.2 },
        hints: [
          'The cloud base is the height where lifted air reaches its dew point. If the air never gets that high, there is no cloud.',
          'Raise “Parcel lifting height” above the dashed cloud-base line, at about 1.9 km (6,100 ft).',
        ],
      },
    ],
    why: {
      question: 'Why does the cloud switch between puffy heaps and a flat sheet?',
      // Kept simple on purpose; the full lesson, with numbers, is in “Pushed, or floating?”.
      answer: [
        'The parcel cools as it is pushed up, and it cools faster than the air around it. So the higher it has to go before it makes a cloud, the colder it is than the air around it by then.',
        'Damp air, with the temperature close to the dew point: the parcel starts making a cloud low down, before it has had time to get much colder than the air around it. Turning water vapor into cloud droplets gives off a little heat. That makes the parcel warmer, and so lighter, than the air around it, so it keeps rising on its own, like a hot-air balloon. Many parcels bubbling up like this make puffy heaps.',
        'Drier air, with the temperature well above the dew point: the parcel has to climb much higher before it makes a cloud, and by then it is already colder, and so heavier, than the air around it. It only goes up because it is being pushed. The push lifts the parcel and all the air like it together, like lifting a blanket, so it all turns to cloud at once: one flat sheet across the sky.',
        'The full story, with numbers, is in Shaping clouds: “Pushed, or floating?”.',
      ],
    },
    debrief:
      'Cloud base depends on the gap between temperature and dew point, not on either number alone: a 12 °C gap put the base near 1,500 m on a hot day and a cool one alike. A handy rule: about 125 m of height for every °C of gap (roughly 230 ft per °F). The gap also set the cloud’s shape: air that reached its cloud base still warmer than its surroundings bubbled up into puffy cumulus, and air that arrived colder rose only as far as it was pushed and spread into a flat sheet. And however low the base, no cloud forms until something lifts the air that far.',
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
      {
        id: 'q-rate',
        text: (u) => `Hold the parcel about ${u === 'us' ? '10,000 ft' : '3 km'} up, inside the cloud, and read “Parcel cooling rate here” under “Live numbers” (the box on the right, or below the picture on a phone). About how fast is it cooling?`,
        check: () => false,
        demo: {},
        ask: {
          options: [
            byUnits('About 5.4 °F per 1,000 ft, the same as clear air', 'About 10 °C per km, the same as clear air'),
            byUnits('About 2.2–2.7 °F per 1,000 ft, less than half as fast', 'About 4–5 °C per km, less than half as fast'),
            'It is not cooling at all',
          ],
          correct: 1,
          because: byUnits(
            'Below the cloud base it cooled at the dry rate, 5.4 °F per 1,000 ft. Inside the cloud, latent heat from condensation makes up for more than half of that.',
            'Below the cloud base it cooled at the dry rate, 9.8 °C per km. Inside the cloud, latent heat from condensation makes up for more than half of that.',
          ),
        },
      },
      {
        id: 'drier',
        setup: { dewPointC: 14, liftHeightKm: 0 },
        text: (u) => `Drier air: dew point ${fmtTemp(14, u, 0)}. Lift it until the cloudy parcel is again ${fmtTempDelta(10, u, 0)} warmer than its dry twin. Does it take more lifting, or less?`,
        check: (c) => c.parcel.tempC - c.parcel.dryParcelTempC >= 10,
        demo: { liftHeightKm: 4.5 },
        hints: [
          'Drier air has to rise further before it condenses, and it has less vapor to give up, so the latent heat builds more slowly.',
          'Lift to about 4.5 km (15,000 ft).',
        ],
      },
      {
        id: 'cold',
        setup: { tempC: 5, dewPointC: 3, liftHeightKm: 0 },
        text: (u) => `Cold winter air: ${fmtTemp(5, u, 0)} and nearly saturated, but cold air holds very little water. Lift it until it is ${fmtTempDelta(10, u, 0)} warmer than its dry twin, and watch its cooling rate on the way.`,
        check: (c) => c.parcel.tempC - c.parcel.dryParcelTempC >= 10,
        demo: { liftHeightKm: 5.2 },
        hints: [
          'Inside this cloud the cooling rate is about 6–7 °C per km (3.5 °F per 1,000 ft), much closer to the dry rate: there is little vapor to release heat.',
          'Lift to about 5 km (16,500 ft).',
        ],
      },
    ],
    debrief:
      'Below cloud base the parcel cooled at the dry rate, about 9.8 °C per km. Inside the cloud that roughly halved, because condensation kept releasing heat. Drier air and colder air have less vapor to give up, so their cloudy parcels gained less and had to climb much further. That extra warmth is what makes cloudy air buoyant: it is the fuel of every thunderstorm, and of hurricanes too, which is why both grow in warm, humid air.',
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
      {
        id: 'neutral',
        text: (u) => `Find the balance point: a lapse rate where the parcel is the same temperature as the air around it (within ${fmtTempDelta(0.8, u, 1)}).`,
        check: (c) => atTop(c) && c.zM > 2500 && Math.abs(c.parcel.virtualExcessC) <= 0.8,
        demo: { lapseRate: 6.4 },
        hints: [
          'It lies between the stable and unstable settings you just found. Move the slider in small steps and watch the parcel’s colour and the Buoyancy read-out.',
          'Around 6.4 °C/km (3.5 °F per 1,000 ft).',
        ],
      },
      {
        id: 'dry',
        setup: { dewPointC: 0, liftHeightKm: 3.5, lapseRate: 6.5 },
        text: () => 'This parcel is dry: no cloud, so no latent heat. Make it lighter than the air around it (orange). How steep does the lapse rate have to be?',
        check: (c) => atTop(c) && c.zM > 3000 && !c.parcel.saturated && c.parcel.virtualExcessC > NEUTRAL_BAND_C,
        demo: { lapseRate: 10 },
        hints: [
          'A dry parcel cools 9.8 °C every km (5.4 °F per 1,000 ft). To end up warmer than its surroundings, the surroundings must cool even faster.',
          'Push the slider all the way to the right.',
        ],
      },
      {
        id: 'high-stable',
        setup: { liftHeightKm: 6, lapseRate: 7.5 },
        text: (u) => `Higher up: the parcel is now ${fmtAlt(6000, u)} up, deep inside a tall, buoyant cloud. Make the air around it stable at this height, with the parcel at least ${fmtTempDelta(2, u, 0)} colder than its surroundings.`,
        check: (c) => atTop(c) && c.zM > 5500 && c.parcel.virtualExcessC <= -2,
        demo: { lapseRate: 5.2 },
        hints: [
          'The rule is the same at every height: surroundings that cool slowly with height leave the parcel colder than them.',
          'Try about 5.2 °C/km (2.9 °F per 1,000 ft) or less.',
        ],
      },
    ],
    debrief:
      'The parcel did exactly the same thing every time. Only the surrounding air changed. On the graph, wherever the orange parcel line is to the right of the blue environment line the parcel is warmer and buoyant. A cloudy parcel, warmed by latent heat, tipped over at about 6.4 °C per km; a dry one needed the surroundings to cool faster than 9.8 °C per km. That is why moist air is so much easier to upset. Stable air gives flat, layered cloud; unstable air gives towers.',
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
      {
        id: 'moist',
        setup: { dewPointC: 25, liftMode: 'buoyant', liftHeightKm: 0 },
        text: (u) => `Muggier air: dew point ${fmtTemp(25, u, 0)}. Switch to Forced and push it up until it can carry on by itself. Do you have to push it as far as before?`,
        check: (c) => c.scenario.liftMode === 'forced' && c.parcel.saturated && c.parcel.virtualExcessC > NEUTRAL_BAND_C,
        demo: { liftMode: 'forced', liftHeightKm: 1.4 },
        hints: [
          'A lower cloud base means latent heat starts sooner, so the parcel turns buoyant lower down.',
          'It turns orange at about 1.1–1.2 km (3,600–4,000 ft).',
        ],
      },
      {
        id: 'dry',
        setup: { dewPointC: 18, liftMode: 'buoyant', liftHeightKm: 0 },
        text: (u) => `Drier air: dew point ${fmtTemp(18, u, 0)}. Find where this parcel takes off.`,
        check: (c) => c.scenario.liftMode === 'forced' && c.parcel.saturated && c.parcel.virtualExcessC > NEUTRAL_BAND_C,
        demo: { liftMode: 'forced', liftHeightKm: 4.3 },
        hints: [
          'The cloud base is higher and the latent heat arrives later, so it needs a much bigger push.',
          'It turns orange at about 4 km (13,000 ft).',
        ],
      },
      {
        id: 'q-stable',
        setup: { lapseRate: 5, liftMode: 'forced', liftHeightKm: 2 },
        text: () => 'A stable day: the surrounding air cools slowly with height. Push this parcel as high as you like. Does it ever carry on by itself?',
        check: () => false,
        demo: {},
        ask: {
          options: [
            'Yes, as soon as it is inside the cloud',
            byUnits('Yes, once it is above about 20,000 ft', 'Yes, once it is above about 6 km'),
            'No: it stays heavier than its surroundings all the way up, so the cloud lasts only while something pushes',
          ],
          correct: 2,
          because: 'In stable air even latent heat cannot make the parcel warmer than its surroundings. Forced lifting still makes cloud — flat layers such as stratus — but stop the push and the cloud dies.',
        },
      },
    ],
    why: {
      question: 'Why does pushed-up air make puffy heaps on some days and a flat sheet on others?',
      answer: [
        byUnits(
          'Below its cloud base, the parcel cools at the dry rate: 5.4 °F per 1,000 ft. The air around it in this level cools by only 3.6 °F per 1,000 ft. So for every 1,000 ft the parcel is pushed up before it makes a cloud, it falls about 1.8 °F further behind the air around it: colder, so heavier.',
          'Below its cloud base, the parcel cools at the dry rate: 9.8 °C per km. The air around it in this level cools by only 6.5 °C per km. So for every kilometre the parcel is pushed up before it makes a cloud, it falls about 3.3 °C further behind the air around it: colder, so heavier.',
        ),
        byUnits(
          'Once the parcel reaches its cloud base, condensing water gives off heat (see “The hidden heat”), and it cools only about 2–3 °F per 1,000 ft. Now it cools more slowly than the air around it and starts to catch up. Where it catches up and turns warmer, it no longer needs the push and takes off on its own. That height is the level of free convection.',
          'Once the parcel reaches its cloud base, condensing water gives off heat (see “The hidden heat”), and it cools only about 4–5 °C per km. Now it cools more slowly than the air around it and starts to catch up. Where it catches up and turns warmer, it no longer needs the push and takes off on its own. That height is the level of free convection.',
        ),
        byUnits(
          'So it all depends on how far behind the parcel is when it starts making a cloud. That is set by how far the dew point is below the air temperature (86 °F here):',
          'So it all depends on how far behind the parcel is when it starts making a cloud. That is set by how far the dew point is below the air temperature (30 °C here):',
        ),
        byUnits(
          '• Dew point 77 °F, 9 °F below the air: cloud base 2,100 ft, where the parcel is 2.6 °F colder than the air around it. It takes off at about 3,600 ft.',
          '• Dew point 25 °C, 5 °C below the air: cloud base 640 m, where the parcel is 1.4 °C colder than the air around it. It takes off at about 1,100 m.',
        ),
        byUnits(
          '• Dew point 72 °F, 14 °F below the air: base 3,300 ft, 5.2 °F colder, takes off at about 6,900 ft.',
          '• Dew point 22 °C, 8 °C below the air: base 1,010 m, 2.9 °C colder, takes off at about 2,100 m.',
        ),
        byUnits(
          '• Dew point 64 °F, 22 °F below the air: base 4,900 ft, 8.5 °F colder, takes off only at about 12,700 ft.',
          '• Dew point 18 °C, 12 °C below the air: base 1,510 m, 4.7 °C colder, takes off only at about 3,900 m.',
        ),
        byUnits(
          '• Dew point 61 °F or lower: the parcel falls so far behind it never catches up.',
          '• Dew point 16 °C or lower: the parcel falls so far behind it never catches up.',
        ),
        'A parcel that takes off rises on its own, like a bubble, and many such bubbles build puffy cumulus that can tower upward. A parcel that never takes off rises only as far as it is pushed. The push lifts the parcel and all the air like it together, so it all turns to cloud at once: a flat sheet (stratus). Stop the push and the sheet stops growing.',
        'Two more things change where the parcel takes off. When the air around it cools faster with height (the unstable air from “Stable or unstable?”), the parcel catches up sooner. And warm air carries more water, so the parcel gives off more heat when it condenses. That is why, in “Where the cloud begins”, the switch from heaps to a sheet came with the dew point closer to the temperature on the cool morning.',
      ],
    },
    debrief:
      'Low down, the parcel was a reluctant passenger. Once inside the cloud, latent heat slowed its cooling until it became warmer than the air around it. That height is the level of free convection. Below it air must be pushed; above it, it runs away upward by itself. Moist air reached it after a short push, drier air only after a long one, and in stable air no push was ever enough. A lot of weather forecasting is working out whether anything will give that push.',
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
      {
        id: 'shallow',
        text: (u) => `Put a lid back on, low down: cap the cloud so it is less than ${fmtAlt(500, u)} deep.`,
        check: (c) => atTop(c) && c.cloud.type !== 'none' && c.cloud.cappedByInversion && c.cloud.depthM < 500,
        demo: { inversionBaseKm: 1.5, inversionStrengthC: 12 },
        hints: [
          'Lower “Inversion base altitude” to just above the dashed cloud-base line, and make the inversion strong again. Then press Replay.',
          'Base about 4,900 ft (1.5 km), strength 22 °F (12 °C).',
        ],
      },
      {
        id: 'haze',
        text: () => 'Now lower the lid below the cloud base. The thermals still rise, but they stop before they can make cloud: only haze is left.',
        check: (c) => atTop(c) && c.zM > 300 && c.cloud.type === 'none' && c.model.env.inversion !== null && c.model.env.inversion.baseM < (c.model.lclM ?? Infinity),
        demo: { inversionBaseKm: 1, inversionStrengthC: 12 },
        hints: [
          'Move “Inversion base altitude” below the dashed cloud-base line, then press Replay.',
          'About 3,300 ft (1 km) works.',
        ],
      },
      {
        id: 'scorcher',
        setup: { heatingExcessC: 5 },
        text: () => 'A scorching afternoon: the thermals are much stronger, and even the strongest lid at this height no longer holds. Find a way to hold the cloud down with the lid.',
        check: (c) => atTop(c) && c.cloud.type !== 'none' && c.cloud.cappedByInversion,
        demo: { inversionBaseKm: 2.2 },
        hints: [
          'The strength is already at its maximum. What else can you change about the lid?',
          'Lower the inversion base a little, to about 7,200 ft (2.2 km), so the thermals have less room to gather speed.',
        ],
      },
    ],
    debrief:
      'Same heat, same moisture — a small cumulus one moment and a storm-sized tower the next. The only thing that changed was the lid. Where it sits matters as much as how strong it is: low down it keeps cloud shallow, below the cloud base it leaves only haze, and on a scorching day only a lower lid held. A strong inversion keeps weather quiet however humid it is below. A weak one can hold all morning and then give way.',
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
      {
        id: 'dry-day',
        setup: { tempC: 32, dewPointC: 18, heatingExcessC: 2, lapseRate: 6.4 },
        text: () => 'Take one ingredient away: a hot, unstable afternoon, but dry air. Put the storm back.',
        check: (c) => c.cloud.type === 'cumulonimbus' && c.cloud.anvil,
        demo: { dewPointC: 24 },
        hints: [
          'Which line of the recipe is unticked?',
          'Raise the dew point to about 75 °F (24 °C).',
        ],
      },
      {
        id: 'stable-day',
        setup: { tempC: 32, dewPointC: 24, heatingExcessC: 2, lapseRate: 4.5 },
        text: () => 'Another one gone: hot and humid, but stable. The tower stalls halfway up. Put the storm back.',
        check: (c) => c.cloud.type === 'cumulonimbus' && c.cloud.anvil,
        demo: { lapseRate: 6.4 },
        hints: [
          'The surroundings cool too slowly with height, so the cloudy parcel stops being buoyant.',
          'Raise the lapse rate to about 3.5 °F per 1,000 ft (6.4 °C/km).',
        ],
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
      'This is the final level. All the controls are unlocked, including moisture aloft, the tropopause and wind. Build the atmosphere that produces each of these five skies, one after another.',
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
        id: 'stratus',
        text: () => 'Stratus — a flat, grey low layer, pushed up in stable air (Forced mode).',
        check: (c) => c.cloud.type === 'stratus' && c.scenario.liftMode === 'forced' && atTop(c),
        demo: { lapseRate: 4.5, liftHeightKm: 1.5 },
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
      'You can now read a sky in terms of causes. Fog: air cooled to its dew point. Stratus: stable air pushed up to a low cloud base. Small cumulus: thermals under a lid in dryish air. Stratocumulus: the same lid, but moist air that spreads out. Cumulonimbus: moisture, instability and a trigger with no lid until the tropopause. The Free Lab is yours for experiments of your own.',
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
