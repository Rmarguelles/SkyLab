/**
 * Plain-English narration of the current model state. Every sentence is built
 * from the user's live numbers; nothing here changes the physics.
 */
import { cloudAt, parcelAt, type ModelResult } from '../physics/model'
import { DRY_ADIABATIC_LAPSE } from '../physics/constants'
import type { CloudDiagnosis } from '../physics/clouds'
import { NEUTRAL_BAND_C, type ParcelLevel } from '../physics/parcel'
import { fmtAlt, fmtLapse, fmtPercent, fmtPressure, fmtTemp, fmtTempDelta, type UnitSystem } from '../ui/format'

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
    return `the temperature inversion at ${fmtAlt(inv.baseM, u)}, where the air aloft is warmer and lighter than the rising parcel — a lid`
  }
  if (top >= model.tropopauseM - 1500) {
    return `the tropopause near ${fmtAlt(model.tropopauseM, u)}, above which the stratosphere stops cooling with height and is extremely stable`
  }
  if (model.lclM !== null && top < model.lclM) {
    return `the parcel cooling (at ${fmtLapse(DRY_RATE, u)}) faster than the surrounding air does, so its head start from surface heating is used up before it reaches cloud base`
  }
  return 'the parcel cooling to the temperature of the surrounding air, so it is no longer lighter than its surroundings'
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
    headline = surfaceSaturated ? 'Saturated at the surface — fog' : 'Parcel at rest at the surface'
    let p = humidity
      ? `Your air parcel is at the surface: ${fmtTemp(s.tempC, u)} air with a dew point of ${fmtTemp(s.dewPointC, u)}, ` +
        `which is a relative humidity of ${fmtPercent(model.surfaceRh)} at ${fmtPressure(s.pressureHpa, u)}.`
      : `Your air parcel is resting at the surface. The air around it is ${fmtTemp(s.tempC, u)}.`
    if (s.heatingExcessC > 0.05) {
      p += ` Surface heating has warmed the parcel ${fmtTempDelta(s.heatingExcessC, u)} above the air around it (to ${fmtTemp(model.parcelStartTempC, u)}), which makes it slightly less dense.`
    }
    paragraphs.push(p)
    topic = surfaceSaturated ? 'humidity' : 'lcl'
    if (surfaceSaturated) {
      paragraphs.push(
        `Because the temperature has reached the dew point, the air is saturated right at the ground. It cannot hold any more water vapor, so the excess condenses into tiny droplets suspended near the surface: fog. Warm the air or lower the dew point and the droplets evaporate again.`,
      )
    } else if (lcl !== null) {
      paragraphs.push(
        `The gap between temperature and dew point is ${fmtTempDelta(model.parcelStartTempC - s.dewPointC, u)}. Lifting closes that gap: the parcel would have to rise about ${fmtAlt(lcl, u)} before it cools enough to saturate. That height is its lifting condensation level (LCL) — the estimated cloud base. Press play, or drag the parcel slider, to lift it.`,
      )
    } else {
      paragraphs.push(`This air is so dry that the parcel never reaches saturation anywhere in the model atmosphere, so no cloud can form by lifting it.`)
    }
  } else if (lcl === null || parcelZM < lcl - 1) {
    const toGo = lcl === null ? null : lcl - parcelZM
    headline = !humidity ? 'Rising, expanding and cooling' : lv.rh >= 90 ? `Nearly saturated — ${fmtPercent(lv.rh)} humidity` : `Rising, expanding and cooling — ${fmtPercent(lv.rh)} humidity`
    paragraphs.push(
      `Your air parcel has risen to ${fmtAlt(parcelZM, u)}, where the pressure is ${fmtPressure(lv.pressureHpa, u)} instead of ${fmtPressure(surface.pressureHpa, u)} at the surface. ` +
        `With less pressure squeezing it, the parcel expands, and expanding costs it energy: it has cooled at the dry adiabatic rate of ${fmtLapse(DRY_RATE, u)}, from ${fmtTemp(surface.tempC, u)} to ${fmtTemp(lv.tempC, u)}.`,
    )
    topic = 'humidity'
    let p =
      `Its dew point has fallen much more slowly, to ${fmtTemp(lv.dewPointC, u)}, so temperature and dew point are converging: relative humidity has climbed from ${fmtPercent(surface.rh)} to ${fmtPercent(lv.rh)}. No water has been added — cooler air simply has less room for vapor.`
    if (toGo !== null) {
      p +=
        lv.rh >= 90
          ? ` If it rises another ${fmtAlt(toGo, u)} it will reach saturation and begin forming cloud droplets.`
          : ` It needs to rise another ${fmtAlt(toGo, u)} to reach saturation at its lifting condensation level (${fmtAlt(lcl ?? 0, u)}).`
    }
    paragraphs.push(p)
  } else if (lcl !== null && parcelZM <= lcl + 150) {
    headline = 'A cloud is forming'
    paragraphs.push(
      `Your parcel has reached its lifting condensation level at ${fmtAlt(lcl, u)}. It has cooled to ${fmtTemp(lv.tempC, u)}, which is now equal to its dew point, so relative humidity is 100%. Water vapor is condensing onto microscopic particles in the air to form droplets — a visible cloud with its base at this height.`,
    )
    topic = 'latent'
    paragraphs.push(
      `Condensation releases latent heat (the energy that was used to evaporate the water in the first place). That heat partly offsets the cooling from expansion, so from here upward the parcel cools at only about ${fmtLapse(moistRate, u)} instead of ${fmtLapse(DRY_RATE, u)}.`,
    )
  } else {
    const aboveBase = parcelZM - (lcl ?? 0)
    headline =
      parcelZM > model.tropopauseM
        ? 'In the stratosphere'
        : cloud.type === 'none'
          ? 'Saturated parcel'
          : humidity
            ? `Inside the cloud — ${cloud.name.toLowerCase()}`
            : 'Inside its own cloud'
    if (!humidity) {
      paragraphs.push(
        `Your parcel has climbed to ${fmtAlt(parcelZM, u)} and cooled to ${fmtTemp(lv.tempC, u)}. Partway up it became cold enough for some of its invisible water vapor to turn into tiny droplets — that is the cloud. Its flat base marks the height where that began.`,
      )
    } else {
      paragraphs.push(
        `Your parcel is ${fmtAlt(aboveBase, u)} above its cloud base, at ${fmtAlt(parcelZM, u)} and ${fmtPressure(lv.pressureHpa, u)}. It is saturated (100% relative humidity) and keeps condensing vapor as it rises: about ${lv.liquidGKg.toFixed(1)} g of water per kg of air has turned into cloud droplets so far, leaving ${lv.vaporGKg.toFixed(1)} g/kg as vapor.`,
      )
    }
    topic = 'latent'
    paragraphs.push(
      `Latent heat released by that condensation slows its cooling to about ${fmtLapse(moistRate, u)} at this level (this rate is not a constant — it depends on temperature and pressure). The parcel is ${fmtTemp(lv.tempC, u)}; a parcel that had never condensed would be ${fmtTemp(lv.dryParcelTempC, u)}, which is ${fmtTempDelta(lv.tempC - lv.dryParcelTempC, u)} colder.`,
    )
    if (parcelZM > model.tropopauseM) {
      topic = 'state'
      paragraphs.push(
        `The parcel is above the tropopause (${fmtAlt(model.tropopauseM, u)}). In the stratosphere the surrounding air no longer cools with height, so a rising parcel quickly becomes colder and denser than its surroundings and is pushed back down. Rising air spreads out sideways beneath this lid, which is how thunderstorm anvils form.`,
      )
    } else if (lv.envTempC < 0) {
      topic = 'freezing'
      paragraphs.push(
        `The surrounding air here is ${fmtTemp(lv.envTempC, u)}, below freezing. Real clouds at these temperatures contain supercooled liquid droplets and, increasingly with height, ice crystals. SkyLab does not yet model ice.`,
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
        `The surrounding air at this height is ${fmtTemp(lv.envTempC, u)} — very nearly the same density as your parcel. It is close to neutral: it has no real push up or down.`,
      )
    } else if (lv.buoyancy > 0) {
      paragraphs.push(
        `The surrounding air at this height is ${fmtTemp(lv.envTempC, u)}. Your parcel is ${fmtTempDelta(diff, u)} ${diff >= 0 ? 'warmer' : 'cooler (but more humid, and water vapor is lighter than air)'}, making it ${densityPct.toFixed(2)}% less dense than its surroundings. It is positively buoyant: left alone, it accelerates upward.`,
      )
    } else {
      paragraphs.push(
        `The surrounding air at this height is ${fmtTemp(lv.envTempC, u)}. Your parcel is ${fmtTempDelta(diff, u)} ${diff <= 0 ? 'cooler' : 'warmer (but drier, and dry air is heavier than humid air)'}, making it ${densityPct.toFixed(2)}% denser than its surroundings. It is negatively buoyant: left alone, it sinks back.`,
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
        let p = `You are lifting this parcel by force — as a front, converging winds or rising terrain would. It did not get here on its own and could not have: without that push it would return toward the surface.`
        if (layer !== null) {
          p += ` If the lifting continued to about ${fmtAlt(layer.startM, u)}, the parcel would become lighter than its surroundings and keep rising by itself to roughly ${fmtAlt(layer.topM, u)}.`
        }
        paragraphs.push(p)
      } else if (st.naturalTopM < parcelZM - 50) {
        paragraphs.push(
          `Forced lifting carried this parcel through a layer where it was heavier than its surroundings. Now that it is buoyant, it no longer needs the push${inBuoyantLayer && layer ? ` and could continue on its own to roughly ${fmtAlt(layer.topM, u)}` : ''} — but it could not have reached this level without help.`,
        )
      }
    }
  } else if (st.naturalTopM <= 0) {
    paragraphs.push(
      `Buoyant mode lets the parcel rise only when it is lighter than the surrounding air. Here it is not, so it stays at the surface. Try adding surface heating, increasing the environmental lapse rate (a less stable atmosphere), or switch to forced lifting to push it upward anyway.`,
    )
  } else if (limiter) {
    paragraphs.push(
      `In buoyant mode nothing is pushing the parcel: it rises only because it is lighter than its surroundings. Its ascent ends near ${fmtAlt(st.naturalTopM, u)}. What stops it is ${limiter}.` +
        (model.lclM !== null && st.naturalTopM < model.lclM
          ? ` Because that is below the condensation level (${fmtAlt(model.lclM, u)}), no cloud forms — an invisible "blue thermal".`
          : ''),
    )
  }

  // ---- 4. Cloud ----
  topic = 'cloud'
  if (cloud.type !== 'none') {
    paragraphs.push(
      `Cloud shown: ${cloud.name.toLowerCase()}, base ${fmtAlt(cloud.baseM, u)}, top ${fmtAlt(cloud.topM, u)}. ${cloud.reason} (Base and top come from the calculation; the cloud's name is an illustrative classification.)`,
    )
  }

  // ---- 5. Continued vertical development? ----
  let development: Explanation['development']
  if (s.liftMode === 'buoyant') {
    if (st.naturalTopM <= 0) {
      development = {
        answer: 'No',
        detail: 'The parcel is not lighter than the air around it, so it cannot leave the surface without help.',
        tone: 'neutral',
      }
    } else if (parcelZM < st.naturalTopM - 200) {
      development = {
        answer: 'Yes',
        detail: `The parcel can keep rising on its own to about ${fmtAlt(st.naturalTopM, u)}.`,
        tone: 'good',
      }
    } else {
      development = {
        answer: 'No — this is as high as it goes',
        detail: `Growth is stopped by ${limiter ?? 'stable air'}.`,
        tone: 'neutral',
      }
    }
  } else if (inBuoyantLayer && layer) {
    development = {
      answer: 'Yes',
      detail: `The parcel is buoyant here and could keep rising on its own to about ${fmtAlt(layer.topM, u)}.`,
      tone: 'good',
    }
  } else if (layer !== null && lv.buoyancy <= 0 && layer.startM <= parcelZM + 40) {
    development = {
      answer: 'Yes — with the slightest nudge',
      detail: `Lifted only a little, the parcel becomes lighter than its surroundings and could rise on its own to about ${fmtAlt(layer.topM, u)}.`,
      tone: 'good',
    }
  } else if (layer !== null && lv.buoyancy <= 0) {
    development = {
      answer: 'Only with more lifting',
      detail: `Something must push the parcel up to about ${fmtAlt(layer.startM, u)}; above that it would be buoyant up to about ${fmtAlt(layer.topM, u)}.`,
      tone: 'warn',
    }
  } else {
    development = {
      answer: 'No',
      detail:
        lv.buoyancy > 0
          ? 'The parcel is close to the top of the layer in which it is buoyant.'
          : 'The parcel is denser than its surroundings and there is no buoyant layer above for it to reach.',
      tone: 'neutral',
    }
  }

  return { headline, paragraphs: tagged, development, limiter, parcel: lv, cloud }
}
