/**
 * Physical constants used by the SkyLab physics engine (SI units unless noted).
 *
 * Sources: American Meteorological Society Glossary of Meteorology;
 * Bolton, D. (1980), "The computation of equivalent potential temperature",
 * Mon. Wea. Rev. 108, 1046–1053; Wallace & Hobbs (2006), "Atmospheric Science".
 */

/** Standard gravity, m s⁻². */
export const G = 9.80665
/** Specific gas constant of dry air, J kg⁻¹ K⁻¹. */
export const RD = 287.04
/** Specific gas constant of water vapor, J kg⁻¹ K⁻¹. */
export const RV = 461.5
/** Ratio Rd/Rv (≈ molar mass of water / molar mass of dry air). */
export const EPSILON = RD / RV
/** Specific heat of dry air at constant pressure, J kg⁻¹ K⁻¹. */
export const CPD = 1004
/**
 * Latent heat of vaporization of water, J kg⁻¹. Treated as a constant (its 0 °C
 * value); it really falls by ~0.1 % per °C. Approximation.
 */
export const LV = 2.501e6
/** 0 °C in kelvin. */
export const KELVIN = 273.15
/** Dry adiabatic lapse rate g/cp, K m⁻¹ (≈ 9.77 °C per km, "about 9.8"). */
export const DRY_ADIABATIC_LAPSE = G / CPD

/** Top of the modelled atmosphere, m. */
export const MODEL_TOP_M = 32000
/** Coldest environmental temperature the profile is allowed to reach, °C. */
export const ENV_TEMP_FLOOR_C = -90
