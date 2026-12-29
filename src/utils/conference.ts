/*!
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

/** Fields of a calendar-js DateTimeValue */
export interface EventDate {
	year: number
	month: number
	day: number
	hour: number
	minute: number
	second: number
	isDate: boolean
	timezoneId: string | null
}

/**
 * Local date and time of an event date, without time zone
 *
 * @param date The event date
 * @return Y-m-d for all-day dates, else Y-m-dTH:i:s
 */
export function localDateTime(date: EventDate): string {
	const pad = (value: number, length = 2) => String(value).padStart(length, '0')
	const day = `${pad(date.year, 4)}-${pad(date.month)}-${pad(date.day)}`
	return date.isDate ? day : `${day}T${pad(date.hour)}:${pad(date.minute)}:${pad(date.second)}`
}

export interface ConferenceLink {
	uri: string
	label: string
	features: string[]
}

export type ConferenceLinks = [ConferenceLink, ...ConferenceLink[]]

interface CalendarObjectInstance {
	location?: string | null
	description?: string | null
	eventComponent?: {
		addConference?: (uri: string, label?: string | null, features?: string[] | null) => unknown
		getConferenceList: () => { uri: string }[]
		deleteProperty: (property: unknown) => void
	}
}

/**
 * Whether the location or the description contains the link of one of the event's conferences
 *
 * @param calendarObjectInstance The calendar object instance
 */
export function hasConferenceLink(calendarObjectInstance: CalendarObjectInstance | null | undefined): boolean {
	const text = (calendarObjectInstance?.location ?? '') + (calendarObjectInstance?.description ?? '')
	return calendarObjectInstance?.eventComponent?.getConferenceList().some((conference) => text.includes(conference.uri)) ?? false
}

/**
 * Set the links as the event's only conference, and return the new location if it is
 * empty or else the description with the first link appended
 *
 * @param calendarObjectInstance The calendar object instance
 * @param links The links of one meeting, the one to show first
 */
export function applyConferenceLinks(calendarObjectInstance: CalendarObjectInstance, links: ConferenceLinks): { location: string } | { description: string } {
	const eventComponent = calendarObjectInstance.eventComponent
	if (eventComponent?.addConference) {
		for (const conference of [...eventComponent.getConferenceList()]) {
			eventComponent.deleteProperty(conference)
		}

		for (const link of links) {
			eventComponent.addConference(link.uri, link.label, link.features)
		}
	}

	const [link] = links

	if ((calendarObjectInstance.location ?? '').trim() === '') {
		return { location: link.uri }
	}

	const NEW_LINE = '\r\n'
	return {
		description: calendarObjectInstance.description
			? calendarObjectInstance.description + NEW_LINE + NEW_LINE + link.uri
			: link.uri,
	}
}
