// SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Predicted booking outcome of a resource, see `ResourceList`
 */
export type ResourceAvailability = 'checking' | 'available' | 'unavailable'

/**
 * Room or resource attendee of an event, as created by `getDefaultAttendeeObject()` in `src/models/attendee.js`
 */
export interface ResourceAttendee {
	/** The calendar-js attendee property */
	attendeeProperty: {
		userType: string
		getParameterFirstValue(name: string): string | null
	}
	commonName: string | null
	participationStatus: string
	/** The calendar address, usually with a `mailto:` prefix */
	uri: string | null
}

/**
 * A room or resource that can be added to an event: a search result or a suggested room
 */
export interface ResourceOption {
	commonName: string | null
	email: string
	calendarUserType: string
	displayName: string
	isAvailable: boolean
	roomAddress?: string | null
	/** Seating capacity and address, shown below the name of a search result */
	subLine?: string
	/** Same as email, set on suggested rooms so they can be shown by `ResourceListItem` */
	uri?: string
	language?: string | null
	timezoneId?: string | null
}

/**
 * Principal as returned by a principal property search of the cdav library
 */
export interface DavPrincipalSearchResult {
	displayname: string | null
	email: string | null
	calendarUserType: string
	roomSeatingCapacity?: number | null
	roomType?: string | null
	/** Comma separated list of features */
	roomFeatures?: string | null
	roomAddress?: string | null
}
