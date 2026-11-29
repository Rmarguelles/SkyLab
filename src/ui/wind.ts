/**
 * Wind shown in the visualization. These vectors are SET BY THE USER and
 * linearly interpolated between the surface and ~10 km for display only.
 * They are not calculated: real wind depends on horizontal pressure
 * differences, the Earth's rotation and friction, none of which a single
 * column of air can represent.
 */
import type { Scenario } from '../scenario/types'

export const UPPER_WIND_LEVEL_M = 10000

export function windAt(s: Scenario, zM: number): { speedKt: number; dirDeg: number } {
  const f = Math.min(Math.max(zM / UPPER_WIND_LEVEL_M, 0), 1)
  // Turn through the shorter arc between the two directions.
  const delta = ((s.upperWindDirDeg - s.windDirDeg + 540) % 360) - 180
  return {
    speedKt: s.windSpeedKt + (s.upperWindSpeedKt - s.windSpeedKt) * f,
    dirDeg: (s.windDirDeg + delta * f + 360) % 360,
  }
}
