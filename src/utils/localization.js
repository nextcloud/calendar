import {
	getCanonicalLocale,
	getDayNames,
	getDayNamesMin,
	getDayNamesShort,
	getFirstDay,
	getMonthNames,
	getMonthNamesShort,
} from '@nextcloud/l10n'
/**
 * SPDX-FileCopyrightText: 2020 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
import moment from '@nextcloud/moment'
import weekData from 'cldr-core/supplemental/weekData.json'

/**
 * Moment and FullCalendar encode the January date that belongs to week one
 * as 7 + dow - doy. Use the region even if Moment lacks the exact locale.
 *
 * @return {{dow: number, doy: number}}
 */
function getWeekSettings() {
	const region = new Intl.Locale(getCanonicalLocale()).maximize().region
	const { minDays } = weekData.supplemental.weekData
	const dow = getFirstDay()
	return { dow, doy: 7 + dow - Number(minDays[region] ?? minDays['001']) }
}

/**
 * Maps a moment locale to a vue2-datepicker locale
 *
 * See https://github.com/mengxiong10/vue2-datepicker/blob/master/locale.md
 *
 * @param {string} momentLocale Name of the moment locale
 * @return {object} The vue2-datepicker lang object
 */
function getLangConfigForVue2DatePicker(momentLocale) {
	const dateFormat = moment.localeData(momentLocale)
		.longDateFormat('L')
		.toUpperCase()

	return {
		formatLocale: {
			months: getMonthNames(),
			monthsShort: getMonthNamesShort(),
			weekdays: getDayNames(),
			weekdaysShort: getDayNamesShort(),
			weekdaysMin: getDayNamesMin(),
			firstDayOfWeek: getFirstDay(),
			firstWeekContainsDate: moment.localeData(momentLocale).firstDayOfYear(),
			meridiem: moment.localeData(momentLocale).meridiem,
			meridiemParse: moment.localeData(momentLocale).meridiemParse,
			isPM: moment.localeData(momentLocale).isPM,
		},
		yearFormat: 'YYYY',
		monthFormat: 'MMM',
		monthBeforeYear: dateFormat.indexOf('M') < dateFormat.indexOf('Y'),
	}
}

export {
	getLangConfigForVue2DatePicker,
	getWeekSettings,
}
