/** Plain-English narration and read-outs for the wind scenes. */
import type { ProvenanceKind } from '../components/Provenance'
import type { WindResult, WindScene } from '../learn/windLevels'
import { OUTFLOW_DEPTH_M } from '../physics/wind'
import { compassPoint } from '../physics/units'
import { fmtAlt, fmtPressure, fmtTemp, fmtTempDelta, fmtWind, fmtWindSpeed, type UnitSystem, type WindUnit } from '../ui/format'

export interface WindRow { label: string; value: string; kind: ProvenanceKind; tip?: string }
export interface WindExplanation { headline: string; paragraphs: string[]; rows: WindRow[]; caveat: string }

const km = (v: number, u: UnitSystem): string => (u === 'us' ? `${(v * 0.5399568).toFixed(1)} nautical miles` : `${v.toFixed(1)} km`)

export function explainWind(scene: WindScene, r: WindResult, u: UnitSystem, w: WindUnit): WindExplanation {
  const s = r.state
  if (scene === 'pressure') {
    const p = r.pressure
    const calm = p.surface.speedKt < 0.5
    const per100 = (s.dpHpa / s.distanceKm) * 100
    return {
      headline: calm ? 'No pressure difference, no wind' : `Surface wind ${fmtWind(p.surface.speedKt, p.surface.fromDeg, w)}`,
      paragraphs: calm
        ? ['Pressure is the same everywhere on this map, so nothing is pushing the air in any direction. Wind needs a difference in pressure between places.']
        : [
            `Pressure falls ${s.dpHpa.toFixed(1)} hPa over ${Math.round(s.distanceKm)} km toward the Low, which lies to the ${compassPoint(s.lowBearingDeg)} of the boat. That is a slope of ${per100.toFixed(2)} hPa per 100 km, and it pushes the air toward the Low (white dashed arrow).`,
            `The Earth’s rotation swings that moving air to the right until, above the surface, it runs along the isobars at ${fmtWindSpeed(p.aloft.speedKt, w)} from the ${compassPoint(p.aloft.fromDeg)} (blue arrow) — keeping the Low on its left.`,
            `At the surface, drag from the ${s.surface === 'sea' ? 'water' : 'land'} slows it to ${fmtWindSpeed(p.surface.speedKt, w)} and lets it angle ${p.crossingAngleDeg.toFixed(0)}° in toward the Low, so the wind you feel is from the ${compassPoint(p.surface.fromDeg)} (orange arrow). Stand with your back to it: the Low is to your left and a little ahead.`,
          ],
      rows: [
        { label: 'Pressure slope', value: `${per100.toFixed(2)} hPa / 100 km`, kind: 'input' },
        { label: 'Wind aloft', value: fmtWind(p.aloft.speedKt, p.aloft.fromDeg, w), kind: 'calculated', tip: 'Geostrophic wind: pressure-gradient force balanced by the Coriolis force, V = PGF / f.' },
        { label: 'Surface wind', value: fmtWind(p.surface.speedKt, p.surface.fromDeg, w), kind: 'approximation', tip: 'Adds a simple linear drag to the balance (Guldberg–Mohn). Real surface winds are usually slowed more than this.' },
        { label: 'Angle across the isobars', value: `${p.crossingAngleDeg.toFixed(0)}° toward the Low`, kind: 'approximation' },
        { label: 'Surface', value: s.surface === 'sea' ? 'Open water' : 'Land', kind: 'input' },
        { label: 'Latitude', value: `${s.latitudeDeg.toFixed(1)}° N (Galveston)`, kind: 'input' },
      ],
      caveat: 'Straight, evenly spaced isobars and a steady balance are assumed. Curved flow around real lows and highs, and changing weather systems, alter the result.',
    }
  }

  if (scene === 'breeze') {
    const b = r.breeze
    const warm = b.deltaTC > 0 ? 'land' : 'sea'
    const dir = (kt: number): string => (kt > 0 ? 'onshore' : 'offshore')
    const paragraphs: string[] = []
    let headline: string
    if (Math.abs(b.deltaTC) < 0.5) {
      headline = 'Land and sea at the same temperature'
      paragraphs.push('With no temperature difference across the coast there is nothing to drive a local breeze. Any wind here is the large-scale wind alone.')
    } else {
      headline = b.kind === 'sea-breeze' ? `Sea breeze: ${fmtWindSpeed(b.netKt, w)} onshore` : b.kind === 'land-breeze' ? `Land breeze: ${fmtWindSpeed(-b.netKt, w)} offshore` : 'Breeze held off by the large-scale wind'
      paragraphs.push(
        `The land is ${fmtTemp(s.landTempC, u, 0)} and the sea ${fmtTemp(s.seaTempC, u, 0)}: the ${warm} is ${fmtTempDelta(b.deltaTC, u, 0)} warmer. Air over the warmer surface is heated, expands and rises, and pressure at the surface there drops by roughly ${b.pressureDiffHpa.toFixed(1)} hPa.`,
        `Cooler, denser air from over the ${warm === 'land' ? 'sea' : 'land'} flows in beneath it at about ${fmtWindSpeed(Math.abs(b.thermalKt), w)} — ${dir(b.thermalKt)} — in a layer roughly ${fmtAlt(b.depthM, u)} deep, with a return flow above.`,
      )
      if (Math.abs(s.gradientOnshoreKt) >= 0.5) {
        paragraphs.push(
          b.established
            ? `The large-scale wind adds ${fmtWindSpeed(Math.abs(s.gradientOnshoreKt), w)} ${dir(s.gradientOnshoreKt)}, so the wind at the coast is about ${fmtWindSpeed(Math.abs(b.netKt), w)} ${dir(b.netKt)}.`
            : `But the large-scale wind is blowing ${fmtWindSpeed(Math.abs(s.gradientOnshoreKt), w)} the other way, which is more than the breeze can push against. The breeze front stays ${b.thermalKt > 0 ? 'out over the water' : 'inland'} and the coast keeps the large-scale wind.`,
        )
      }
      if (b.kind === 'sea-breeze') {
        paragraphs.push(
          b.cloudLine
            ? `Air rising over the land reaches its condensation level at ${fmtAlt(b.cloudBaseM, u)}, inside the circulation, so a line of cumulus marks the breeze.`
            : `The rising air would have to reach ${fmtAlt(b.cloudBaseM, u)} to condense, higher than the circulation goes, so the breeze is cloudless.`,
        )
      }
    }
    return {
      headline,
      paragraphs,
      rows: [
        { label: 'Land − sea temperature', value: `${b.deltaTC >= 0 ? '+' : '−'}${fmtTempDelta(b.deltaTC, u)}`, kind: 'input' },
        { label: 'Thermal breeze', value: b.thermalKt === 0 ? 'none' : `${fmtWindSpeed(Math.abs(b.thermalKt), w)} ${dir(b.thermalKt)}`, kind: 'approximation', tip: 'Density-current speed: 0.5·√(g·depth·ΔT/T).' },
        { label: 'Large-scale wind', value: Math.abs(s.gradientOnshoreKt) < 0.5 ? 'calm' : `${fmtWindSpeed(Math.abs(s.gradientOnshoreKt), w)} ${dir(s.gradientOnshoreKt)}`, kind: 'input' },
        { label: 'Wind at the coast', value: Math.abs(b.netKt) < 0.5 ? 'calm' : `${fmtWindSpeed(Math.abs(b.netKt), w)} ${dir(b.netKt)}`, kind: 'heuristic', tip: 'Simple sum of the two; a breeze opposed by a stronger large-scale wind is treated as not reaching the coast.' },
        { label: 'Depth of circulation', value: fmtAlt(b.depthM, u), kind: 'heuristic' },
        { label: 'Surface pressure difference', value: `${b.pressureDiffHpa.toFixed(1)} hPa`, kind: 'approximation' },
        { label: 'Cloud base over land', value: fmtAlt(b.cloudBaseM, u), kind: 'approximation', tip: 'Bolton (1980) condensation level for the land temperature and dew point.' },
      ],
      caveat: 'Real sea breezes also turn with time under the Earth’s rotation, depend on the shape of the coast, and vary with distance from shore. None of that is modelled.',
    }
  }

  if (scene === 'front') {
    const f = r.front
    const t = s.frontHour
    const when = Math.abs(t) < 0.3 ? 'The front is passing now' : t < 0 ? `Front arrives in ${Math.abs(t).toFixed(1)} h` : `${t.toFixed(1)} h after the front`
    const text: Record<typeof f.phase, string> = {
      'far-ahead': 'You are in the warm, humid air well ahead of the front. The wind is a steady southerly and the barometer has only just begun to fall. The first sign is in the sky: thin high cloud spreading from the direction the front will come from.',
      approaching: 'The low and its front are closing in. Pressure is falling steadily, the southerly is strengthening and slowly veering toward the south-west, and the cloud is thickening and lowering as the warm air is lifted ahead of the front.',
      'frontal-band': 'This is the front itself: the pressure is at its lowest and the cold air is driving under the warm, humid air like a wedge, forcing it sharply upward into a line of towering cloud and squalls. The wind jumps from the south-west to the north-west within minutes, with the strongest gusts.',
      'just-behind': 'You are now in the cold air. The barometer is rising quickly, the wind is a gusty north-westerly, and temperature and dew point are both dropping as drier air arrives. The rain ends and the cloud breaks.',
      'well-behind': 'High pressure is building in behind the front. The air is cool, dry and very clear, the northerly is easing and slowly veering, and only a few flat cumulus remain.',
    }
    return {
      headline: when,
      paragraphs: [text[f.phase], `Sky: ${f.sky}.`],
      rows: [
        { label: 'Barometer', value: fmtPressure(f.pressureHpa, u), kind: 'illustration' },
        { label: 'Wind', value: fmtWind(f.wind.speedKt, f.wind.fromDeg, w), kind: 'illustration' },
        { label: 'Temperature', value: fmtTemp(f.tempC, u, 0), kind: 'illustration' },
        { label: 'Dew point', value: fmtTemp(f.dewPointC, u, 0), kind: 'illustration' },
      ],
      caveat: 'Conceptual demonstration. The order of events is typical of a cold front on the Texas coast; the timing and numbers are illustrative, not calculated, and real fronts vary widely.',
    }
  }

  // outflow / storm
  const o = r.outflow
  const cooling = scene === 'storm' ? r.storm.coolingC : s.coldPoolC
  const paragraphs: string[] = []
  let headline: string
  if (scene === 'storm' && !r.storm.exists) {
    headline = `No thunderstorm — ${r.storm.cloudName.toLowerCase()}`
    paragraphs.push(
      `Surface air at ${fmtTemp(s.airTempC, u, 0)} with a dew point of ${fmtTemp(s.airDewC, u, 0)} does not grow a thunderstorm in the cloud model: the result is ${r.storm.cloudName.toLowerCase()}. Without deep cloud and rain there is no downdraft and no outflow. Storms need more moisture, more heat, or both.`,
    )
  } else {
    headline = o.arrived ? 'The gust front has reached you' : `Gust front: ${fmtWindSpeed(o.speedKt, w)}, here in ${Math.max(0, o.arrivalMin - s.outflowMinutes).toFixed(0)} min`
    if (scene === 'storm') {
      paragraphs.push(
        `This air grows a thunderstorm with its cloud base at ${fmtAlt(r.storm.cloudBaseM, u)}. Rain falling into the ${fmtTempDelta(s.airTempC - s.airDewC, u, 0)} gap between temperature and dew point evaporates and can chill the air by up to ${fmtTempDelta(cooling, u)} (down to its wet-bulb temperature).`,
      )
    }
    paragraphs.push(
      `Air ${fmtTempDelta(cooling, u)} colder than its surroundings is heavier. It sinks out of the storm, hits the surface and spreads out as a shallow layer, its leading edge — the gust front — advancing at about ${fmtWindSpeed(o.speedKt, w)}.`,
      o.arrived
        ? `It crossed the ${km(s.stormDistanceKm, u)} to your boat in ${o.arrivalMin.toFixed(0)} minutes. The wind has swung to blow from the storm, the temperature has dropped, and the rain is still behind it.`
        : `The storm is ${km(s.stormDistanceKm, u)} away. The front has covered ${km(o.frontKm, u)} so far and will reach you about ${o.arrivalMin.toFixed(0)} minutes after the downdraft hit the surface — before any rain does.`,
    )
  }
  return {
    headline,
    paragraphs,
    rows: [
      ...(scene === 'storm' ? [{ label: 'Cloud from this air', value: r.storm.cloudName, kind: 'calculated' as const, tip: 'From the cloud model used in the Clouds track.' }] : []),
      { label: 'Outflow colder by', value: fmtTempDelta(cooling, u), kind: scene === 'storm' ? ('approximation' as const) : ('input' as const), tip: scene === 'storm' ? 'Temperature minus wet-bulb temperature (Stull 2011): the most that evaporation could cool the air.' : undefined },
      { label: 'Gust-front speed', value: fmtWindSpeed(o.speedKt, w), kind: 'approximation', tip: `Density-current speed 0.7·√(g·h·ΔT/T) with an outflow ${OUTFLOW_DEPTH_M} m deep.` },
      { label: 'Distance to storm', value: km(s.stormDistanceKm, u), kind: 'input' },
      { label: 'Time to reach you', value: Number.isFinite(o.arrivalMin) ? `${o.arrivalMin.toFixed(0)} min` : 'never', kind: 'approximation' },
    ],
    caveat: 'SkyLab estimates how fast the cold air spreads. It does not predict actual gust speeds, rainfall, lightning or storm severity, and real outflows are not symmetrical.',
  }
}
