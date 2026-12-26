// SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Attendee object as created by `getDefaultAttendeeObject()` in `src/models/attendee.js`.
 * The organizer of an event uses the same shape.
 */
export interface Attendee {
	/** The calendar-js attendee property */
	attendeeProperty: {
		userType: string
		member?: string | null
		getParameterFirstValue(name: string): string | null
	}
	commonName: string | null
	calendarUserType: string
	participationStatus: string
	role: string
	rsvp: boolean
	/** The calendar address, usually with a `mailto:` prefix */
	uri: string | null
	/** Comma separated addresses of the groups the attendee is a member of */
	member: string | null
	/** The language code overriding the language of this attendee's invitation emails */
	language: string | null
	/** Invited members of a group attendee, set by `InviteesList` */
	members?: Attendee[]
}

/**
 * A result of the attendee search, emitted by `InviteesListSearch` to add an attendee
 */
export interface AttendeeSearchResult {
	commonName: string
	email: string
	calendarUserType: string
	isUser?: boolean
	avatar?: string | null
	language?: string | null
	timezoneId?: string | null
	hasMultipleEMails?: boolean
	dropdownName?: string
	subtitle?: string
	type?: 'circle' | 'contactsgroup'
	/** Id of a circle */
	id?: string
	/** Comma separated addresses of the groups the attendee is a member of */
	member?: string | null
	/** Unique id to keep the avatars in the result list reactive */
	uid?: string
}

/**
 * A user who can be made the organizer of an event
 */
export interface OrganizerOption {
	id: string
	label: string
	address: string
}
