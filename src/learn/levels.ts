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
import { L } from '../i18n'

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
    title: L('Warm air rises', 'El aire cálido sube'),
    concept: L('Heat makes air lighter, and lighter air floats upward.', 'El calor hace al aire más liviano, y el aire más liviano flota hacia arriba.'),
    intro: [
      L('Everything in the sky starts at the ground. The sun does not warm the air much directly — it warms the land and water, and they warm the air touching them.', 'Todo lo que pasa en el cielo empieza en el suelo. El sol casi no calienta el aire directamente: calienta la tierra y el agua, y ellas calientan el aire que las toca.'),
      L('Warm air takes up more room than cool air, so the same amount of it weighs less. A bubble of warmed air is like a cork held under water: let go and it floats up. Sailors and glider pilots call that rising bubble a thermal. Here it is called an air parcel.', 'El aire cálido ocupa más espacio que el aire fresco, así que la misma cantidad pesa menos. Una burbuja de aire calentado es como un corcho bajo el agua: lo sueltas y flota hacia arriba. Los navegantes y los pilotos de planeadores llaman térmica a esa burbuja que sube. Aquí se llama parcela de aire.'),
    ],
    start: make({ ...SUNNY_DAY, lowLevelLapse: 9, tempC: 30, dewPointC: 22, heatingExcessC: 0, inversionBaseKm: 2.5, inversionStrengthC: 12, lapseRate: 5, rhLow: 80 }),
    controls: ['heating'],
    goals: [
      {
        id: 'liftoff',
        text: () => L('Warm the air near the ground until the parcel is lighter than the air around it (it turns orange).', 'Calienta el aire cerca del suelo hasta que la parcela sea más liviana que el aire a su alrededor (se pone naranja).'),
        check: (c) => c.model.stability.naturalTopM > 0,
        demo: { heatingExcessC: 1.5 },
      },
      {
        id: 'cloud',
        text: () => L('Press Play and let it float up. Add enough warmth that it climbs high enough for a cloud to appear.', 'Presiona Iniciar y deja que flote hacia arriba. Agrega suficiente calor para que suba lo bastante alto como para que aparezca una nube.'),
        check: (c) => c.cloud.type !== 'none',
        demo: { heatingExcessC: 1.5 },
      },
    ],
    debrief:
      L('You added heat, nothing else. The warmed parcel became less dense than its surroundings, so it rose by itself. As it climbed it cooled, and partway up the invisible water vapor inside it turned into droplets — a cloud. The next levels take that journey apart one step at a time.', 'Agregaste calor, nada más. La parcela calentada se volvió menos densa que su entorno, así que subió sola. Mientras subía se enfrió, y a medio camino el vapor de agua invisible que llevaba se convirtió en gotitas: una nube. Los siguientes niveles desarman ese viaje paso a paso.'),
    skyTip: L('Puffy clouds popping up over land on a sunny day mark the tops of thermals. Over cooler water there are often none.', 'Las nubes esponjosas que aparecen sobre tierra en un día soleado marcan la cima de las térmicas. Sobre el agua más fresca muchas veces no hay ninguna.'),
    quiz: {
      question: L('Why did the heated parcel rise?', '¿Por qué subió la parcela calentada?'),
      options: [L('Heat always travels upward', 'El calor siempre viaja hacia arriba'), L('It became less dense than the air around it', 'Se volvió menos densa que el aire a su alrededor'), L('The wind pushed it up', 'El viento la empujó hacia arriba')],
      correct: 1,
      because: L('Warming made the parcel expand, so it weighed less than the same volume of surrounding air. Buoyancy did the rest.', 'El calentamiento hizo que la parcela se expandiera, así que pesaba menos que el mismo volumen de aire circundante. La flotación hizo el resto.'),
    },
  },
  {
    id: 'rising-air-cools',
    title: L('Rising air cools', 'El aire que sube se enfría'),
    concept: L('Air pressure falls with height, so rising air expands — and expanding air cools.', 'La presión del aire baja con la altura, así que el aire que sube se expande, y el aire que se expande se enfría.'),
    intro: [
      L('Air has weight. At the surface the whole atmosphere is pressing down on you; higher up there is less air above, so the pressure is lower.', 'El aire pesa. En la superficie toda la atmósfera te presiona hacia abajo; más arriba hay menos aire encima, así que la presión es menor.'),
      L('A parcel moving upward into lower pressure swells, and swelling uses up some of its heat energy. Nothing takes the heat away — the parcel cools simply because it expands. Dry air cools about 9.8 °C for every kilometre it rises (5.4 °F per 1,000 ft), every time. This air is very dry, so no cloud will get in the way.', 'Una parcela que sube hacia una presión menor se hincha, y al hincharse gasta parte de su energía térmica. Nada le quita el calor: la parcela se enfría simplemente porque se expande. El aire seco se enfría unos 9.8 °C por cada kilómetro que sube (5.4 °F cada 1,000 ft), siempre. Este aire es muy seco, así que ninguna nube se interpondrá.'),
    ],
    start: make({ tempC: 25, dewPointC: -5, liftMode: 'forced', liftHeightKm: 0, lapseRate: 6.5, rhLow: 20, rhMid: 15, rhHigh: 10 }),
    controls: ['lift'],
    goals: [
      {
        id: 'pressure',
        text: (u) => L(`Lift the parcel until the pressure around it has dropped to ${fmtPressure(800, u)} or less.`, `Eleva la parcela hasta que la presión a su alrededor baje a ${fmtPressure(800, u)} o menos.`),
        check: (c) => c.parcel.pressureHpa <= 800,
        demo: { liftHeightKm: 2.2 },
      },
      {
        id: 'freezing',
        text: (u) => L(`Keep lifting until the parcel itself has cooled to freezing (${fmtTemp(0, u, 0)}). Watch it grow as it goes.`, `Sigue elevándola hasta que la parcela misma se enfríe al punto de congelación (${fmtTemp(0, u, 0)}). Mira cómo crece mientras sube.`),
        check: (c) => c.parcel.tempC <= 0,
        demo: { liftHeightKm: 2.7 },
      },
    ],
    debrief:
      L('The parcel left the ground at a warm 25 °C and reached freezing about 2.5 km up, purely by expanding. Bring it back down and it warms again as the higher pressure squeezes it. This dependable cooling is the engine behind every cloud: lift air far enough and it gets cold enough to make one.', 'La parcela salió del suelo a unos cálidos 25 °C y llegó al punto de congelación a unos 2.5 km de altura, solo por expandirse. Bájala de nuevo y se vuelve a calentar mientras la presión mayor la aprieta. Este enfriamiento confiable es el motor de todas las nubes: si elevas el aire lo suficiente, se enfría lo bastante para formar una.'),
    skyTip: L('This is why mountain tops are cold and why clouds form where air is forced upward — over hills, along fronts, and above sun-heated land.', 'Por eso las cimas de las montañas son frías y por eso se forman nubes donde el aire es empujado hacia arriba: sobre cerros, a lo largo de los frentes y sobre la tierra calentada por el sol.'),
    quiz: {
      question: L('A rising parcel cools mainly because…', 'Una parcela que sube se enfría principalmente porque…'),
      options: [L('it is moving away from the warm ground', 'se aleja del suelo cálido'), L('it mixes with cold air higher up', 'se mezcla con aire frío más arriba'), L('it expands as the pressure around it drops', 'se expande al bajar la presión a su alrededor')],
      correct: 2,
      because: L('In this model the parcel never mixes with anything. It cools because expansion against lower pressure uses its heat energy.', 'En este modelo la parcela nunca se mezcla con nada. Se enfría porque expandirse contra una presión menor gasta su energía térmica.'),
    },
  },
  {
    id: 'invisible-water',
    title: L('The invisible water', 'El agua invisible'),
    concept: L('Cooler air has less room for water vapor. Cool it to its dew point and the vapor must come out.', 'El aire más frío tiene menos espacio para el vapor de agua. Enfríalo hasta su punto de rocío y el vapor tiene que salir.'),
    intro: [
      L('Air always carries some water as an invisible gas. How much it can carry depends on its temperature: warm air has lots of room, cold air very little.', 'El aire siempre lleva algo de agua como un gas invisible. Cuánta puede llevar depende de su temperatura: el aire cálido tiene mucho espacio, el aire frío muy poco.'),
      L('Relative humidity says how full the air is. The dew point is the temperature at which the air you have would be completely full. Here the dew point stays fixed — you will not add or remove a drop of water. Just cool the air and watch the humidity.', 'La humedad relativa dice qué tan lleno está el aire. El punto de rocío es la temperatura a la que el aire que tienes estaría completamente lleno. Aquí el punto de rocío se queda fijo: no vas a agregar ni quitar ni una gota de agua. Solo enfría el aire y observa la humedad.'),
    ],
    start: make({ tempC: 30, dewPointC: 18, moistureMode: 'dewpoint', liftMode: 'forced', liftHeightKm: 0, lapseRate: 5 }),
    controls: ['temp'],
    locked: ['dewPoint', 'rh'],
    goals: [
      {
        id: 'humid',
        text: () => L('Cool the air until its relative humidity reaches 90% — without adding any water.', 'Enfría el aire hasta que su humedad relativa llegue a 90 %, sin agregar agua.'),
        check: (c) => c.model.surfaceRh >= 90,
        demo: { tempC: 19.5 },
      },
      {
        id: 'saturated',
        text: () => L('Cool it all the way to its dew point and see what happens at the surface.', 'Enfríalo hasta su punto de rocío y mira qué pasa en la superficie.'),
        check: (c) => c.model.surfaceRh >= 99.5,
        demo: { tempC: 18, dewPointC: 18 },
      },
    ],
    debrief:
      L('The amount of water never changed, yet humidity climbed from about 49% to 100% just because the air cooled. At the dew point the air was full, the surplus vapor condensed into droplets, and fog formed. Fog is simply a cloud whose base is on the ground.', 'La cantidad de agua nunca cambió, pero la humedad subió de cerca de 49 % a 100 % solo porque el aire se enfrió. En el punto de rocío el aire estaba lleno, el vapor sobrante se condensó en gotitas y se formó niebla. La niebla es simplemente una nube con la base en el suelo.'),
    skyTip: L('When the air temperature and dew point in a forecast are within a degree or two, expect fog, mist or very low cloud — common over the Gulf when warm moist air crosses cooler water.', 'Cuando en un pronóstico la temperatura del aire y el punto de rocío están a uno o dos grados de diferencia, espera niebla, neblina o nubes muy bajas; es común en el Golfo cuando el aire cálido y húmedo pasa sobre agua más fresca.'),
    quiz: {
      question: L('The temperature is 20 °C and the dew point is 19 °C. The air is…', 'La temperatura es 20 °C y el punto de rocío 19 °C. El aire está…'),
      options: [L('nearly saturated — fog or low cloud is likely', 'casi saturado: es probable que haya niebla o nubes bajas'), L('very dry', 'muy seco'), L('about half full of water vapor', 'más o menos a la mitad de vapor de agua')],
      correct: 0,
      because: L('A small gap between temperature and dew point means the air is almost full. A little more cooling and it condenses.', 'Una diferencia pequeña entre la temperatura y el punto de rocío significa que el aire está casi lleno. Con un poco más de enfriamiento se condensa.'),
    },
  },
  {
    id: 'cloud-base',
    title: L('Where the cloud begins', 'Donde empieza la nube'),
    concept: L('Lift air until it cools to its dew point and a cloud forms. More moisture means a lower cloud base.', 'Eleva el aire hasta que se enfríe a su punto de rocío y se forma una nube. Más humedad significa una base de nube más baja.'),
    intro: [
      L('Put the last two levels together. Rising air cools; cooled far enough it reaches its dew point. The height where that happens is the cloud base — which is why the bottoms of puffy clouds are flat and all line up at the same height.', 'Junta los dos niveles anteriores. El aire que sube se enfría; si se enfría lo suficiente, llega a su punto de rocío. La altura donde eso pasa es la base de la nube; por eso la parte de abajo de las nubes esponjosas es plana y todas quedan a la misma altura.'),
      L('Dry air has a long way to climb before it is cold enough. Humid air barely has to rise at all. Change how much water vapor is in the air (the dew point) and watch the dashed condensation line move.', 'El aire seco tiene que subir mucho antes de enfriarse lo suficiente. El aire húmedo casi no tiene que subir. Cambia cuánto vapor de agua hay en el aire (el punto de rocío) y mira cómo se mueve la línea discontinua de condensación.'),
    ],
    start: make({ tempC: 28, dewPointC: 20, liftMode: 'forced', liftHeightKm: 3, lapseRate: 5.5 }),
    controls: ['dewPoint', 'lift'],
    locked: ['temp', 'rh'],
    goals: [
      {
        id: 'low',
        text: (u) => L(`Make a cloud whose base is below ${fmtAlt(500, u)}.`, `Forma una nube con la base por debajo de ${fmtAlt(500, u)}.`),
        check: (c) => c.cloud.type !== 'none' && c.model.lclM !== null && c.model.lclM < 500,
        demo: { dewPointC: 25 },
      },
      {
        id: 'high',
        text: (u) => L(`Now make one whose base is above ${fmtAlt(2000, u)}.`, `Ahora forma una con la base por encima de ${fmtAlt(2000, u)}.`),
        check: (c) => c.cloud.type !== 'none' && c.model.lclM !== null && c.model.lclM > 2000,
        demo: { dewPointC: 10 },
      },
    ],
    debrief:
      L('Cloud base depends on the gap between temperature and dew point. A handy rule: about 125 m of height for every °C of gap (roughly 230 ft per °F). A small gap gives low, heavy-looking cloud; a big gap gives high bases and good visibility underneath.', 'La base de la nube depende de la diferencia entre la temperatura y el punto de rocío. Una regla práctica: unos 125 m de altura por cada °C de diferencia (más o menos 230 ft por °F). Una diferencia pequeña da nubes bajas y pesadas; una grande da bases altas y buena visibilidad debajo.'),
    skyTip: L('Low, ragged cloud bases tell you the air near the surface is very humid. High, crisp bases tell you it is dry.', 'Las bases de nube bajas y deshilachadas te dicen que el aire cerca de la superficie es muy húmedo. Las bases altas y nítidas te dicen que es seco.'),
    quiz: {
      question: L('The air warms during the afternoon while the dew point stays the same. Cloud bases will…', 'El aire se calienta durante la tarde mientras el punto de rocío se queda igual. Las bases de las nubes…'),
      options: [L('get lower', 'bajarán'), L('get higher', 'subirán'), L('stay where they are', 'se quedarán donde están')],
      correct: 1,
      because: L('Warming widens the gap between temperature and dew point, so a parcel must rise further before it is cold enough to condense.', 'El calentamiento agranda la diferencia entre la temperatura y el punto de rocío, así que una parcela tiene que subir más antes de enfriarse lo suficiente para condensarse.'),
    },
  },
  {
    id: 'hidden-heat',
    title: L('The hidden heat', 'El calor escondido'),
    concept: L('Condensing water gives off heat, so air inside a cloud cools more slowly as it rises.', 'El agua que se condensa libera calor, así que el aire dentro de una nube se enfría más despacio al subir.'),
    intro: [
      L('It takes a lot of energy to evaporate water — that is why sweat cools you. The energy is not lost. It rides along hidden in the vapor and is handed back the moment the vapor condenses into droplets. It is called latent heat.', 'Evaporar agua necesita mucha energía; por eso el sudor te refresca. Esa energía no se pierde. Viaja escondida en el vapor y se devuelve en el momento en que el vapor se condensa en gotitas. Se llama calor latente.'),
      L('So once a rising parcel starts making cloud, it is being warmed from the inside while expansion cools it. The dashed green line on the graph is an imaginary twin parcel with no water in it. Lift the real one into the cloud and watch the two part company.', 'Así que en cuanto una parcela que sube empieza a formar nube, se calienta por dentro mientras la expansión la enfría. La línea verde discontinua de la gráfica es una parcela gemela imaginaria sin agua. Eleva la real hacia la nube y mira cómo se separan las dos.'),
    ],
    start: make({ tempC: 30, dewPointC: 24, liftMode: 'forced', liftHeightKm: 0, lapseRate: 6 }),
    controls: ['lift'],
    showDryParcel: true,
    goals: [
      {
        id: 'saturate',
        text: () => L('Lift the parcel to its cloud base. Note its cooling rate in the live calculations as it crosses.', 'Eleva la parcela hasta la base de su nube. Fíjate en su ritmo de enfriamiento en los cálculos en vivo cuando la cruce.'),
        check: (c) => c.parcel.saturated && c.zM > 0,
        demo: { liftHeightKm: 1 },
      },
      {
        id: 'warmer',
        text: (u) => L(`Keep lifting until the cloudy parcel is ${fmtTempDelta(10, u, 0)} warmer than its dry twin.`, `Sigue elevándola hasta que la parcela nubosa esté ${fmtTempDelta(10, u, 0)} más cálida que su gemela seca.`),
        check: (c) => c.parcel.tempC - c.parcel.dryParcelTempC >= 10,
        demo: { liftHeightKm: 3.5 },
      },
    ],
    debrief:
      L('Below cloud base the parcel cooled at the dry rate, about 9.8 °C per km. Inside the cloud that roughly halved, because condensation kept releasing heat. That extra warmth is what makes cloudy air buoyant — it is the fuel of every thunderstorm, and of hurricanes too.', 'Por debajo de la base de la nube la parcela se enfrió al ritmo seco, unos 9.8 °C por km. Dentro de la nube eso bajó más o menos a la mitad, porque la condensación seguía liberando calor. Ese calor extra es lo que hace flotar al aire nuboso: es el combustible de todas las tormentas eléctricas, y también de los huracanes.'),
    skyTip: L('A cloud that keeps boiling upward with hard, cauliflower edges is feeding on latent heat. Soft, fraying edges mean the supply is running out.', 'Una nube que sigue hirviendo hacia arriba con bordes duros, como de coliflor, se está alimentando de calor latente. Los bordes suaves y deshilachados indican que el suministro se acaba.'),
    quiz: {
      question: L('Why does air inside a cloud cool more slowly as it rises than clear air does?', '¿Por qué el aire dentro de una nube se enfría más despacio al subir que el aire despejado?'),
      options: [L('Clouds block the cold', 'Las nubes bloquean el frío'), L('Condensation releases heat into the air', 'La condensación libera calor en el aire'), L('Cloudy air does not expand', 'El aire nuboso no se expande')],
      correct: 1,
      because: L('The air still expands and cools, but each bit of vapor that condenses hands back latent heat, offsetting part of the cooling.', 'El aire igual se expande y se enfría, pero cada poquito de vapor que se condensa devuelve calor latente y compensa parte del enfriamiento.'),
    },
  },
  {
    id: 'stable-unstable',
    title: L('Stable or unstable?', '¿Estable o inestable?'),
    concept: L('Whether a cloud keeps growing depends on how the parcel compares with the air around it.', 'Que una nube siga creciendo depende de cómo se compara la parcela con el aire a su alrededor.'),
    intro: [
      L('So far you have looked only at the parcel. But it is surrounded by other air, and that air also gets colder with height — at its own rate, which changes from day to day. That rate is called the lapse rate.', 'Hasta ahora solo has mirado la parcela. Pero está rodeada de otro aire, y ese aire también se enfría con la altura, a su propio ritmo, que cambia de un día a otro. Ese ritmo se llama gradiente térmico.'),
      L('If the surroundings cool quickly with height, a rising parcel stays warmer than them and keeps floating up: the atmosphere is unstable. If they cool slowly, the parcel soon ends up colder and heavier and wants to sink back: stable. The parcel here is held at one height so you can change the air around it.', 'Si el entorno se enfría rápido con la altura, una parcela que sube se mantiene más cálida y sigue flotando hacia arriba: la atmósfera es inestable. Si se enfría despacio, la parcela pronto queda más fría y pesada y quiere volver a bajar: estable. Aquí la parcela se queda a una altura fija para que puedas cambiar el aire a su alrededor.'),
    ],
    start: make({ tempC: 30, dewPointC: 20, liftMode: 'forced', liftHeightKm: 3, lapseRate: 6.8 }),
    controls: ['lapse'],
    goals: [
      {
        id: 'stable',
        text: (u) => L(`Make the atmosphere stable: get the parcel at least ${fmtTempDelta(2, u, 0)} colder than the air around it (blue, arrow down).`, `Haz la atmósfera estable: logra que la parcela esté al menos ${fmtTempDelta(2, u, 0)} más fría que el aire a su alrededor (azul, flecha hacia abajo).`),
        check: (c) => atTop(c) && c.zM > 2500 && c.parcel.virtualExcessC <= -2,
        demo: { lapseRate: 5 },
      },
      {
        id: 'unstable',
        text: (u) => L(`Now make it unstable: get the parcel at least ${fmtTempDelta(2, u, 0)} warmer than its surroundings (orange, arrow up).`, `Ahora hazla inestable: logra que la parcela esté al menos ${fmtTempDelta(2, u, 0)} más cálida que su entorno (naranja, flecha hacia arriba).`),
        check: (c) => atTop(c) && c.zM > 2500 && c.parcel.virtualExcessC >= 2,
        demo: { lapseRate: 8 },
      },
    ],
    debrief:
      L('The parcel did exactly the same thing both times. Only the surrounding air changed. On the graph, wherever the orange parcel line is to the right of the blue environment line the parcel is warmer and buoyant. Stable air gives flat, layered cloud; unstable air gives towers.', 'La parcela hizo exactamente lo mismo las dos veces. Solo cambió el aire circundante. En la gráfica, donde la línea naranja de la parcela está a la derecha de la línea azul del ambiente, la parcela está más cálida y flota. El aire estable da nubes planas en capas; el aire inestable da torres.'),
    skyTip: L('Flat sheets of cloud and hazy air mean a stable atmosphere. Tall, sharply outlined heaps mean an unstable one, and a day to keep watching the sky.', 'Las capas planas de nubes y el aire brumoso indican una atmósfera estable. Los montones altos y bien definidos indican una inestable, y un día para no dejar de mirar el cielo.'),
    quiz: {
      question: L('On a day when the air aloft is unusually cold compared with the surface, clouds are likely to be…', 'En un día en que el aire en altura está inusualmente frío comparado con la superficie, lo más probable es que las nubes sean…'),
      options: [L('flat and layered', 'planas y en capas'), L('tall and heaped', 'altas y amontonadas'), L('absent', 'inexistentes')],
      correct: 1,
      because: L('Cold air aloft means the surroundings cool quickly with height, so rising parcels stay warmer than them and keep climbing.', 'El aire frío en altura significa que el entorno se enfría rápido con la altura, así que las parcelas que suben se mantienen más cálidas y siguen subiendo.'),
    },
  },
  {
    id: 'push-or-float',
    title: L('Pushed, or floating?', '¿Empujada o flotando?'),
    concept: L('Air can be forced upward, or rise by itself. Sometimes a push is all it needs to take off.', 'El aire puede ser empujado hacia arriba o subir solo. A veces solo necesita un empujón para despegar.'),
    intro: [
      L('Not all rising air is buoyant. Wind running into a front, a line of converging breezes or a hill can shove air upward whether it wants to go or not.', 'No todo el aire que sube flota. El viento que choca con un frente, una línea de brisas que convergen o un cerro pueden empujar el aire hacia arriba, quiera o no.'),
      L('This parcel is in Buoyant mode and is going nowhere: it is not lighter than its surroundings. Switch to Forced and carry it up by hand. Keep an eye on its colour — there is a height above which it no longer needs you.', 'Esta parcela está en modo Por flotación y no va a ninguna parte: no es más liviana que su entorno. Cambia a Forzado y súbela tú. Fíjate en su color: hay una altura por encima de la cual ya no te necesita.'),
    ],
    start: make({ tempC: 30, dewPointC: 22, liftMode: 'buoyant', liftHeightKm: 0, lapseRate: 6.5, heatingExcessC: 0 }),
    controls: ['liftMode', 'lift'],
    goals: [
      {
        id: 'forced-cloud',
        text: () => L('Switch Lifting to Forced and raise the parcel into its cloud. Notice it is still heavier than its surroundings.', 'Cambia Ascenso a Forzado y sube la parcela hasta su nube. Fíjate que todavía es más pesada que su entorno.'),
        check: (c) => c.scenario.liftMode === 'forced' && c.cloud.type !== 'none',
        demo: { liftMode: 'forced', liftHeightKm: 1.5 },
      },
      {
        id: 'lfc',
        text: () => L('Keep lifting until the parcel turns buoyant and could carry on by itself.', 'Sigue elevándola hasta que la parcela flote y pueda seguir sola.'),
        check: (c) => c.scenario.liftMode === 'forced' && c.parcel.saturated && c.parcel.virtualExcessC > NEUTRAL_BAND_C,
        demo: { liftMode: 'forced', liftHeightKm: 2.6 },
      },
    ],
    debrief:
      L('Low down, the parcel was a reluctant passenger. Once inside the cloud, latent heat slowed its cooling until it became warmer than the air around it. That height is the level of free convection. Below it air must be pushed; above it, it runs away upward by itself. A lot of weather forecasting is working out whether anything will give that push.', 'Abajo, la parcela era una pasajera a regañadientes. Ya dentro de la nube, el calor latente frenó su enfriamiento hasta que quedó más cálida que el aire a su alrededor. Esa altura es el nivel de convección libre. Por debajo, al aire hay que empujarlo; por encima, se escapa hacia arriba solo. Buena parte de pronosticar el tiempo es averiguar si algo dará ese empujón.'),
    skyTip: L('Storms often erupt along a boundary — a front, a sea-breeze line, the edge of another storm’s outflow. The boundary supplies the push; the unstable air above supplies the rest.', 'Las tormentas suelen estallar a lo largo de un límite: un frente, una línea de brisa marina, el borde del flujo de salida de otra tormenta. El límite da el empujón; el aire inestable de arriba pone el resto.'),
    quiz: {
      question: L('Humid, unstable air sits under a layer it cannot rise through by itself. What could set off a storm?', 'Hay aire húmedo e inestable bajo una capa que no puede atravesar solo. ¿Qué podría disparar una tormenta?'),
      options: [L('Something that forces the air upward, such as a front or sea-breeze line', 'Algo que empuje el aire hacia arriba, como un frente o una línea de brisa marina'), L('A rise in pressure', 'Una subida de la presión'), L('Nothing — storms are impossible', 'Nada: las tormentas son imposibles')],
      correct: 0,
      because: L('A push to the level of free convection is all that is missing. Fronts and converging winds provide it.', 'Solo falta un empujón hasta el nivel de convección libre. Los frentes y los vientos que convergen lo dan.'),
    },
  },
  {
    id: 'the-lid',
    title: L('The lid', 'La tapa'),
    concept: L('A layer of warmer air aloft — an inversion — stops rising parcels like a ceiling.', 'Una capa de aire más cálido en altura (una inversión) detiene las parcelas que suben como un techo.'),
    intro: [
      L('Normally air gets colder as you go up. Sometimes a layer does the opposite and gets warmer with height. That is a temperature inversion, shown as an orange band.', 'Normalmente el aire se enfría a medida que subes. A veces una capa hace lo contrario y se calienta con la altura. Eso es una inversión térmica, que se muestra como una franja naranja.'),
      L('A rising parcel that arrives there suddenly finds itself colder and heavier than its surroundings, and stops. Cloud spreads out under the lid instead of growing. Here a heated, humid parcel is trapped under a strong one.', 'Una parcela que sube y llega ahí de pronto queda más fría y pesada que su entorno, y se detiene. La nube se extiende bajo la tapa en vez de crecer. Aquí una parcela caliente y húmeda está atrapada bajo una inversión fuerte.'),
    ],
    start: make({ ...SUNNY_DAY, tempC: 32, dewPointC: 24, heatingExcessC: 2, lowLevelLapse: 9, inversionBaseKm: 2.5, inversionStrengthC: 12, lapseRate: 6.5, rhLow: 60, tropopauseKm: 15 }),
    controls: ['inversion'],
    goals: [
      {
        id: 'capped',
        text: () => L('Press Play and watch the cloud rise until it hits the lid.', 'Presiona Iniciar y mira cómo sube la nube hasta chocar con la tapa.'),
        check: (c) => c.cloud.type !== 'none' && c.cloud.cappedByInversion && atTop(c),
        demo: {},
      },
      {
        id: 'break',
        text: (u) => L(`Weaken the inversion until the cloud breaks through and climbs above ${fmtAlt(9000, u)}.`, `Debilita la inversión hasta que la nube la atraviese y suba por encima de ${fmtAlt(9000, u)}.`),
        check: (c) => c.cloud.type !== 'none' && c.zM > 9000,
        demo: { inversionStrengthC: 0.5 },
      },
    ],
    debrief:
      L('Same heat, same moisture — a small cumulus one moment and a storm-sized tower the next. The only thing that changed was the lid. A strong inversion keeps weather quiet however humid it is below. A weak one can hold all morning and then give way.', 'El mismo calor, la misma humedad: un cúmulo pequeño en un momento y una torre del tamaño de una tormenta al siguiente. Lo único que cambió fue la tapa. Una inversión fuerte mantiene el tiempo tranquilo por más húmedo que esté abajo. Una débil puede aguantar toda la mañana y luego ceder.'),
    skyTip: L('Cloud tops all flattened at one height, or a sharp top to the haze, show you an inversion. If towers start punching through it in the afternoon, the lid is breaking.', 'Las cimas de las nubes todas aplanadas a la misma altura, o un borde nítido arriba de la bruma, te muestran una inversión. Si por la tarde empiezan a atravesarla torres, la tapa se está rompiendo.'),
    quiz: {
      question: L('It is hot and very humid, but the cumulus stay small and flat-topped all day. The most likely reason is…', 'Hace calor y hay mucha humedad, pero los cúmulos se quedan pequeños y con la cima plana todo el día. La razón más probable es que…'),
      options: [L('there is not enough moisture', 'no hay suficiente humedad'), L('an inversion aloft is capping them', 'una inversión en altura los está tapando'), L('the pressure is too low', 'la presión es demasiado baja')],
      correct: 1,
      because: L('Moisture and heat are present; what is missing is a way through the warm layer aloft.', 'Hay humedad y calor; lo que falta es una forma de atravesar la capa cálida de arriba.'),
    },
  },
  {
    id: 'grow-a-storm',
    title: L('Grow a thunderstorm', 'Haz crecer una tormenta'),
    concept: L('Deep storms need three things together: moisture, instability, and something to start the air rising.', 'Las tormentas profundas necesitan tres cosas juntas: humedad, inestabilidad y algo que haga subir el aire.'),
    intro: [
      L('You now have every ingredient. Moisture supplies the latent heat. An unstable atmosphere lets the heated cloud keep rising. Surface heating gives it the first push.', 'Ya tienes todos los ingredientes. La humedad da el calor latente. Una atmósfera inestable deja que la nube caliente siga subiendo. El calentamiento de la superficie le da el primer empujón.'),
      L('This is a mild, fairly dry day and nothing much is happening. Change the surface air, the heating and the stability until the cloud grows all the way to the tropopause — the top of the weather layer — where it has to spread sideways into an anvil.', 'Es un día templado y bastante seco, y no pasa gran cosa. Cambia el aire de superficie, el calentamiento y la estabilidad hasta que la nube crezca hasta la tropopausa (el techo de la capa donde ocurre el tiempo), donde tiene que extenderse hacia los lados en forma de yunque.'),
    ],
    start: make({ ...SUNNY_DAY, tempC: 26, dewPointC: 14, heatingExcessC: 0.5, lowLevelLapse: 9, inversionBaseKm: 1.3, inversionStrengthC: 1, lapseRate: 5.2, rhLow: 70, rhMid: 50, rhHigh: 40, tropopauseKm: 15 }),
    controls: ['temp', 'dewPoint', 'heating', 'lapse'],
    locked: ['rh'],
    goals: [
      {
        id: 'cumulus',
        text: () => L('Get any buoyant cloud to form.', 'Logra que se forme cualquier nube que flote.'),
        check: (c) => c.cloud.type !== 'none' && c.cloud.convective,
        demo: { tempC: 30, dewPointC: 22, heatingExcessC: 2 },
      },
      {
        id: 'towering',
        text: (u) => L(`Grow it into a towering cumulus at least ${fmtAlt(3000, u)} deep.`, `Hazla crecer hasta un cúmulo de gran desarrollo de al menos ${fmtAlt(3000, u)} de espesor.`),
        check: (c) => c.cloud.convective && c.cloud.depthM >= 3000,
        demo: { tempC: 31, dewPointC: 23, heatingExcessC: 2, lapseRate: 6 },
      },
      {
        id: 'cb',
        text: () => L('Push it to the tropopause: a cumulonimbus with an anvil.', 'Llévala hasta la tropopausa: un cumulonimbo con yunque.'),
        check: (c) => c.cloud.type === 'cumulonimbus' && c.cloud.anvil,
        demo: { tempC: 32, dewPointC: 24, heatingExcessC: 2, lapseRate: 6.4 },
      },
    ],
    debrief:
      L('The storm stopped at the tropopause because the stratosphere above it is one enormous inversion. With nowhere to go, the rising air spread out flat. Take away any one ingredient — dry the air, stabilise it, or remove the heating — and the storm does not happen. (SkyLab does not yet model rain, lightning or gusts.)', 'La tormenta se detuvo en la tropopausa porque la estratosfera de arriba es una inversión enorme. Sin a dónde ir, el aire que subía se extendió en plano. Quita cualquier ingrediente (seca el aire, estabilízalo o quita el calentamiento) y la tormenta no ocurre. (SkyLab todavía no modela la lluvia, los rayos ni las ráfagas.)'),
    skyTip: L('An anvil is a storm that has reached the top of the weather layer. It spreads downwind, so the anvil often arrives overhead well before the storm itself — an early warning at sea.', 'Un yunque es una tormenta que llegó al techo de la capa del tiempo. Se extiende a favor del viento, así que el yunque muchas veces llega sobre ti mucho antes que la tormenta misma: un aviso temprano en el mar.'),
    quiz: {
      question: L('Which change would most likely prevent this thunderstorm?', '¿Qué cambio tiene más probabilidades de evitar esta tormenta?'),
      options: [L('A much lower dew point', 'Un punto de rocío mucho más bajo'), L('A slightly lower sea-level pressure', 'Una presión a nivel del mar un poco más baja'), L('A wind from a different direction', 'Un viento de otra dirección')],
      correct: 0,
      because: L('Less water vapor means a higher cloud base and far less latent heat, so the cloud loses its fuel.', 'Menos vapor de agua significa una base de nube más alta y mucho menos calor latente, así que la nube pierde su combustible.'),
    },
  },
  {
    id: 'read-the-sky',
    title: L('Read the sky', 'Lee el cielo'),
    concept: L('Every cloud is a message about the air it formed in. Now run it backwards: make the air that makes the cloud.', 'Cada nube es un mensaje sobre el aire en el que se formó. Ahora hazlo al revés: crea el aire que forma la nube.'),
    intro: [
      L('This is the final level. All the controls are unlocked, including moisture aloft, the tropopause and wind. Build the atmosphere that produces each of these four skies, in any order.', 'Este es el último nivel. Todos los controles están desbloqueados, incluidos la humedad en altura, la tropopausa y el viento. Construye la atmósfera que produce cada uno de estos cuatro cielos, en cualquier orden.'),
      L('If you get stuck, think about what each one needs: how humid, how stable, how it is lifted, and whether there is a lid.', 'Si te atoras, piensa en lo que necesita cada uno: qué tan húmedo, qué tan estable, cómo se eleva y si hay una tapa.'),
    ],
    start: make({}),
    controls: 'all',
    goals: [
      {
        id: 'fog',
        text: () => L('Fog — cloud on the surface.', 'Niebla: una nube en la superficie.'),
        check: (c) => c.cloud.type === 'fog' || (c.model.surfaceRh >= 99.5 && c.zM < 400),
        demo: preset('coastal-fog'),
      },
      {
        id: 'cumulus',
        text: () => L('Fair-weather cumulus — small, buoyant, rising on its own (Buoyant mode).', 'Cúmulos de buen tiempo: pequeños, flotan y suben solos (modo Por flotación).'),
        check: (c) => c.cloud.type === 'cumulus' && c.scenario.liftMode === 'buoyant' && atTop(c),
        demo: preset('fair-weather-cumulus'),
      },
      {
        id: 'stratocumulus',
        text: () => L('Stratocumulus — a lumpy sheet spread out under a lid, in moist air.', 'Estratocúmulos: una capa grumosa extendida bajo una tapa, en aire húmedo.'),
        check: (c) => c.cloud.type === 'stratocumulus' && atTop(c),
        demo: preset('stratocumulus'),
      },
      {
        id: 'cumulonimbus',
        text: () => L('Cumulonimbus with an anvil.', 'Cumulonimbo con yunque.'),
        check: (c) => c.cloud.type === 'cumulonimbus' && c.cloud.anvil,
        demo: preset('deep-convection'),
      },
    ],
    debrief:
      L('You can now read a sky in terms of causes. Fog: air cooled to its dew point. Small cumulus: thermals under a lid in dryish air. Stratocumulus: the same lid, but moist air that spreads out. Cumulonimbus: moisture, instability and a trigger with no lid until the tropopause. The Free Lab is yours for experiments of your own.', 'Ya puedes leer un cielo a partir de sus causas. Niebla: aire enfriado hasta su punto de rocío. Cúmulos pequeños: térmicas bajo una tapa en aire más bien seco. Estratocúmulos: la misma tapa, pero con aire húmedo que se extiende. Cumulonimbo: humedad, inestabilidad y un disparador, sin tapa hasta la tropopausa. El Laboratorio libre es tuyo para tus propios experimentos.'),
    skyTip: L('Before you sail, look up and ask: how high are the bases, how tall are the tops, are they growing or flattening, and what is stopping them?', 'Antes de salir a navegar, mira hacia arriba y pregúntate: ¿qué tan altas están las bases, qué tan altas son las cimas, están creciendo o aplanándose, y qué las detiene?'),
    quiz: {
      question: L('Small cumulus in the morning are noticeably taller each time you look, with hard, bulging tops. You should expect…', 'Por la mañana, los cúmulos pequeños se ven notablemente más altos cada vez que miras, con cimas duras y abultadas. Deberías esperar…'),
      options: [L('fog by afternoon', 'niebla por la tarde'), L('steadily improving weather', 'que el tiempo mejore poco a poco'), L('possible showers or thunderstorms later', 'posibles chubascos o tormentas más tarde')],
      correct: 2,
      because: L('Growing towers with crisp tops mean an unstable atmosphere with no effective lid — the ingredients for deep convection.', 'Las torres que crecen con cimas nítidas indican una atmósfera inestable sin una tapa eficaz: los ingredientes de la convección profunda.'),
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
