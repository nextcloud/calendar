/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { Calendar, createPlugin } from '@fullcalendar/core'
import listPlugin from '@fullcalendar/list'
import { afterEach, beforeEach, describe, expect, onTestFinished, test, vi } from 'vitest'
import { getDateFormattingConfig } from '@/fullcalendar/localization/dateFormattingConfig.js'
import VTimezoneNamedTimezone from '@/fullcalendar/timezones/vtimezoneNamedTimezoneImpl.js'
import { getYYYYMMDDFromFirstdayParam } from '@/utils/date.js'
import { getCalendarView } from '@/utils/router.js'

const dateLabels = createPlugin({
	name: 'test-date-label-format',
	cmdFormatter: (_, { start }) => start.marker.toISOString().slice(0, 10),
})

describe('getDateFormattingConfig', () => {
	describe('list views', () => {
		const events = [
			{ start: '2026-11-30', title: 'Previous month' },
			{ start: '2026-12-01', title: 'First of the month' },
			{ start: '2026-12-29', title: 'Late December' },
			{ start: '2027-01-07', title: 'January event' },
			{ start: '2027-12-01', title: 'Yearly end date' },
		]

		beforeEach(() => {
			vi.useFakeTimers({ toFake: ['Date'] })
			vi.setSystemTime(new Date('2026-12-15T12:00:00Z'))
		})

		afterEach(() => {
			vi.useRealTimers()
		})

		test.each([
			{
				firstDay: '2026-12-15',
				show: 'year',
				timeZone: 'Pacific/Kiritimati',
				expectedRange: ['2026-12-01', '2027-12-01'],
				expectedTitles: ['First of the month', 'Late December', 'January event'],
			},
			{
				firstDay: 'now',
				show: 'year',
				timeZone: 'UTC',
				expectedRange: ['2026-12-01', '2027-12-01'],
				expectedTitles: ['First of the month', 'Late December', 'January event'],
			},
			{
				firstDay: '2026-12-15',
				show: undefined,
				timeZone: 'UTC',
				expectedRange: ['2026-12-01', '2027-01-01'],
				expectedTitles: ['First of the month', 'Late December'],
			},
		])('listMonth/$firstDay with show=$show in $timeZone fetches and renders the expected range', ({ firstDay, show, timeZone, expectedRange, expectedTitles }) => {
			const { calendar, element, fetchedRanges } = createListCalendar(firstDay, show, timeZone)

			calendar.render()

			expect(fetchedRanges).toEqual([expectedRange])
			const titles = Array.from(element.querySelectorAll('.fc-list-event-title'), (title) => title.textContent)
			expect(titles).toEqual(expectedTitles)
		})

		test('listMonth with show=year moves by a month on next and prev', () => {
			const { calendar, fetchedRanges } = createListCalendar('2026-12-15', 'year', 'UTC')

			calendar.render()
			calendar.next()
			calendar.next()
			calendar.prev()

			expect(fetchedRanges).toEqual([
				['2026-12-01', '2027-12-01'],
				['2027-01-01', '2028-01-01'],
				['2027-02-01', '2028-02-01'],
				['2027-01-01', '2028-01-01'],
			])
		})

		/**
		 * Creates a list calendar that records every range it fetches events for.
		 *
		 * @param firstDay The firstDay route parameter
		 * @param show The show query parameter
		 * @param timeZone The calendar timezone
		 */
		function createListCalendar(firstDay: string, show: string | undefined, timeZone: string) {
			const element = document.createElement('div')
			const fetchedRanges: string[][] = []
			const calendar = new Calendar(element, {
				...getDateFormattingConfig(),
				plugins: [listPlugin, VTimezoneNamedTimezone, dateLabels],
				initialView: getCalendarView('listMonth', show),
				initialDate: getYYYYMMDDFromFirstdayParam(firstDay),
				headerToolbar: false,
				timeZone,
				events: ({ startStr, endStr }, success) => {
					fetchedRanges.push([startStr.slice(0, 10), endStr.slice(0, 10)])
					success(events)
				},
			})
			onTestFinished(() => calendar.destroy())

			return { calendar, element, fetchedRanges }
		}
	})
})
