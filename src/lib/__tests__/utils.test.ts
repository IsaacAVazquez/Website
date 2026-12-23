import { csvParseRows } from 'd3'
import { escapeCsvValue, publishedDateFormatter, unguardCsvValue } from '../utils'
import { formulaCells } from './fixtures/spreadsheetCells'

describe('publishedDateFormatter', () => {
  it('keeps date-only values on their authored calendar date', () => {
    expect(publishedDateFormatter.format(new Date('2026-04-09'))).toBe(
      'Apr 9, 2026',
    )
  })
})

describe('escapeCsvValue', () => {
  it.each([
    ['=1+1', "'=1+1"],
    ['@SUM(A1)', "'@SUM(A1)"],
    ['+1 415 555 0100', "'+1 415 555 0100"],
    ['- window seat', "'- window seat"],
    ['  =1', "  '=1"],
    ['＝1', "'＝1"],
    ['\0=1', "\0'=1"],
    ['x;\0=1', '"x;\0\'=1"'],
    ['\t=1', '"\t\'=1"'],
    ['Acme;=1;x', '"Acme;\'=1;x"'],
    ['Acme;"=1', '"Acme;""\'=1"'],
    ['first\n-second', '"first\n\'-second"'],
  ])('guards %j', (value, expected) => {
    expect(escapeCsvValue(value)).toBe(expected)
  })

  it.each(["Ja'Marr Chase", 'Amon-Ra St. Brown', 'a = b', 'https://example.com/?a=1', '3-9', '2026-04-02', "'quoted'", ''])(
    'leaves %j alone',
    (value) => {
      expect(escapeCsvValue(value)).toBe(value)
    },
  )

  it('keeps numbers numeric', () => {
    expect([-3, -4.5, 0, 12].map(escapeCsvValue)).toEqual(['-3', '-4.5', '0', '12'])
  })

  it('leaves no formula for a comma, semicolon, or tab split, and undoes exactly', () => {
    // Every string of up to five of these characters, each as a first, middle, and last field.
    const alphabet = ['=', '"', "'", ';', '\t', '\n', ' ', ',', 'a']
    let values = ['']
    for (let length = 1; length <= 5; length += 1) {
      values = values.flatMap((value) => (value.length === length - 1 ? [value, ...alphabet.map((char) => value + char)] : [value]))
    }
    const failures = values.filter((value) => {
      const field = escapeCsvValue(value)
      const file = [field, field, field].join(',')
      const parsed = csvParseRows(`${file}\n`)[0] ?? ['', '', '']
      return formulaCells(`${file}\n${file}`).length > 0 || parsed.some((cell) => unguardCsvValue(cell) !== value)
    })
    expect(values).toHaveLength(66430)
    expect(failures).toEqual([])
  })
})
