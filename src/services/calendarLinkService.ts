/*!
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import type { CalendarInterface } from '@/types/calendar.ts'

import axios from '@nextcloud/axios'
import { generateUrl, getBaseUrl } from '@nextcloud/router'
import { mapDavCollectionToCalendar } from '@/models/calendar.js'
import { findPublicCalendarsByTokens } from '@/services/caldavService.js'
import { resolveReference } from '@/services/referenceService.ts'
import { findCalendarByUrl } from '@/utils/calendar.ts'

export interface CalendarLink {
	/** The CalDAV URL of the calendar in the calendar home of the current user */
	url: string
	/** The link to the calendar that is the same for its owner and all sharees */
	link: string
}

/**
 * Fetch the links of the calendars of the current user. Calendars that can't be linked, like subscriptions, are left out.
 */
export async function fetchCalendarLinks(): Promise<CalendarLink[]> {
	const response = await axios.get<CalendarLink[]>(generateUrl('/apps/calendar/v1/calendars/links'))
	return response.data
}

/**
 * Find the calendar a link points to.
 *
 * @param link The link to a calendar, also a CalDAV or public link
 * @param calendars The calendars of the current user that can be embedded
 * @return One of the given calendars or a public calendar, null if there is none for this link
 */
export async function findLinkedCalendar(link: string, calendars: CalendarInterface[]): Promise<CalendarInterface | null> {
	// Only calendars of this Nextcloud can be embedded
	if (!link.startsWith(`${getBaseUrl()}/`)) {
		return null
	}

	const reference = await resolveReference(link)
	if (reference?.richObjectType !== 'calendar_widget') {
		return null
	}

	const { url, token } = reference.richObject as { url: string, token?: string }
	if (token) {
		const [calendar] = await findPublicCalendarsByTokens([token])
		return calendar ? mapDavCollectionToCalendar(calendar) : null
	}

	return findCalendarByUrl(calendars, url) ?? null
}
