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
import { fmtAlt, type UnitSystem } from '../ui/format'
import {
  ALL_HUD, atTop, LEVELS, make, preset, SUNNY_DAY,
  type GoalContext, type HudKey, type Ingredient, type Level, type Unlock,
} from './levels'
import { L } from '../i18n'

const base = (id: string): Level => LEVELS.find((l) => l.id === id)!
const extend = (id: string, extra: Partial<Level> & { hints?: string[][] }): Level => {
  const { hints, ...rest } = extra
  const level = { ...base(id), ...rest }
  return hints ? { ...level, goals: level.goals.map((g, i) => ({ ...g, hints: hints[i] ?? g.hints })) } : level
}

// ---------------------------------------------------------------- shared recipe ingredients
const lcl = (c: GoalContext): number => c.model.lclM ?? Infinity
const rises: Ingredient = {
  label: L('The parcel is lighter than the air around it, so it rises on its own', 'La parcela es más liviana que el aire a su alrededor, así que sube sola'),
  ok: (c) => c.model.stability.naturalTopM > 0,
  tip: L('Nothing is lifting off yet. Add surface heating to give the parcel a head start.', 'Todavía nada despega. Agrega calentamiento de la superficie para darle ventaja a la parcela.'),
}
const reachesBase: Ingredient = {
  label: L('It climbs high enough to reach its cloud base', 'Sube lo suficiente para llegar a la base de su nube'),
  ok: (c) => c.model.stability.naturalTopM > lcl(c),
  tip: L('The thermal runs out of lift before it condenses. Raise the dew point to bring the cloud base down, or add more surface heating.', 'La térmica se queda sin impulso antes de condensarse. Sube el punto de rocío para bajar la base de la nube, o agrega más calentamiento de la superficie.'),
}

// ---------------------------------------------------------------- Track 1: Cloud basics
const dewPointLevel: Level = {
  id: 'dew-point',
  title: L('Dew point: how much water', 'Punto de rocío: cuánta agua hay'),
  concept: L('The dew point tells you how much water vapor is actually in the air. Relative humidity compares that with how much the air could hold.', 'El punto de rocío te dice cuánto vapor de agua hay realmente en el aire. La humedad relativa lo compara con cuánto podría contener el aire.'),
  intro: [
    L('In the last level you changed the temperature and the humidity followed. This time the temperature stays put and you change the water itself.', 'En el nivel anterior cambiaste la temperatura y la humedad la siguió. Esta vez la temperatura se queda fija y cambias el agua misma.'),
    L('Adding water vapor raises the dew point. Because the air’s capacity has not changed, it is now a bigger fraction full, so relative humidity goes up too. The dew point can never be higher than the air temperature: at that point the air is completely full.', 'Agregar vapor de agua sube el punto de rocío. Como la capacidad del aire no cambió, ahora está más lleno, así que la humedad relativa también sube. El punto de rocío nunca puede ser mayor que la temperatura del aire: en ese punto el aire está completamente lleno.'),
  ],
  start: make({ tempC: 28, dewPointC: 8, moistureMode: 'dewpoint', liftMode: 'forced', liftHeightKm: 0, lapseRate: 5 }),
  controls: ['dewPoint'],
  locked: ['temp', 'rh'],
  goals: [
    {
      id: 'moisten',
      text: () => L('Add water vapor: raise the dew point until relative humidity reaches 60%.', 'Agrega vapor de agua: sube el punto de rocío hasta que la humedad relativa llegue a 60 %.'),
      check: (c) => c.model.surfaceRh >= 60,
      demo: { dewPointC: 20 },
      hints: [L('Only the dew point slider moves. Slide it to the right and watch the relative humidity box below it.', 'Solo se mueve el control del punto de rocío. Deslízalo a la derecha y mira el recuadro de humedad relativa debajo.'), L('You need the dew point within about 8–9 °C (15 °F) of the air temperature.', 'Necesitas que el punto de rocío esté a unos 8–9 °C (15 °F) de la temperatura del aire.')],
    },
    {
      id: 'dry',
      text: () => L('Now dry the air out until relative humidity is below 25%.', 'Ahora seca el aire hasta que la humedad relativa quede por debajo de 25 %.'),
      check: (c) => c.model.surfaceRh < 25,
      demo: { dewPointC: 4 },
      hints: [L('Lower the dew point. The bigger the gap between temperature and dew point, the lower the humidity.', 'Baja el punto de rocío. Cuanto mayor la diferencia entre la temperatura y el punto de rocío, menor la humedad.')],
    },
  ],
  debrief:
    L('Temperature, dew point and relative humidity are one relationship with three faces. Temperature sets how much vapor the air could hold. Dew point says how much it does hold. Relative humidity is the ratio. Know any two and you know the third — which is why the app only ever lets you move two of them.', 'La temperatura, el punto de rocío y la humedad relativa son una sola relación con tres caras. La temperatura fija cuánto vapor podría contener el aire. El punto de rocío dice cuánto contiene de verdad. La humedad relativa es la proporción. Si conoces dos, conoces la tercera; por eso la app solo te deja mover dos.'),
  skyTip: L('Dew point is the number to watch on a forecast. On the Gulf coast a dew point above about 21 °C (70 °F) feels oppressive and means there is plenty of fuel for clouds and storms; below 13 °C (55 °F) the air is dry and the sky usually clear.', 'El punto de rocío es el número que hay que mirar en un pronóstico. En la costa del Golfo, un punto de rocío por encima de unos 21 °C (70 °F) se siente sofocante y significa que hay mucho combustible para nubes y tormentas; por debajo de 13 °C (55 °F) el aire es seco y el cielo suele estar despejado.'),
  quiz: {
    question: L('Morning: 20 °C with a dew point of 18 °C. Afternoon: 30 °C, dew point still 18 °C. What changed?', 'Mañana: 20 °C con un punto de rocío de 18 °C. Tarde: 30 °C, el punto de rocío sigue en 18 °C. ¿Qué cambió?'),
    options: [L('The air lost water vapor', 'El aire perdió vapor de agua'), L('Relative humidity fell, but the amount of water vapor is the same', 'La humedad relativa bajó, pero la cantidad de vapor de agua es la misma'), L('Relative humidity rose', 'La humedad relativa subió')],
    correct: 1,
    because: L('An unchanged dew point means the same amount of vapor. Warmer air could hold more, so it is a smaller fraction full.', 'Un punto de rocío que no cambia significa la misma cantidad de vapor. El aire más cálido podría contener más, así que está menos lleno.'),
  },
  unlock: {
    kind: 'variable',
    name: L('Dew point', 'Punto de rocío'),
    summary: L('How much water vapor is in the air, given as the temperature at which that air would be saturated.', 'Cuánto vapor de agua hay en el aire, expresado como la temperatura a la que ese aire estaría saturado.'),
    effects: [L('Raise it: more moisture, higher relative humidity, lower cloud base.', 'Súbelo: más humedad, mayor humedad relativa, base de nube más baja.'), L('Lower it: drier air, lower relative humidity, higher cloud base.', 'Bájalo: aire más seco, menor humedad relativa, base de nube más alta.'), L('It can never exceed the air temperature.', 'Nunca puede superar la temperatura del aire.')],
  },
}

const pressureLevel: Level = {
  id: 'what-pressure-does',
  title: L('What pressure does (and does not)', 'Lo que hace la presión (y lo que no)'),
  concept: L('Pressure at the surface is the weight of all the air above. By itself it changes cloud formation very little.', 'La presión en la superficie es el peso de todo el aire de arriba. Por sí sola cambia muy poco la formación de nubes.'),
  intro: [
    L('You have seen pressure fall as the parcel climbs. The number at the bottom of that scale — sea-level pressure — is what a barometer reads. It goes up and down by a few percent as weather systems pass.', 'Ya viste que la presión baja mientras la parcela sube. El número al fondo de esa escala (la presión a nivel del mar) es lo que marca un barómetro. Sube y baja unos pocos por ciento cuando pasan los sistemas meteorológicos.'),
    L('Many people expect low pressure to make clouds directly. Test it. The parcel here is held in its cloud. Change the sea-level pressure across its whole range and keep your eye on the cloud base.', 'Mucha gente cree que la baja presión forma nubes directamente. Compruébalo. Aquí la parcela se mantiene dentro de su nube. Cambia la presión a nivel del mar en todo su rango y no le quites el ojo a la base de la nube.'),
  ],
  start: make({ tempC: 28, dewPointC: 20, liftMode: 'forced', liftHeightKm: 3, lapseRate: 5.5, pressureHpa: 1030 }),
  controls: ['pressure'],
  locked: ['temp', 'dewPoint'],
  goals: [
    {
      id: 'low',
      text: () => L('Drop the sea-level pressure from a strong high (1030 hPa) to a deep low (995 hPa or less).', 'Baja la presión a nivel del mar de una alta fuerte (1030 hPa) a una baja profunda (995 hPa o menos).'),
      check: (c) => c.scenario.pressureHpa <= 995,
      demo: { pressureHpa: 990 },
      hints: [L('Slide sea-level pressure to the left. Watch the dashed cloud-base line and the cloud itself while you do it.', 'Desliza la presión a nivel del mar hacia la izquierda. Mira la línea discontinua de la base de la nube y la nube misma mientras lo haces.')],
    },
    {
      id: 'q',
      text: () => L('Slide the pressure back and forth a few times. What happens to the cloud base?', 'Mueve la presión de un lado a otro varias veces. ¿Qué le pasa a la base de la nube?'),
      check: () => false,
      demo: {},
      ask: {
        options: [L('It drops a long way as pressure falls', 'Baja mucho cuando baja la presión'), L('It hardly moves', 'Casi no se mueve'), L('The cloud disappears in high pressure', 'La nube desaparece con presión alta')],
        correct: 1,
        because: L('A 40 hPa swing — as large as real weather produces — moves the cloud base by only a few tens of metres. Temperature and dew point matter far more.', 'Un cambio de 40 hPa (tan grande como los que produce el tiempo real) mueve la base de la nube solo unas decenas de metros. La temperatura y el punto de rocío importan mucho más.'),
      },
    },
  ],
  debrief:
    L('So why do lows bring cloud and highs clear sky? Not because of the pressure value itself, but because of what the air is doing. Around a low, air flows inward and is forced to rise — and rising air makes cloud. Under a high, air sinks, warms and dries. Pressure is a clue about vertical motion and about wind, which is the subject of the Wind track.', 'Entonces, ¿por qué las bajas traen nubes y las altas cielo despejado? No por el valor de la presión en sí, sino por lo que hace el aire. Alrededor de una baja, el aire fluye hacia adentro y se ve obligado a subir, y el aire que sube forma nubes. Bajo una alta, el aire baja, se calienta y se seca. La presión es una pista sobre el movimiento vertical y sobre el viento, que es el tema de la ruta de Viento.'),
  skyTip: L('Do not read a barometer for its number; read it for its trend. Steady or rising usually means settled weather. A steady fall means air is converging and rising somewhere near you, and wind and cloud are on the way.', 'No leas el barómetro por su número; léelo por su tendencia. Estable o subiendo suele significar tiempo tranquilo. Una caída constante significa que el aire converge y sube en algún lugar cerca de ti, y que vienen viento y nubes.'),
  quiz: {
    question: L('Why is the weather usually cloudier near a low-pressure centre?', '¿Por qué suele estar más nublado cerca de un centro de baja presión?'),
    options: [L('Low pressure squeezes water out of the air', 'La baja presión exprime el agua del aire'), L('Air converges on the low and is forced to rise', 'El aire converge hacia la baja y se ve obligado a subir'), L('Low pressure makes the air warmer', 'La baja presión calienta el aire')],
    correct: 1,
    because: L('Rising air cools to its dew point and condenses. The low matters because it makes air rise, not because of the pressure reading.', 'El aire que sube se enfría hasta su punto de rocío y se condensa. La baja importa porque hace subir el aire, no por la lectura de presión.'),
  },
  unlock: {
    kind: 'variable',
    name: L('Sea-level pressure', 'Presión a nivel del mar'),
    summary: L('The weight of the whole atmosphere above the surface — what a barometer reads.', 'El peso de toda la atmósfera sobre la superficie: lo que marca un barómetro.'),
    effects: [L('Sets the pressure at every height above (pressure aloft is calculated from it).', 'Fija la presión en cada altura de arriba (la presión en altura se calcula a partir de ella).'), L('Changing it barely moves the cloud base.', 'Cambiarla casi no mueve la base de la nube.'), L('Its change over time and from place to place is what matters: that drives rising air and wind.', 'Lo que importa es cómo cambia con el tiempo y de un lugar a otro: eso mueve el aire que sube y el viento.')],
  },
}

export const BASICS: Level[] = [
  extend('warm-air-rises', {
    hints: [
      [L('There is only one slider: “Parcel warming from surface heating”. Move it to the right until the round parcel turns orange.', 'Solo hay un control: «Calentamiento de la parcela por la superficie». Muévelo a la derecha hasta que la parcela redonda se ponga naranja.')],
      [L('Press the blue Play button under the picture.', 'Presiona el botón azul Iniciar debajo del dibujo.'), L('If the parcel stops before any cloud appears, it ran out of lift. Add more heating (try 3 °F / 1.5 °C or more) and press Play again.', 'Si la parcela se detiene antes de que aparezca una nube, se quedó sin impulso. Agrega más calentamiento (prueba 3 °F / 1.5 °C o más) y presiona Iniciar otra vez.')],
    ],
    unlock: {
      kind: 'variable',
      name: L('Surface heating', 'Calentamiento de la superficie'),
      summary: L('How much warmer the ground has made the parcel than the air around it.', 'Cuánto más cálida ha dejado el suelo a la parcela que el aire a su alrededor.'),
      effects: [L('Raise it: the parcel is lighter and rises more readily.', 'Súbelo: la parcela es más liviana y sube con más facilidad.'), L('At zero the parcel has no reason to leave the ground.', 'En cero la parcela no tiene motivo para dejar el suelo.'), L('It adds heat but no moisture.', 'Agrega calor, pero no humedad.')],
    },
  }),
  extend('rising-air-cools', {
    reveals: ['pressure'],
    hints: [
      [L('Move “Parcel lifting height” to the right. The parcel goes with it. Watch the pressure in the live calculations.', 'Mueve «Altura de ascenso de la parcela» a la derecha. La parcela va con ella. Mira la presión en los cálculos en vivo.'), L('Pressure reaches 800 hPa at roughly 2 km (6,600 ft).', 'La presión llega a 800 hPa a unos 2 km (6,600 ft).')],
      [L('Keep raising the lifting height and watch the parcel temperature fall.', 'Sigue subiendo la altura de ascenso y mira cómo baja la temperatura de la parcela.'), L('Freezing is reached around 2.6 km (8,500 ft).', 'Llega al punto de congelación cerca de 2.6 km (8,500 ft).')],
    ],
    unlock: {
      kind: 'variable',
      name: L('Lifting height', 'Altura de ascenso'),
      summary: L('How high the parcel is carried. Higher means lower pressure around it.', 'Hasta dónde se lleva la parcela. Más alto significa menos presión a su alrededor.'),
      effects: [L('Raise it: pressure falls, the parcel expands and cools about 9.8 °C per km (5.4 °F per 1,000 ft).', 'Súbela: la presión baja, la parcela se expande y se enfría unos 9.8 °C por km (5.4 °F cada 1,000 ft).'), L('Lower it: the parcel is compressed and warms at the same rate.', 'Bájala: la parcela se comprime y se calienta al mismo ritmo.')],
    },
  }),
  extend('invisible-water', {
    reveals: ['humidity'],
    hints: [
      [L('Move the Temperature slider to the left. Dew point is locked, so no water is being added or removed.', 'Mueve el control de Temperatura a la izquierda. El punto de rocío está bloqueado, así que no se agrega ni se quita agua.'), L('Humidity passes 90% when the temperature is within about 2 °C (3 °F) of the dew point.', 'La humedad pasa de 90 % cuando la temperatura está a unos 2 °C (3 °F) del punto de rocío.')],
      [L('Keep cooling until the temperature equals the dew point: 18 °C (64 °F).', 'Sigue enfriando hasta que la temperatura sea igual al punto de rocío: 18 °C (64 °F).')],
    ],
    unlock: {
      kind: 'variable',
      name: L('Temperature', 'Temperatura'),
      summary: L('How warm the air is — which sets how much water vapor it has room for.', 'Qué tan cálido está el aire, lo que fija cuánto vapor de agua le cabe.'),
      effects: [L('Raise it: more room for vapor, so relative humidity falls and the cloud base rises.', 'Súbela: más espacio para el vapor, así que la humedad relativa baja y la base de la nube sube.'), L('Lower it: relative humidity rises. At the dew point the air is saturated and fog forms.', 'Bájala: la humedad relativa sube. En el punto de rocío el aire se satura y se forma niebla.')],
    },
  }),
  dewPointLevel,
  extend('cloud-base', {
    reveals: ['lcl', 'cloudForm'],
    hints: [
      [L('Raise the dew point. The dashed white line is the cloud base; watch it come down.', 'Sube el punto de rocío. La línea blanca discontinua es la base de la nube; mira cómo baja.'), L('You need the dew point within about 4 °C (7 °F) of the temperature.', 'Necesitas que el punto de rocío esté a unos 4 °C (7 °F) de la temperatura.')],
      [L('Lower the dew point to open up the gap.', 'Baja el punto de rocío para agrandar la diferencia.'), L('A gap of 16 °C (29 °F) or more puts the base above 2 km. If the cloud vanishes, the parcel is not being lifted high enough: raise “Parcel lifting height”.', 'Una diferencia de 16 °C (29 °F) o más pone la base por encima de 2 km. Si la nube desaparece, la parcela no se está elevando lo suficiente: sube «Altura de ascenso de la parcela».')],
    ],
    unlock: {
      kind: 'tool',
      name: L('Cloud-base line', 'Línea de la base de la nube'),
      summary: L('The height where a lifted parcel cools to its dew point (the lifting condensation level, LCL).', 'La altura donde una parcela elevada se enfría hasta su punto de rocío (el nivel de condensación por elevación, NCE).'),
      effects: [L('Small gap between temperature and dew point: low cloud base.', 'Diferencia pequeña entre la temperatura y el punto de rocío: base de nube baja.'), L('Big gap: high cloud base.', 'Diferencia grande: base de nube alta.'), L('Rule of thumb: about 125 m per °C of gap (230 ft per °F).', 'Regla práctica: unos 125 m por °C de diferencia (230 ft por °F).')],
    },
  }),
  pressureLevel,
  extend('hidden-heat', {
    reveals: ['cooling', 'graph', 'compare'],
    hints: [
      [L('Raise “Parcel lifting height” until the parcel passes the dashed cloud-base line, at about 750 m (2,500 ft).', 'Sube «Altura de ascenso de la parcela» hasta que la parcela pase la línea discontinua de la base de la nube, a unos 750 m (2,500 ft).')],
      [L('Keep lifting. On the graph, the orange line (your parcel) pulls away from the dashed green line (the dry twin).', 'Sigue elevándola. En la gráfica, la línea naranja (tu parcela) se separa de la línea verde discontinua (la gemela seca).'), L('The gap reaches 10 °C (18 °F) at roughly 3 km (10,000 ft).', 'La diferencia llega a 10 °C (18 °F) a unos 3 km (10,000 ft).')],
    ],
    unlock: {
      kind: 'tool',
      name: L('Temperature graph', 'Gráfica de temperatura'),
      summary: L('Temperature plotted against height, with a comparison parcel that never condenses.', 'La temperatura según la altura, con una parcela de comparación que nunca se condensa.'),
      effects: [L('Below cloud base the parcel cools at the fast dry rate.', 'Por debajo de la base de la nube la parcela se enfría al ritmo seco, que es rápido.'), L('Inside cloud, latent heat slows its cooling to roughly half.', 'Dentro de la nube, el calor latente frena su enfriamiento más o menos a la mitad.'), L('That extra warmth is what keeps clouds growing.', 'Ese calor extra es lo que hace que las nubes sigan creciendo.')],
    },
  }),
]

// ---------------------------------------------------------------- Track 2: Shaping clouds
const moistureAloftLevel: Level = {
  id: 'moisture-aloft',
  title: L('Moisture aloft', 'Humedad en altura'),
  concept: L('Whether a trapped cloud stays as separate puffs or spreads into a sheet depends on how humid the air around it is.', 'Que una nube atrapada se quede en copos separados o se extienda en una capa depende de qué tan húmedo esté el aire a su alrededor.'),
  intro: [
    L('Until now the only moisture you set was at the surface. But the air higher up has its own humidity, and you cannot tell what it is from the ground.', 'Hasta ahora solo ajustaste la humedad en la superficie. Pero el aire de más arriba tiene su propia humedad, y desde el suelo no puedes saber cuál es.'),
    L('It matters when a cloud is stopped by a lid. The cloud tries to spread sideways into the surrounding air. If that air is dry, the edges evaporate and you keep separate cumulus with blue gaps. If it is moist, the cloud survives, spreads, and merges into a lumpy sheet: stratocumulus.', 'Importa cuando una tapa detiene una nube. La nube intenta extenderse hacia los lados, en el aire circundante. Si ese aire es seco, los bordes se evaporan y quedan cúmulos separados con huecos azules. Si es húmedo, la nube sobrevive, se extiende y se une en una capa grumosa: estratocúmulos.'),
    L('This parcel is already trapped under an inversion. Change only the humidity of the air around the cloud.', 'Esta parcela ya está atrapada bajo una inversión. Cambia solo la humedad del aire alrededor de la nube.'),
  ],
  start: make({ ...preset('stratocumulus'), rhLow: 60 }),
  controls: ['moistureAloft'],
  goals: [
    {
      id: 'spread',
      text: () => L('Moisten the low-level air until the trapped cloud spreads into a layer (stratocumulus).', 'Humedece el aire de niveles bajos hasta que la nube atrapada se extienda en una capa (estratocúmulos).'),
      check: (c) => c.cloud.type === 'stratocumulus' && atTop(c),
      demo: { rhLow: 90 },
      hints: [L('Use the “Low levels (≈1 km)” slider under Moisture aloft. The cloud sits at about 1 km, so that is the one that matters.', 'Usa el control «Niveles bajos (≈1 km)» en Humedad en altura. La nube está a cerca de 1 km, así que ese es el que importa.'), L('Raise it to 75% or more.', 'Súbelo a 75 % o más.')],
    },
    {
      id: 'separate',
      text: () => L('Now dry that air below 45% and watch the sheet break back into separate cumulus.', 'Ahora seca ese aire por debajo de 45 % y mira cómo la capa se rompe de nuevo en cúmulos separados.'),
      check: (c) => c.cloud.type === 'cumulus' && c.scenario.rhLow <= 45 && atTop(c),
      demo: { rhLow: 40 },
      hints: [L('Lower the same “Low levels” slider to 45% or less.', 'Baja el mismo control «Niveles bajos» a 45 % o menos.')],
    },
  ],
  debrief:
    L('Same heating, same surface air, same lid — a broken field of small cumulus in dry surroundings, an overcast lumpy sheet in moist ones. (SkyLab uses a simple threshold of 75% for this; in the real atmosphere the change is gradual.)', 'El mismo calentamiento, el mismo aire de superficie, la misma tapa: un campo de cúmulos pequeños y separados con el entorno seco, una capa grumosa que cubre el cielo con el entorno húmedo. (SkyLab usa un umbral simple de 75 % para esto; en la atmósfera real el cambio es gradual.)'),
  skyTip: L('Cumulus with clean edges and deep blue between them means dry air aloft and usually a fine day. Cumulus that flatten and merge into a grey sheet by midday means moist air trapped under a lid.', 'Cúmulos con bordes limpios y azul intenso entre ellos indican aire seco en altura y, por lo general, un buen día. Cúmulos que se aplanan y se unen en una capa gris hacia el mediodía indican aire húmedo atrapado bajo una tapa.'),
  quiz: {
    question: L('Small cumulus form in the morning, then spread out and merge into a grey sheet. The air at cloud level is…', 'Por la mañana se forman cúmulos pequeños, luego se extienden y se unen en una capa gris. El aire al nivel de las nubes está…'),
    options: [L('very dry', 'muy seco'), L('moist, beneath a stable layer', 'húmedo, bajo una capa estable'), L('unstable all the way up', 'inestable hasta arriba')],
    correct: 1,
    because: L('Spreading needs a lid to stop upward growth and moist surroundings so the spreading cloud does not evaporate.', 'Para extenderse hace falta una tapa que frene el crecimiento hacia arriba y un entorno húmedo para que la nube que se extiende no se evapore.'),
  },
  reveals: ['rhGraph'],
  unlock: {
    kind: 'variable',
    name: L('Moisture aloft', 'Humedad en altura'),
    summary: L('Relative humidity of the surrounding air at low, middle and high levels.', 'Humedad relativa del aire circundante en niveles bajos, medios y altos.'),
    effects: [L('Moist air around a trapped cloud: it spreads into a layer.', 'Aire húmedo alrededor de una nube atrapada: se extiende en una capa.'), L('Dry air around it: it stays as separate puffs or evaporates.', 'Aire seco a su alrededor: se queda en copos separados o se evapora.'), L('Surface humidity tells you nothing about it.', 'La humedad en la superficie no te dice nada sobre ella.')],
  },
}

const tropopauseLevel: Level = {
  id: 'the-tropopause',
  title: L('The ceiling of the weather', 'El techo del tiempo'),
  concept: L('The tropopause is where the atmosphere stops cooling with height. It is the highest lid of all, and it sets how tall a storm can grow.', 'La tropopausa es donde la atmósfera deja de enfriarse con la altura. Es la tapa más alta de todas y fija qué tan alta puede crecer una tormenta.'),
  intro: [
    L('Climb high enough and the air stops getting colder. Above that level — the tropopause — lies the stratosphere, where temperature holds steady and then rises. To a rising parcel that is an enormous inversion.', 'Si subes lo suficiente, el aire deja de enfriarse. Por encima de ese nivel (la tropopausa) está la estratosfera, donde la temperatura se mantiene y luego sube. Para una parcela que sube, eso es una inversión enorme.'),
    L('Its height is not fixed. Over warm tropical air it is around 16 km; over cold polar air, nearer 9 km. This storm is growing with nothing to stop it lower down. Move the tropopause and watch the top of the storm follow.', 'Su altura no es fija. Sobre el aire tropical cálido está cerca de 16 km; sobre el aire polar frío, más cerca de 9 km. Esta tormenta crece sin nada que la detenga más abajo. Mueve la tropopausa y mira cómo la cima de la tormenta la sigue.'),
  ],
  start: make({ ...preset('deep-convection'), tropopauseKm: 12 }),
  controls: ['tropopause'],
  goals: [
    {
      id: 'low',
      text: (u: UnitSystem) => L(`Lower the tropopause until the storm tops out below ${fmtAlt(11000, u)}.`, `Baja la tropopausa hasta que la cima de la tormenta quede por debajo de ${fmtAlt(11000, u)}.`),
      check: (c) => c.cloud.type !== 'none' && atTop(c) && c.zM > 5000 && c.zM < 11000,
      demo: { tropopauseKm: 9 },
      hints: [L('Move “Tropopause altitude” to the left, then press Replay to watch the cloud grow to its new top.', 'Mueve «Altura de la tropopausa» a la izquierda y luego presiona Repetir para ver cómo la nube crece hasta su nueva cima.'), L('Try about 9 km (30,000 ft).', 'Prueba unos 9 km (30,000 ft).')],
    },
    {
      id: 'high',
      text: (u: UnitSystem) => L(`Now raise it until the storm reaches above ${fmtAlt(14000, u)}. Then keep raising it: does the storm keep following?`, `Ahora súbela hasta que la tormenta pase de ${fmtAlt(14000, u)}. Luego sigue subiéndola: ¿la tormenta la sigue?`),
      check: (c) => c.cloud.type !== 'none' && atTop(c) && c.zM > 14000,
      demo: { tropopauseKm: 16 },
      hints: [L('Move “Tropopause altitude” well to the right and press Replay.', 'Mueve «Altura de la tropopausa» bastante a la derecha y presiona Repetir.'), L('Try 15–16 km (49,000–52,000 ft).', 'Prueba 15–16 km (49,000–52,000 ft).')],
    },
  ],
  debrief:
    L('The storm’s top followed the tropopause up — until about 14.7 km, where it stopped following. Above that the tropopause was no longer the limit: the parcel had simply used up its own warmth and matched its surroundings. A storm grows to the tropopause or to the height its heat and moisture can carry it, whichever is lower. The freezing level and the tropopause are now marked on the picture.', 'La cima de la tormenta siguió a la tropopausa hacia arriba, hasta unos 14.7 km, donde dejó de seguirla. Por encima de eso la tropopausa ya no era el límite: la parcela simplemente gastó su propio calor y se igualó con su entorno. Una tormenta crece hasta la tropopausa o hasta la altura a la que la pueden llevar su calor y su humedad, lo que sea más bajo. El nivel de congelación y la tropopausa ahora están marcados en el dibujo.'),
  skyTip: L('The flat top of an anvil shows you where the tropopause is. A dome poking above the anvil is an updraft strong enough to overshoot it — the mark of a powerful storm.', 'La parte plana de arriba de un yunque te muestra dónde está la tropopausa. Una cúpula que sobresale del yunque es una corriente ascendente tan fuerte que la sobrepasa: la marca de una tormenta poderosa.'),
  quiz: {
    question: L('Why does a thunderstorm’s top spread into a flat anvil?', '¿Por qué la cima de una tormenta se extiende en un yunque plano?'),
    options: [L('It runs out of moisture', 'Se queda sin humedad'), L('It reaches air that no longer cools with height, so it can rise no further and spreads sideways', 'Llega a un aire que ya no se enfría con la altura, así que no puede subir más y se extiende hacia los lados'), L('Wind blows the top off', 'El viento le vuela la cima')],
    correct: 1,
    because: L('At the tropopause the rising air is suddenly colder and heavier than its surroundings. With nowhere to go but sideways, it spreads.', 'En la tropopausa el aire que sube de pronto queda más frío y pesado que su entorno. Sin a dónde ir más que hacia los lados, se extiende.'),
  },
  reveals: ['tropopause', 'freezing', 'stratosphere'],
  unlock: {
    kind: 'variable',
    name: L('Tropopause height', 'Altura de la tropopausa'),
    summary: L('The top of the weather layer, above which the air stops cooling with height.', 'El techo de la capa del tiempo, por encima del cual el aire deja de enfriarse con la altura.'),
    effects: [L('Higher tropopause: taller storms.', 'Tropopausa más alta: tormentas más altas.'), L('Lower tropopause: storms flatten out sooner.', 'Tropopausa más baja: las tormentas se aplanan antes.'), L('Nothing rising from the surface gets far above it.', 'Nada que sube desde la superficie llega mucho más arriba.')],
  },
}

export const SHAPING: Level[] = [
  extend('stable-unstable', {
    reveals: ['envTemp', 'density', 'development'],
    hints: [
      [L('Move the lapse-rate slider to the left: the surrounding air then cools slowly with height, so the parcel ends up colder than it.', 'Mueve el control del gradiente térmico a la izquierda: así el aire circundante se enfría despacio con la altura, y la parcela queda más fría que él.'), L('Try 5 °C/km (2.7 °F per 1,000 ft) or less.', 'Prueba 5 °C/km (2.7 °F cada 1,000 ft) o menos.')],
      [L('Move it to the right: the surroundings then cool quickly with height.', 'Muévelo a la derecha: así el entorno se enfría rápido con la altura.'), L('Try 8 °C/km (4.4 °F per 1,000 ft) or more.', 'Prueba 8 °C/km (4.4 °F cada 1,000 ft) o más.')],
    ],
    unlock: {
      kind: 'variable',
      name: L('Lapse rate (stability)', 'Gradiente térmico (estabilidad)'),
      summary: L('How quickly the surrounding air gets colder with height.', 'Qué tan rápido se enfría el aire circundante con la altura.'),
      effects: [L('Small value: stable. Rising parcels become colder than their surroundings and sink back. Flat, layered cloud.', 'Valor pequeño: estable. Las parcelas que suben quedan más frías que su entorno y vuelven a bajar. Nubes planas en capas.'), L('Large value: unstable. Parcels stay warmer and keep rising. Tall, heaped cloud.', 'Valor grande: inestable. Las parcelas se mantienen más cálidas y siguen subiendo. Nubes altas y amontonadas.'), L('The coloured strip on the left of the picture now shows the surrounding air temperature.', 'La franja de color a la izquierda del dibujo ahora muestra la temperatura del aire circundante.')],
    },
  }),
  extend('push-or-float', {
    reveals: ['stability'],
    hints: [
      [L('Under the picture, switch Lifting from Buoyant to Forced. Then raise “Parcel lifting height” past the dashed cloud-base line.', 'Debajo del dibujo, cambia Ascenso de Por flotación a Forzado. Luego sube «Altura de ascenso de la parcela» por encima de la línea discontinua de la base de la nube.')],
      [L('Keep raising the lifting height and watch the parcel’s colour and face.', 'Sigue subiendo la altura de ascenso y mira el color y la cara de la parcela.'), L('It turns orange at about 2.1 km (6,900 ft).', 'Se pone naranja a unos 2.1 km (6,900 ft).')],
    ],
    unlock: {
      kind: 'variable',
      name: L('Lifting mode', 'Tipo de ascenso'),
      summary: L('Whether the parcel is carried up by something else (Forced) or rises only by its own buoyancy (Buoyant).', 'Si la parcela es llevada hacia arriba por algo externo (Forzado) o sube solo por su propia flotación (Por flotación).'),
      effects: [L('Forced: fronts, converging winds and terrain push air up even when it is heavy.', 'Forzado: los frentes, los vientos que convergen y el terreno empujan el aire hacia arriba aunque sea pesado.'), L('Buoyant: the parcel stops wherever it is no longer lighter than its surroundings.', 'Por flotación: la parcela se detiene donde deja de ser más liviana que su entorno.'), L('A push to the level of free convection can release air that then rises on its own.', 'Un empujón hasta el nivel de convección libre puede liberar aire que luego sube solo.')],
    },
  }),
  extend('the-lid', {
    reveals: ['inversion'],
    hints: [
      [L('Just press Play.', 'Solo presiona Iniciar.')],
      [L('Lower “Inversion strength” and press Replay.', 'Baja «Intensidad de la inversión» y presiona Repetir.'), L('It breaks through at about 2 °C (4 °F) or weaker.', 'La atraviesa con unos 2 °C (4 °F) o menos.')],
    ],
    unlock: {
      kind: 'variable',
      name: L('Inversion (the lid)', 'Inversión (la tapa)'),
      summary: L('A layer where the air gets warmer with height instead of colder.', 'Una capa donde el aire se calienta con la altura en vez de enfriarse.'),
      effects: [L('Stronger: stops more energetic parcels.', 'Más fuerte: detiene parcelas con más energía.'), L('Lower base: clouds are capped while still shallow.', 'Base más baja: las nubes quedan tapadas cuando todavía son bajas.'), L('A weak lid can hold for hours and then break.', 'Una tapa débil puede aguantar horas y luego romperse.')],
    },
  }),
  moistureAloftLevel,
  tropopauseLevel,
]

// ---------------------------------------------------------------- Track 3: Cloud types
const cloudUnlock = (name: string, summary: string, effects: string[]): Unlock => ({ kind: 'cloud', name, summary, effects })

const fogLevel: Level = {
  id: 'type-fog',
  title: L('Fog', 'Niebla'),
  concept: L('Fog is a cloud whose base is on the ground. It needs no lifting at all — only air cooled to its dew point at the surface.', 'La niebla es una nube con la base en el suelo. No necesita ningún ascenso: solo aire enfriado hasta su punto de rocío en la superficie.'),
  intro: [
    L('Recipe: get the surface air temperature down to its dew point, or its dew point up to its temperature. Either way the gap closes and the air saturates where it sits.', 'Receta: baja la temperatura del aire de superficie hasta su punto de rocío, o sube su punto de rocío hasta su temperatura. De cualquier forma la diferencia se cierra y el aire se satura donde está.'),
    L('On the Gulf coast the common kind is sea fog: warm, humid air drifting over cooler water and being chilled from below.', 'En la costa del Golfo la más común es la niebla marina: aire cálido y húmedo que pasa sobre agua más fresca y se enfría desde abajo.'),
  ],
  start: make({ tempC: 17, dewPointC: 15, liftMode: 'forced', liftHeightKm: 0, lapseRate: 4, rhLow: 70 }),
  controls: ['temp', 'dewPoint'],
  locked: ['rh'],
  recipe: [
    { label: L('Temperature and dew point are equal (relative humidity 100%)', 'La temperatura y el punto de rocío son iguales (humedad relativa 100 %)'), ok: (c) => c.model.surfaceRh >= 99.5, tip: L('Close the gap: cool the air, add moisture, or both, until relative humidity reads 100%.', 'Cierra la diferencia: enfría el aire, agrega humedad o ambas cosas, hasta que la humedad relativa marque 100 %.') },
  ],
  goals: [
    {
      id: 'fog',
      text: () => L('Make fog.', 'Forma niebla.'),
      check: (c) => c.model.surfaceRh >= 99.5,
      demo: { tempC: 15, dewPointC: 15 },
      hints: [L('Lower the temperature to the dew point, or raise the dew point to the temperature.', 'Baja la temperatura hasta el punto de rocío, o sube el punto de rocío hasta la temperatura.')],
    },
    {
      id: 'clear',
      text: () => L('Now clear it by warming the air until relative humidity is below 80%.', 'Ahora disípala calentando el aire hasta que la humedad relativa quede por debajo de 80 %.'),
      check: (c) => c.model.surfaceRh < 80 && c.scenario.tempC - c.scenario.dewPointC >= 3,
      demo: { tempC: 22, dewPointC: 15 },
      hints: [L('Raise the temperature a few degrees above the dew point. This is how morning fog “burns off”.', 'Sube la temperatura unos grados por encima del punto de rocío. Así es como el sol «quema» la niebla de la mañana.')],
    },
  ],
  debrief: L('Fog forms when the gap between temperature and dew point closes at the surface, and clears when it opens again — by the sun warming the air, or drier air arriving.', 'La niebla se forma cuando se cierra la diferencia entre la temperatura y el punto de rocío en la superficie, y se disipa cuando se vuelve a abrir: porque el sol calienta el aire o porque llega aire más seco.'),
  skyTip: L('Check the gap before you leave the dock. Air temperature within 1–2 °C (2–4 °F) of the dew point, light wind, and water colder than the dew point: expect fog.', 'Revisa la diferencia antes de salir del muelle. Temperatura del aire a 1–2 °C (2–4 °F) del punto de rocío, viento suave y agua más fría que el punto de rocío: espera niebla.'),
  quiz: {
    question: L('Warm, humid air with a dew point of 18 °C drifts over water at 15 °C. Expect…', 'Aire cálido y húmedo con un punto de rocío de 18 °C pasa sobre agua a 15 °C. Espera…'),
    options: [L('clear skies', 'cielo despejado'), L('sea fog', 'niebla marina'), L('thunderstorms', 'tormentas eléctricas')],
    correct: 1,
    because: L('The water chills the air below its dew point, so it saturates at the surface.', 'El agua enfría el aire por debajo de su punto de rocío, así que se satura en la superficie.'),
  },
  unlock: cloudUnlock(L('Fog', 'Niebla'), L('Cloud resting on the surface.', 'Una nube apoyada en la superficie.'), [L('Needs: temperature equal to dew point at the surface.', 'Necesita: temperatura igual al punto de rocío en la superficie.'), L('No lifting required.', 'No hace falta ascenso.'), L('Clears when the air warms or dries.', 'Se disipa cuando el aire se calienta o se seca.')]),
}

const stratusLevel: Level = {
  id: 'type-stratus',
  title: L('Stratus', 'Estratos'),
  concept: L('Stratus is a flat, grey, featureless layer. It forms when stable air is lifted gently to its cloud base and has no urge to rise further.', 'Los estratos son una capa plana, gris y uniforme. Se forman cuando el aire estable se eleva suavemente hasta la base de su nube y no tiene ganas de subir más.'),
  intro: [
    L('Recipe: moist air, a low cloud base, something pushing the air upward (Forced lifting), and a stable atmosphere so the lifted air does not turn buoyant and bubble up.', 'Receta: aire húmedo, una base de nube baja, algo que empuje el aire hacia arriba (ascenso Forzado) y una atmósfera estable para que el aire elevado no empiece a flotar y burbujear hacia arriba.'),
    L('The key is stability. If the cloudy parcel is warmer than its surroundings it will build cumulus instead. In stable air it just sits there as a sheet.', 'La clave es la estabilidad. Si la parcela nubosa está más cálida que su entorno, formará cúmulos en su lugar. En aire estable simplemente se queda ahí como una capa.'),
  ],
  start: make({ tempC: 20, dewPointC: 16, liftMode: 'forced', liftHeightKm: 0.2, lapseRate: 7.5, rhLow: 80 }),
  controls: ['lift', 'lapse', 'dewPoint'],
  recipe: [
    { label: L('The air is pushed up past its cloud base (Forced lifting)', 'El aire es empujado por encima de la base de su nube (ascenso Forzado)'), ok: (c) => c.scenario.liftMode === 'forced' && c.scenario.liftHeightKm * 1000 > lcl(c), tip: L('Raise “Parcel lifting height” above the dashed cloud-base line.', 'Sube «Altura de ascenso de la parcela» por encima de la línea discontinua de la base de la nube.') },
    { label: L('The cloud base is low (below 2 km / 6,600 ft)', 'La base de la nube es baja (por debajo de 2 km / 6,600 ft)'), ok: (c) => lcl(c) < 2000, tip: L('Raise the dew point to bring the cloud base down.', 'Sube el punto de rocío para bajar la base de la nube.') },
    { label: L('Stable: inside the cloud the parcel is colder than its surroundings', 'Estable: dentro de la nube la parcela está más fría que su entorno'), ok: (c) => c.finalCloud.type !== 'none' && !c.finalCloud.convective, tip: L('The cloudy air is buoyant, which makes cumulus. Lower the lapse rate to make the atmosphere more stable (try 5 °C/km or less).', 'El aire nuboso flota, y eso forma cúmulos. Baja el gradiente térmico para hacer la atmósfera más estable (prueba 5 °C/km o menos).') },
  ],
  goals: [
    {
      id: 'stratus',
      text: () => L('Make stratus.', 'Forma estratos.'),
      check: (c) => c.cloud.type === 'stratus' && atTop(c),
      demo: { liftHeightKm: 1.2, lapseRate: 4.5 },
      hints: [L('Follow the recipe checklist from the top; the first unticked line tells you what to change.', 'Sigue la lista de ingredientes desde arriba; la primera línea sin marcar te dice qué cambiar.')],
    },
  ],
  debrief: L('Stratus is what you get when lifting makes the cloud but stability denies it any life of its own. Take away the push and it has no reason to exist; destabilise the air and it turns into cumulus.', 'Los estratos son lo que obtienes cuando el ascenso forma la nube pero la estabilidad le niega vida propia. Quita el empujón y no tiene razón de existir; desestabiliza el aire y se convierte en cúmulos.'),
  skyTip: L('A low, even grey ceiling with no shape to it means stable air. Expect drizzle at most, poor visibility, steady wind, and no sudden changes.', 'Un techo gris, bajo y parejo, sin forma, indica aire estable. Espera llovizna como mucho, poca visibilidad, viento constante y ningún cambio repentino.'),
  quiz: {
    question: L('A uniform grey overcast with no visible lumps tells you the air is…', 'Un cielo gris cubierto y uniforme, sin bultos visibles, te dice que el aire es…'),
    options: [L('unstable', 'inestable'), L('stable', 'estable'), L('very dry', 'muy seco')],
    correct: 1,
    because: L('Lumps and towers are rising parcels. Their absence means the cloudy air is not buoyant.', 'Los bultos y las torres son parcelas que suben. Si no hay, el aire nuboso no flota.'),
  },
  unlock: cloudUnlock(L('Stratus', 'Estratos'), L('A flat, featureless low layer.', 'Una capa baja, plana y uniforme.'), [L('Needs: moist air, forced lifting, a stable atmosphere.', 'Necesita: aire húmedo, ascenso forzado, una atmósfera estable.'), L('Unstable air turns it into cumulus instead.', 'El aire inestable la convierte en cúmulos.')]),
}

const cumulusLevel: Level = {
  id: 'type-cumulus',
  title: L('Fair-weather cumulus', 'Cúmulos de buen tiempo'),
  concept: L('Small cumulus are the tops of thermals: heated air that rises on its own to its cloud base and is then stopped before it gets deep.', 'Los cúmulos pequeños son la cima de las térmicas: aire calentado que sube solo hasta la base de su nube y luego se detiene antes de hacerse profundo.'),
  intro: [
    L('Recipe: surface heating to launch thermals, enough moisture for them to reach their cloud base, and a lid not far above to keep the cloud shallow.', 'Receta: calentamiento de la superficie para lanzar térmicas, suficiente humedad para que lleguen a la base de su nube y una tapa no muy arriba para que la nube se quede baja.'),
    L('Each one has a flat base at the condensation level and a rounded top where the thermal ran out of lift. Dry air around them keeps them separate.', 'Cada uno tiene una base plana en el nivel de condensación y una cima redondeada donde la térmica se quedó sin impulso. El aire seco a su alrededor los mantiene separados.'),
  ],
  start: make({ ...preset('fair-weather-cumulus'), heatingExcessC: 0, dewPointC: 17 }),
  controls: ['heating', 'dewPoint', 'inversion'],
  recipe: [
    rises,
    reachesBase,
    { label: L('Something stops it while it is still shallow (less than 1.5 km / 4,900 ft deep)', 'Algo la detiene cuando todavía es baja (menos de 1.5 km / 4,900 ft de espesor)'), ok: (c) => c.finalCloud.type !== 'none' && c.finalCloud.depthM < 1500, tip: L('The cloud is growing too deep. Strengthen the inversion, or lower its base so it sits closer above the cloud base.', 'La nube está creciendo demasiado. Refuerza la inversión, o baja su base para que quede más cerca por encima de la base de la nube.') },
  ],
  goals: [
    {
      id: 'cumulus',
      text: () => L('Make fair-weather cumulus that rise on their own.', 'Forma cúmulos de buen tiempo que suban solos.'),
      check: (c) => c.cloud.type === 'cumulus' && c.scenario.liftMode === 'buoyant' && atTop(c),
      demo: { heatingExcessC: 1.5, dewPointC: 22 },
      hints: [L('Work down the recipe checklist. After changing a slider, press Play (or Replay) to send a new parcel up.', 'Ve bajando por la lista de ingredientes. Después de cambiar un control, presiona Iniciar (o Repetir) para mandar una nueva parcela hacia arriba.')],
    },
  ],
  debrief: L('Heating started it, moisture let it reach condensation, and the lid kept it small. That combination is a classic settled summer day.', 'El calentamiento lo inició, la humedad le permitió llegar a la condensación y la tapa lo mantuvo pequeño. Esa combinación es un típico día de verano tranquilo.'),
  skyTip: L('Small cumulus with flat bases that appear late morning and stay about as tall as they are wide mean fair weather. Their base height tells you how dry the air is.', 'Los cúmulos pequeños con bases planas que aparecen a media mañana y se quedan más o menos tan altos como anchos indican buen tiempo. La altura de su base te dice qué tan seco está el aire.'),
  quiz: {
    question: L('Fair-weather cumulus all have their flat bases at the same height because…', 'Todos los cúmulos de buen tiempo tienen la base plana a la misma altura porque…'),
    options: [L('the wind levels them', 'el viento los empareja'), L('that is where rising air cools to its dew point', 'ahí es donde el aire que sube se enfría hasta su punto de rocío'), L('there is an inversion at that height', 'hay una inversión a esa altura')],
    correct: 1,
    because: L('The base is the condensation level, which is the same for all the thermals rising from similar surface air.', 'La base es el nivel de condensación, que es el mismo para todas las térmicas que suben desde un aire de superficie parecido.'),
  },
  unlock: cloudUnlock(L('Cumulus', 'Cúmulos'), L('Small, separate, flat-based heaps.', 'Montoncitos pequeños y separados, de base plana.'), [L('Needs: heating, enough moisture to reach the cloud base, and a lid close above.', 'Necesita: calentamiento, suficiente humedad para llegar a la base de la nube y una tapa cerca por encima.'), L('Dry surroundings keep them separate.', 'Un entorno seco los mantiene separados.')]),
}

const stratocumulusLevel: Level = {
  id: 'type-stratocumulus',
  title: L('Stratocumulus', 'Estratocúmulos'),
  concept: L('Stratocumulus is cumulus that hit a lid and spread out: a low, lumpy sheet. It needs a lid close above the cloud base and moist air for the cloud to spread into.', 'Los estratocúmulos son cúmulos que chocaron con una tapa y se extendieron: una capa baja y grumosa. Necesitan una tapa cerca por encima de la base de la nube y aire húmedo hacia el que la nube pueda extenderse.'),
  intro: [
    L('Recipe: start exactly as for small cumulus — heated air rising to a low cloud base. Then add two things: a strong inversion only a little way above the base, and humid air at that level so the trapped cloud spreads instead of evaporating.', 'Receta: empieza igual que para los cúmulos pequeños, con aire calentado que sube hasta una base de nube baja. Luego agrega dos cosas: una inversión fuerte apenas un poco por encima de la base, y aire húmedo a ese nivel para que la nube atrapada se extienda en vez de evaporarse.'),
    L('There are four sliders’ worth of ingredients here, so use the checklist. It ticks each one off as you get it right and tells you what to change next.', 'Aquí hay ingredientes para cuatro controles, así que usa la lista. Marca cada uno cuando lo logras y te dice qué cambiar después.'),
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
      label: L('A lid sits close above the cloud base (within about 1 km / 3,300 ft)', 'Hay una tapa cerca por encima de la base de la nube (a menos de 1 km / 3,300 ft)'),
      ok: (c) => c.model.env.inversion !== null && c.model.env.inversion.baseM > lcl(c) && c.model.env.inversion.baseM - lcl(c) <= 1100,
      tip: L('Lower “Inversion base altitude” until the orange band is just above the dashed cloud-base line.', 'Baja «Altura de la base de la inversión» hasta que la franja naranja quede justo encima de la línea discontinua de la base de la nube.'),
    },
    { label: L('The lid is strong enough to hold the cloud down', 'La tapa es lo bastante fuerte para mantener la nube abajo'), ok: (c) => c.finalCloud.type !== 'none' && c.finalCloud.cappedByInversion && c.finalCloud.depthM <= 1200, tip: L('The cloud is punching through. Raise “Inversion strength” (try 6 °C / 11 °F or more).', 'La nube la está atravesando. Sube «Intensidad de la inversión» (prueba 6 °C / 11 °F o más).') },
    {
      label: L('The air at cloud level is moist (75% or more), so the cloud spreads', 'El aire al nivel de la nube es húmedo (75 % o más), así que la nube se extiende'),
      ok: (c) => { const inv = c.model.env.inversion; return inv !== null && c.model.env.relativeHumidity(inv.baseM) >= 75 },
      tip: L('Raise “Low levels (≈1 km)” under Moisture aloft to 80% or more.', 'Sube «Niveles bajos (≈1 km)» en Humedad en altura a 80 % o más.'),
    },
  ],
  goals: [
    {
      id: 'stratocumulus',
      text: () => L('Make stratocumulus.', 'Forma estratocúmulos.'),
      check: (c) => c.cloud.type === 'stratocumulus' && atTop(c),
      demo: { heatingExcessC: 1, dewPointC: 16, inversionBaseKm: 1, inversionStrengthC: 7, rhLow: 90 },
      hints: [
        L('Work down the recipe checklist; the first unticked line says what to change. Press Play or Replay after each change.', 'Ve bajando por la lista de ingredientes; la primera línea sin marcar dice qué cambiar. Presiona Iniciar o Repetir después de cada cambio.'),
        L('One combination that works: heating about 2 °F (1 °C), dew point 61 °F (16 °C), inversion base 3,300 ft (1 km), inversion strength 13 °F (7 °C), low-level moisture 90%.', 'Una combinación que funciona: calentamiento de unos 2 °F (1 °C), punto de rocío 61 °F (16 °C), base de la inversión 3,300 ft (1 km), intensidad de la inversión 13 °F (7 °C), humedad en niveles bajos 90 %.'),
      ],
    },
  ],
  debrief: L('Stratocumulus is two ideas stacked: convection underneath, a lid on top. The lumps are the tops of thermals; the sheet is what happens when they cannot go up and the air is too humid for them to evaporate.', 'Los estratocúmulos son dos ideas apiladas: convección abajo y una tapa arriba. Los bultos son la cima de las térmicas; la capa es lo que pasa cuando no pueden subir y el aire está demasiado húmedo para que se evaporen.'),
  skyTip: L('A low, grey-and-white lumpy sheet, often with brighter gaps, means moist air trapped under an inversion. It is common over cool water and behind fronts. It rarely gives more than a spit of drizzle, but it can last all day.', 'Una capa baja y grumosa, gris y blanca, muchas veces con huecos más claros, indica aire húmedo atrapado bajo una inversión. Es común sobre agua fresca y detrás de los frentes. Rara vez da más que unas gotas de llovizna, pero puede durar todo el día.'),
  quiz: {
    question: L('What turns a field of small cumulus into a sheet of stratocumulus?', '¿Qué convierte un campo de cúmulos pequeños en una capa de estratocúmulos?'),
    options: [L('Stronger surface heating', 'Más calentamiento de la superficie'), L('A lid close above them, with moist air at that level', 'Una tapa cerca por encima, con aire húmedo a ese nivel'), L('Lower sea-level pressure', 'Menos presión a nivel del mar')],
    correct: 1,
    because: L('The lid stops them growing upward and the moist surroundings let them spread and merge.', 'La tapa les impide crecer hacia arriba y el entorno húmedo les permite extenderse y unirse.'),
  },
  unlock: cloudUnlock(L('Stratocumulus', 'Estratocúmulos'), L('A low, lumpy sheet.', 'Una capa baja y grumosa.'), [L('Needs: thermals reaching a low cloud base, a strong lid within about 1 km above it, and moist air at cloud level.', 'Necesita: térmicas que lleguen a una base de nube baja, una tapa fuerte a menos de 1 km por encima, y aire húmedo al nivel de la nube.'), L('Dry air at cloud level gives separate cumulus instead.', 'Con aire seco al nivel de la nube se forman cúmulos separados.')]),
}

const toweringLevel: Level = {
  id: 'type-towering-cumulus',
  title: L('Towering cumulus', 'Cúmulo de gran desarrollo'),
  concept: L('Lift the lid and cumulus grows into a tower: buoyant all the way up through a deep unstable layer, but stopped before it becomes a thunderstorm.', 'Levanta la tapa y el cúmulo crece hasta ser una torre: flota todo el camino a través de una capa inestable profunda, pero se detiene antes de convertirse en tormenta.'),
  intro: [
    L('Recipe: the same heated, humid start, but with room to grow — no lid for several kilometres — and a surrounding atmosphere that cools quickly enough with height for the cloudy parcel to stay warmer than it.', 'Receta: el mismo inicio cálido y húmedo, pero con espacio para crecer (sin tapa por varios kilómetros) y una atmósfera circundante que se enfríe lo bastante rápido con la altura para que la parcela nubosa se mantenga más cálida que ella.'),
    L('You are starting from small capped cumulus. The lid is the thing in the way.', 'Empiezas con cúmulos pequeños tapados. La tapa es lo que estorba.'),
  ],
  start: make({ ...preset('towering-cumulus'), inversionBaseKm: 2, inversionStrengthC: 10, heatingExcessC: 2.5 }),
  controls: ['inversion', 'heating', 'dewPoint'],
  recipe: [
    rises,
    reachesBase,
    { label: L('The cloud is deep: at least 1.5 km (4,900 ft) from base to top', 'La nube es profunda: al menos 1.5 km (4,900 ft) de la base a la cima'), ok: (c) => c.finalCloud.depthM >= 1500, tip: L('The lid is too close to the cloud base. Raise “Inversion base altitude” to give the cloud room to grow.', 'La tapa está demasiado cerca de la base de la nube. Sube «Altura de la base de la inversión» para darle espacio a la nube para crecer.') },
    { label: L('It stops before becoming a thunderstorm (top warmer than −20 °C / −4 °F)', 'Se detiene antes de convertirse en tormenta (cima más cálida que −20 °C / −4 °F)'), ok: (c) => c.finalCloud.type !== 'cumulonimbus', tip: L('It has grown into a cumulonimbus. Bring the inversion base down to the middle levels (around 4–5 km), or strengthen it.', 'Creció hasta ser un cumulonimbo. Baja la base de la inversión a los niveles medios (unos 4–5 km), o refuérzala.') },
  ],
  goals: [
    {
      id: 'tcu',
      text: () => L('Grow a towering cumulus.', 'Haz crecer un cúmulo de gran desarrollo.'),
      check: (c) => c.cloud.type === 'towering-cumulus' && atTop(c),
      demo: { inversionBaseKm: 4.5 },
      hints: [L('Raise “Inversion base altitude” and press Replay. Use the checklist to see whether it is too shallow or has gone too far.', 'Sube «Altura de la base de la inversión» y presiona Repetir. Usa la lista para ver si se quedó muy baja o se pasó.'), L('An inversion base around 4.5 km (15,000 ft) works.', 'Funciona una base de la inversión de unos 4.5 km (15,000 ft).')],
    },
  ],
  debrief: L('The only thing you had to change was where the lid was. With a few kilometres of unstable air to climb through, the same thermal built a tower. Raise the lid further and it becomes a thunderstorm.', 'Lo único que tuviste que cambiar fue dónde estaba la tapa. Con unos kilómetros de aire inestable para subir, la misma térmica construyó una torre. Sube más la tapa y se convierte en tormenta.'),
  skyTip: L('Cumulus that are clearly taller than they are wide, with hard cauliflower tops, are towering cumulus. They can produce showers and sharp gusts, and they are the stage just before a thunderstorm. Watch whether their tops are still climbing.', 'Los cúmulos claramente más altos que anchos, con cimas duras como de coliflor, son cúmulos de gran desarrollo. Pueden dar chubascos y ráfagas fuertes, y son la etapa justo antes de una tormenta. Fíjate si sus cimas siguen subiendo.'),
  quiz: {
    question: L('Late morning: the cumulus are now taller than they are wide and still growing. That tells you…', 'Media mañana: los cúmulos ya son más altos que anchos y siguen creciendo. Eso te dice que…'),
    options: [L('a strong lid is in place', 'hay una tapa fuerte'), L('there is deep unstable air and little to stop them', 'hay aire inestable profundo y poco que los detenga'), L('the air is drying out', 'el aire se está secando')],
    correct: 1,
    because: L('Vertical growth means the cloudy parcels are staying warmer than their surroundings through a deep layer.', 'El crecimiento vertical significa que las parcelas nubosas se mantienen más cálidas que su entorno a lo largo de una capa profunda.'),
  },
  unlock: cloudUnlock(L('Towering cumulus', 'Cúmulo de gran desarrollo'), L('A tall cumulus tower, not yet a storm.', 'Una torre de cúmulo alta, todavía no una tormenta.'), [L('Needs: heating, moisture, and several kilometres of unstable air above the cloud base.', 'Necesita: calentamiento, humedad y varios kilómetros de aire inestable por encima de la base de la nube.'), L('Stopped by a stable layer in the middle levels.', 'La detiene una capa estable en los niveles medios.')]),
}

const cumulonimbus: Level = extend('grow-a-storm', {
  title: L('Cumulonimbus', 'Cumulonimbo'),
  recipe: [
    rises,
    reachesBase,
    { label: L('The cloud is very deep: at least 5 km (16,400 ft)', 'La nube es muy profunda: al menos 5 km (16,400 ft)'), ok: (c) => c.finalCloud.depthM >= 5000, tip: L('It stops too soon. Raise the dew point for more latent heat, and raise the lapse rate so the surroundings cool faster with height.', 'Se detiene demasiado pronto. Sube el punto de rocío para tener más calor latente, y sube el gradiente térmico para que el entorno se enfríe más rápido con la altura.') },
    { label: L('Its top is far below freezing (−20 °C / −4 °F or colder)', 'Su cima está muy por debajo del punto de congelación (−20 °C / −4 °F o más frío)'), ok: (c) => c.finalCloud.depthM > 0 && c.finalCloud.topTempC <= -20, tip: L('The top is not high enough to be that cold yet. Make the atmosphere less stable (higher lapse rate).', 'La cima todavía no está lo bastante alta para estar tan fría. Haz la atmósfera menos estable (gradiente térmico más alto).') },
    { label: L('It reaches the tropopause and spreads into an anvil', 'Llega a la tropopausa y se extiende en un yunque'), ok: (c) => c.finalCloud.type === 'cumulonimbus' && c.finalCloud.anvil, tip: L('Nearly there. A little more moisture or instability will take it to the tropopause.', 'Ya casi. Un poco más de humedad o de inestabilidad la llevará a la tropopausa.') },
  ],
  hints: [
    [L('Follow the recipe checklist. Start with surface heating and a higher dew point.', 'Sigue la lista de ingredientes. Empieza con calentamiento de la superficie y un punto de rocío más alto.')],
    [L('Raise the lapse rate so the surroundings cool faster with height, and keep the dew point high.', 'Sube el gradiente térmico para que el entorno se enfríe más rápido con la altura, y mantén alto el punto de rocío.')],
    [L('One combination that works: temperature 90 °F (32 °C), dew point 75 °F (24 °C), heating 3.6 °F (2 °C), lapse rate 3.5 °F per 1,000 ft (6.4 °C/km).', 'Una combinación que funciona: temperatura 90 °F (32 °C), punto de rocío 75 °F (24 °C), calentamiento 3.6 °F (2 °C), gradiente térmico 3.5 °F cada 1,000 ft (6.4 °C/km).')],
  ],
  unlock: cloudUnlock(L('Cumulonimbus', 'Cumulonimbo'), L('The thunderstorm cloud, with an anvil.', 'La nube de tormenta, con yunque.'), [L('Needs: abundant moisture, an unstable atmosphere, a trigger, and no lid below the tropopause.', 'Necesita: mucha humedad, una atmósfera inestable, un disparador y ninguna tapa por debajo de la tropopausa.'), L('Remove any one and it does not form.', 'Si quitas cualquiera, no se forma.')]),
})

const readTheSky: Level = extend('read-the-sky', {
  reveals: ['lclCompare', 'wind'],
  hints: [
    [L('Fog recipe: temperature equal to dew point at the surface. Nothing else is needed.', 'Receta de la niebla: temperatura igual al punto de rocío en la superficie. No hace falta nada más.')],
    [L('Cumulus recipe: Buoyant lifting, some surface heating, enough dew point to reach the cloud base, and a lid within about 1.5 km above the base. Turn on an inversion and, under it, “Different lapse rate below the inversion” at about 8.5–9 °C/km.', 'Receta de los cúmulos: ascenso Por flotación, algo de calentamiento de la superficie, suficiente punto de rocío para llegar a la base de la nube y una tapa a menos de 1.5 km por encima de la base. Activa una inversión y, debajo de ella, «Otro gradiente térmico debajo de la inversión» a unos 8.5–9 °C/km.'), L('The preset “Hot afternoon with fair-weather cumulus” in the Free Lab is one working example.', 'El escenario «Tarde calurosa con cúmulos de buen tiempo» del Laboratorio libre es un ejemplo que funciona.')],
    [L('Stratocumulus recipe: as for cumulus, but with the lid within 1 km of the cloud base, strong (7 °C / 13 °F), and low-level moisture at 80% or more.', 'Receta de los estratocúmulos: como para los cúmulos, pero con la tapa a menos de 1 km de la base de la nube, fuerte (7 °C / 13 °F), y la humedad en niveles bajos a 80 % o más.')],
    [L('Cumulonimbus recipe: hot and humid (32 °C / 90 °F with a 24 °C / 75 °F dew point), heating about 2 °C, lapse rate about 6.4 °C/km, and no strong inversion.', 'Receta del cumulonimbo: calor y humedad (32 °C / 90 °F con un punto de rocío de 24 °C / 75 °F), calentamiento de unos 2 °C, gradiente térmico de unos 6.4 °C/km y ninguna inversión fuerte.')],
  ],
  unlock: { kind: 'tool', name: L('Free Lab mastery', 'Dominio del Laboratorio libre'), summary: L('You can build any of the model’s clouds from a blank atmosphere.', 'Puedes construir cualquiera de las nubes del modelo desde una atmósfera en blanco.'), effects: [L('Everything is unlocked in the Free Lab.', 'En el Laboratorio libre todo está desbloqueado.'), L('The Wind track covers what moves the air sideways.', 'La ruta de Viento trata lo que mueve el aire hacia los lados.')] },
})

export const TYPES: Level[] = [fogLevel, stratusLevel, cumulusLevel, stratocumulusLevel, toweringLevel, cumulonimbus, readTheSky]

export type CloudTrackId = 'basics' | 'shaping' | 'types'
export const CLOUD_TRACKS: Array<{ id: CloudTrackId; label: string; blurb: string; levels: Level[] }> = [
  { id: 'basics', label: L('Cloud basics', 'Nubes: lo básico'), blurb: L('Temperature, humidity, pressure and how a cloud forms', 'Temperatura, humedad, presión y cómo se forma una nube'), levels: BASICS },
  { id: 'shaping', label: L('Shaping clouds', 'Dar forma a las nubes'), blurb: L('Stability, lifting, lids and moisture aloft', 'Estabilidad, ascenso, tapas y humedad en altura'), levels: SHAPING },
  { id: 'types', label: L('Cloud types', 'Tipos de nubes'), blurb: L('The recipe for each cloud', 'La receta de cada nube'), levels: TYPES },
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
