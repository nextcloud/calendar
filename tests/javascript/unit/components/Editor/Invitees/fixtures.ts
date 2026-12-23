/*!
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import type { Attendee } from '@/types/editor/invitees.ts'

/**
 * @param email Email address of the attendee
 * @param props Attendee properties to override
 * @param userType Calendar user type of the attendee property
 */
export function getAttendee(email: string, props: Partial<Attendee> = {}, userType = 'INDIVIDUAL'): Attendee {
	return {
		attendeeProperty: {
			userType,
			member: props.member ?? null,
			getParameterFirstValue: () => null,
		},
		commonName: null,
		calendarUserType: userType,
		participationStatus: 'NEEDS-ACTION',
		role: 'REQ-PARTICIPANT',
		rsvp: true,
		uri: `mailto:${email}`,
		member: null,
		language: null,
		...props,
	}
}
