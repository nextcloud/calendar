/*!
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

// Bug covered: selecting a new time while the editor of a new event is open shifted
// the time when the time zone of the event differed from the time zone of the browser,
// because the instant was applied through the wall clock of the browser.

import { createEvent, DateTimeValue } from '@nextcloud/calendar-js'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'
import { mapEventComponentToEventObject } from '@/models/event.js'
import getTimezoneManager from '@/services/timezoneDataProviderService.js'
import useCalendarObjectInstanceStore from '@/store/calendarObjectInstance.js'

// The browser (test process) runs in a zone different from every zone used below
process.env.TZ = 'America/Los_Angeles'

/**
 * Create the store with an editor instance of a new event in the given time zone
 *
 * @param timezoneId Time zone of the new event
 */
function storeWithNewEvent(timezoneId: string) {
	const timezone = getTimezoneManager().getTimezoneForId(timezoneId)
	const start = DateTimeValue.fromJSDate(new Date('2027-01-10T00:00:00Z'), true).getInTimezone(timezone)
	const end = DateTimeValue.fromJSDate(new Date('2027-01-10T01:00:00Z'), true).getInTimezone(timezone)
	const calendar = createEvent(start, end)
	const eventComponent = [...calendar.getVObjectIterator()][0]
	const store = useCalendarObjectInstanceStore()
	store.calendarObjectInstance = mapEventComponentToEventObject(eventComponent)
	return store
}

const unixTime = (iso: string) => Date.parse(iso) / 1000

describe('store/calendarObjectInstance updateTimeOfNewEvent', () => {
	beforeEach(() => {
		setActivePinia(createPinia())
	})

	it('applies a timed selection in the zone of the event, not in the zone of the browser', () => {
		const store = storeWithNewEvent('Asia/Kolkata')

		// 15:30 in Kolkata
		store.updateTimeOfNewEvent({
			start: unixTime('2027-03-02T10:00:00Z'),
			end: unixTime('2027-03-02T11:00:00Z'),
			timezoneId: 'Asia/Kolkata',
			isAllDay: false,
		})

		const { eventComponent, startDate, endDate } = store.calendarObjectInstance
		expect([eventComponent.startDate.year, eventComponent.startDate.month, eventComponent.startDate.day, eventComponent.startDate.hour, eventComponent.startDate.minute])
			.toEqual([2027, 3, 2, 15, 30])
		expect([eventComponent.endDate.hour, eventComponent.endDate.minute]).toEqual([16, 30])
		expect([startDate.getHours(), startDate.getMinutes()]).toEqual([15, 30])
		expect([endDate.getHours(), endDate.getMinutes()]).toEqual([16, 30])
	})

	it('keeps the selected day of an all-day selection in the zone of the event', () => {
		const store = storeWithNewEvent('Europe/Athens')

		// Midnight 3rd to midnight 5th March in Athens (exclusive end)
		store.updateTimeOfNewEvent({
			start: unixTime('2027-03-02T22:00:00Z'),
			end: unixTime('2027-03-04T22:00:00Z'),
			timezoneId: 'Europe/Athens',
			isAllDay: true,
		})

		const { startDate, endDate } = store.calendarObjectInstance
		expect([startDate.getMonth() + 1, startDate.getDate()]).toEqual([3, 3])
		expect([endDate.getMonth() + 1, endDate.getDate()]).toEqual([3, 4])
	})
})
