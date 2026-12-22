/*!
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import type { ConferenceLink } from '@/utils/conference.ts'

import axios from '@nextcloud/axios'
import { generateOcsUrl } from '@nextcloud/router'

export interface ConferenceProvider {
	id: string
	name: string
	iconUrl: string
	/** Whether the user can link existing meetings */
	hasRooms: boolean
}

export interface ConferenceRoom {
	id: string
	name: string
}

export interface Conference {
	providerId: string
	id: string
	links: ConferenceLink[]
}

/**
 * Create a conference for an event
 *
 * @param providerId The provider id
 * @param title The event title
 * @param start The event start as Unix timestamp
 * @param end The event end as Unix timestamp
 */
export async function createConference(providerId: string, title: string, start: number | null, end: number | null): Promise<Conference> {
	const response = await axios.post<Conference>(generateOcsUrl('/calendar/conference/create'), {
		providerId,
		title,
		start,
		end,
	})
	return response.data
}

/**
 * List the user's existing meetings at a provider, most recently used first
 *
 * @param providerId The provider id
 */
export async function listConferenceRooms(providerId: string): Promise<ConferenceRoom[]> {
	const response = await axios.get<ConferenceRoom[]>(generateOcsUrl('/calendar/conference/rooms'), {
		params: { providerId },
	})
	return response.data
}

/**
 * Get the links of one of the user's existing meetings
 *
 * @param providerId The provider id
 * @param roomId The meeting id from {@link listConferenceRooms}
 */
export async function linkConferenceRoom(providerId: string, roomId: string): Promise<Conference> {
	const response = await axios.post<Conference>(generateOcsUrl('/calendar/conference/link'), {
		providerId,
		roomId,
	})
	return response.data
}
