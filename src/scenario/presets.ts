/**
 * Teaching scenarios. These are illustrative, physically consistent starting
 * points — NOT observations or forecasts of real weather.
 */
import { DEFAULT_SCENARIO } from './constraints'
import type { Scenario } from './types'
import { L } from '../i18n'

export interface Preset {
  id: string
  name: string
  summary: string
  scenario: Scenario
}

const make = (overrides: Partial<Scenario>): Scenario => ({ ...DEFAULT_SCENARIO, ...overrides })

export const PRESETS: Preset[] = [
  {
    id: 'humid-morning',
    name: L('Humid Galveston summer morning', 'Mañana húmeda de verano en Galveston'),
    summary: L('Warm, very humid air and a low cloud base. Lift the parcel and watch it saturate within a few hundred metres.', 'Aire cálido y muy húmedo, con la base de las nubes baja. Eleva la parcela y mira cómo se satura en unos pocos cientos de metros.'),
    scenario: make({
      tempC: 27, dewPointC: 24.5, pressureHpa: 1016, lapseRate: 6, liftHeightKm: 1.5,
      liftMode: 'forced', windSpeedKt: 8, windDirDeg: 160, rhLow: 85, rhMid: 50, rhHigh: 30,
      tropopauseKm: 15.5,
    }),
  },
  {
    id: 'fair-weather-cumulus',
    name: L('Hot afternoon with fair-weather cumulus', 'Tarde calurosa con cúmulos de buen tiempo'),
    summary: L('Sun-heated thermals rise on their own, form small cumulus, and are stopped by a capping inversion.', 'Las térmicas calentadas por el sol suben solas, forman cúmulos pequeños y una inversión las tapa.'),
    scenario: make({
      tempC: 33, dewPointC: 22, pressureHpa: 1015, lapseRate: 6, liftMode: 'buoyant',
      heatingExcessC: 1.5, inversionEnabled: true, inversionBaseKm: 2.4, inversionStrengthC: 6,
      lowLevelLapseLinked: false, lowLevelLapse: 8.5, windSpeedKt: 12, windDirDeg: 150,
      rhLow: 60, rhMid: 30, rhHigh: 20, tropopauseKm: 15.5,
    }),
  },
  {
    id: 'post-frontal-dry',
    name: L('Dry air following a cold front', 'Aire seco después de un frente frío'),
    summary: L('Cool, dry, stable air under high pressure. The cloud base is very high and the parcel resists lifting.', 'Aire fresco, seco y estable bajo alta presión. La base de las nubes está muy alta y la parcela se resiste a subir.'),
    scenario: make({
      tempC: 16, dewPointC: 1, pressureHpa: 1028, lapseRate: 5, liftHeightKm: 3,
      liftMode: 'forced', windSpeedKt: 18, windDirDeg: 350, rhLow: 35, rhMid: 20, rhHigh: 15,
      tropopauseKm: 12, upperWindSpeedKt: 90, upperWindDirDeg: 280,
    }),
  },
  {
    id: 'stratocumulus',
    name: L('Stable atmosphere with widespread stratocumulus', 'Atmósfera estable con estratocúmulos extensos'),
    summary: L('A shallow, well-mixed layer of moist air trapped under a strong inversion: lumpy low cloud that cannot grow.', 'Una capa baja y bien mezclada de aire húmedo atrapada bajo una inversión fuerte: nubes bajas grumosas que no pueden crecer.'),
    scenario: make({
      tempC: 18, dewPointC: 14, pressureHpa: 1022, lapseRate: 5.5, liftMode: 'buoyant',
      heatingExcessC: 0.5, inversionEnabled: true, inversionBaseKm: 1, inversionStrengthC: 7,
      lowLevelLapseLinked: false, lowLevelLapse: 9, windSpeedKt: 14, windDirDeg: 40,
      rhLow: 90, rhMid: 25, rhHigh: 15, tropopauseKm: 13,
    }),
  },
  {
    id: 'coastal-fog',
    name: L('Coastal fog conditions', 'Condiciones de niebla costera'),
    summary: L('Moist Gulf air cooled to its dew point. Temperature and dew point are equal, so the air is saturated at the surface.', 'Aire húmedo del Golfo enfriado hasta su punto de rocío. La temperatura y el punto de rocío son iguales, así que el aire está saturado en la superficie.'),
    scenario: make({
      tempC: 15, dewPointC: 15, pressureHpa: 1020, lapseRate: 6, liftHeightKm: 0.2,
      liftMode: 'forced', windSpeedKt: 6, windDirDeg: 140, inversionEnabled: true,
      inversionBaseKm: 0.25, inversionStrengthC: 5, lowLevelLapseLinked: false, lowLevelLapse: 3, rhLow: 80, rhMid: 35, rhHigh: 20,
      tropopauseKm: 12.5,
    }),
  },
  {
    id: 'towering-cumulus',
    name: L('Unstable atmosphere supporting towering cumulus', 'Atmósfera inestable con cúmulos de gran desarrollo'),
    summary: L('A steep lapse rate lets buoyant parcels climb several kilometres before a mid-level stable layer stops them.', 'Un gradiente térmico pronunciado deja que las parcelas que flotan suban varios kilómetros antes de que una capa estable en niveles medios las detenga.'),
    scenario: make({
      tempC: 31, dewPointC: 23, pressureHpa: 1012, lapseRate: 5.5, liftMode: 'buoyant',
      heatingExcessC: 2.5, inversionEnabled: true, inversionBaseKm: 4.5, inversionStrengthC: 10,
      lowLevelLapseLinked: false, lowLevelLapse: 7.2, windSpeedKt: 12, windDirDeg: 160,
      rhLow: 75, rhMid: 50, rhHigh: 30, tropopauseKm: 15,
    }),
  },
  {
    id: 'deep-convection',
    name: L('Deep-convection thunderstorm example', 'Ejemplo de tormenta de convección profunda'),
    summary: L('Hot, very humid surface air under a weak cap and a conditionally unstable atmosphere: once through the cap, buoyancy lasts to the tropopause.', 'Aire de superficie caliente y muy húmedo bajo una tapa débil y una atmósfera condicionalmente inestable: una vez que atraviesa la tapa, la flotación dura hasta la tropopausa.'),
    scenario: make({
      tempC: 32, dewPointC: 24, pressureHpa: 1009, lapseRate: 6.4, liftMode: 'buoyant',
      heatingExcessC: 2, inversionEnabled: true, inversionBaseKm: 1.3, inversionStrengthC: 1,
      lowLevelLapseLinked: false, lowLevelLapse: 9, windSpeedKt: 15, windDirDeg: 170, rhLow: 80, rhMid: 60, rhHigh: 45,
      tropopauseKm: 15, upperWindSpeedKt: 70, upperWindDirDeg: 250,
    }),
  },
  {
    id: 'strong-inversion',
    name: L('Strong temperature inversion', 'Inversión térmica fuerte'),
    summary: L('A warm layer aloft acts as a lid. Force the parcel through it and compare its buoyancy below and above.', 'Una capa cálida en altura actúa como tapa. Empuja la parcela a través de ella y compara su flotación abajo y arriba.'),
    scenario: make({
      tempC: 26, dewPointC: 19, pressureHpa: 1018, lapseRate: 6.5, liftHeightKm: 3,
      liftMode: 'forced', inversionEnabled: true, inversionBaseKm: 1.5, inversionStrengthC: 9,
      windSpeedKt: 10, windDirDeg: 120, rhLow: 70, rhMid: 25, rhHigh: 20, tropopauseKm: 14,
    }),
  },
]
