/*!
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import Calendar from '@/views/Calendar.vue'

// Both import an icon by a path without extension, which Vitest can't resolve
vi.mock('@/components/AppNavigation/Proposal/ProposalList.vue', () => ({ default: {} }))
vi.mock('@/views/Proposal/ProposalEditor.vue', () => ({ default: {} }))

// Reads the capabilities as soon as it is imported
vi.mock('@/components/Editor/AddTalkModal.vue', () => ({ default: {} }))

describe('views/Calendar test suite', () => {
	beforeEach(() => {
		vi.useFakeTimers()
	})

	afterEach(() => {
		vi.useRealTimers()
	})

	it('should stop its timers when it is unmounted', () => {
		const calendar = {}
		Calendar.created.call(calendar)
		expect(vi.getTimerCount()).toBe(2)

		Calendar.beforeUnmount.call(calendar)

		expect(vi.getTimerCount()).toBe(0)
	})
})
