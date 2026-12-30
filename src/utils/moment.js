/*!
 * SPDX-FileCopyrightText: 2018 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { getCanonicalLocale, getLanguage } from '@nextcloud/l10n'
import moment from '@nextcloud/moment'
import { getWeekSettings } from '@/utils/localization.js'
import logger from '@/utils/logger.js'

/**
 *
 * @return {Promise<string>}
 */
export default async function loadMomentLocalization() {
	const locale = getCanonicalLocale().toLowerCase()
	const language = getLanguage().replace('_', '-').toLowerCase()

	const [realLocale, realLanguage = realLocale] = await Promise.all([
		getLocaleFor(locale),
		locale === language ? undefined : getLocaleFor(language),
	])
	const week = getWeekSettings()
	const data = moment.localeData(realLocale)
	if (realLocale === realLanguage && data.firstDayOfWeek() === week.dow && data.firstDayOfYear() === week.doy) {
		return realLocale
	}

	const name = `nextcloud-calendar-fake-locale-${realLocale}-${realLanguage}-${week.dow}-${week.doy}`
	if (moment.locales().includes(name)) {
		return name
	}
	moment.defineLocale(name, {
		parentLocale: realLanguage,
		longDateFormat: {
			LT: data.longDateFormat('LT'),
			LTS: data.longDateFormat('LTS'),
			L: data.longDateFormat('L'),
			LL: data.longDateFormat('LL'),
			LLL: data.longDateFormat('LLL'),
			LLLL: data.longDateFormat('LLLL'),
			l: data.longDateFormat('l'),
			ll: data.longDateFormat('ll'),
			lll: data.longDateFormat('lll'),
			llll: data.longDateFormat('llll'),
		},
		week,
	})

	return name
}

/**
 * Dynamically loads the requested locale and returns the actually loaded locale
 *
 * @param {string} locale Name of locale to load
 * @return {Promise<string>}
 */
async function getLocaleFor(locale) {
	// IMPORTANT: Keep each '/moment/local/...' string as is. Otherwise, webpack might not bundle
	//            locale data because the contentRegExp fails to detect any files.
	try {
		// default load e.g. en-de
		await import(`moment/locale/${locale}.js`)
		return locale
	// eslint-disable-next-line no-restricted-syntax -- try-catch is used for availibility check
	} catch {
		const splitLocale = locale.split('-')
		try {
			// failure: fallback to first part of locale, which
			// should be language
			locale = splitLocale[0]
			await import(`moment/locale/${locale}.js`)
			return locale
		// eslint-disable-next-line no-restricted-syntax -- try-catch is used for availibility check
		} catch {
			// failure, fallback to english
			logger.debug('Fallback to locale', { locale: 'en' })
			// English is the default locale and doesn't need to imported.
			// It is already included in moment.js.
		}
	}

	return 'en'
}
