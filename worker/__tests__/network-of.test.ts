import { expect, test } from 'vitest'

import { networkOf } from '../network-of.ts'

test('addresses in one IPv6 /64 count as one visitor', () => {
  expect(networkOf('2001:db8:1:2:3:4:5:6')).toBe('2001:db8:1:2')
  expect(networkOf('2001:db8:1:2::9')).toBe('2001:db8:1:2')
  expect(networkOf('2001:db8::1')).toBe('2001:db8:0:0')
  expect(networkOf('::1')).toBe('0:0:0:0')
})

test('IPv4 addresses are kept whole', () => {
  expect(networkOf('203.0.113.7')).toBe('203.0.113.7')
})
