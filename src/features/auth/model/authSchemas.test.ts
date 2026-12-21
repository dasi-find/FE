import { describe, expect, it } from 'vitest'

import { nameSchema } from './authSchemas'

describe('회원가입과 내 정보의 이름', () => {
  it.each(['봄', '김민준', 'Blue 달7', '가'.repeat(50)])(
    '앞뒤 공백만 제거하고 %s을 허용한다',
    (name) => {
      expect(nameSchema.parse(` ${name} `)).toBe(name)
    },
  )

  it.each(['', '   ', '가'.repeat(51)])('비어 있거나 50자를 넘으면 거절한다', (name) => {
    expect(nameSchema.safeParse(name).success).toBe(false)
  })
})
