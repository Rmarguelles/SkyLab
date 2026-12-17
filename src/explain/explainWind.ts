/** Plain-English narration and read-outs for the wind scenes. */
import type { ProvenanceKind } from '../components/Provenance'
import type { WindResult, WindScene } from '../learn/windLevels'
import { OUTFLOW_DEPTH_M } from '../physics/wind'
import { compassPoint } from '../physics/units'
import { fmtAlt, fmtPressure, fmtTemp, fmtTempDelta, fmtWind, fmtWindSpeed, type UnitSystem, type WindUnit } from '../ui/format'
import { L } from '../i18n'

export interface WindRow { label: string; value: string; kind: ProvenanceKind; tip?: string }
export interface WindExplanation { headline: string; paragraphs: string[]; rows: WindRow[]; caveat: string }

const km = (v: number, u: UnitSystem): string => (u === 'us' ? `${(v * 0.5399568).toFixed(1)} ${L('nautical miles', 'millas náuticas')}` : `${v.toFixed(1)} km`)

export function explainWind(scene: WindScene, r: WindResult, u: UnitSystem, w: WindUnit): WindExplanation {
  const s = r.state
  if (scene === 'pressure') {
    const p = r.pressure
    const calm = p.surface.speedKt < 0.5
    const per100 = (s.dpHpa / s.distanceKm) * 100
    return {
      headline: calm ? L('No pressure difference, no wind', 'Sin diferencia de presión no hay viento') : L(`Surface wind ${fmtWind(p.surface.speedKt, p.surface.fromDeg, w)}`, `Viento en superficie ${fmtWind(p.surface.speedKt, p.surface.fromDeg, w)}`),
      paragraphs: calm
        ? [L('Pressure is the same everywhere on this map, so nothing is pushing the air in any direction. Wind needs a difference in pressure between places.', 'La presión es igual en todo este mapa, así que nada empuja el aire en ninguna dirección. El viento necesita una diferencia de presión entre lugares.')]
        : [
            L(`Pressure falls ${s.dpHpa.toFixed(1)} hPa over ${Math.round(s.distanceKm)} km toward the Low, which lies to the ${compassPoint(s.lowBearingDeg)} of the boat. That is a slope of ${per100.toFixed(2)} hPa per 100 km, and it pushes the air toward the Low (white dashed arrow).`, `La presión baja ${s.dpHpa.toFixed(1)} hPa en ${Math.round(s.distanceKm)} km hacia la Baja, que está al ${compassPoint(s.lowBearingDeg)} del barco. Es una pendiente de ${per100.toFixed(2)} hPa cada 100 km, y empuja el aire hacia la Baja (flecha blanca discontinua).`),
            L(`The Earth’s rotation swings that moving air to the right until, above the surface, it runs along the isobars at ${fmtWindSpeed(p.aloft.speedKt, w)} from the ${compassPoint(p.aloft.fromDeg)} (blue arrow) — keeping the Low on its left.`, `La rotación de la Tierra desvía ese aire en movimiento hacia la derecha hasta que, por encima de la superficie, corre a lo largo de las isobaras a ${fmtWindSpeed(p.aloft.speedKt, w)} desde el ${compassPoint(p.aloft.fromDeg)} (flecha azul), dejando la Baja a su izquierda.`),
            L(`At the surface, drag from the ${s.surface === 'sea' ? 'water' : 'land'} slows it to ${fmtWindSpeed(p.surface.speedKt, w)} and lets it angle ${p.crossingAngleDeg.toFixed(0)}° in toward the Low, so the wind you feel is from the ${compassPoint(p.surface.fromDeg)} (orange arrow). Stand with your back to it: the Low is to your left and a little ahead.`, `En la superficie, el roce con ${s.surface === 'sea' ? 'el agua' : 'la tierra'} lo frena a ${fmtWindSpeed(p.surface.speedKt, w)} y lo hace desviarse ${p.crossingAngleDeg.toFixed(0)}° hacia la Baja, así que el viento que sientes viene del ${compassPoint(p.surface.fromDeg)} (flecha naranja). Ponte de espaldas al viento: la Baja queda a tu izquierda y un poco adelante.`),
          ],
      rows: [
        { label: L('Pressure slope', 'Pendiente de presión'), value: `${per100.toFixed(2)} hPa / 100 km`, kind: 'input' },
        { label: L('Wind aloft', 'Viento en altura'), value: fmtWind(p.aloft.speedKt, p.aloft.fromDeg, w), kind: 'calculated', tip: L('Geostrophic wind: pressure-gradient force balanced by the Coriolis force, V = PGF / f.', 'Viento geostrófico: la fuerza del gradiente de presión equilibrada por la fuerza de Coriolis, V = FGP / f.') },
        { label: L('Surface wind', 'Viento en superficie'), value: fmtWind(p.surface.speedKt, p.surface.fromDeg, w), kind: 'approximation', tip: L('Adds a simple linear drag to the balance (Guldberg–Mohn). Real surface winds are usually slowed more than this.', 'Agrega un roce lineal simple al equilibrio (Guldberg–Mohn). Los vientos reales en superficie suelen frenarse más que esto.') },
        { label: L('Angle across the isobars', 'Ángulo respecto a las isobaras'), value: L(`${p.crossingAngleDeg.toFixed(0)}° toward the Low`, `${p.crossingAngleDeg.toFixed(0)}° hacia la Baja`), kind: 'approximation' },
        { label: L('Surface', 'Superficie'), value: s.surface === 'sea' ? L('Open water', 'Agua abierta') : L('Land', 'Tierra'), kind: 'input' },
        { label: L('Latitude', 'Latitud'), value: `${s.latitudeDeg.toFixed(1)}° N (Galveston)`, kind: 'input' },
      ],
      caveat: L('Straight, evenly spaced isobars and a steady balance are assumed. Curved flow around real lows and highs, and changing weather systems, alter the result.', 'Se suponen isobaras rectas y espaciadas por igual, y un equilibrio constante. El flujo curvo alrededor de bajas y altas reales, y los sistemas meteorológicos que cambian, alteran el resultado.'),
    }
  }

  if (scene === 'breeze') {
    const b = r.breeze
    const warm = b.deltaTC > 0 ? 'land' : 'sea'
    const dir = (kt: number): string => (kt > 0 ? L('onshore', 'hacia tierra') : L('offshore', 'hacia el mar'))
    const warmName = warm === 'land' ? L('land', 'la tierra') : L('sea', 'el mar')
    const coolName = warm === 'land' ? L('sea', 'el mar') : L('land', 'la tierra')
    const paragraphs: string[] = []
    let headline: string
    if (Math.abs(b.deltaTC) < 0.5) {
      headline = L('Land and sea at the same temperature', 'Tierra y mar a la misma temperatura')
      paragraphs.push(L('With no temperature difference across the coast there is nothing to drive a local breeze. Any wind here is the large-scale wind alone.', 'Sin diferencia de temperatura en la costa no hay nada que genere una brisa local. Cualquier viento aquí es solo el viento de gran escala.'))
    } else {
      headline = b.kind === 'sea-breeze' ? L(`Sea breeze: ${fmtWindSpeed(b.netKt, w)} onshore`, `Brisa marina: ${fmtWindSpeed(b.netKt, w)} hacia tierra`) : b.kind === 'land-breeze' ? L(`Land breeze: ${fmtWindSpeed(-b.netKt, w)} offshore`, `Brisa terrestre: ${fmtWindSpeed(-b.netKt, w)} hacia el mar`) : L('Breeze held off by the large-scale wind', 'Brisa frenada por el viento de gran escala')
      paragraphs.push(
        L(`The land is ${fmtTemp(s.landTempC, u, 0)} and the sea ${fmtTemp(s.seaTempC, u, 0)}: the ${warm} is ${fmtTempDelta(b.deltaTC, u, 0)} warmer. Air over the warmer surface is heated, expands and rises, and pressure at the surface there drops by roughly ${b.pressureDiffHpa.toFixed(1)} hPa.`, `La tierra está a ${fmtTemp(s.landTempC, u, 0)} y el mar a ${fmtTemp(s.seaTempC, u, 0)}: ${warmName} está ${fmtTempDelta(b.deltaTC, u, 0)} más cálido. El aire sobre la superficie más cálida se calienta, se expande y sube, y la presión en la superficie ahí baja unos ${b.pressureDiffHpa.toFixed(1)} hPa.`),
        L(`Cooler, denser air from over the ${warm === 'land' ? 'sea' : 'land'} flows in beneath it at about ${fmtWindSpeed(Math.abs(b.thermalKt), w)} — ${dir(b.thermalKt)} — in a layer roughly ${fmtAlt(b.depthM, u)} deep, with a return flow above.`, `El aire más fresco y denso que está sobre ${coolName} entra por debajo a unos ${fmtWindSpeed(Math.abs(b.thermalKt), w)} (${dir(b.thermalKt)}) en una capa de unos ${fmtAlt(b.depthM, u)} de espesor, con un flujo de retorno arriba.`),
      )
      if (Math.abs(s.gradientOnshoreKt) >= 0.5) {
        paragraphs.push(
          b.established
            ? L(`The large-scale wind adds ${fmtWindSpeed(Math.abs(s.gradientOnshoreKt), w)} ${dir(s.gradientOnshoreKt)}, so the wind at the coast is about ${fmtWindSpeed(Math.abs(b.netKt), w)} ${dir(b.netKt)}.`, `El viento de gran escala agrega ${fmtWindSpeed(Math.abs(s.gradientOnshoreKt), w)} ${dir(s.gradientOnshoreKt)}, así que el viento en la costa es de unos ${fmtWindSpeed(Math.abs(b.netKt), w)} ${dir(b.netKt)}.`)
            : L(`But the large-scale wind is blowing ${fmtWindSpeed(Math.abs(s.gradientOnshoreKt), w)} the other way, which is more than the breeze can push against. The breeze front stays ${b.thermalKt > 0 ? 'out over the water' : 'inland'} and the coast keeps the large-scale wind.`, `Pero el viento de gran escala sopla ${fmtWindSpeed(Math.abs(s.gradientOnshoreKt), w)} en sentido contrario, más de lo que la brisa puede vencer. El frente de la brisa se queda ${b.thermalKt > 0 ? 'mar adentro' : 'tierra adentro'} y en la costa sigue el viento de gran escala.`),
        )
      }
      if (b.kind === 'sea-breeze') {
        paragraphs.push(
          b.cloudLine
            ? L(`Air rising over the land reaches its condensation level at ${fmtAlt(b.cloudBaseM, u)}, inside the circulation, so a line of cumulus marks the breeze.`, `El aire que sube sobre la tierra llega a su nivel de condensación a ${fmtAlt(b.cloudBaseM, u)}, dentro de la circulación, así que una línea de cúmulos marca la brisa.`)
            : L(`The rising air would have to reach ${fmtAlt(b.cloudBaseM, u)} to condense, higher than the circulation goes, so the breeze is cloudless.`, `El aire que sube tendría que llegar a ${fmtAlt(b.cloudBaseM, u)} para condensarse, más alto de lo que llega la circulación, así que la brisa no tiene nubes.`),
        )
      }
    }
    return {
      headline,
      paragraphs,
      rows: [
        { label: L('Land − sea temperature', 'Temperatura tierra − mar'), value: `${b.deltaTC >= 0 ? '+' : '−'}${fmtTempDelta(b.deltaTC, u)}`, kind: 'input' },
        { label: L('Thermal breeze', 'Brisa térmica'), value: b.thermalKt === 0 ? L('none', 'ninguna') : `${fmtWindSpeed(Math.abs(b.thermalKt), w)} ${dir(b.thermalKt)}`, kind: 'approximation', tip: L('Density-current speed: 0.5·√(g·depth·ΔT/T).', 'Velocidad de una corriente de densidad: 0.5·√(g·espesor·ΔT/T).') },
        { label: L('Large-scale wind', 'Viento de gran escala'), value: Math.abs(s.gradientOnshoreKt) < 0.5 ? L('calm', 'calma') : `${fmtWindSpeed(Math.abs(s.gradientOnshoreKt), w)} ${dir(s.gradientOnshoreKt)}`, kind: 'input' },
        { label: L('Wind at the coast', 'Viento en la costa'), value: Math.abs(b.netKt) < 0.5 ? L('calm', 'calma') : `${fmtWindSpeed(Math.abs(b.netKt), w)} ${dir(b.netKt)}`, kind: 'heuristic', tip: L('Simple sum of the two; a breeze opposed by a stronger large-scale wind is treated as not reaching the coast.', 'Suma simple de los dos; si un viento de gran escala más fuerte se opone a la brisa, se considera que la brisa no llega a la costa.') },
        { label: L('Depth of circulation', 'Espesor de la circulación'), value: fmtAlt(b.depthM, u), kind: 'heuristic' },
        { label: L('Surface pressure difference', 'Diferencia de presión en superficie'), value: `${b.pressureDiffHpa.toFixed(1)} hPa`, kind: 'approximation' },
        { label: L('Cloud base over land', 'Base de nubes sobre tierra'), value: fmtAlt(b.cloudBaseM, u), kind: 'approximation', tip: L('Bolton (1980) condensation level for the land temperature and dew point.', 'Nivel de condensación de Bolton (1980) para la temperatura y el punto de rocío de la tierra.') },
      ],
      caveat: L('Real sea breezes also turn with time under the Earth’s rotation, depend on the shape of the coast, and vary with distance from shore. None of that is modelled.', 'Las brisas marinas reales también giran con el tiempo por la rotación de la Tierra, dependen de la forma de la costa y cambian con la distancia a la orilla. Nada de eso se modela.'),
    }
  }

  if (scene === 'front') {
    const f = r.front
    const t = s.frontHour
    const when = Math.abs(t) < 0.3 ? L('The front is passing now', 'El frente está pasando ahora') : t < 0 ? L(`Front arrives in ${Math.abs(t).toFixed(1)} h`, `El frente llega en ${Math.abs(t).toFixed(1)} h`) : L(`${t.toFixed(1)} h after the front`, `${t.toFixed(1)} h después del frente`)
    const text: Record<typeof f.phase, string> = {
      'far-ahead': L('You are in the warm, humid air well ahead of the front. The wind is a steady southerly and the barometer has only just begun to fall. The first sign is in the sky: thin high cloud spreading from the direction the front will come from.', 'Estás en el aire cálido y húmedo, bastante antes del frente. El viento es un sur constante y el barómetro apenas empezó a bajar. La primera señal está en el cielo: nubes altas y delgadas que se extienden desde la dirección por donde vendrá el frente.'),
      approaching: L('The low and its front are closing in. Pressure is falling steadily, the southerly is strengthening and slowly veering toward the south-west, and the cloud is thickening and lowering as the warm air is lifted ahead of the front.', 'La baja y su frente se acercan. La presión baja sin parar, el viento del sur se refuerza y gira poco a poco hacia el suroeste, y las nubes se espesan y bajan mientras el aire cálido es elevado delante del frente.'),
      'frontal-band': L('This is the front itself: the pressure is at its lowest and the cold air is driving under the warm, humid air like a wedge, forcing it sharply upward into a line of towering cloud and squalls. The wind jumps from the south-west to the north-west within minutes, with the strongest gusts.', 'Este es el frente mismo: la presión está en su punto más bajo y el aire frío se mete bajo el aire cálido y húmedo como una cuña, obligándolo a subir bruscamente en una línea de nubes altísimas y turbonadas. El viento salta del suroeste al noroeste en minutos, con las ráfagas más fuertes.'),
      'just-behind': L('You are now in the cold air. The barometer is rising quickly, the wind is a gusty north-westerly, and temperature and dew point are both dropping as drier air arrives. The rain ends and the cloud breaks.', 'Ahora estás en el aire frío. El barómetro sube rápido, el viento es un noroeste racheado, y la temperatura y el punto de rocío bajan mientras llega aire más seco. La lluvia termina y las nubes se abren.'),
      'well-behind': L('High pressure is building in behind the front. The air is cool, dry and very clear, the northerly is easing and slowly veering, and only a few flat cumulus remain.', 'Detrás del frente se instala la alta presión. El aire está fresco, seco y muy limpio, el viento del norte se calma y gira despacio, y solo quedan algunos cúmulos planos.'),
    }
    return {
      headline: when,
      paragraphs: [text[f.phase], `${L('Sky', 'Cielo')}: ${f.sky}.`],
      rows: [
        { label: L('Barometer', 'Barómetro'), value: fmtPressure(f.pressureHpa, u), kind: 'illustration' },
        { label: L('Wind', 'Viento'), value: fmtWind(f.wind.speedKt, f.wind.fromDeg, w), kind: 'illustration' },
        { label: L('Temperature', 'Temperatura'), value: fmtTemp(f.tempC, u, 0), kind: 'illustration' },
        { label: L('Dew point', 'Punto de rocío'), value: fmtTemp(f.dewPointC, u, 0), kind: 'illustration' },
      ],
      caveat: L('Conceptual demonstration. The order of events is typical of a cold front on the Texas coast; the timing and numbers are illustrative, not calculated, and real fronts vary widely.', 'Demostración conceptual. El orden de los hechos es típico de un frente frío en la costa de Texas; los tiempos y los números son ilustrativos, no calculados, y los frentes reales varían mucho.'),
    }
  }

  // outflow / storm
  const o = r.outflow
  const cooling = scene === 'storm' ? r.storm.coolingC : s.coldPoolC
  const paragraphs: string[] = []
  let headline: string
  if (scene === 'storm' && !r.storm.exists) {
    headline = L(`No thunderstorm — ${r.storm.cloudName.toLowerCase()}`, `Sin tormenta: ${r.storm.cloudName.toLowerCase()}`)
    paragraphs.push(
      L(`Surface air at ${fmtTemp(s.airTempC, u, 0)} with a dew point of ${fmtTemp(s.airDewC, u, 0)} does not grow a thunderstorm in the cloud model: the result is ${r.storm.cloudName.toLowerCase()}. Without deep cloud and rain there is no downdraft and no outflow. Storms need more moisture, more heat, or both.`, `El aire de superficie a ${fmtTemp(s.airTempC, u, 0)} con un punto de rocío de ${fmtTemp(s.airDewC, u, 0)} no forma una tormenta en el modelo de nubes: el resultado es ${r.storm.cloudName.toLowerCase()}. Sin una nube profunda y lluvia no hay corriente descendente ni flujo de salida. Las tormentas necesitan más humedad, más calor, o ambos.`),
    )
  } else {
    headline = o.arrived ? L('The gust front has reached you', 'El frente de ráfagas te alcanzó') : L(`Gust front: ${fmtWindSpeed(o.speedKt, w)}, here in ${Math.max(0, o.arrivalMin - s.outflowMinutes).toFixed(0)} min`, `Frente de ráfagas: ${fmtWindSpeed(o.speedKt, w)}, llega en ${Math.max(0, o.arrivalMin - s.outflowMinutes).toFixed(0)} min`)
    if (scene === 'storm') {
      paragraphs.push(
        L(`This air grows a thunderstorm with its cloud base at ${fmtAlt(r.storm.cloudBaseM, u)}. Rain falling into the ${fmtTempDelta(s.airTempC - s.airDewC, u, 0)} gap between temperature and dew point evaporates and can chill the air by up to ${fmtTempDelta(cooling, u)} (down to its wet-bulb temperature).`, `Este aire forma una tormenta con la base de la nube a ${fmtAlt(r.storm.cloudBaseM, u)}. La lluvia que cae en la diferencia de ${fmtTempDelta(s.airTempC - s.airDewC, u, 0)} entre la temperatura y el punto de rocío se evapora y puede enfriar el aire hasta ${fmtTempDelta(cooling, u)} (hasta su temperatura de bulbo húmedo).`),
      )
    }
    paragraphs.push(
      L(`Air ${fmtTempDelta(cooling, u)} colder than its surroundings is heavier. It sinks out of the storm, hits the surface and spreads out as a shallow layer, its leading edge — the gust front — advancing at about ${fmtWindSpeed(o.speedKt, w)}.`, `El aire ${fmtTempDelta(cooling, u)} más frío que su entorno es más pesado. Baja desde la tormenta, choca con la superficie y se extiende en una capa delgada, y su borde delantero (el frente de ráfagas) avanza a unos ${fmtWindSpeed(o.speedKt, w)}.`),
      o.arrived
        ? L(`It crossed the ${km(s.stormDistanceKm, u)} to your boat in ${o.arrivalMin.toFixed(0)} minutes. The wind has swung to blow from the storm, the temperature has dropped, and the rain is still behind it.`, `Recorrió los ${km(s.stormDistanceKm, u)} hasta tu barco en ${o.arrivalMin.toFixed(0)} minutos. El viento giró y ahora sopla desde la tormenta, la temperatura bajó, y la lluvia todavía viene detrás.`)
        : L(`The storm is ${km(s.stormDistanceKm, u)} away. The front has covered ${km(o.frontKm, u)} so far and will reach you about ${o.arrivalMin.toFixed(0)} minutes after the downdraft hit the surface — before any rain does.`, `La tormenta está a ${km(s.stormDistanceKm, u)}. El frente ha recorrido ${km(o.frontKm, u)} hasta ahora y te alcanzará unos ${o.arrivalMin.toFixed(0)} minutos después de que la corriente descendente tocó la superficie, antes que la lluvia.`),
    )
  }
  return {
    headline,
    paragraphs,
    rows: [
      ...(scene === 'storm' ? [{ label: L('Cloud from this air', 'Nube de este aire'), value: r.storm.cloudName, kind: 'calculated' as const, tip: L('From the cloud model used in the Clouds track.', 'Del modelo de nubes que se usa en las rutas de nubes.') }] : []),
      { label: L('Outflow colder by', 'Flujo de salida más frío por'), value: fmtTempDelta(cooling, u), kind: scene === 'storm' ? ('approximation' as const) : ('input' as const), tip: scene === 'storm' ? L('Temperature minus wet-bulb temperature (Stull 2011): the most that evaporation could cool the air.', 'Temperatura menos temperatura de bulbo húmedo (Stull 2011): lo máximo que la evaporación podría enfriar el aire.') : undefined },
      { label: L('Gust-front speed', 'Velocidad del frente de ráfagas'), value: fmtWindSpeed(o.speedKt, w), kind: 'approximation', tip: L(`Density-current speed 0.7·√(g·h·ΔT/T) with an outflow ${OUTFLOW_DEPTH_M} m deep.`, `Velocidad de una corriente de densidad 0.7·√(g·h·ΔT/T) con un flujo de salida de ${OUTFLOW_DEPTH_M} m de espesor.`) },
      { label: L('Distance to storm', 'Distancia a la tormenta'), value: km(s.stormDistanceKm, u), kind: 'input' },
      { label: L('Time to reach you', 'Tiempo hasta alcanzarte'), value: Number.isFinite(o.arrivalMin) ? `${o.arrivalMin.toFixed(0)} min` : L('never', 'nunca'), kind: 'approximation' },
    ],
    caveat: L('SkyLab estimates how fast the cold air spreads. It does not predict actual gust speeds, rainfall, lightning or storm severity, and real outflows are not symmetrical.', 'SkyLab estima qué tan rápido se extiende el aire frío. No predice la velocidad real de las ráfagas, la lluvia, los rayos ni la intensidad de la tormenta, y los flujos de salida reales no son simétricos.'),
  }
}
