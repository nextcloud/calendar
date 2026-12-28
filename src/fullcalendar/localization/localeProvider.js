/*!
 * SPDX-FileCopyrightText: 2020 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { getLanguage, isRTL, translate as t } from '@nextcloud/l10n'
import { getWeekSettings } from '@/utils/localization.js'

/**
 * Returns localization settings for the FullCalender package.
 *
 * @see https://fullcalendar.io/docs
 * @return {object}
 */
function getFullCalendarLocale() {
	const locale = getLanguage()
	const week = getWeekSettings()
	return {
		firstDay: week.dow,
		locale,
		locales: [{ code: locale.toLowerCase(), week }],
		direction: isRTL() ? 'rtl' : 'ltr',
		// TRANSLATORS W is an abbreviation for Week
		weekText: t('calendar', 'W'),
		allDayText: t('calendar', 'All day'),
		moreLinkText: (n) => t('calendar', '%n more', {}, n),
		noEventsText: t('calendar', 'No events to display'),
	}
}

export {
	getFullCalendarLocale,
}
