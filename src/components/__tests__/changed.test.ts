import { describe, expect, it } from 'vitest'
import { markChanges } from '../Changed'

const changed = (text: string, was: string | null) => markChanges(text, was).filter((p) => p.changed).map((p) => p.text)

describe('highlighting the numbers a control changed', () => {
  it('marks only the numbers that differ when the wording is the same', () => {
    expect(changed('The surrounding air at this height is 67.6 °F. Your parcel is 6.5 °F cooler.', 'The surrounding air at this height is 69.1 °F. Your parcel is 6.5 °F cooler.'))
      .toEqual(['67.6 °F'])
  })

  it('keeps the unit with the number', () => {
    expect(changed('at 4,900 ft and 816 hPa (24.11 inHg)', 'at 4,900 ft and 820 hPa (24.22 inHg)')).toEqual(['816 hPa', '24.11 inHg'])
    expect(changed('cooling 2.3 °F/1000 ft', 'cooling 2.4 °F/1000 ft')).toEqual(['2.3 °F/1000 ft'])
  })

  it('does not take the start of a word for a unit', () => {
    expect(markChanges('about 2 miles', null).filter((p) => p.number).map((p) => p.text)).toEqual(['2'])
  })

  it('marks every number in a sentence whose wording changed, or that is new', () => {
    expect(changed('It is negatively buoyant: 1.10% denser.', 'It is positively buoyant: 0.55% less dense.')).toEqual(['1.10%'])
    expect(changed('Cloud base 3,300 ft, top 4,900 ft.', null)).toEqual(['3,300 ft', '4,900 ft'])
  })

  it('marks nothing when nothing changed', () => {
    expect(changed('Parcel 86.0 °F at 0 ft.', 'Parcel 86.0 °F at 0 ft.')).toEqual([])
  })
})
