/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

describe('composables/useToday', () => {
	beforeEach(() => {
		vi.useFakeTimers()
		vi.resetModules()
	})

	afterEach(() => {
		vi.useRealTimers()
	})

	it('advances to the next day when the date rolls over', async () => {
		vi.setSystemTime(new Date(2026, 11, 21, 23, 59, 59))
		const { useToday } = await import('@/composables/useToday.ts')

		const today = useToday()
		expect(today.value).toBe('2026-12-21')

		vi.advanceTimersByTime(1000)

		expect(today.value).toBe('2026-12-22')
	})

	it('catches up after the clock jumps by several days', async () => {
		vi.setSystemTime(new Date(2026, 11, 21, 12, 0, 0))
		const { useToday } = await import('@/composables/useToday.ts')

		const today = useToday()
		vi.setSystemTime(new Date(2027, 0, 3, 8, 0, 0))
		vi.advanceTimersByTime(1000)

		expect(today.value).toBe('2027-01-03')
	})

	it('shares one value between callers', async () => {
		vi.setSystemTime(new Date(2026, 11, 21, 23, 59, 59))
		const { useToday } = await import('@/composables/useToday.ts')

		const first = useToday()
		const second = useToday()
		vi.advanceTimersByTime(1000)

		expect(first.value).toBe('2026-12-22')
		expect(second.value).toBe('2026-12-22')
		expect(vi.getTimerCount()).toBe(1)
	})
})
