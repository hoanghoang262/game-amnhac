import { describe, expect, it } from 'vitest'
import { fileNameOf, freeTitle } from './library'

describe('export file names', () => {
  it('drop Vietnamese marks and odd characters', () => {
    expect(fileNameOf('Bài ca buổi sáng')).toBe('bai-ca-buoi-sang.json')
    expect(fileNameOf('Đàn gà con!')).toBe('dan-ga-con.json')
    expect(fileNameOf('  ?? ')).toBe('bai-hat.json')
  })
})

describe('copies of an example', () => {
  it('number the title when the library already has it', () => {
    expect(freeTitle('Bánh nóng', [])).toBe('Bánh nóng')
    expect(freeTitle('Bánh nóng', ['Bánh nóng'])).toBe('Bánh nóng (2)')
    expect(freeTitle('Bánh nóng', ['Bánh nóng', 'Bánh nóng (2)'])).toBe('Bánh nóng (3)')
    expect(freeTitle('Bánh nóng', ['Bánh nóng (2)'])).toBe('Bánh nóng')
  })
})
