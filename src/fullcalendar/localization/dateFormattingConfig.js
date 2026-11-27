/**
 * SPDX-FileCopyrightText: 2020 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { ROLLING_YEAR_LIST_VIEW } from '@/utils/router.js'

/**
 * Returns the date-formatting config for FullCalendar
 *
 * @return {object}
 */
function getDateFormattingConfig() {
	const defaultConfig = {
		dayHeaderFormat: 'ddd l',
		titleFormat: 'll',
		slotLabelFormat: 'LT',
	}
	const listConfig = {
		listDayFormat: 'LL, dddd',
		listDaySideFormat: false,
	}

	return {
		// Date formatting:
		eventTimeFormat: 'LT',
		views: {
			dayGridMonth: {
				...defaultConfig,
				dayHeaderFormat: 'ddd',
			},
			multiMonthYear: {
				...defaultConfig,
				dayHeaderFormat: 'ddd',
				multiMonthMaxColumns: 4,
			},
			timeGridDay: defaultConfig,
			timeGridWeek: defaultConfig,
			listMonth: listConfig,
			[ROLLING_YEAR_LIST_VIEW]: {
				...listConfig,
				type: 'list',
				// Months, not years: prev/next first round the date down to the
				// duration's unit, which must match the month alignment
				duration: { months: 12 },
				dateAlignment: 'month',
				dateIncrement: { months: 1 },
			},
			resourceTimelineDay: defaultConfig,
		},
	}
}

export { getDateFormattingConfig }
