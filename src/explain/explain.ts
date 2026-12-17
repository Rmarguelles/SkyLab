/**
 * Plain-English narration of the current model state. Every sentence is built
 * from the user's live numbers; nothing here changes the physics.
 */
import { cloudAt, parcelAt, type ModelResult } from '../physics/model'
import { DRY_ADIABATIC_LAPSE } from '../physics/constants'
import type { CloudDiagnosis } from '../physics/clouds'
import { NEUTRAL_BAND_C, type ParcelLevel } from '../physics/parcel'
import { fmtAlt, fmtLapse, fmtPercent, fmtPressure, fmtTemp, fmtTempDelta, type UnitSystem } from '../ui/format'
import { L } from '../i18n'

export type Tone = 'good' | 'warn' | 'neutral'

/** What a paragraph is about. Learn mode shows a topic only once it has been introduced. */
export type Topic = 'state' | 'humidity' | 'lcl' | 'latent' | 'freezing' | 'buoyancy' | 'lifting' | 'cloud'
export interface Paragraph { topic: Topic; text: string }

export interface Explanation {
  headline: string
  /** Narrative paragraphs, most important first, tagged so early levels can show fewer. */
  paragraphs: Paragraph[]
  /** Does the atmosphere support continued vertical development from here? */
  development: { answer: string; detail: string; tone: Tone }
  /** What limits a freely rising parcel, if anything. */
  limiter: string | null
  parcel: ParcelLevel
  cloud: CloudDiagnosis
}

const DRY_RATE = DRY_ADIABATIC_LAPSE * 1000

/** Why does a freely rising parcel stop where it does? */
function describeLimiter(model: ModelResult, u: UnitSystem): string | null {
  const top = model.stability.naturalTopM
  if (top <= 0) return null
  const inv = model.env.inversion
  if (inv && top >= inv.baseM - 150 && top <= inv.baseM + inv.thicknessM + 400) {
    return L(`the temperature inversion at ${fmtAlt(inv.baseM, u)}, where the air aloft is warmer and lighter than the rising parcel — a lid`, `la inversión térmica a ${fmtAlt(inv.baseM, u)}, donde el aire de arriba es más cálido y liviano que la parcela que sube: una tapa`)
  }
  if (top >= model.tropopauseM - 1500) {
    return L(`the tropopause near ${fmtAlt(model.tropopauseM, u)}, above which the stratosphere stops cooling with height and is extremely stable`, `la tropopausa, cerca de ${fmtAlt(model.tropopauseM, u)}; por encima, la estratosfera deja de enfriarse con la altura y es extremadamente estable`)
  }
  if (model.lclM !== null && top < model.lclM) {
    return L(`the parcel cooling (at ${fmtLapse(DRY_RATE, u)}) faster than the surrounding air does, so its head start from surface heating is used up before it reaches cloud base`, `que la parcela se enfría (a ${fmtLapse(DRY_RATE, u)}) más rápido que el aire circundante, así que la ventaja que le dio el calentamiento de la superficie se acaba antes de llegar a la base de la nube`)
  }
  return L('the parcel cooling to the temperature of the surrounding air, so it is no longer lighter than its surroundings', 'que la parcela se enfría hasta la temperatura del aire circundante, así que ya no es más liviana que su entorno')
}

/**
 * The buoyant layer relevant to a parcel at height z: if the parcel is buoyant,
 * the layer it is in; otherwise the next buoyant layer above it (if any).
 */
function buoyantLayerFrom(model: ModelResult, zM: number): { startM: number; topM: number } | null {
  const levels = model.levels
  const dz = levels[1].zM - levels[0].zM
  let i = Math.max(0, Math.ceil(zM / dz))
  while (i < levels.length && levels[i].buoyancy <= 1e-5) i++
  if (i >= levels.length) return null
  const startM = Math.max(zM, levels[i].zM - dz)
  while (i < levels.length - 1 && levels[i + 1].buoyancy > 0) i++
  return { startM, topM: levels[i].zM }
}

export function buildExplanation(model: ModelResult, parcelZM: number, u: UnitSystem, humidity = true): Explanation {
  const s = model.scenario
  const lv = parcelAt(model, parcelZM)
  const surface = model.levels[0]
  const cloud = cloudAt(model, parcelZM)
  const st = model.stability
  const lcl = model.lclM
  const tagged: Paragraph[] = []
  let topic: Topic = 'state'
  // Paragraphs are pushed under the current topic.
  const paragraphs = { push: (...texts: string[]) => texts.forEach((text) => tagged.push({ topic, text })) }
  let headline: string

  const atSurface = parcelZM < 5
  const surfaceSaturated = model.surfaceRh >= 99.5
  const moistRate = lv.lapseRateCPerKm

  // ---- 1. What the parcel is doing ----
  if (atSurface) {
    headline = surfaceSaturated ? L('Saturated at the surface — fog', 'Saturado en la superficie: niebla') : L('Parcel at rest at the surface', 'Parcela en reposo en la superficie')
    let p = humidity
      ? L(`Your air parcel is at the surface: ${fmtTemp(s.tempC, u)} air with a dew point of ${fmtTemp(s.dewPointC, u)}, ` +
        `which is a relative humidity of ${fmtPercent(model.surfaceRh)} at ${fmtPressure(s.pressureHpa, u)}.`,
        `Tu parcela de aire está en la superficie: aire a ${fmtTemp(s.tempC, u)} con un punto de rocío de ${fmtTemp(s.dewPointC, u)}, ` +
        `lo que equivale a una humedad relativa de ${fmtPercent(model.surfaceRh)} a ${fmtPressure(s.pressureHpa, u)}.`)
      : L(`Your air parcel is resting at the surface. The air around it is ${fmtTemp(s.tempC, u)}.`, `Tu parcela de aire está en reposo en la superficie. El aire a su alrededor está a ${fmtTemp(s.tempC, u)}.`)
    if (s.heatingExcessC > 0.05) {
      p += L(` Surface heating has warmed the parcel ${fmtTempDelta(s.heatingExcessC, u)} above the air around it (to ${fmtTemp(model.parcelStartTempC, u)}), which makes it slightly less dense.`, ` El calentamiento de la superficie ha subido la temperatura de la parcela ${fmtTempDelta(s.heatingExcessC, u)} por encima del aire a su alrededor (hasta ${fmtTemp(model.parcelStartTempC, u)}), lo que la hace un poco menos densa.`)
    }
    paragraphs.push(p)
    topic = surfaceSaturated ? 'humidity' : 'lcl'
    if (surfaceSaturated) {
      paragraphs.push(
        L(`Because the temperature has reached the dew point, the air is saturated right at the ground. It cannot hold any more water vapor, so the excess condenses into tiny droplets suspended near the surface: fog. Warm the air or lower the dew point and the droplets evaporate again.`, `Como la temperatura llegó al punto de rocío, el aire está saturado justo a ras del suelo. No admite más vapor de agua, así que el sobrante se condensa en gotitas suspendidas cerca de la superficie: niebla. Calienta el aire o baja el punto de rocío y las gotitas se vuelven a evaporar.`),
      )
    } else if (lcl !== null) {
      paragraphs.push(
        L(`The gap between temperature and dew point is ${fmtTempDelta(model.parcelStartTempC - s.dewPointC, u)}. Lifting closes that gap: the parcel would have to rise about ${fmtAlt(lcl, u)} before it cools enough to saturate. That height is its lifting condensation level (LCL) — the estimated cloud base. Press play, or drag the parcel slider, to lift it.`, `La diferencia entre la temperatura y el punto de rocío es ${fmtTempDelta(model.parcelStartTempC - s.dewPointC, u)}. Subir cierra esa diferencia: la parcela tendría que subir unos ${fmtAlt(lcl, u)} antes de enfriarse lo suficiente para saturarse. Esa altura es su nivel de condensación por elevación (NCE): la base estimada de la nube. Presiona Iniciar, o arrastra el control de la parcela, para elevarla.`),
      )
    } else {
      paragraphs.push(L(`This air is so dry that the parcel never reaches saturation anywhere in the model atmosphere, so no cloud can form by lifting it.`, `Este aire es tan seco que la parcela nunca se satura en ninguna parte de la atmósfera del modelo, así que no puede formarse una nube al elevarla.`))
    }
  } else if (lcl === null || parcelZM < lcl - 1) {
    const toGo = lcl === null ? null : lcl - parcelZM
    headline = !humidity ? L('Rising, expanding and cooling', 'Sube, se expande y se enfría') : lv.rh >= 90 ? L(`Nearly saturated — ${fmtPercent(lv.rh)} humidity`, `Casi saturada: ${fmtPercent(lv.rh)} de humedad`) : L(`Rising, expanding and cooling — ${fmtPercent(lv.rh)} humidity`, `Sube, se expande y se enfría: ${fmtPercent(lv.rh)} de humedad`)
    paragraphs.push(
      L(`Your air parcel has risen to ${fmtAlt(parcelZM, u)}, where the pressure is ${fmtPressure(lv.pressureHpa, u)} instead of ${fmtPressure(surface.pressureHpa, u)} at the surface. ` +
        `With less pressure squeezing it, the parcel expands, and expanding costs it energy: it has cooled at the dry adiabatic rate of ${fmtLapse(DRY_RATE, u)}, from ${fmtTemp(surface.tempC, u)} to ${fmtTemp(lv.tempC, u)}.`,
        `Tu parcela de aire subió a ${fmtAlt(parcelZM, u)}, donde la presión es ${fmtPressure(lv.pressureHpa, u)} en vez de ${fmtPressure(surface.pressureHpa, u)} como en la superficie. ` +
        `Con menos presión apretándola, la parcela se expande, y expandirse le cuesta energía: se ha enfriado al ritmo adiabático seco de ${fmtLapse(DRY_RATE, u)}, de ${fmtTemp(surface.tempC, u)} a ${fmtTemp(lv.tempC, u)}.`),
    )
    topic = 'humidity'
    let p =
      L(`Its dew point has fallen much more slowly, to ${fmtTemp(lv.dewPointC, u)}, so temperature and dew point are converging: relative humidity has climbed from ${fmtPercent(surface.rh)} to ${fmtPercent(lv.rh)}. No water has been added — cooler air simply has less room for vapor.`, `Su punto de rocío ha bajado mucho más despacio, a ${fmtTemp(lv.dewPointC, u)}, así que la temperatura y el punto de rocío se están acercando: la humedad relativa subió de ${fmtPercent(surface.rh)} a ${fmtPercent(lv.rh)}. No se agregó agua: el aire más frío simplemente tiene menos espacio para el vapor.`)
    if (toGo !== null) {
      p +=
        lv.rh >= 90
          ? L(` If it rises another ${fmtAlt(toGo, u)} it will reach saturation and begin forming cloud droplets.`, ` Si sube otros ${fmtAlt(toGo, u)} llegará a la saturación y empezará a formar gotitas de nube.`)
          : L(` It needs to rise another ${fmtAlt(toGo, u)} to reach saturation at its lifting condensation level (${fmtAlt(lcl ?? 0, u)}).`, ` Necesita subir otros ${fmtAlt(toGo, u)} para saturarse en su nivel de condensación por elevación (${fmtAlt(lcl ?? 0, u)}).`)
    }
    paragraphs.push(p)
  } else if (lcl !== null && parcelZM <= lcl + 150) {
    headline = L('A cloud is forming', 'Se está formando una nube')
    paragraphs.push(
      L(`Your parcel has reached its lifting condensation level at ${fmtAlt(lcl, u)}. It has cooled to ${fmtTemp(lv.tempC, u)}, which is now equal to its dew point, so relative humidity is 100%. Water vapor is condensing onto microscopic particles in the air to form droplets — a visible cloud with its base at this height.`, `Tu parcela llegó a su nivel de condensación por elevación, a ${fmtAlt(lcl, u)}. Se enfrió a ${fmtTemp(lv.tempC, u)}, que ahora es igual a su punto de rocío, así que la humedad relativa es 100 %. El vapor de agua se condensa sobre partículas microscópicas del aire y forma gotitas: una nube visible con su base a esta altura.`),
    )
    topic = 'latent'
    paragraphs.push(
      L(`Condensation releases latent heat (the energy that was used to evaporate the water in the first place). That heat partly offsets the cooling from expansion, so from here upward the parcel cools at only about ${fmtLapse(moistRate, u)} instead of ${fmtLapse(DRY_RATE, u)}.`, `La condensación libera calor latente (la energía que se usó para evaporar el agua en primer lugar). Ese calor compensa en parte el enfriamiento por expansión, así que de aquí hacia arriba la parcela se enfría solo unos ${fmtLapse(moistRate, u)} en vez de ${fmtLapse(DRY_RATE, u)}.`),
    )
  } else {
    const aboveBase = parcelZM - (lcl ?? 0)
    headline =
      parcelZM > model.tropopauseM
        ? L('In the stratosphere', 'En la estratosfera')
        : cloud.type === 'none'
          ? L('Saturated parcel', 'Parcela saturada')
          : humidity
            ? L(`Inside the cloud — ${cloud.name.toLowerCase()}`, `Dentro de la nube: ${cloud.name.toLowerCase()}`)
            : L('Inside its own cloud', 'Dentro de su propia nube')
    if (!humidity) {
      paragraphs.push(
        L(`Your parcel has climbed to ${fmtAlt(parcelZM, u)} and cooled to ${fmtTemp(lv.tempC, u)}. Partway up it became cold enough for some of its invisible water vapor to turn into tiny droplets — that is the cloud. Its flat base marks the height where that began.`, `Tu parcela subió a ${fmtAlt(parcelZM, u)} y se enfrió a ${fmtTemp(lv.tempC, u)}. A medio camino se puso lo bastante fría para que parte de su vapor de agua invisible se convirtiera en gotitas: eso es la nube. Su base plana marca la altura donde empezó.`),
      )
    } else {
      paragraphs.push(
        L(`Your parcel is ${fmtAlt(aboveBase, u)} above its cloud base, at ${fmtAlt(parcelZM, u)} and ${fmtPressure(lv.pressureHpa, u)}. It is saturated (100% relative humidity) and keeps condensing vapor as it rises: about ${lv.liquidGKg.toFixed(1)} g of water per kg of air has turned into cloud droplets so far, leaving ${lv.vaporGKg.toFixed(1)} g/kg as vapor.`, `Tu parcela está ${fmtAlt(aboveBase, u)} por encima de la base de su nube, a ${fmtAlt(parcelZM, u)} y ${fmtPressure(lv.pressureHpa, u)}. Está saturada (100 % de humedad relativa) y sigue condensando vapor mientras sube: hasta ahora unos ${lv.liquidGKg.toFixed(1)} g de agua por kg de aire se han convertido en gotitas, y quedan ${lv.vaporGKg.toFixed(1)} g/kg como vapor.`),
      )
    }
    topic = 'latent'
    paragraphs.push(
      L(`Latent heat released by that condensation slows its cooling to about ${fmtLapse(moistRate, u)} at this level (this rate is not a constant — it depends on temperature and pressure). The parcel is ${fmtTemp(lv.tempC, u)}; a parcel that had never condensed would be ${fmtTemp(lv.dryParcelTempC, u)}, which is ${fmtTempDelta(lv.tempC - lv.dryParcelTempC, u)} colder.`, `El calor latente liberado por esa condensación frena su enfriamiento a unos ${fmtLapse(moistRate, u)} a este nivel (este ritmo no es constante: depende de la temperatura y la presión). La parcela está a ${fmtTemp(lv.tempC, u)}; una parcela que nunca se hubiera condensado estaría a ${fmtTemp(lv.dryParcelTempC, u)}, es decir, ${fmtTempDelta(lv.tempC - lv.dryParcelTempC, u)} más fría.`),
    )
    if (parcelZM > model.tropopauseM) {
      topic = 'state'
      paragraphs.push(
        L(`The parcel is above the tropopause (${fmtAlt(model.tropopauseM, u)}). In the stratosphere the surrounding air no longer cools with height, so a rising parcel quickly becomes colder and denser than its surroundings and is pushed back down. Rising air spreads out sideways beneath this lid, which is how thunderstorm anvils form.`, `La parcela está por encima de la tropopausa (${fmtAlt(model.tropopauseM, u)}). En la estratosfera el aire circundante ya no se enfría con la altura, así que una parcela que sube pronto queda más fría y densa que su entorno y es empujada de vuelta hacia abajo. El aire que sube se extiende hacia los lados bajo esta tapa: así se forman los yunques de las tormentas.`),
      )
    } else if (lv.envTempC < 0) {
      topic = 'freezing'
      paragraphs.push(
        L(`The surrounding air here is ${fmtTemp(lv.envTempC, u)}, below freezing. Real clouds at these temperatures contain supercooled liquid droplets and, increasingly with height, ice crystals. SkyLab does not yet model ice.`, `El aire circundante aquí está a ${fmtTemp(lv.envTempC, u)}, bajo cero. Las nubes reales a estas temperaturas tienen gotitas líquidas sobreenfriadas y, cada vez más con la altura, cristales de hielo. SkyLab todavía no modela el hielo.`),
      )
    }
  }

  // ---- 2. Buoyancy ----
  topic = 'buoyancy'
  if (!atSurface || s.heatingExcessC > 0.05) {
    const diff = lv.tempC - lv.envTempC
    const densityPct = Math.abs(1 - lv.densityRatio) * 100
    if (Math.abs(lv.virtualExcessC) < NEUTRAL_BAND_C) {
      paragraphs.push(
        L(`The surrounding air at this height is ${fmtTemp(lv.envTempC, u)} — very nearly the same density as your parcel. It is close to neutral: it has no real push up or down.`, `El aire circundante a esta altura está a ${fmtTemp(lv.envTempC, u)}, casi con la misma densidad que tu parcela. Está cerca de lo neutral: no tiene un empuje real hacia arriba ni hacia abajo.`),
      )
    } else if (lv.buoyancy > 0) {
      paragraphs.push(
        L(`The surrounding air at this height is ${fmtTemp(lv.envTempC, u)}. Your parcel is ${fmtTempDelta(diff, u)} ${diff >= 0 ? 'warmer' : 'cooler (but more humid, and water vapor is lighter than air)'}, making it ${densityPct.toFixed(2)}% less dense than its surroundings. It is positively buoyant: left alone, it accelerates upward.`, `El aire circundante a esta altura está a ${fmtTemp(lv.envTempC, u)}. Tu parcela está ${fmtTempDelta(diff, u)} ${diff >= 0 ? 'más cálida' : 'más fría (pero más húmeda, y el vapor de agua es más liviano que el aire)'}, lo que la hace ${densityPct.toFixed(2)} % menos densa que su entorno. Tiene flotación positiva: si la dejas sola, acelera hacia arriba.`),
      )
    } else {
      paragraphs.push(
        L(`The surrounding air at this height is ${fmtTemp(lv.envTempC, u)}. Your parcel is ${fmtTempDelta(diff, u)} ${diff <= 0 ? 'cooler' : 'warmer (but drier, and dry air is heavier than humid air)'}, making it ${densityPct.toFixed(2)}% denser than its surroundings. It is negatively buoyant: left alone, it sinks back.`, `El aire circundante a esta altura está a ${fmtTemp(lv.envTempC, u)}. Tu parcela está ${fmtTempDelta(diff, u)} ${diff <= 0 ? 'más fría' : 'más cálida (pero más seca, y el aire seco es más pesado que el húmedo)'}, lo que la hace ${densityPct.toFixed(2)} % más densa que su entorno. Tiene flotación negativa: si la dejas sola, vuelve a bajar.`),
      )
    }
  }

  // ---- 3. Forced versus natural lifting ----
  topic = 'lifting'
  const limiter = describeLimiter(model, u)
  const layer = buoyantLayerFrom(model, parcelZM)
  const inBuoyantLayer = layer !== null && lv.buoyancy > 0 && layer.topM > parcelZM + 200
  if (s.liftMode === 'forced') {
    if (!atSurface) {
      if (lv.buoyancy <= 0) {
        let p = L(`You are lifting this parcel by force — as a front, converging winds or rising terrain would. It did not get here on its own and could not have: without that push it would return toward the surface.`, `Estás elevando esta parcela a la fuerza, como lo haría un frente, vientos que convergen o un terreno que sube. No llegó aquí sola y no podría haberlo hecho: sin ese empuje volvería hacia la superficie.`)
        if (layer !== null) {
          p += L(` If the lifting continued to about ${fmtAlt(layer.startM, u)}, the parcel would become lighter than its surroundings and keep rising by itself to roughly ${fmtAlt(layer.topM, u)}.`, ` Si el ascenso siguiera hasta unos ${fmtAlt(layer.startM, u)}, la parcela se volvería más liviana que su entorno y seguiría subiendo sola hasta cerca de ${fmtAlt(layer.topM, u)}.`)
        }
        paragraphs.push(p)
      } else if (st.naturalTopM < parcelZM - 50) {
        paragraphs.push(
          L(`Forced lifting carried this parcel through a layer where it was heavier than its surroundings. Now that it is buoyant, it no longer needs the push${inBuoyantLayer && layer ? ` and could continue on its own to roughly ${fmtAlt(layer.topM, u)}` : ''} — but it could not have reached this level without help.`, `El ascenso forzado llevó esta parcela a través de una capa donde era más pesada que su entorno. Ahora que flota, ya no necesita el empuje${inBuoyantLayer && layer ? ` y podría seguir sola hasta cerca de ${fmtAlt(layer.topM, u)}` : ''}, pero no podría haber llegado a este nivel sin ayuda.`),
        )
      }
    }
  } else if (st.naturalTopM <= 0) {
    paragraphs.push(
      L(`Buoyant mode lets the parcel rise only when it is lighter than the surrounding air. Here it is not, so it stays at the surface. Try adding surface heating, increasing the environmental lapse rate (a less stable atmosphere), or switch to forced lifting to push it upward anyway.`, `El modo de flotación deja que la parcela suba solo cuando es más liviana que el aire circundante. Aquí no lo es, así que se queda en la superficie. Prueba agregar calentamiento de la superficie, aumentar el gradiente térmico del ambiente (una atmósfera menos estable) o cambia a ascenso forzado para empujarla hacia arriba de todos modos.`),
    )
  } else if (limiter) {
    paragraphs.push(
      L(`In buoyant mode nothing is pushing the parcel: it rises only because it is lighter than its surroundings. Its ascent ends near ${fmtAlt(st.naturalTopM, u)}. What stops it is ${limiter}.`,
        `En modo de flotación nada empuja la parcela: sube solo porque es más liviana que su entorno. Su ascenso termina cerca de ${fmtAlt(st.naturalTopM, u)}. Lo que la detiene es ${limiter}.`) +
        (model.lclM !== null && st.naturalTopM < model.lclM
          ? L(` Because that is below the condensation level (${fmtAlt(model.lclM, u)}), no cloud forms — an invisible "blue thermal".`, ` Como eso está por debajo del nivel de condensación (${fmtAlt(model.lclM, u)}), no se forma nube: una «térmica azul» invisible.`)
          : ''),
    )
  }

  // ---- 4. Cloud ----
  topic = 'cloud'
  if (cloud.type !== 'none') {
    paragraphs.push(
      L(`Cloud shown: ${cloud.name.toLowerCase()}, base ${fmtAlt(cloud.baseM, u)}, top ${fmtAlt(cloud.topM, u)}. ${cloud.reason} (Base and top come from the calculation; the cloud's name is an illustrative classification.)`, `Nube mostrada: ${cloud.name.toLowerCase()}, base a ${fmtAlt(cloud.baseM, u)}, cima a ${fmtAlt(cloud.topM, u)}. ${cloud.reason} (La base y la cima salen del cálculo; el nombre de la nube es una clasificación ilustrativa.)`),
    )
  }

  // ---- 5. Continued vertical development? ----
  let development: Explanation['development']
  if (s.liftMode === 'buoyant') {
    if (st.naturalTopM <= 0) {
      development = {
        answer: 'No',
        detail: L('The parcel is not lighter than the air around it, so it cannot leave the surface without help.', 'La parcela no es más liviana que el aire a su alrededor, así que no puede dejar la superficie sin ayuda.'),
        tone: 'neutral',
      }
    } else if (parcelZM < st.naturalTopM - 200) {
      development = {
        answer: L('Yes', 'Sí'),
        detail: L(`The parcel can keep rising on its own to about ${fmtAlt(st.naturalTopM, u)}.`, `La parcela puede seguir subiendo sola hasta unos ${fmtAlt(st.naturalTopM, u)}.`),
        tone: 'good',
      }
    } else {
      development = {
        answer: L('No — this is as high as it goes', 'No: hasta aquí llega'),
        detail: L(`Growth is stopped by ${limiter ?? 'stable air'}.`, `Lo que frena el crecimiento es ${limiter ?? 'el aire estable'}.`),
        tone: 'neutral',
      }
    }
  } else if (inBuoyantLayer && layer) {
    development = {
      answer: L('Yes', 'Sí'),
      detail: L(`The parcel is buoyant here and could keep rising on its own to about ${fmtAlt(layer.topM, u)}.`, `La parcela flota aquí y podría seguir subiendo sola hasta unos ${fmtAlt(layer.topM, u)}.`),
      tone: 'good',
    }
  } else if (layer !== null && lv.buoyancy <= 0 && layer.startM <= parcelZM + 40) {
    development = {
      answer: L('Yes — with the slightest nudge', 'Sí, con un empujoncito'),
      detail: L(`Lifted only a little, the parcel becomes lighter than its surroundings and could rise on its own to about ${fmtAlt(layer.topM, u)}.`, `Con elevarla solo un poco, la parcela se vuelve más liviana que su entorno y podría subir sola hasta unos ${fmtAlt(layer.topM, u)}.`),
      tone: 'good',
    }
  } else if (layer !== null && lv.buoyancy <= 0) {
    development = {
      answer: L('Only with more lifting', 'Solo si la siguen elevando'),
      detail: L(`Something must push the parcel up to about ${fmtAlt(layer.startM, u)}; above that it would be buoyant up to about ${fmtAlt(layer.topM, u)}.`, `Algo tiene que empujar la parcela hasta unos ${fmtAlt(layer.startM, u)}; por encima de eso flotaría hasta unos ${fmtAlt(layer.topM, u)}.`),
      tone: 'warn',
    }
  } else {
    development = {
      answer: 'No',
      detail:
        lv.buoyancy > 0
          ? L('The parcel is close to the top of the layer in which it is buoyant.', 'La parcela está cerca del techo de la capa en la que flota.')
          : L('The parcel is denser than its surroundings and there is no buoyant layer above for it to reach.', 'La parcela es más densa que su entorno y no hay una capa de flotación más arriba a la que pueda llegar.'),
      tone: 'neutral',
    }
  }

  return { headline, paragraphs: tagged, development, limiter, parcel: lv, cloud }
}
