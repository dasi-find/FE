import { it, expect } from 'vitest'
import { navigationMotion } from './navigationMotion'

it.each([
  ['/home', '/home', false, 'none'],
  ['/home', '/notifications', false, 'tab'],
  ['/search-cards', '/profile', true, 'tab'],
  ['/home', '/candidates/12', false, 'push'],
  ['/candidates/12', '/search-cards/5/candidates', false, 'back'],
  ['/search-cards/5/candidates', '/search-cards/5', false, 'back'],
  ['/home', '/search-cards/new', false, 'present'],
  ['/search-cards/3/edit', '/search-cards/3', false, 'dismiss'],
  ['/', '/home', false, 'push'],
  ['/login', '/home', false, 'push'],
  ['/login', '/', true, 'back'],
  ['/search-cards/5', '/notifications', true, 'back'],
] as const)('%s → %s 이동 방식을 결정한다', (from, to, back, expected) => {
  expect(navigationMotion(from, to, back)).toBe(expected)
})
