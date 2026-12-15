// SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

import type { CalendarAttendee } from '@/types/calendar.ts'
import type { BasePrincipalProperties } from '@/types/models/principal.ts'

/**
 * Attendee or organizer object as created by `src/models/attendee.js`
 */
export interface FreeBusyAttendee {
	attendeeProperty: CalendarAttendee
	commonName: string | null
	/** The calendar address, usually with a `mailto:` prefix */
	uri: string
	role: string
}

/**
 * Room principal whose availability is shown by `RoomAvailabilityModal`
 */
export type FreeBusyRoom = Pick<BasePrincipalProperties, 'displayname' | 'emailAddress' | 'calendarUserType'>

/**
 * Free time slot suggested by `getFirstFreeSlot()` in `src/services/freeBusySlotService.js`
 */
export interface FreeSlot {
	start: Date
	end: Date
	/** Localized start, shown in the list of suggestions */
	displayStart?: string
}
