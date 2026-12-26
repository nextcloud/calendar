/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import FreeBusy from '@/components/Editor/FreeBusy/FreeBusy.vue'

/**
 * Goes to the previous day from the given slot, with the calendar ending up at 31 October 2026
 *
 * @param {object} slot The state of the selected slot
 */
function goToLastDayOfOctober(slot) {
	const selectedSlot = { setStart: vi.fn(), setEnd: vi.fn() }
	const calendar = {
		prev: vi.fn(),
		getDate: () => new Date(2026, 9, 31),
		getEventById: () => selectedSlot,
	}
	FreeBusy.methods.handleActions.call({
		$refs: { freeBusyFullCalendar: { getApi: () => calendar } },
		findFreeSlots: vi.fn(),
		...slot,
	}, 'prev')

	expect(calendar.prev).toHaveBeenCalled()
	return selectedSlot
}

describe('components/Editor/FreeBusy/FreeBusy', () => {
	it('moves the selected slot back to the last day of a longer month', () => {
		const selectedSlot = goToLastDayOfOctober({
			currentIsAllDay: false,
			currentStart: new Date(2026, 10, 1, 13, 0),
			currentEnd: new Date(2026, 10, 1, 13, 30),
		})

		expect(selectedSlot.setStart).toHaveBeenCalledWith(new Date(2026, 9, 31, 13, 0))
		expect(selectedSlot.setEnd).toHaveBeenCalledWith(new Date(2026, 9, 31, 13, 30))
	})

	it('ends an all-day slot on the first of the next month when navigating to the last day of a month', () => {
		const selectedSlot = goToLastDayOfOctober({
			currentIsAllDay: true,
			currentStart: new Date(2026, 10, 1),
			currentEnd: new Date(2026, 10, 1),
		})

		expect(selectedSlot.setStart).toHaveBeenCalledWith(new Date(2026, 9, 31))
		expect(selectedSlot.setEnd).toHaveBeenCalledWith(new Date(2026, 10, 1))
	})
})
