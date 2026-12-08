/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { DateTimeValue } from '@nextcloud/calendar-js'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import router from '@/router.js'

vi.mock('@nextcloud/initial-state', () => ({
	loadState: vi.fn().mockImplementation((app, key, fallback) => {
		if (key === 'initial_view') {
			return 'dayGridMonth'
		}

		if (key === 'skip_popover') {
			return false
		}

		return fallback ?? {}
	}),
}))

vi.mock('@/views/Calendar.vue', () => ({ default: { template: '<div/>' } }))
vi.mock('@/views/EditFull.vue', () => ({ default: { template: '<div/>' } }))
vi.mock('@/views/EditSimple.vue', () => ({ default: { template: '<div/>' } }))

const { default: EditSimple } = await vi.importActual('@/views/EditSimple.vue')

/**
 * Build an event component stub with the given time range.
 *
 * @param {boolean} isAllDay Whether the event is all-day
 * @param {DateTimeValue} startDate Start date
 * @param {DateTimeValue} endDate End date
 * @return {object}
 */
function eventComponentStub(isAllDay, startDate, endDate) {
	return {
		isAllDay: () => isAllDay,
		startDate,
		endDate,
	}
}

/**
 * Build a timed date value from a unix time.
 *
 * @param {number} unixTime Unix time
 * @return {DateTimeValue}
 */
function timedDate(unixTime) {
	return DateTimeValue.fromJSDate(new Date(unixTime * 1000), true)
}

/**
 * Call showMore on a minimal editor for the current route.
 *
 * @param {object} overrides Properties to override
 * @return {Promise<void>}
 */
async function showMore(overrides) {
	const vm = {
		$route: router.currentRoute.value,
		$router: router,
		requiresActionOnRouteLeave: true,
		showMask: true,
		isVisible: true,
		...overrides,
	}

	EditSimple.methods.showMore.call(vm)
	await router.isReady()
	await new Promise((resolve) => setTimeout(resolve))
}

describe('views/EditSimple', () => {
	beforeEach(() => {
		window.innerWidth = 1920
	})

	it('opens the full editor for a timed event duplicated in the popover', async () => {
		await router.push('/dayGridMonth/2026-05-01/edit/popover/sourceObjectId/1778576400')

		await showMore({ isNew: true, eventComponent: eventComponentStub(false, timedDate(1778580000), timedDate(1778583600)) })

		expect(router.currentRoute.value.name).toBe('NewFullView')
		expect(router.currentRoute.value.params).toEqual({
			view: 'dayGridMonth',
			firstDay: '2026-05-01',
			allDay: '0',
			dtstart: '1778580000',
			dtend: '1778583600',
		})
	})

	describe('in a timezone behind UTC', () => {
		let originalTz

		beforeEach(() => {
			originalTz = process.env.TZ
			process.env.TZ = 'America/New_York'
		})

		afterEach(() => {
			process.env.TZ = originalTz
		})

		it('opens the full editor for an all-day event duplicated in the popover at local midnight', async () => {
			await router.push('/dayGridMonth/2026-05-01/edit/popover/sourceObjectId/1778576400')

			const startDate = DateTimeValue.fromData({ year: 2026, month: 5, day: 12 })
			const endDate = DateTimeValue.fromData({ year: 2026, month: 5, day: 13 })
			await showMore({ isNew: true, eventComponent: eventComponentStub(true, startDate, endDate) })

			// 2026-05-12T00:00 and 2026-05-13T00:00 in America/New_York (UTC-4)
			expect(router.currentRoute.value.name).toBe('NewFullView')
			expect(router.currentRoute.value.params).toEqual({
				view: 'dayGridMonth',
				firstDay: '2026-05-01',
				allDay: '1',
				dtstart: '1778558400',
				dtend: '1778644800',
			})
		})
	})

	it('keeps the selected time range when opening the full editor for a new event', async () => {
		await router.push('/dayGridMonth/2026-05-01/new/popover/0/1778580000/1778583600')

		await showMore({ isNew: true, eventComponent: eventComponentStub(false, timedDate(1778590000), timedDate(1778593600)) })

		expect(router.currentRoute.value.path).toBe('/dayGridMonth/2026-05-01/new/full/0/1778580000/1778583600')
	})

	it('opens the full editor for an existing event', async () => {
		await router.push('/dayGridMonth/2026-05-01/edit/popover/sourceObjectId/1778576400')

		await showMore({ isNew: false })

		expect(router.currentRoute.value.path).toBe('/dayGridMonth/2026-05-01/edit/full/sourceObjectId/1778576400')
	})
})
