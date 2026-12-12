/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
import EditFull from '@/views/EditFull.vue'

// Some components of the editor read their initial state when being imported
vi.mock('@nextcloud/initial-state', () => ({
	loadState: (app, key, fallback = {}) => fallback,
}))

/**
 * Builds a context for updateDates that records the calls it makes
 *
 * @param {boolean} isAllDay Whether the event is all-day before the update
 * @return {object} The context and the recorded calls
 */
function contextForUpdateDates(isAllDay) {
	const calls = []
	const context = {
		isAllDay,
		canModifyAllDay: true,
		toggleAllDayPreliminary() {
			calls.push(['toggleAllDayPreliminary'])
			// Mirrors the store: the all-day state is flipped
			context.isAllDay = !context.isAllDay
		},
		updateStartDate(date) {
			calls.push(['updateStartDate', date])
		},
		updateStartTime(date) {
			calls.push(['updateStartTime', date])
		},
		updateEndDate(date) {
			calls.push(['updateEndDate', date])
		},
		updateEndTime(date) {
			calls.push(['updateEndTime', date])
		},
	}

	return { context, calls }
}

describe('views/EditFull updateDates test suite', () => {
	const updateDates = EditFull.methods.updateDates

	it('should switch a timed event to all-day and use an inclusive end date', () => {
		const { context, calls } = contextForUpdateDates(false)
		const start = new Date(2019, 0, 1, 0, 0, 0, 0)
		const end = new Date(2019, 0, 2, 0, 0, 0, 0)

		updateDates.call(context, { start, end, allDay: true })

		expect(calls).toEqual([
			['toggleAllDayPreliminary'],
			['updateStartDate', start],
			// The picked end date is exclusive, one day is deducted
			['updateEndDate', new Date(2019, 0, 1, 0, 0, 0, 0)],
		])
	})

	it('should switch an all-day event to a timed one', () => {
		const { context, calls } = contextForUpdateDates(true)
		const start = new Date(2019, 0, 1, 14, 0, 0, 0)
		const end = new Date(2019, 0, 1, 15, 0, 0, 0)

		updateDates.call(context, { start, end, allDay: false })

		expect(calls).toEqual([
			['toggleAllDayPreliminary'],
			['updateStartDate', start],
			['updateStartTime', start],
			// The end date of a timed event is used as-is
			['updateEndDate', end],
			['updateEndTime', end],
		])
	})

	it('should not toggle the all-day state when it did not change', () => {
		const start = new Date(2019, 0, 1, 14, 0, 0, 0)
		const end = new Date(2019, 0, 1, 15, 0, 0, 0)

		const timed = contextForUpdateDates(false)
		updateDates.call(timed.context, { start, end, allDay: false })
		expect(timed.calls.map(([name]) => name)).not.toContain('toggleAllDayPreliminary')

		const allDay = contextForUpdateDates(true)
		updateDates.call(allDay.context, { start, end, allDay: true })
		expect(allDay.calls.map(([name]) => name)).not.toContain('toggleAllDayPreliminary')
	})

	it('should keep the all-day state when none was given', () => {
		const { context, calls } = contextForUpdateDates(true)
		const start = new Date(2019, 0, 1, 0, 0, 0, 0)
		const end = new Date(2019, 0, 2, 0, 0, 0, 0)

		updateDates.call(context, { start, end })

		expect(context.isAllDay).toBe(true)
		expect(calls).toEqual([
			['updateStartDate', start],
			['updateEndDate', new Date(2019, 0, 1, 0, 0, 0, 0)],
		])
	})

	it('should not change the all-day state when it may not be modified', () => {
		const { context, calls } = contextForUpdateDates(true)
		// A recurring event cannot be switched between all-day and timed
		context.toggleAllDayPreliminary = () => calls.push(['toggleAllDayPreliminary'])
		const start = new Date(2019, 0, 1, 14, 0, 0, 0)
		const end = new Date(2019, 0, 1, 15, 0, 0, 0)

		updateDates.call(context, { start, end, allDay: false })

		// The event stays all-day, but the picked end date was not exclusive
		expect(calls).toEqual([
			['toggleAllDayPreliminary'],
			['updateStartDate', start],
			['updateEndDate', end],
		])
	})
})
