/*!
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

export interface ConferenceLink {
	uri: string
	label: string
	features: string[]
}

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
 * Set the link as the event's only conference, and return the new location if it is
 * empty or else the description with the link appended
 *
 * @param calendarObjectInstance The calendar object instance
 * @param link The conference link
 */
export function applyConferenceLink(calendarObjectInstance: CalendarObjectInstance, link: ConferenceLink): { location: string } | { description: string } {
	const eventComponent = calendarObjectInstance.eventComponent
	if (eventComponent?.addConference) {
		for (const conference of [...eventComponent.getConferenceList()]) {
			eventComponent.deleteProperty(conference)
		}

		eventComponent.addConference(link.uri, link.label, link.features)
	}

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
