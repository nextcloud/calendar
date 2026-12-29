/*!
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import type { ConferenceLink, EventDate } from '@/utils/conference.ts'

import axios from '@nextcloud/axios'
import { generateOcsUrl } from '@nextcloud/router'
import { localDateTime } from '@/utils/conference.ts'

export interface ConferenceProvider {
	id: string
	name: string
	iconUrl: string
	/** Whether the user can link existing meetings */
	hasExistingMeetings: boolean
	/** Kinds of meetings to pick from, the default first */
	presets: MeetingPreset[]
}

export interface MeetingPreset {
	id: string
	name: string
	description: string
	visibility: 'public' | 'private' | null
}

export interface ExistingMeeting {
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
 * @param start The event start
 * @param end The event end
 * @param preset The preset id, null for the provider's default
 */
export async function createConference(providerId: string, title: string, start: EventDate | null, end: EventDate | null, preset: string | null): Promise<Conference> {
	const response = await axios.post<Conference>(generateOcsUrl('/calendar/conference/create'), {
		providerId,
		title,
		start: start ? localDateTime(start) : null,
		startTimezone: start?.timezoneId ?? null,
		end: end ? localDateTime(end) : null,
		endTimezone: end?.timezoneId ?? null,
		allDay: start?.isDate ?? false,
		preset,
	})
	return response.data
}

/**
 * List the user's existing meetings at a provider, most recently used first
 *
 * @param providerId The provider id
 */
export async function listExistingMeetings(providerId: string): Promise<ExistingMeeting[]> {
	const response = await axios.get<ExistingMeeting[]>(generateOcsUrl('/calendar/conference/meetings'), {
		params: { providerId },
	})
	return response.data
}

/**
 * Get the links of one of the user's existing meetings
 *
 * @param providerId The provider id
 * @param meetingId The meeting id from {@link listExistingMeetings}
 */
export async function linkExistingMeeting(providerId: string, meetingId: string): Promise<Conference> {
	const response = await axios.post<Conference>(generateOcsUrl('/calendar/conference/link'), {
		providerId,
		meetingId,
	})
	return response.data
}
