/*!
 * SPDX-FileCopyrightText: 2019 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { Calendar } from '@fullcalendar/core'
import timeGridPlugin from '@fullcalendar/timegrid'
import { getFirstDay, getLanguage, getLocale, setLocale, translate } from '@nextcloud/l10n'
import { onTestFinished } from 'vitest'
import dateRangeFormat from '@/filters/dateRangeFormat.js'
import { getFullCalendarLocale } from '@/fullcalendar/localization/localeProvider.js'
import loadMomentLocalization from '@/utils/moment.js'

vi.mock('@nextcloud/l10n', async (importOriginal) => ({
	...await importOriginal(),
	getFirstDay: vi.fn(),
	getLanguage: vi.fn(),
	translate: vi.fn(),
}))

describe('format/dateRangeFormat test suite', () => {
	beforeEach(() => {
		translate.mockClear()

		translate
			.mockImplementation((app, str) => str)
	})

	it('should provide a format for day view', () => {
		const date = new Date(2019, 0, 1, 0, 0, 0, 0)
		expect(dateRangeFormat(date, 'timeGridDay', 'de')).toMatchSnapshot()
	})

	it('should provide a format for week view', () => {
		const date = new Date(2019, 0, 1, 0, 0, 0, 0)
		expect(dateRangeFormat(date, 'timeGridWeek', 'de')).toMatchSnapshot()
	})

	it.each([
		['en-DE', 1, '2026-12-28', 53, 2026],
		['en-DE', 1, '2027-01-01', 53, 2026],
		['en-DE', 1, '2027-01-04', 1, 2027],
		['en-US', 0, '2026-12-27', 1, 2027],
		['en-US', 1, '2026-12-27', 52, 2026],
		['de-DE', 1, '2024-12-30', 1, 2025],
		['en-DE', 0, '2027-01-03', 1, 2027],
	])('uses the same week in the sidebar and grid for %s starting on %i at %s', async (locale, firstDay, date, number, year) => {
		getLanguage.mockReturnValue('en-US')
		const previousLocale = getLocale()
		onTestFinished(() => setLocale(previousLocale))
		setLocale(locale.replace('-', '_'))
		getFirstDay.mockReturnValue(firstDay)
		const momentLocale = await loadMomentLocalization()
		const element = document.createElement('div')
		const calendar = new Calendar(element, {
			...getFullCalendarLocale(),
			plugins: [timeGridPlugin],
			initialView: 'timeGridWeek',
			initialDate: date,
			weekNumbers: true,
		})
		calendar.render()
		const grid = element.querySelector('.fc-timegrid-axis-cushion')?.textContent
		calendar.destroy()
		dateRangeFormat(date, 'timeGridWeek', momentLocale)
		const sidebar = translate.mock.lastCall[2]
		expect({ grid, sidebar }).toEqual({ grid: 'W ' + number, sidebar: { number, year } })
	})

	it('should provide a format for month view', () => {
		const date = new Date(2019, 0, 1, 0, 0, 0, 0)
		expect(dateRangeFormat(date, 'dayGridMonth', 'de')).toMatchSnapshot()
	})

	it('should provide month as fallback for unknown view', () => {
		const date = new Date(2019, 0, 1, 0, 0, 0, 0)
		expect(dateRangeFormat(date, 'fooBarUnknownView', 'de')).toMatchSnapshot()
	})
})
