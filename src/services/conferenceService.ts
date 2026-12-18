/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import type { ConferenceLink } from '@/utils/conference.ts'

import axios from '@nextcloud/axios'
import { generateOcsUrl } from '@nextcloud/router'
import { isAtLeastVersion } from '@/utils/nextcloudVersion'

export interface ConferenceProvider {
	id: string
	name: string
}

export interface Conference {
	providerId: string
	id: string
	links: ConferenceLink[]
}

/**
 * List the conference providers available to the current user
 */
export async function listConferenceProviders(): Promise<ConferenceProvider[]> {
	if (!isAtLeastVersion(36)) {
		return []
	}

	const response = await axios.get<ConferenceProvider[]>(generateOcsUrl('/calendar/conference/providers'))
	return response.data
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
