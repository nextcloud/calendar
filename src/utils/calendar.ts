/*!
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import type { CalendarInterface } from '@/types/calendar.ts'

import logger from '@/utils/logger.js'

const DECK_CALENDAR_URL_FRAGMENT = 'app-generated--deck--board'

/**
 * Check if a calendar belongs to the Deck app.
 *
 * @param calendar - The calendar to check
 * @return True if the calendar belongs to the Deck app
 */
export function isDeckCalendar(calendar: Pick<CalendarInterface, 'url'>): boolean {
	return calendar.url.includes(DECK_CALENDAR_URL_FRAGMENT)
}

/**
 * Decode a url path segment by segment
 *
 * @param url - The url to decode
 * @return The decoded path
 */
function getDecodedPath(url: string): string {
	return url.split('/').map((segment) => {
		try {
			return decodeURIComponent(segment)
		} catch (error) {
			logger.debug('Could not decode url path segment', { segment, error })
			return segment
		}
	}).join('/')
}

/**
 * Find a calendar by its url, regardless of how the url is percent-encoded
 *
 * @param calendars - The calendars to search
 * @param url - The url of the calendar
 * @return The matching calendar, if any
 */
export function findCalendarByUrl<T extends Pick<CalendarInterface, 'url'>>(calendars: T[], url: string): T | undefined {
	const decodedUrl = getDecodedPath(url)
	return calendars.find((calendar) => getDecodedPath(calendar.url) === decodedUrl)
}
