/**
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

const SHARED_CALENDAR_URI_SEPARATOR = '_shared_by_'

/**
 * Split a url path into its decoded segments
 *
 * @param url - The url to split
 * @return The decoded, non-empty path segments
 */
function getDecodedPathSegments(url: string): string[] {
	return url.split('/').filter(Boolean).map((segment) => {
		try {
			return decodeURIComponent(segment)
		} catch (error) {
			logger.debug('Could not decode url path segment', { segment, error })
			return segment
		}
	})
}

/**
 * Find the calendar a private calendar link refers to.
 *
 * A private link contains the DAV path in the home of the user who copied it,
 * other users have the same calendar as "<uri>_shared_by_<owner>" in their own home.
 *
 * @param calendars - The calendars of the current user
 * @param url - The DAV path of the referenced calendar
 * @return The matching calendar, if the current user has access to it
 */
export function findCalendarByReferenceUrl<T extends Pick<CalendarInterface, 'url' | 'owner'>>(calendars: T[], url: string): T | undefined {
	const exactMatch = calendars.find((calendar) => calendar.url === url)
	if (exactMatch) {
		return exactMatch
	}

	const [linkUserId, linkUri] = getDecodedPathSegments(url).slice(-2)
	return calendars.find((calendar) => {
		const ownerId = getDecodedPathSegments(calendar.owner).at(-1)
		if (!ownerId) {
			return false
		}

		const sharedSuffix = SHARED_CALENDAR_URI_SEPARATOR + ownerId
		const uri = getDecodedPathSegments(calendar.url).at(-1) ?? ''
		const ownerUri = uri.endsWith(sharedSuffix) ? uri.slice(0, -sharedSuffix.length) : uri

		return (linkUserId === ownerId && linkUri === ownerUri)
			|| linkUri === ownerUri + sharedSuffix
	})
}
