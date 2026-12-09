/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import type { ResourceAttendee } from '@/types/editor/resources.ts'

/**
 * Create a room or resource attendee
 *
 * @param email Address of the resource
 * @param props Properties to override
 * @param userType Calendar user type of the attendee property
 * @param scheduleStatus SCHEDULE-STATUS parameter of the attendee property
 */
export function getResource(email: string, props: Partial<ResourceAttendee> = {}, userType = 'ROOM', scheduleStatus: string | null = null): ResourceAttendee {
	return {
		attendeeProperty: {
			userType,
			getParameterFirstValue: (name: string) => (name === 'SCHEDULE-STATUS' ? scheduleStatus : null),
		},
		commonName: null,
		participationStatus: 'NEEDS-ACTION',
		uri: `mailto:${email}`,
		...props,
	}
}
