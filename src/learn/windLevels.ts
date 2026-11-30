/**
 * The Wind track and the "Sky + Wind" track. Same idea as the cloud levels:
 * one new idea per level, goals checked against the wind physics module.
 */
import { cloudAt, runModel } from '../physics/model'
import {
  coastalBreeze, coldFrontState, evaporativeCoolingC, GALVESTON_LATITUDE, pressureWind, stormOutflow,
  type BreezeResult, type FrontState, type OutflowResult, type PressureWindResult, type Surface,
} from '../physics/wind'
import { DEFAULT_SCENARIO } from '../scenario/constraints'
import { fmtTempDelta, fmtWindSpeed, type UnitSystem, type WindUnit } from '../ui/format'
import type { Quiz } from './levels'

export type WindScene = 'pressure' | 'breeze' | 'front' | 'outflow' | 'storm'

export interface WindState {
  // Pressure map
  dpHpa: number
  distanceKm: number
  /** Compass bearing from the boat toward the low. */
  lowBearingDeg: number
  latitudeDeg: number
  surface: Surface
  // Coastal breeze
  landTempC: number
  seaTempC: number
  gradientOnshoreKt: number
  dewPointC: number
  // Cold front
  frontHour: number
  frontStrength: number
  // Storm outflow
  coldPoolC: number
  stormDistanceKm: number
  outflowMinutes: number
  // Storm built from the cloud model
  airTempC: number
  airDewC: number
}

export const DEFAULT_WIND_STATE: WindState = {
  dpHpa: 4, distanceKm: 500, lowBearingDeg: 0, latitudeDeg: GALVESTON_LATITUDE, surface: 'sea',
  landTempC: 28, seaTempC: 28, gradientOnshoreKt: 0, dewPointC: 18,
  frontHour: -11, frontStrength: 2,
  coldPoolC: 4, stormDistanceKm: 12, outflowMinutes: 0,
  airTempC: 27, airDewC: 15,
}

export type WindControlKey = Exclude<keyof WindState, 'latitudeDeg'>

export interface WindResult {
  state: WindState
  pressure: PressureWindResult
  breeze: BreezeResult
  front: FrontState
  outflow: OutflowResult
  /** Storm diagnosed by the cloud model (scene "storm" only). */
  storm: { exists: boolean; cloudName: string; coolingC: number; cloudBaseM: number }
}

/** Does the cloud model grow a thunderstorm from this surface air? */
export function stormFromAir(tempC: number, dewC: number): WindResult['storm'] {
  const model = runModel({
    ...DEFAULT_SCENARIO,
    tempC, dewPointC: Math.min(dewC, tempC), liftMode: 'buoyant', heatingExcessC: 2, lapseRate: 6.4,
    inversionEnabled: true, inversionBaseKm: 1.3, inversionStrengthC: 1, lowLevelLapseLinked: false, lowLevelLapse: 9,
    rhLow: 70, rhMid: 55, rhHigh: 40, tropopauseKm: 15,
  })
  const cloud = cloudAt(model, model.targetTopM)
  const exists = cloud.type === 'cumulonimbus'
  return {
    exists,
    cloudName: cloud.name,
    // Rain falling into the air below the cloud cools it toward its wet-bulb temperature.
    coolingC: exists ? evaporativeCoolingC(tempC, dewC) : 0,
    cloudBaseM: model.lclM ?? 0,
  }
}

export function computeWind(state: WindState, scene: WindScene): WindResult {
  const storm = scene === 'storm' ? stormFromAir(state.airTempC, state.airDewC) : { exists: false, cloudName: '', coolingC: 0, cloudBaseM: 0 }
  return {
    state,
    pressure: pressureWind(state),
    breeze: coastalBreeze(state),
    front: coldFrontState(state.frontHour, state.frontStrength),
    outflow: stormOutflow({
      coldPoolC: scene === 'storm' ? storm.coolingC : state.coldPoolC,
      distanceKm: state.stormDistanceKm,
      minutes: state.outflowMinutes,
      airTempC: scene === 'storm' ? state.airTempC : 28,
    }),
    storm,
  }
}

export interface WindGoal {
  id: string
  text: (u: UnitSystem, w: WindUnit) => string
  check: (r: WindResult) => boolean
  demo: Partial<WindState>
  /** A question goal: completed by choosing the right answer instead of by the model. */
  ask?: { options: string[]; correct: number; because: string }
  hints?: string[]
  /** Scene and state to show while this goal is the current one (question goals). */
  show?: { scene: WindScene; state: Partial<WindState> }
}

export interface WindLevel {
  id: string
  title: string
  concept: string
  intro: string[]
  scene: WindScene
  start: WindState
  controls: WindControlKey[]
  goals: WindGoal[]
  debrief: string
  skyTip: string
  quiz: Quiz
}

const make = (o: Partial<WindState>): WindState => ({ ...DEFAULT_WIND_STATE, ...o })
/** Smallest angle between two compass directions, degrees. */
export const angleBetween = (a: number, b: number): number => Math.abs(((a - b + 540) % 360) - 180)
const spd = (kt: number, w: WindUnit): string => fmtWindSpeed(kt, w)

export const WIND_LEVELS: WindLevel[] = [
  {
    id: 'w-pressure-makes-wind',
    title: 'Pressure makes wind',
    concept: 'Wind is air being pushed from higher pressure toward lower pressure. The steeper the difference, the stronger the wind.',
    intro: [
      'Air pressure is the weight of the air above you, and it is never quite the same in two places. Where it is higher, air is squeezed outward toward where it is lower. That push is the only thing that ever starts a wind.',
      'On a weather map, lines called isobars join places with equal pressure — like height contours on a chart of a hill. What matters is not the pressure itself but how fast it changes across the map: a big difference, or the same difference packed into a short distance, makes a strong wind.',
      'Ignore which way the arrows point for now. That is the puzzle in the next level.',
    ],
    scene: 'pressure',
    start: make({ dpHpa: 0, distanceKm: 500 }),
    controls: ['dpHpa', 'distanceKm'],
    goals: [
      {
        id: 'breeze',
        text: (_u, w) => `Create a pressure difference that gives a pleasant sailing breeze of ${spd(8, w)} to ${spd(14, w)} at the boat.`,
        check: (r) => r.pressure.surface.speedKt >= 8 && r.pressure.surface.speedKt <= 14,
        demo: { dpHpa: 2.5 },
      },
      {
        id: 'gale',
        text: (_u, w) => `Now make a gale: ${spd(34, w)} or more. Try doing it by squeezing the isobars closer together.`,
        check: (r) => r.pressure.surface.speedKt >= 34,
        demo: { dpHpa: 6, distanceKm: 250 },
      },
    ],
    debrief:
      'With no pressure difference there was no wind at all. Doubling the difference doubled the wind, and so did halving the distance. That is why forecasters look at how tightly packed the isobars are: close together means strong wind, far apart means light air.',
    skyTip: 'A barometer that is changing fast means the pressure pattern is steep or moving quickly. A fall of 3 hPa or more in three hours is a classic warning of strong wind to come.',
    quiz: {
      question: 'On a weather map the isobars over your sailing area are spaced very far apart. Expect…',
      options: ['strong wind', 'light wind', 'rain'],
      correct: 1,
      because: 'Widely spaced isobars mean pressure changes slowly with distance, so there is little force to move the air.',
    },
  },
  {
    id: 'w-turning-wind',
    title: 'Why the wind turns',
    concept: 'On a spinning Earth, wind does not blow straight from high to low. It blows around them — with low pressure on your left when the wind is at your back.',
    intro: [
      'You might expect air to rush straight from high pressure into low, like water down a drain. It tries to. But the Earth is turning underneath it, and over hundreds of miles that turning swings moving air to the right in the Northern Hemisphere (the Coriolis effect).',
      'The result is that wind ends up blowing almost along the isobars, circling anticlockwise around a low and clockwise around a high. Near the surface, friction slows the air and lets it angle a little inward toward the low.',
      'That gives sailors a rule over 150 years old, Buys Ballot’s law: stand with your back to the wind and the low pressure is on your left, slightly ahead. Move the Low around your boat and watch the wind.',
    ],
    scene: 'pressure',
    start: make({ dpHpa: 5, distanceKm: 500, lowBearingDeg: 0 }),
    controls: ['lowBearingDeg'],
    goals: [
      {
        id: 'southeast',
        text: () => 'Galveston’s usual summer wind is a south-easterly. Put the Low where it must be for the wind at your boat to blow from the south-east.',
        check: (r) => angleBetween(r.pressure.surface.fromDeg, 135) <= 12,
        demo: { lowBearingDeg: 241 },
      },
      {
        id: 'norther',
        text: () => 'Now make a “norther”: wind from the north. Where is the Low this time?',
        check: (r) => angleBetween(r.pressure.surface.fromDeg, 0) <= 12,
        demo: { lowBearingDeg: 106 },
      },
    ],
    debrief:
      'For a south-easterly the low had to sit to the west-south-west; for a norther, to the east. In both cases it was on the left of someone standing with their back to the wind. Turn that around and you have a forecasting tool: feel the wind, and you know roughly where the bad weather is — and whether the wind shifting means it is passing north or south of you.',
    skyTip: 'Back to the wind, low on your left (Northern Hemisphere). If the wind then shifts clockwise over the hours (veers), the low is passing on your left-hand side; anticlockwise (backs), on your right.',
    quiz: {
      question: 'You are facing directly into the wind. The low pressure is roughly…',
      options: ['on your right', 'on your left', 'straight behind you'],
      correct: 0,
      because: 'With your back to the wind the low is on your left — so facing into it, the low is on your right.',
    },
  },
  {
    id: 'w-friction',
    title: 'The drag of the surface',
    concept: 'Friction slows the wind near the surface and bends it toward low pressure — more over land than over water.',
    intro: [
      'A thousand metres up, nothing touches the wind and it runs fast along the isobars (the blue arrow). At the surface, waves, trees and buildings drag on it. Slower air is turned less by the Earth’s rotation, so the pressure push wins a little and the surface wind (orange) angles in toward the low.',
      'Open water is smooth, so the loss is small. Land is rough, so wind over land is slower and bent further.',
      'This is also where gusts come from. A gust is a lump of that faster air from aloft mixed down to the surface. It arrives stronger and, in the Northern Hemisphere, from a direction slightly clockwise of the steady wind.',
    ],
    scene: 'pressure',
    start: make({ dpHpa: 6, distanceKm: 500, lowBearingDeg: 315, surface: 'sea' }),
    controls: ['surface', 'dpHpa'],
    goals: [
      {
        id: 'land',
        text: () => 'Move from open water to land. Watch the surface wind slow down and swing toward the Low.',
        check: (r) => r.state.surface === 'land',
        demo: { surface: 'land' },
      },
      {
        id: 'compare',
        text: (_u, w) => `Staying over land, raise the pressure difference until the surface wind is back up to ${spd(25, w)}. Note how much faster the wind aloft now is.`,
        check: (r) => r.state.surface === 'land' && r.pressure.surface.speedKt >= 25,
        demo: { surface: 'land', dpHpa: 7.5 },
      },
    ],
    debrief:
      'The same pressure pattern gave less wind over land, from a direction turned further toward the low. To get the same surface wind you needed a steeper pressure pattern — and a much faster wind overhead, ready to come down in gusts. (Real surface winds lose more speed than this simple friction model shows, especially over land.)',
    skyTip: 'Leaving a harbour, expect the wind to freshen and shift clockwise (veer) as you reach open water. In gusty conditions, each gust veers too — useful on starboard tack, awkward on port.',
    quiz: {
      question: 'A gust hits. Compared with the steady wind, in the Northern Hemisphere it usually comes from…',
      options: ['a direction a little clockwise (veered)', 'a direction a little anticlockwise (backed)', 'exactly the same direction'],
      correct: 0,
      because: 'A gust is faster air from aloft, where the wind is less affected by friction and so blows from a more clockwise direction.',
    },
  },
  {
    id: 'w-sea-breeze',
    title: 'The sea breeze',
    concept: 'Land heats faster than water. The warmed air rises, and cooler air from the sea slides in underneath.',
    intro: [
      'You already know that pressure differences make wind. The sun can build one right at the coast. By afternoon the land is hotter than the Gulf; air over the land warms, expands and rises, and pressure near the ground on the landward side drops slightly.',
      'Cooler, heavier air over the water then pushes inland beneath it. That onshore flow is the sea breeze. Higher up the air returns seaward and sinks, completing a loop a few hundred metres deep.',
      'It is a small, local wind. A strong enough large-scale wind blowing the other way can stop it reaching the coast at all.',
    ],
    scene: 'breeze',
    start: make({ landTempC: 28, seaTempC: 28, gradientOnshoreKt: 0, dewPointC: 16 }),
    controls: ['landTempC', 'gradientOnshoreKt'],
    goals: [
      {
        id: 'breeze',
        text: (_u, w) => `Heat the land until the sea breeze reaches ${spd(10, w)}.`,
        check: (r) => r.breeze.kind === 'sea-breeze' && r.breeze.netKt >= 10,
        demo: { landTempC: 33 },
      },
      {
        id: 'blocked',
        text: () => 'Now add an offshore large-scale wind strong enough to hold the sea breeze off the coast.',
        check: (r) => r.breeze.thermalKt > 5 && !r.breeze.established,
        demo: { landTempC: 33, gradientOnshoreKt: -20 },
      },
    ],
    debrief:
      'A few degrees of difference was enough for a good sailing breeze, and it grew as the land heated — which is why sea breezes start late morning, peak mid-afternoon and fade at sunset. An opposing wind did not just weaken it: beyond a point the breeze never arrived. (The breeze strength uses a density-current formula; the cut-off rule is a simplification.)',
    skyTip: 'A calm, hot, clear morning with a light offshore drift is a classic sea-breeze day. Watch for a dark line of ripples approaching from seaward, and cumulus forming over the land.',
    quiz: {
      question: 'When is a sea breeze usually strongest?',
      options: ['Just before dawn', 'Mid-afternoon', 'Around midnight'],
      correct: 1,
      because: 'It is driven by the land being hotter than the sea, and that difference peaks in mid-afternoon.',
    },
  },
  {
    id: 'w-land-breeze',
    title: 'The land breeze',
    concept: 'At night the land cools below the sea temperature and the circulation reverses — more gently.',
    intro: [
      'Water holds its heat; land does not. After sunset the ground cools quickly while the Gulf barely changes. Before dawn the land can be several degrees cooler than the water.',
      'Now the heavier air is over the land, and it drains out across the coast as an offshore land breeze. The cooled layer is shallow, so the breeze is lighter than its daytime cousin.',
    ],
    scene: 'breeze',
    start: make({ landTempC: 28, seaTempC: 28, gradientOnshoreKt: 0, dewPointC: 16 }),
    controls: ['landTempC', 'seaTempC'],
    goals: [
      {
        id: 'offshore',
        text: (_u, w) => `Cool the land until an offshore breeze of at least ${spd(5, w)} is blowing.`,
        check: (r) => r.breeze.kind === 'land-breeze' && r.breeze.netKt <= -5,
        demo: { landTempC: 23 },
      },
      {
        id: 'compare',
        text: (u) => `Now make the land warmer than the sea by ${fmtTempDelta(5, u, 0)} or more and compare the strength.`,
        check: (r) => r.breeze.deltaTC >= 5 && r.breeze.kind === 'sea-breeze',
        demo: { landTempC: 33 },
      },
    ],
    debrief:
      'The same temperature difference made a much stronger breeze by day than by night. Daytime heating stirs a deep layer of air; night-time cooling affects only a shallow one, so there is less weight of air to push. Between the two, around sunrise and sunset, there is often a calm.',
    skyTip: 'Planning a dawn departure? Expect a light offshore wind that dies mid-morning, a lull, then the onshore breeze filling in.',
    quiz: {
      question: 'Just before sunrise on a clear, quiet night, the wind at the coast is most likely…',
      options: ['a fresh onshore breeze', 'a light offshore breeze', 'a gale'],
      correct: 1,
      because: 'The land has cooled below the sea temperature overnight, so cool air drains gently seaward.',
    },
  },
  {
    id: 'w-cold-front',
    title: 'A cold front arrives',
    concept: 'A front is the edge of a different air mass. Its passage follows a recognisable order: falling pressure, a sudden wind shift, then colder, drier air.',
    intro: [
      'Lows drag boundaries with them. A cold front is the leading edge of colder, drier air pushing under the warm, humid air ahead of it — on the Texas coast, usually arriving from the north-west.',
      'This level is a conceptual demonstration: the order of events is typical, the numbers are illustrative. Use the time slider to carry your boat left to right through the front — out of the warm air and into the cold — and watch the barometer, the wind arrow, the thermometer and the sky. (In reality it is the front that moves over you; the picture just shows the two of you passing.)',
    ],
    scene: 'front',
    start: make({ frontHour: -11, frontStrength: 2 }),
    controls: ['frontHour', 'frontStrength'],
    goals: [
      {
        id: 'trough',
        text: () => 'Advance time until the pressure is at its lowest. What is the sky doing?',
        check: (r) => Math.abs(r.state.frontHour) <= 0.3,
        demo: { frontHour: 0 },
      },
      {
        id: 'behind',
        text: (u) => `Carry on until the wind has swung to the north-west or north and the air is at least ${fmtTempDelta(5, u, 0)} colder than before.`,
        check: (r) => r.state.frontHour > 0 && 25 - r.front.tempC >= 5 && (r.front.wind.fromDeg >= 300 || r.front.wind.fromDeg <= 30),
        demo: { frontHour: 4 },
      },
    ],
    debrief:
      'Ahead of the front: a warm, humid southerly, pressure falling, cloud thickening. At the front: lowest pressure, a line of heavy showers or storms, and the wind jumping from south-west to north-west in minutes, often with its strongest gusts. Behind: pressure rising quickly, temperature and dew point dropping, the sky clearing. The wind shift is the front.',
    skyTip: 'A steadily falling barometer with a strengthening southerly is your warning. A dark line of cloud to the north-west means the shift is close: reef and prepare for a sudden wind from the opposite side.',
    quiz: {
      question: 'The wind has just swung from south-west to north-west and the barometer has started rising. The front…',
      options: ['is still several hours away', 'has just passed', 'has turned back'],
      correct: 1,
      because: 'The abrupt clockwise wind shift together with pressure starting to rise marks the moment of passage.',
    },
  },
  {
    id: 'w-outflow',
    title: 'The storm’s gust front',
    concept: 'A thunderstorm’s downdraft hits the surface and spreads outward as a wall of cold wind that arrives before the rain.',
    intro: [
      'Rain falling from a thunderstorm drags air down with it and chills it by evaporation. That cold, heavy air plunges to the surface and spreads out in all directions, like water poured on a table.',
      'Its leading edge is the gust front. It can run many miles ahead of the storm, so the first thing a sailor feels is not rain but a sudden cold blast from the direction of the storm. The colder the outflow, the heavier it is and the faster it travels.',
      'In the picture the downdraft arrows start orange at cloud level, where the air is still warm, and turn blue as evaporating rain chills it. At the surface they turn outward on both sides of the storm.',
    ],
    scene: 'outflow',
    start: make({ coldPoolC: 4, stormDistanceKm: 12, outflowMinutes: 0 }),
    controls: ['coldPoolC', 'stormDistanceKm', 'outflowMinutes'],
    goals: [
      {
        id: 'fast',
        text: (_u, w) => `Make the outflow cold enough that the gust front travels at ${spd(25, w)} or more.`,
        check: (r) => r.outflow.speedKt >= 25,
        demo: { coldPoolC: 12 },
      },
      {
        id: 'arrive',
        text: () => 'Press Play (or move the time slider) and watch it reach your boat. Note how long you had.',
        check: (r) => r.outflow.arrived && r.state.outflowMinutes > 0,
        demo: { coldPoolC: 12, outflowMinutes: 60 },
      },
    ],
    debrief:
      'From 12 km away, a strong gust front reached you in about a quarter of an hour — and the rain was still well behind it. The speed here comes from a density-current formula; real gusts inside the outflow can be stronger still, and SkyLab does not predict them.',
    skyTip: 'A low, dark, shelf-like cloud advancing from a storm marks the gust front. If you see one, the wind shift is minutes away: shorten sail now, before the cold air arrives.',
    quiz: {
      question: 'A thunderstorm is several miles away and the air suddenly turns cool with a sharp gust from its direction. You should expect…',
      options: ['the storm to be weakening', 'stronger wind immediately and rain soon after', 'a sea breeze'],
      correct: 1,
      because: 'That is the gust front: the leading edge of the storm’s cold outflow, which arrives ahead of the rain.',
    },
  },
]

export const TOGETHER_LEVELS: WindLevel[] = [
  {
    id: 't-sea-breeze-clouds',
    title: 'Clouds that mark the breeze',
    concept: 'Where sea-breeze air is forced upward over the land, it can reach its condensation level and draw a line of cumulus.',
    intro: [
      'Two ideas you already have meet here. The sea breeze has a rising branch over the land. And rising air that cools to its dew point makes a cloud.',
      'So a sea breeze often announces itself with a line of cumulus a little way inland, while the sky over the cooler water stays clear. Whether the line appears depends on moisture: the cloud base must be lower than the top of the circulation.',
    ],
    scene: 'breeze',
    start: make({ landTempC: 29, seaTempC: 27, gradientOnshoreKt: 0, dewPointC: 14 }),
    controls: ['landTempC', 'dewPointC'],
    goals: [
      {
        id: 'cloudy',
        text: (_u, w) => `Make a sea breeze of ${spd(10, w)} or more with a line of cumulus over the land.`,
        check: (r) => r.breeze.kind === 'sea-breeze' && r.breeze.netKt >= 10 && r.breeze.cloudLine,
        demo: { landTempC: 33, dewPointC: 26 },
      },
      {
        id: 'blue',
        text: (_u, w) => `Now keep the breeze at ${spd(10, w)} or more but make the cloud line disappear.`,
        check: (r) => r.breeze.kind === 'sea-breeze' && r.breeze.netKt >= 10 && !r.breeze.cloudLine,
        demo: { landTempC: 33, dewPointC: 12 },
      },
    ],
    debrief:
      'The wind was the same both times. Only the humidity changed, and with it the cloud base. In moist air the rising branch reaches its condensation level and you can see the breeze front as a line of cumulus; in dry air the same circulation is invisible.',
    skyTip: 'Cumulus building over the shore while it stays clear offshore means the sea breeze is working. If those cumulus grow tall along the line, the breeze front may trigger afternoon showers or storms just inland.',
    quiz: {
      question: 'A line of cumulus sits a mile or two inland along the coast while the sky over the water is clear. Most likely…',
      options: ['a cold front is passing', 'a sea breeze is blowing', 'fog is about to form'],
      correct: 1,
      because: 'The clear sky over cool water and cloud over the heated land is the signature of the sea-breeze circulation.',
    },
  },
  {
    id: 't-storm-breath',
    title: 'The storm’s cold breath',
    concept: 'The air a storm grows in decides how violent its outflow is: dry air beneath the cloud means more evaporation, colder air, and a faster gust front.',
    intro: [
      'In the cloud track you grew a thunderstorm from warm, humid air. In the wind track you saw that colder outflow travels faster. Here they are joined: the cloud model decides whether a storm forms, and the dryness of the air below it sets how much rain can evaporate and chill the downdraft.',
      'There is a tension. Very humid air makes storms easily but leaves little room for evaporation. Drier air can produce a far colder downdraft — but dry it too much and no storm forms at all.',
    ],
    scene: 'storm',
    start: make({ airTempC: 27, airDewC: 15, stormDistanceKm: 10, outflowMinutes: 0 }),
    controls: ['airTempC', 'airDewC', 'outflowMinutes'],
    goals: [
      {
        id: 'storm',
        text: () => 'Change the surface air until the cloud model grows a thunderstorm (cumulonimbus).',
        check: (r) => r.storm.exists,
        demo: { airTempC: 32, airDewC: 25 },
      },
      {
        id: 'violent',
        text: (_u, w) => `Now find air that still grows a storm but gives a gust front of ${spd(18, w)} or more.`,
        check: (r) => r.storm.exists && r.outflow.speedKt >= 18,
        demo: { airTempC: 32, airDewC: 24 },
      },
    ],
    debrief:
      'The very humid air gave a storm with a mild outflow. Air with a bigger gap between temperature and dew point still built a storm — with a higher cloud base — and its rain fell through a deeper, drier layer, producing a colder, faster gust front. Widen the gap too far and the storm never forms. (The cooling used is the most evaporation could achieve, so treat the speed as an upper estimate.)',
    skyTip: 'High-based storms on a hot day, with rain streaks that thin out before reaching the surface, are the ones to fear for wind. Low, soggy cloud bases mean heavy rain but usually less violent gusts.',
    quiz: {
      question: 'Two storms look the same size. Which is likely to produce the stronger gust front?',
      options: ['The one with a low cloud base in very humid air', 'The one with a high cloud base over hot, drier air', 'They will be the same'],
      correct: 1,
      because: 'Rain falling through a deep, dry layer evaporates more and chills the downdraft more, making heavier, faster outflow.',
    },
  },
  {
    id: 't-what-next',
    title: 'What happens next?',
    concept: 'Reading weather is putting the sky, the wind and the barometer together and asking what they are about to do.',
    intro: [
      'This is the last level. Three situations a Galveston sailor really meets. Each shows what you can observe from the cockpit. Decide what comes next.',
    ],
    scene: 'front',
    start: make({ frontHour: -6, frontStrength: 2 }),
    controls: [],
    goals: [
      {
        id: 'q-front',
        text: () => 'Wind south-east and freshening. The barometer has fallen steadily all morning. High cloud is thickening from the north-west and cumulus are getting taller.',
        check: () => false,
        demo: {},
        show: { scene: 'front', state: { frontHour: -5, frontStrength: 2 } },
        ask: {
          options: [
            'A sea breeze is about to set in',
            'A front is approaching: stronger southerly, then squalls and a sudden shift to north-west',
            'The weather is settling',
          ],
          correct: 1,
          because: 'Falling pressure, a strengthening southerly and thickening, lowering cloud are the approach of a front. The dangerous moment is the abrupt shift to the north-west.',
        },
      },
      {
        id: 'q-breeze',
        text: () => 'Late morning, hot and clear, barometer steady. A faint offshore drift has died to a calm. Small cumulus are appearing over the land but not over the water.',
        check: () => false,
        demo: {},
        show: { scene: 'breeze', state: { landTempC: 32, seaTempC: 28, gradientOnshoreKt: 0, dewPointC: 25 } },
        ask: {
          options: [
            'An onshore sea breeze will fill in and build through the afternoon',
            'A norther is coming',
            'Fog will form',
          ],
          correct: 0,
          because: 'A steady barometer rules out a front. Land hotter than the sea, the morning lull, and cumulus only over the land are the start of the sea breeze.',
        },
      },
      {
        id: 'q-outflow',
        text: () => 'Mid-afternoon. A tall storm with a spreading anvil stands a few miles to the north. A dark, low shelf of cloud is moving toward you. The air is still warm and the wind is light.',
        check: () => false,
        demo: {},
        show: { scene: 'outflow', state: { coldPoolC: 10, stormDistanceKm: 8, outflowMinutes: 4 } },
        ask: {
          options: [
            'The storm will stay where it is; carry on',
            'A sudden cold, strong wind from the north within minutes, before the rain — shorten sail now',
            'The wind will slowly increase from the south',
          ],
          correct: 1,
          because: 'The shelf cloud is the gust front. It outruns the rain, and the calm, warm air you are in is the last of it.',
        },
      },
    ],
    debrief:
      'A front, a sea breeze and a gust front can all bring a wind shift, but each has its own signature in the barometer, the sky and the timing. That is reading the weather: not memorising cloud names, but knowing what makes each one and what it means is about to happen at the surface.',
    skyTip: 'Make it a habit: every half hour, note the wind direction and strength, glance at the barometer, and look at the sky upwind. Changes in any of the three are the message.',
    quiz: {
      question: 'Which single observation best separates an approaching front from a sea breeze?',
      options: ['Whether it is afternoon', 'Whether the barometer is falling steadily', 'Whether there are any clouds'],
      correct: 1,
      because: 'A sea breeze is a local daily circulation and leaves the barometer almost unchanged. A front arrives with a low and a steady pressure fall.',
    },
  },
]

/** Help for the wind goals, keyed by goal id within its level. */
const WIND_HINTS: Record<string, string[]> = {
  'w-pressure-makes-wind/breeze': ['Raise “Pressure difference” a little. Around 2.5 hPa over 500 km gives a moderate breeze.'],
  'w-pressure-makes-wind/gale': ['Raise the pressure difference, or shorten the distance so the isobars pack together.', 'Try 6 hPa with the distance cut to about 250 km (135 nm).'],
  'w-turning-wind/southeast': ['With your back to the wind, the Low is on your left. A south-east wind blows toward the north-west, so the Low is to the left of that: roughly west-south-west.', 'Set the direction to about 240°.'],
  'w-turning-wind/norther': ['A north wind blows toward the south. Left of that is east.', 'Set the direction to about 105°.'],
  'w-friction/land': ['Use the “Surface under the wind” switch and choose Land.'],
  'w-friction/compare': ['Stay on Land and raise the pressure difference until the orange surface wind reads 25 kt.', 'About 7.5 hPa does it.'],
  'w-sea-breeze/breeze': ['Raise “Land temperature” above the sea temperature. About 9 °F (5 °C) warmer gives 10 kt or more.'],
  'w-sea-breeze/blocked': ['Move “Large-scale wind” to the left (offshore) until it is stronger than the sea breeze.', 'Try 20 kt offshore.'],
  'w-land-breeze/offshore': ['Lower “Land temperature” below the sea temperature. About 9 °F (5 °C) cooler is enough.'],
  'w-land-breeze/compare': ['Now raise the land temperature until it is at least 9 °F (5 °C) warmer than the sea.'],
  'w-cold-front/trough': ['Drag the time slider under the picture toward 0 hours, or press Play. Watch the yellow dot on the barometer trace reach the bottom of the V.'],
  'w-cold-front/behind': ['Keep moving time forward to about 3–4 hours after the front.'],
  'w-outflow/fast': ['Raise “How much colder the outflow is”. About 18 °F (10 °C) gives 25 kt.'],
  'w-outflow/arrive': ['Press Play under the picture and wait for the blue cold air to reach the boat.'],
  't-sea-breeze-clouds/cloudy': ['First get the breeze: land about 9 °F (5 °C) or more warmer than the sea. Then raise the dew point so the cloud base drops inside the circulation.', 'Try land 92 °F (33 °C) with a dew point of 79 °F (26 °C).'],
  't-sea-breeze-clouds/blue': ['Keep the land hot and lower the dew point until the cloud line vanishes.', 'Try a dew point of 54 °F (12 °C).'],
  't-storm-breath/storm': ['Storms need heat and moisture. Raise both the temperature and the dew point.', 'Try 90 °F (32 °C) with a dew point of 77 °F (25 °C).'],
  't-storm-breath/violent': ['Keep the storm but widen the gap between temperature and dew point a little: lower the dew point 2–4 °F at a time.', 'Try 90 °F (32 °C) with a dew point of 75 °F (24 °C). Too wide a gap and the storm disappears.'],
}
for (const level of [...WIND_LEVELS, ...TOGETHER_LEVELS]) {
  for (const goal of level.goals) goal.hints = WIND_HINTS[`${level.id}/${goal.id}`]
}

/** Evaluate the model-checked goals of a wind level (question goals are always false here). */
export function evaluateWindGoals(level: WindLevel, state: WindState): boolean[] {
  const result = computeWind(state, level.scene)
  return level.goals.map((g) => (g.ask ? false : g.check(result)))
}
