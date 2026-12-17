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
import { L } from '../i18n'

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
    title: L('Pressure makes wind', 'La presión crea el viento'),
    concept: L('Wind is air being pushed from higher pressure toward lower pressure. The steeper the difference, the stronger the wind.', 'El viento es aire empujado desde la presión más alta hacia la más baja. Cuanto más pronunciada la diferencia, más fuerte el viento.'),
    intro: [
      L('Air pressure is the weight of the air above you, and it is never quite the same in two places. Where it is higher, air is squeezed outward toward where it is lower. That push is the only thing that ever starts a wind.', 'La presión del aire es el peso del aire que tienes encima, y nunca es exactamente igual en dos lugares. Donde es más alta, el aire es empujado hacia donde es más baja. Ese empuje es lo único que hace nacer un viento.'),
      L('On a weather map, lines called isobars join places with equal pressure — like height contours on a chart of a hill. What matters is not the pressure itself but how fast it changes across the map: a big difference, or the same difference packed into a short distance, makes a strong wind.', 'En un mapa del tiempo, unas líneas llamadas isobaras unen lugares con la misma presión, como las curvas de nivel en el mapa de un cerro. Lo que importa no es la presión en sí, sino qué tan rápido cambia en el mapa: una diferencia grande, o la misma diferencia en una distancia corta, produce un viento fuerte.'),
      L('Ignore which way the arrows point for now. That is the puzzle in the next level.', 'Por ahora no te fijes hacia dónde apuntan las flechas. Ese es el acertijo del siguiente nivel.'),
    ],
    scene: 'pressure',
    start: make({ dpHpa: 0, distanceKm: 500 }),
    controls: ['dpHpa', 'distanceKm'],
    goals: [
      {
        id: 'breeze',
        text: (_u, w) => L(`Create a pressure difference that gives a pleasant sailing breeze of ${spd(8, w)} to ${spd(14, w)} at the boat.`, `Crea una diferencia de presión que dé una brisa agradable para navegar, de ${spd(8, w)} a ${spd(14, w)}, en el barco.`),
        check: (r) => r.pressure.surface.speedKt >= 8 && r.pressure.surface.speedKt <= 14,
        demo: { dpHpa: 2.5 },
      },
      {
        id: 'gale',
        text: (_u, w) => L(`Now make a gale: ${spd(34, w)} or more. Try doing it by squeezing the isobars closer together.`, `Ahora crea un temporal: ${spd(34, w)} o más. Intenta hacerlo juntando más las isobaras.`),
        check: (r) => r.pressure.surface.speedKt >= 34,
        demo: { dpHpa: 6, distanceKm: 250 },
      },
    ],
    debrief:
      L('With no pressure difference there was no wind at all. Doubling the difference doubled the wind, and so did halving the distance. That is why forecasters look at how tightly packed the isobars are: close together means strong wind, far apart means light air.', 'Sin diferencia de presión no había nada de viento. Duplicar la diferencia duplicó el viento, y lo mismo pasó al reducir la distancia a la mitad. Por eso los pronosticadores miran qué tan juntas están las isobaras: juntas significa viento fuerte, separadas significa viento suave.'),
    skyTip: L('A barometer that is changing fast means the pressure pattern is steep or moving quickly. A fall of 3 hPa or more in three hours is a classic warning of strong wind to come.', 'Un barómetro que cambia rápido significa que el patrón de presión es pronunciado o se mueve rápido. Una caída de 3 hPa o más en tres horas es un aviso clásico de que viene viento fuerte.'),
    quiz: {
      question: L('On a weather map the isobars over your sailing area are spaced very far apart. Expect…', 'En un mapa del tiempo, las isobaras sobre tu zona de navegación están muy separadas. Espera…'),
      options: [L('strong wind', 'viento fuerte'), L('light wind', 'viento suave'), L('rain', 'lluvia')],
      correct: 1,
      because: L('Widely spaced isobars mean pressure changes slowly with distance, so there is little force to move the air.', 'Las isobaras muy separadas significan que la presión cambia despacio con la distancia, así que hay poca fuerza para mover el aire.'),
    },
  },
  {
    id: 'w-turning-wind',
    title: L('Why the wind turns', 'Por qué gira el viento'),
    concept: L('On a spinning Earth, wind does not blow straight from high to low. It blows around them — with low pressure on your left when the wind is at your back.', 'En una Tierra que gira, el viento no sopla en línea recta de la alta a la baja. Sopla alrededor de ellas, con la baja presión a tu izquierda cuando tienes el viento a la espalda.'),
    intro: [
      L('You might expect air to rush straight from high pressure into low, like water down a drain. It tries to. But the Earth is turning underneath it, and over hundreds of miles that turning swings moving air to the right in the Northern Hemisphere (the Coriolis effect).', 'Podrías pensar que el aire corre directo de la alta presión a la baja, como el agua por un desagüe. Lo intenta. Pero la Tierra gira debajo de él, y a lo largo de cientos de kilómetros ese giro desvía el aire en movimiento hacia la derecha en el hemisferio norte (el efecto Coriolis).'),
      L('The result is that wind ends up blowing almost along the isobars, circling anticlockwise around a low and clockwise around a high. Near the surface, friction slows the air and lets it angle a little inward toward the low.', 'El resultado es que el viento termina soplando casi a lo largo de las isobaras, girando en sentido contrario al reloj alrededor de una baja y en el sentido del reloj alrededor de una alta. Cerca de la superficie, el roce frena el aire y lo deja desviarse un poco hacia adentro, hacia la baja.'),
      L('That gives sailors a rule over 150 years old, Buys Ballot’s law: stand with your back to the wind and the low pressure is on your left, slightly ahead. Move the Low around your boat and watch the wind.', 'Eso les da a los navegantes una regla de más de 150 años, la ley de Buys Ballot: ponte de espaldas al viento y la baja presión queda a tu izquierda, un poco adelante. Mueve la Baja alrededor de tu barco y observa el viento.'),
    ],
    scene: 'pressure',
    start: make({ dpHpa: 5, distanceKm: 500, lowBearingDeg: 0 }),
    controls: ['lowBearingDeg'],
    goals: [
      {
        id: 'southeast',
        text: () => L('Galveston’s usual summer wind is a south-easterly. Put the Low where it must be for the wind at your boat to blow from the south-east.', 'El viento habitual de verano en Galveston viene del sureste. Pon la Baja donde tiene que estar para que el viento en tu barco sople desde el sureste.'),
        check: (r) => angleBetween(r.pressure.surface.fromDeg, 135) <= 12,
        demo: { lowBearingDeg: 241 },
      },
      {
        id: 'norther',
        text: () => L('Now make a “norther”: wind from the north. Where is the Low this time?', 'Ahora crea un «norte»: viento del norte. ¿Dónde está la Baja esta vez?'),
        check: (r) => angleBetween(r.pressure.surface.fromDeg, 0) <= 12,
        demo: { lowBearingDeg: 106 },
      },
    ],
    debrief:
      L('For a south-easterly the low had to sit to the west-south-west; for a norther, to the east. In both cases it was on the left of someone standing with their back to the wind. Turn that around and you have a forecasting tool: feel the wind, and you know roughly where the bad weather is — and whether the wind shifting means it is passing north or south of you.', 'Para un viento del sureste la baja tenía que estar al oeste-suroeste; para un norte, al este. En los dos casos estaba a la izquierda de alguien de espaldas al viento. Dale la vuelta y tienes una herramienta de pronóstico: siente el viento y sabrás más o menos dónde está el mal tiempo, y si el cambio del viento significa que pasa al norte o al sur de ti.'),
    skyTip: L('Back to the wind, low on your left (Northern Hemisphere). If the wind then shifts clockwise over the hours (veers), the low is passing on your left-hand side; anticlockwise (backs), on your right.', 'De espaldas al viento, la baja a tu izquierda (hemisferio norte). Si con las horas el viento gira en el sentido del reloj (rola a la derecha), la baja está pasando por tu izquierda; si gira al revés (rola a la izquierda), por tu derecha.'),
    quiz: {
      question: L('You are facing directly into the wind. The low pressure is roughly…', 'Estás de frente al viento. La baja presión está más o menos…'),
      options: [L('on your right', 'a tu derecha'), L('on your left', 'a tu izquierda'), L('straight behind you', 'justo detrás de ti')],
      correct: 0,
      because: L('With your back to the wind the low is on your left — so facing into it, the low is on your right.', 'De espaldas al viento la baja está a tu izquierda, así que de frente al viento la baja está a tu derecha.'),
    },
  },
  {
    id: 'w-friction',
    title: L('The drag of the surface', 'El roce de la superficie'),
    concept: L('Friction slows the wind near the surface and bends it toward low pressure — more over land than over water.', 'El roce frena el viento cerca de la superficie y lo desvía hacia la baja presión, más sobre tierra que sobre agua.'),
    intro: [
      L('A thousand metres up, nothing touches the wind and it runs fast along the isobars (the blue arrow). At the surface, waves, trees and buildings drag on it. Slower air is turned less by the Earth’s rotation, so the pressure push wins a little and the surface wind (orange) angles in toward the low.', 'A mil metros de altura nada toca el viento y corre rápido a lo largo de las isobaras (la flecha azul). En la superficie, las olas, los árboles y los edificios lo frenan. El aire más lento se desvía menos por la rotación de la Tierra, así que el empuje de la presión gana un poco y el viento en superficie (naranja) se inclina hacia la baja.'),
      L('Open water is smooth, so the loss is small. Land is rough, so wind over land is slower and bent further.', 'El agua abierta es lisa, así que la pérdida es pequeña. La tierra es rugosa, así que el viento sobre tierra es más lento y se desvía más.'),
      L('This is also where gusts come from. A gust is a lump of that faster air from aloft mixed down to the surface. It arrives stronger and, in the Northern Hemisphere, from a direction slightly clockwise of the steady wind.', 'De aquí también vienen las ráfagas. Una ráfaga es un trozo de ese aire más rápido de arriba que baja mezclado hasta la superficie. Llega más fuerte y, en el hemisferio norte, desde una dirección un poco girada en el sentido del reloj respecto al viento constante.'),
    ],
    scene: 'pressure',
    start: make({ dpHpa: 6, distanceKm: 500, lowBearingDeg: 315, surface: 'sea' }),
    controls: ['surface', 'dpHpa'],
    goals: [
      {
        id: 'land',
        text: () => L('Move from open water to land. Watch the surface wind slow down and swing toward the Low.', 'Pasa del agua abierta a la tierra. Mira cómo el viento en superficie se frena y gira hacia la Baja.'),
        check: (r) => r.state.surface === 'land',
        demo: { surface: 'land' },
      },
      {
        id: 'compare',
        text: (_u, w) => L(`Staying over land, raise the pressure difference until the surface wind is back up to ${spd(25, w)}. Note how much faster the wind aloft now is.`, `Sin salir de la tierra, sube la diferencia de presión hasta que el viento en superficie vuelva a ${spd(25, w)}. Fíjate cuánto más rápido es ahora el viento en altura.`),
        check: (r) => r.state.surface === 'land' && r.pressure.surface.speedKt >= 25,
        demo: { surface: 'land', dpHpa: 7.5 },
      },
    ],
    debrief:
      L('The same pressure pattern gave less wind over land, from a direction turned further toward the low. To get the same surface wind you needed a steeper pressure pattern — and a much faster wind overhead, ready to come down in gusts. (Real surface winds lose more speed than this simple friction model shows, especially over land.)', 'El mismo patrón de presión dio menos viento sobre tierra, desde una dirección más girada hacia la baja. Para tener el mismo viento en superficie necesitaste un patrón de presión más pronunciado, y un viento mucho más rápido arriba, listo para bajar en ráfagas. (Los vientos reales en superficie pierden más velocidad de lo que muestra este modelo simple de roce, sobre todo sobre tierra.)'),
    skyTip: L('Leaving a harbour, expect the wind to freshen and shift clockwise (veer) as you reach open water. In gusty conditions, each gust veers too — useful on starboard tack, awkward on port.', 'Al salir de un puerto, espera que el viento refresque y gire en el sentido del reloj al llegar a agua abierta. Con viento racheado, cada ráfaga también gira así: útil amurado a estribor, incómodo amurado a babor.'),
    quiz: {
      question: L('A gust hits. Compared with the steady wind, in the Northern Hemisphere it usually comes from…', 'Llega una ráfaga. Comparada con el viento constante, en el hemisferio norte suele venir de…'),
      options: [L('a direction a little clockwise (veered)', 'una dirección un poco girada en el sentido del reloj'), L('a direction a little anticlockwise (backed)', 'una dirección un poco girada en contra del reloj'), L('exactly the same direction', 'exactamente la misma dirección')],
      correct: 0,
      because: L('A gust is faster air from aloft, where the wind is less affected by friction and so blows from a more clockwise direction.', 'Una ráfaga es aire más rápido de arriba, donde el roce afecta menos al viento y por eso sopla desde una dirección más girada en el sentido del reloj.'),
    },
  },
  {
    id: 'w-sea-breeze',
    title: L('The sea breeze', 'La brisa marina'),
    concept: L('Land heats faster than water. The warmed air rises, and cooler air from the sea slides in underneath.', 'La tierra se calienta más rápido que el agua. El aire calentado sube, y el aire más fresco del mar entra por debajo.'),
    intro: [
      L('You already know that pressure differences make wind. The sun can build one right at the coast. By afternoon the land is hotter than the Gulf; air over the land warms, expands and rises, and pressure near the ground on the landward side drops slightly.', 'Ya sabes que las diferencias de presión crean viento. El sol puede crear una justo en la costa. Por la tarde la tierra está más caliente que el Golfo; el aire sobre la tierra se calienta, se expande y sube, y la presión cerca del suelo del lado de tierra baja un poco.'),
      L('Cooler, heavier air over the water then pushes inland beneath it. That onshore flow is the sea breeze. Higher up the air returns seaward and sinks, completing a loop a few hundred metres deep.', 'Entonces el aire más fresco y pesado sobre el agua avanza tierra adentro por debajo. Ese flujo hacia tierra es la brisa marina. Más arriba el aire regresa hacia el mar y baja, cerrando un circuito de unos cientos de metros de espesor.'),
      L('It is a small, local wind. A strong enough large-scale wind blowing the other way can stop it reaching the coast at all.', 'Es un viento pequeño y local. Un viento de gran escala lo bastante fuerte que sople en sentido contrario puede impedir que llegue a la costa.'),
    ],
    scene: 'breeze',
    start: make({ landTempC: 28, seaTempC: 28, gradientOnshoreKt: 0, dewPointC: 16 }),
    controls: ['landTempC', 'gradientOnshoreKt'],
    goals: [
      {
        id: 'breeze',
        text: (_u, w) => L(`Heat the land until the sea breeze reaches ${spd(10, w)}.`, `Calienta la tierra hasta que la brisa marina llegue a ${spd(10, w)}.`),
        check: (r) => r.breeze.kind === 'sea-breeze' && r.breeze.netKt >= 10,
        demo: { landTempC: 33 },
      },
      {
        id: 'blocked',
        text: () => L('Now add an offshore large-scale wind strong enough to hold the sea breeze off the coast.', 'Ahora agrega un viento de gran escala hacia el mar, lo bastante fuerte para que la brisa marina no llegue a la costa.'),
        check: (r) => r.breeze.thermalKt > 5 && !r.breeze.established,
        demo: { landTempC: 33, gradientOnshoreKt: -20 },
      },
    ],
    debrief:
      L('A few degrees of difference was enough for a good sailing breeze, and it grew as the land heated — which is why sea breezes start late morning, peak mid-afternoon and fade at sunset. An opposing wind did not just weaken it: beyond a point the breeze never arrived. (The breeze strength uses a density-current formula; the cut-off rule is a simplification.)', 'Unos pocos grados de diferencia bastaron para una buena brisa de navegación, y creció mientras la tierra se calentaba; por eso las brisas marinas empiezan a media mañana, alcanzan su máximo a media tarde y se apagan al atardecer. Un viento en contra no solo la debilitó: pasado cierto punto, la brisa nunca llegó. (La fuerza de la brisa usa una fórmula de corriente de densidad; la regla del corte es una simplificación.)'),
    skyTip: L('A calm, hot, clear morning with a light offshore drift is a classic sea-breeze day. Watch for a dark line of ripples approaching from seaward, and cumulus forming over the land.', 'Una mañana calmada, calurosa y despejada con una leve brisa hacia el mar es un día clásico de brisa marina. Busca una línea oscura de rizos en el agua que se acerca desde el mar, y cúmulos formándose sobre la tierra.'),
    quiz: {
      question: L('When is a sea breeze usually strongest?', '¿Cuándo suele ser más fuerte la brisa marina?'),
      options: [L('Just before dawn', 'Justo antes del amanecer'), L('Mid-afternoon', 'A media tarde'), L('Around midnight', 'Cerca de la medianoche')],
      correct: 1,
      because: L('It is driven by the land being hotter than the sea, and that difference peaks in mid-afternoon.', 'La mueve que la tierra esté más caliente que el mar, y esa diferencia llega a su máximo a media tarde.'),
    },
  },
  {
    id: 'w-land-breeze',
    title: L('The land breeze', 'La brisa terrestre'),
    concept: L('At night the land cools below the sea temperature and the circulation reverses — more gently.', 'De noche la tierra se enfría por debajo de la temperatura del mar y la circulación se invierte, más suave.'),
    intro: [
      L('Water holds its heat; land does not. After sunset the ground cools quickly while the Gulf barely changes. Before dawn the land can be several degrees cooler than the water.', 'El agua guarda su calor; la tierra no. Después del atardecer el suelo se enfría rápido mientras el Golfo casi no cambia. Antes del amanecer la tierra puede estar varios grados más fresca que el agua.'),
      L('Now the heavier air is over the land, and it drains out across the coast as an offshore land breeze. The cooled layer is shallow, so the breeze is lighter than its daytime cousin.', 'Ahora el aire más pesado está sobre la tierra, y sale por la costa como una brisa terrestre hacia el mar. La capa enfriada es delgada, así que la brisa es más suave que su prima de día.'),
    ],
    scene: 'breeze',
    start: make({ landTempC: 28, seaTempC: 28, gradientOnshoreKt: 0, dewPointC: 16 }),
    controls: ['landTempC', 'seaTempC'],
    goals: [
      {
        id: 'offshore',
        text: (_u, w) => L(`Cool the land until an offshore breeze of at least ${spd(5, w)} is blowing.`, `Enfría la tierra hasta que sople una brisa hacia el mar de al menos ${spd(5, w)}.`),
        check: (r) => r.breeze.kind === 'land-breeze' && r.breeze.netKt <= -5,
        demo: { landTempC: 23 },
      },
      {
        id: 'compare',
        text: (u) => L(`Now make the land warmer than the sea by ${fmtTempDelta(5, u, 0)} or more and compare the strength.`, `Ahora haz la tierra ${fmtTempDelta(5, u, 0)} o más cálida que el mar y compara la fuerza.`),
        check: (r) => r.breeze.deltaTC >= 5 && r.breeze.kind === 'sea-breeze',
        demo: { landTempC: 33 },
      },
    ],
    debrief:
      L('The same temperature difference made a much stronger breeze by day than by night. Daytime heating stirs a deep layer of air; night-time cooling affects only a shallow one, so there is less weight of air to push. Between the two, around sunrise and sunset, there is often a calm.', 'La misma diferencia de temperatura dio una brisa mucho más fuerte de día que de noche. El calentamiento de día mezcla una capa de aire profunda; el enfriamiento de noche afecta solo una delgada, así que hay menos peso de aire para empujar. Entre las dos, cerca del amanecer y del atardecer, muchas veces hay calma.'),
    skyTip: L('Planning a dawn departure? Expect a light offshore wind that dies mid-morning, a lull, then the onshore breeze filling in.', '¿Piensas salir al amanecer? Espera un viento suave hacia el mar que se apaga a media mañana, una calma, y luego la brisa hacia tierra que va entrando.'),
    quiz: {
      question: L('Just before sunrise on a clear, quiet night, the wind at the coast is most likely…', 'Justo antes del amanecer, después de una noche despejada y tranquila, lo más probable es que el viento en la costa sea…'),
      options: [L('a fresh onshore breeze', 'una brisa fresca hacia tierra'), L('a light offshore breeze', 'una brisa suave hacia el mar'), L('a gale', 'un temporal')],
      correct: 1,
      because: L('The land has cooled below the sea temperature overnight, so cool air drains gently seaward.', 'Durante la noche la tierra se enfrió por debajo de la temperatura del mar, así que el aire fresco sale suavemente hacia el mar.'),
    },
  },
  {
    id: 'w-cold-front',
    title: L('A cold front arrives', 'Llega un frente frío'),
    concept: L('A front is the edge of a different air mass. Its passage follows a recognisable order: falling pressure, a sudden wind shift, then colder, drier air.', 'Un frente es el borde de otra masa de aire. Su paso sigue un orden reconocible: la presión baja, el viento cambia de golpe, y luego llega aire más frío y seco.'),
    intro: [
      L('Lows drag boundaries with them. A cold front is the leading edge of colder, drier air pushing under the warm, humid air ahead of it — on the Texas coast, usually arriving from the north-west.', 'Las bajas arrastran límites con ellas. Un frente frío es el borde delantero de un aire más frío y seco que se mete bajo el aire cálido y húmedo que tiene delante; en la costa de Texas suele llegar desde el noroeste.'),
      L('This level is a conceptual demonstration: the order of events is typical, the numbers are illustrative. Use the time slider to carry your boat left to right through the front — out of the warm air and into the cold — and watch the barometer, the wind arrow, the thermometer and the sky. (In reality it is the front that moves over you; the picture just shows the two of you passing.)', 'Este nivel es una demostración conceptual: el orden de los hechos es típico, los números son ilustrativos. Usa el control del tiempo para llevar tu barco de izquierda a derecha a través del frente (del aire cálido al frío) y observa el barómetro, la flecha del viento, el termómetro y el cielo. (En realidad es el frente el que pasa sobre ti; el dibujo solo muestra cómo se cruzan.)'),
    ],
    scene: 'front',
    start: make({ frontHour: -11, frontStrength: 2 }),
    controls: ['frontHour', 'frontStrength'],
    goals: [
      {
        id: 'trough',
        text: () => L('Advance time until the pressure is at its lowest. What is the sky doing?', 'Avanza el tiempo hasta que la presión esté en su punto más bajo. ¿Qué está haciendo el cielo?'),
        check: (r) => Math.abs(r.state.frontHour) <= 0.3,
        demo: { frontHour: 0 },
      },
      {
        id: 'behind',
        text: (u) => L(`Carry on until the wind has swung to the north-west or north and the air is at least ${fmtTempDelta(5, u, 0)} colder than before.`, `Sigue hasta que el viento haya girado al noroeste o al norte y el aire esté al menos ${fmtTempDelta(5, u, 0)} más frío que antes.`),
        check: (r) => r.state.frontHour > 0 && 25 - r.front.tempC >= 5 && (r.front.wind.fromDeg >= 300 || r.front.wind.fromDeg <= 30),
        demo: { frontHour: 4 },
      },
    ],
    debrief:
      L('Ahead of the front: a warm, humid southerly, pressure falling, cloud thickening. At the front: lowest pressure, a line of heavy showers or storms, and the wind jumping from south-west to north-west in minutes, often with its strongest gusts. Behind: pressure rising quickly, temperature and dew point dropping, the sky clearing. The wind shift is the front.', 'Antes del frente: viento del sur cálido y húmedo, presión bajando, nubes que se espesan. En el frente: la presión más baja, una línea de chubascos fuertes o tormentas, y el viento saltando del suroeste al noroeste en minutos, muchas veces con sus ráfagas más fuertes. Detrás: la presión sube rápido, la temperatura y el punto de rocío bajan, y el cielo se despeja. El cambio de viento es el frente.'),
    skyTip: L('A steadily falling barometer with a strengthening southerly is your warning. A dark line of cloud to the north-west means the shift is close: reef and prepare for a sudden wind from the opposite side.', 'Un barómetro que baja sin parar con un viento del sur que se refuerza es tu aviso. Una línea oscura de nubes al noroeste significa que el cambio está cerca: toma rizos y prepárate para un viento repentino del lado contrario.'),
    quiz: {
      question: L('The wind has just swung from south-west to north-west and the barometer has started rising. The front…', 'El viento acaba de girar del suroeste al noroeste y el barómetro empezó a subir. El frente…'),
      options: [L('is still several hours away', 'todavía está a varias horas'), L('has just passed', 'acaba de pasar'), L('has turned back', 'se dio la vuelta')],
      correct: 1,
      because: L('The abrupt clockwise wind shift together with pressure starting to rise marks the moment of passage.', 'El giro brusco del viento en el sentido del reloj, junto con la presión que empieza a subir, marca el momento del paso.'),
    },
  },
  {
    id: 'w-outflow',
    title: L('The storm’s gust front', 'El frente de ráfagas de la tormenta'),
    concept: L('A thunderstorm’s downdraft hits the surface and spreads outward as a wall of cold wind that arrives before the rain.', 'La corriente descendente de una tormenta choca con la superficie y se extiende como un muro de viento frío que llega antes que la lluvia.'),
    intro: [
      L('Rain falling from a thunderstorm drags air down with it and chills it by evaporation. That cold, heavy air plunges to the surface and spreads out in all directions, like water poured on a table.', 'La lluvia que cae de una tormenta arrastra aire hacia abajo y lo enfría por evaporación. Ese aire frío y pesado se desploma hasta la superficie y se extiende en todas direcciones, como agua derramada sobre una mesa.'),
      L('Its leading edge is the gust front. It can run many miles ahead of the storm, so the first thing a sailor feels is not rain but a sudden cold blast from the direction of the storm. The colder the outflow, the heavier it is and the faster it travels.', 'Su borde delantero es el frente de ráfagas. Puede adelantarse muchos kilómetros a la tormenta, así que lo primero que siente un navegante no es la lluvia, sino un golpe de viento frío repentino desde la dirección de la tormenta. Cuanto más frío el flujo de salida, más pesado es y más rápido viaja.'),
      L('In the picture the downdraft arrows start orange at cloud level, where the air is still warm, and turn blue as evaporating rain chills it. At the surface they turn outward on both sides of the storm.', 'En el dibujo, las flechas de la corriente descendente empiezan naranjas a nivel de la nube, donde el aire todavía está cálido, y se vuelven azules cuando la lluvia que se evapora lo enfría. En la superficie giran hacia afuera a los dos lados de la tormenta.'),
    ],
    scene: 'outflow',
    start: make({ coldPoolC: 4, stormDistanceKm: 12, outflowMinutes: 0 }),
    controls: ['coldPoolC', 'stormDistanceKm', 'outflowMinutes'],
    goals: [
      {
        id: 'fast',
        text: (_u, w) => L(`Make the outflow cold enough that the gust front travels at ${spd(25, w)} or more.`, `Haz el flujo de salida lo bastante frío para que el frente de ráfagas viaje a ${spd(25, w)} o más.`),
        check: (r) => r.outflow.speedKt >= 25,
        demo: { coldPoolC: 12 },
      },
      {
        id: 'arrive',
        text: () => L('Press Play (or move the time slider) and watch it reach your boat. Note how long you had.', 'Presiona Iniciar (o mueve el control del tiempo) y mira cómo llega a tu barco. Fíjate cuánto tiempo tuviste.'),
        check: (r) => r.outflow.arrived && r.state.outflowMinutes > 0,
        demo: { coldPoolC: 12, outflowMinutes: 60 },
      },
    ],
    debrief:
      L('From 12 km away, a strong gust front reached you in about a quarter of an hour — and the rain was still well behind it. The speed here comes from a density-current formula; real gusts inside the outflow can be stronger still, and SkyLab does not predict them.', 'Desde 12 km de distancia, un frente de ráfagas fuerte te alcanzó en unos quince minutos, y la lluvia todavía venía bastante atrás. La velocidad aquí sale de una fórmula de corriente de densidad; las ráfagas reales dentro del flujo de salida pueden ser aún más fuertes, y SkyLab no las predice.'),
    skyTip: L('A low, dark, shelf-like cloud advancing from a storm marks the gust front. If you see one, the wind shift is minutes away: shorten sail now, before the cold air arrives.', 'Una nube baja y oscura, como una repisa, que avanza desde una tormenta marca el frente de ráfagas. Si ves una, el cambio de viento está a minutos: reduce vela ahora, antes de que llegue el aire frío.'),
    quiz: {
      question: L('A thunderstorm is several miles away and the air suddenly turns cool with a sharp gust from its direction. You should expect…', 'Una tormenta está a varios kilómetros y de repente el aire se pone fresco con una ráfaga fuerte desde su dirección. Deberías esperar…'),
      options: [L('the storm to be weakening', 'que la tormenta se esté debilitando'), L('stronger wind immediately and rain soon after', 'viento más fuerte de inmediato y lluvia poco después'), L('a sea breeze', 'una brisa marina')],
      correct: 1,
      because: L('That is the gust front: the leading edge of the storm’s cold outflow, which arrives ahead of the rain.', 'Ese es el frente de ráfagas: el borde delantero del flujo de salida frío de la tormenta, que llega antes que la lluvia.'),
    },
  },
]

export const TOGETHER_LEVELS: WindLevel[] = [
  {
    id: 't-sea-breeze-clouds',
    title: L('Clouds that mark the breeze', 'Nubes que marcan la brisa'),
    concept: L('Where sea-breeze air is forced upward over the land, it can reach its condensation level and draw a line of cumulus.', 'Donde el aire de la brisa marina es empujado hacia arriba sobre la tierra, puede llegar a su nivel de condensación y dibujar una línea de cúmulos.'),
    intro: [
      L('Two ideas you already have meet here. The sea breeze has a rising branch over the land. And rising air that cools to its dew point makes a cloud.', 'Aquí se juntan dos ideas que ya conoces. La brisa marina tiene una rama que sube sobre la tierra. Y el aire que sube y se enfría hasta su punto de rocío forma una nube.'),
      L('So a sea breeze often announces itself with a line of cumulus a little way inland, while the sky over the cooler water stays clear. Whether the line appears depends on moisture: the cloud base must be lower than the top of the circulation.', 'Así que una brisa marina muchas veces se anuncia con una línea de cúmulos un poco tierra adentro, mientras el cielo sobre el agua más fresca sigue despejado. Que aparezca la línea depende de la humedad: la base de la nube tiene que estar más abajo que el techo de la circulación.'),
    ],
    scene: 'breeze',
    start: make({ landTempC: 29, seaTempC: 27, gradientOnshoreKt: 0, dewPointC: 14 }),
    controls: ['landTempC', 'dewPointC'],
    goals: [
      {
        id: 'cloudy',
        text: (_u, w) => L(`Make a sea breeze of ${spd(10, w)} or more with a line of cumulus over the land.`, `Crea una brisa marina de ${spd(10, w)} o más con una línea de cúmulos sobre la tierra.`),
        check: (r) => r.breeze.kind === 'sea-breeze' && r.breeze.netKt >= 10 && r.breeze.cloudLine,
        demo: { landTempC: 33, dewPointC: 26 },
      },
      {
        id: 'blue',
        text: (_u, w) => L(`Now keep the breeze at ${spd(10, w)} or more but make the cloud line disappear.`, `Ahora mantén la brisa en ${spd(10, w)} o más, pero haz que desaparezca la línea de nubes.`),
        check: (r) => r.breeze.kind === 'sea-breeze' && r.breeze.netKt >= 10 && !r.breeze.cloudLine,
        demo: { landTempC: 33, dewPointC: 12 },
      },
    ],
    debrief:
      L('The wind was the same both times. Only the humidity changed, and with it the cloud base. In moist air the rising branch reaches its condensation level and you can see the breeze front as a line of cumulus; in dry air the same circulation is invisible.', 'El viento fue el mismo las dos veces. Solo cambió la humedad, y con ella la base de la nube. En aire húmedo la rama que sube llega a su nivel de condensación y puedes ver el frente de la brisa como una línea de cúmulos; en aire seco la misma circulación es invisible.'),
    skyTip: L('Cumulus building over the shore while it stays clear offshore means the sea breeze is working. If those cumulus grow tall along the line, the breeze front may trigger afternoon showers or storms just inland.', 'Cúmulos que crecen sobre la costa mientras mar adentro sigue despejado significa que la brisa marina está funcionando. Si esos cúmulos crecen altos a lo largo de la línea, el frente de la brisa puede disparar chubascos o tormentas por la tarde, justo tierra adentro.'),
    quiz: {
      question: L('A line of cumulus sits a mile or two inland along the coast while the sky over the water is clear. Most likely…', 'Hay una línea de cúmulos uno o dos kilómetros tierra adentro a lo largo de la costa, mientras el cielo sobre el agua está despejado. Lo más probable es que…'),
      options: [L('a cold front is passing', 'esté pasando un frente frío'), L('a sea breeze is blowing', 'esté soplando una brisa marina'), L('fog is about to form', 'esté por formarse niebla')],
      correct: 1,
      because: L('The clear sky over cool water and cloud over the heated land is the signature of the sea-breeze circulation.', 'El cielo despejado sobre el agua fresca y las nubes sobre la tierra calentada son la firma de la circulación de la brisa marina.'),
    },
  },
  {
    id: 't-storm-breath',
    title: L('The storm’s cold breath', 'El aliento frío de la tormenta'),
    concept: L('The air a storm grows in decides how violent its outflow is: dry air beneath the cloud means more evaporation, colder air, and a faster gust front.', 'El aire en el que crece una tormenta decide qué tan violento es su flujo de salida: aire seco bajo la nube significa más evaporación, aire más frío y un frente de ráfagas más rápido.'),
    intro: [
      L('In the cloud track you grew a thunderstorm from warm, humid air. In the wind track you saw that colder outflow travels faster. Here they are joined: the cloud model decides whether a storm forms, and the dryness of the air below it sets how much rain can evaporate and chill the downdraft.', 'En la ruta de nubes hiciste crecer una tormenta a partir de aire cálido y húmedo. En la ruta de viento viste que un flujo de salida más frío viaja más rápido. Aquí se juntan: el modelo de nubes decide si se forma una tormenta, y lo seco del aire debajo fija cuánta lluvia puede evaporarse y enfriar la corriente descendente.'),
      L('There is a tension. Very humid air makes storms easily but leaves little room for evaporation. Drier air can produce a far colder downdraft — but dry it too much and no storm forms at all.', 'Hay una tensión. El aire muy húmedo forma tormentas fácilmente, pero deja poco espacio para la evaporación. El aire más seco puede dar una corriente descendente mucho más fría, pero si lo secas demasiado no se forma ninguna tormenta.'),
    ],
    scene: 'storm',
    start: make({ airTempC: 27, airDewC: 15, stormDistanceKm: 10, outflowMinutes: 0 }),
    controls: ['airTempC', 'airDewC', 'outflowMinutes'],
    goals: [
      {
        id: 'storm',
        text: () => L('Change the surface air until the cloud model grows a thunderstorm (cumulonimbus).', 'Cambia el aire de superficie hasta que el modelo de nubes forme una tormenta (cumulonimbo).'),
        check: (r) => r.storm.exists,
        demo: { airTempC: 32, airDewC: 25 },
      },
      {
        id: 'violent',
        text: (_u, w) => L(`Now find air that still grows a storm but gives a gust front of ${spd(18, w)} or more.`, `Ahora encuentra un aire que todavía forme tormenta pero dé un frente de ráfagas de ${spd(18, w)} o más.`),
        check: (r) => r.storm.exists && r.outflow.speedKt >= 18,
        demo: { airTempC: 32, airDewC: 24 },
      },
    ],
    debrief:
      L('The very humid air gave a storm with a mild outflow. Air with a bigger gap between temperature and dew point still built a storm — with a higher cloud base — and its rain fell through a deeper, drier layer, producing a colder, faster gust front. Widen the gap too far and the storm never forms. (The cooling used is the most evaporation could achieve, so treat the speed as an upper estimate.)', 'El aire muy húmedo dio una tormenta con un flujo de salida suave. Un aire con más diferencia entre la temperatura y el punto de rocío igual formó una tormenta (con la base más alta), y su lluvia cayó a través de una capa más profunda y seca, dando un frente de ráfagas más frío y rápido. Si agrandas demasiado la diferencia, la tormenta nunca se forma. (El enfriamiento que se usa es lo máximo que podría lograr la evaporación, así que toma la velocidad como un cálculo máximo.)'),
    skyTip: L('High-based storms on a hot day, with rain streaks that thin out before reaching the surface, are the ones to fear for wind. Low, soggy cloud bases mean heavy rain but usually less violent gusts.', 'Las tormentas de base alta en un día caluroso, con cortinas de lluvia que se adelgazan antes de llegar a la superficie, son las más temibles por el viento. Las bases bajas y empapadas significan lluvia fuerte, pero por lo general ráfagas menos violentas.'),
    quiz: {
      question: L('Two storms look the same size. Which is likely to produce the stronger gust front?', 'Dos tormentas se ven del mismo tamaño. ¿Cuál es más probable que produzca el frente de ráfagas más fuerte?'),
      options: [L('The one with a low cloud base in very humid air', 'La de base baja en aire muy húmedo'), L('The one with a high cloud base over hot, drier air', 'La de base alta sobre aire caliente y más seco'), L('They will be the same', 'Serán iguales')],
      correct: 1,
      because: L('Rain falling through a deep, dry layer evaporates more and chills the downdraft more, making heavier, faster outflow.', 'La lluvia que cae a través de una capa profunda y seca se evapora más y enfría más la corriente descendente, dando un flujo de salida más pesado y rápido.'),
    },
  },
  {
    id: 't-what-next',
    title: L('What happens next?', '¿Qué pasa después?'),
    concept: L('Reading weather is putting the sky, the wind and the barometer together and asking what they are about to do.', 'Leer el tiempo es juntar el cielo, el viento y el barómetro, y preguntarse qué van a hacer.'),
    intro: [
      L('This is the last level. Three situations a Galveston sailor really meets. Each shows what you can observe from the cockpit. Decide what comes next.', 'Este es el último nivel. Tres situaciones que un navegante de Galveston de verdad se encuentra. Cada una muestra lo que puedes observar desde la cabina. Decide qué viene después.'),
    ],
    scene: 'front',
    start: make({ frontHour: -6, frontStrength: 2 }),
    controls: [],
    goals: [
      {
        id: 'q-front',
        text: () => L('Wind south-east and freshening. The barometer has fallen steadily all morning. High cloud is thickening from the north-west and cumulus are getting taller.', 'Viento del sureste que refresca. El barómetro ha bajado sin parar toda la mañana. Las nubes altas se espesan desde el noroeste y los cúmulos están creciendo.'),
        check: () => false,
        demo: {},
        show: { scene: 'front', state: { frontHour: -5, frontStrength: 2 } },
        ask: {
          options: [
            L('A sea breeze is about to set in', 'Está por entrar una brisa marina'),
            L('A front is approaching: stronger southerly, then squalls and a sudden shift to north-west', 'Se acerca un frente: viento del sur más fuerte, luego turbonadas y un cambio repentino al noroeste'),
            L('The weather is settling', 'El tiempo se está calmando'),
          ],
          correct: 1,
          because: L('Falling pressure, a strengthening southerly and thickening, lowering cloud are the approach of a front. The dangerous moment is the abrupt shift to the north-west.', 'La presión que baja, un viento del sur que se refuerza y nubes que se espesan y bajan son la llegada de un frente. El momento peligroso es el cambio brusco al noroeste.'),
        },
      },
      {
        id: 'q-breeze',
        text: () => L('Late morning, hot and clear, barometer steady. A faint offshore drift has died to a calm. Small cumulus are appearing over the land but not over the water.', 'Media mañana, calor y cielo despejado, barómetro estable. Una leve brisa hacia el mar se apagó hasta quedar en calma. Aparecen cúmulos pequeños sobre la tierra, pero no sobre el agua.'),
        check: () => false,
        demo: {},
        show: { scene: 'breeze', state: { landTempC: 32, seaTempC: 28, gradientOnshoreKt: 0, dewPointC: 25 } },
        ask: {
          options: [
            L('An onshore sea breeze will fill in and build through the afternoon', 'Entrará una brisa marina hacia tierra que crecerá durante la tarde'),
            L('A norther is coming', 'Viene un norte'),
            L('Fog will form', 'Se formará niebla'),
          ],
          correct: 0,
          because: L('A steady barometer rules out a front. Land hotter than the sea, the morning lull, and cumulus only over the land are the start of the sea breeze.', 'Un barómetro estable descarta un frente. La tierra más caliente que el mar, la calma de la mañana y los cúmulos solo sobre la tierra son el inicio de la brisa marina.'),
        },
      },
      {
        id: 'q-outflow',
        text: () => L('Mid-afternoon. A tall storm with a spreading anvil stands a few miles to the north. A dark, low shelf of cloud is moving toward you. The air is still warm and the wind is light.', 'Media tarde. Una tormenta alta con un yunque que se extiende está a unos kilómetros al norte. Una nube oscura y baja, como una repisa, avanza hacia ti. El aire todavía está cálido y el viento es suave.'),
        check: () => false,
        demo: {},
        show: { scene: 'outflow', state: { coldPoolC: 10, stormDistanceKm: 8, outflowMinutes: 4 } },
        ask: {
          options: [
            L('The storm will stay where it is; carry on', 'La tormenta se quedará donde está; sigue navegando'),
            L('A sudden cold, strong wind from the north within minutes, before the rain — shorten sail now', 'Un viento frío y fuerte del norte, de repente, en minutos y antes de la lluvia: reduce vela ahora'),
            L('The wind will slowly increase from the south', 'El viento aumentará poco a poco desde el sur'),
          ],
          correct: 1,
          because: L('The shelf cloud is the gust front. It outruns the rain, and the calm, warm air you are in is the last of it.', 'La nube en repisa es el frente de ráfagas. Se adelanta a la lluvia, y el aire cálido y tranquilo en el que estás es lo último que queda.'),
        },
      },
    ],
    debrief:
      L('A front, a sea breeze and a gust front can all bring a wind shift, but each has its own signature in the barometer, the sky and the timing. That is reading the weather: not memorising cloud names, but knowing what makes each one and what it means is about to happen at the surface.', 'Un frente, una brisa marina y un frente de ráfagas pueden traer un cambio de viento, pero cada uno tiene su propia firma en el barómetro, el cielo y el momento. Eso es leer el tiempo: no memorizar nombres de nubes, sino saber qué forma cada una y qué significa que está por pasar en la superficie.'),
    skyTip: L('Make it a habit: every half hour, note the wind direction and strength, glance at the barometer, and look at the sky upwind. Changes in any of the three are the message.', 'Hazlo costumbre: cada media hora, anota la dirección y la fuerza del viento, échale un ojo al barómetro y mira el cielo a barlovento. Los cambios en cualquiera de los tres son el mensaje.'),
    quiz: {
      question: L('Which single observation best separates an approaching front from a sea breeze?', '¿Qué observación por sí sola distingue mejor un frente que se acerca de una brisa marina?'),
      options: [L('Whether it is afternoon', 'Si es de tarde'), L('Whether the barometer is falling steadily', 'Si el barómetro baja sin parar'), L('Whether there are any clouds', 'Si hay nubes')],
      correct: 1,
      because: L('A sea breeze is a local daily circulation and leaves the barometer almost unchanged. A front arrives with a low and a steady pressure fall.', 'La brisa marina es una circulación local diaria y casi no cambia el barómetro. Un frente llega con una baja y una caída constante de la presión.'),
    },
  },
]

/** Help for the wind goals, keyed by goal id within its level. */
const WIND_HINTS: Record<string, string[]> = {
  'w-pressure-makes-wind/breeze': [L('Raise “Pressure difference” a little. Around 2.5 hPa over 500 km gives a moderate breeze.', 'Sube un poco «Diferencia de presión». Unos 2.5 hPa en 500 km dan una brisa moderada.')],
  'w-pressure-makes-wind/gale': [L('Raise the pressure difference, or shorten the distance so the isobars pack together.', 'Sube la diferencia de presión, o acorta la distancia para que las isobaras se junten.'), L('Try 6 hPa with the distance cut to about 250 km (135 nm).', 'Prueba 6 hPa con la distancia reducida a unos 250 km (135 mn).')],
  'w-turning-wind/southeast': [L('With your back to the wind, the Low is on your left. A south-east wind blows toward the north-west, so the Low is to the left of that: roughly west-south-west.', 'De espaldas al viento, la Baja está a tu izquierda. Un viento del sureste sopla hacia el noroeste, así que la Baja está a la izquierda de eso: más o menos al oeste-suroeste.'), L('Set the direction to about 240°.', 'Pon la dirección en unos 240°.')],
  'w-turning-wind/norther': [L('A north wind blows toward the south. Left of that is east.', 'Un viento del norte sopla hacia el sur. A la izquierda de eso está el este.'), L('Set the direction to about 105°.', 'Pon la dirección en unos 105°.')],
  'w-friction/land': [L('Use the “Surface under the wind” switch and choose Land.', 'Usa el selector «Superficie bajo el viento» y elige Tierra.')],
  'w-friction/compare': [L('Stay on Land and raise the pressure difference until the orange surface wind reads 25 kt.', 'Quédate en Tierra y sube la diferencia de presión hasta que el viento naranja en superficie marque 25 kt.'), L('About 7.5 hPa does it.', 'Con unos 7.5 hPa se logra.')],
  'w-sea-breeze/breeze': [L('Raise “Land temperature” above the sea temperature. About 9 °F (5 °C) warmer gives 10 kt or more.', 'Sube «Temperatura de la tierra» por encima de la temperatura del mar. Unos 9 °F (5 °C) más cálida da 10 kt o más.')],
  'w-sea-breeze/blocked': [L('Move “Large-scale wind” to the left (offshore) until it is stronger than the sea breeze.', 'Mueve «Viento de gran escala» a la izquierda (hacia el mar) hasta que sea más fuerte que la brisa marina.'), L('Try 20 kt offshore.', 'Prueba 20 kt hacia el mar.')],
  'w-land-breeze/offshore': [L('Lower “Land temperature” below the sea temperature. About 9 °F (5 °C) cooler is enough.', 'Baja «Temperatura de la tierra» por debajo de la temperatura del mar. Con unos 9 °F (5 °C) más fresca basta.')],
  'w-land-breeze/compare': [L('Now raise the land temperature until it is at least 9 °F (5 °C) warmer than the sea.', 'Ahora sube la temperatura de la tierra hasta que esté al menos 9 °F (5 °C) más cálida que el mar.')],
  'w-cold-front/trough': [L('Drag the time slider under the picture toward 0 hours, or press Play. Watch the yellow dot on the barometer trace reach the bottom of the V.', 'Arrastra el control del tiempo debajo del dibujo hacia 0 horas, o presiona Iniciar. Mira cómo el punto amarillo en la curva del barómetro llega al fondo de la V.')],
  'w-cold-front/behind': [L('Keep moving time forward to about 3–4 hours after the front.', 'Sigue avanzando el tiempo hasta unas 3–4 horas después del frente.')],
  'w-outflow/fast': [L('Raise “How much colder the outflow is”. About 18 °F (10 °C) gives 25 kt.', 'Sube «Cuánto más frío es el flujo de salida». Unos 18 °F (10 °C) dan 25 kt.')],
  'w-outflow/arrive': [L('Press Play under the picture and wait for the blue cold air to reach the boat.', 'Presiona Iniciar debajo del dibujo y espera a que el aire frío azul llegue al barco.')],
  't-sea-breeze-clouds/cloudy': [L('First get the breeze: land about 9 °F (5 °C) or more warmer than the sea. Then raise the dew point so the cloud base drops inside the circulation.', 'Primero consigue la brisa: la tierra unos 9 °F (5 °C) o más cálida que el mar. Luego sube el punto de rocío para que la base de la nube baje dentro de la circulación.'), L('Try land 92 °F (33 °C) with a dew point of 79 °F (26 °C).', 'Prueba la tierra a 92 °F (33 °C) con un punto de rocío de 79 °F (26 °C).')],
  't-sea-breeze-clouds/blue': [L('Keep the land hot and lower the dew point until the cloud line vanishes.', 'Mantén la tierra caliente y baja el punto de rocío hasta que desaparezca la línea de nubes.'), L('Try a dew point of 54 °F (12 °C).', 'Prueba un punto de rocío de 54 °F (12 °C).')],
  't-storm-breath/storm': [L('Storms need heat and moisture. Raise both the temperature and the dew point.', 'Las tormentas necesitan calor y humedad. Sube tanto la temperatura como el punto de rocío.'), L('Try 90 °F (32 °C) with a dew point of 77 °F (25 °C).', 'Prueba 90 °F (32 °C) con un punto de rocío de 77 °F (25 °C).')],
  't-storm-breath/violent': [L('Keep the storm but widen the gap between temperature and dew point a little: lower the dew point 2–4 °F at a time.', 'Mantén la tormenta pero agranda un poco la diferencia entre la temperatura y el punto de rocío: baja el punto de rocío de 2 a 4 °F a la vez.'), L('Try 90 °F (32 °C) with a dew point of 75 °F (24 °C). Too wide a gap and the storm disappears.', 'Prueba 90 °F (32 °C) con un punto de rocío de 75 °F (24 °C). Con una diferencia demasiado grande, la tormenta desaparece.')],
}
for (const level of [...WIND_LEVELS, ...TOGETHER_LEVELS]) {
  for (const goal of level.goals) goal.hints = WIND_HINTS[`${level.id}/${goal.id}`]
}

/** Evaluate the model-checked goals of a wind level (question goals are always false here). */
export function evaluateWindGoals(level: WindLevel, state: WindState): boolean[] {
  const result = computeWind(state, level.scene)
  return level.goals.map((g) => (g.ask ? false : g.check(result)))
}
