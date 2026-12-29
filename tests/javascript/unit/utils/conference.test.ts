/*!
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { describe, expect, it, vi } from 'vitest'
import { applyConferenceLink, hasConferenceLink, localDateTime } from '@/utils/conference.ts'

const link = { uri: 'https://join.example.com/meeting/123', label: 'Cisco Meeting Server', features: ['AUDIO', 'VIDEO'] }

/**
 * @param location The location
 * @param description The description
 * @param conferences The event's conferences
 */
function instance(location: string, description: string, conferences: { uri: string }[] = []) {
	return {
		location,
		description,
		eventComponent: {
			addConference: vi.fn(),
			getConferenceList: () => conferences,
			deleteProperty: vi.fn(),
		},
	}
}

describe('utils/conference', () => {
	it('puts the link into an empty location', () => {
		expect(applyConferenceLink(instance(' ', 'Agenda'), link)).toEqual({ location: link.uri })
	})

	it('appends the link to the description when the location is set', () => {
		expect(applyConferenceLink(instance('Room 1', 'Agenda'), link)).toEqual({ description: 'Agenda\r\n\r\n' + link.uri })
		expect(applyConferenceLink(instance('Room 1', ''), link)).toEqual({ description: link.uri })
	})

	it('replaces earlier conferences', () => {
		const earlier = { uri: 'https://cloud.example.com/call/abc' }
		const calendarObjectInstance = instance('', '', [earlier])

		applyConferenceLink(calendarObjectInstance, link)

		expect(calendarObjectInstance.eventComponent.deleteProperty).toHaveBeenCalledWith(earlier)
		expect(calendarObjectInstance.eventComponent.addConference).toHaveBeenCalledWith(link.uri, link.label, link.features)
	})

	it('detects a conference link in location or description', () => {
		expect(hasConferenceLink(instance(link.uri, '', [link]))).toBe(true)
		expect(hasConferenceLink(instance('', 'Join: ' + link.uri, [link]))).toBe(true)
		expect(hasConferenceLink(instance('Room 1', 'Agenda', [link]))).toBe(false)
		expect(hasConferenceLink(instance(link.uri, '', []))).toBe(false)
		expect(hasConferenceLink(null)).toBe(false)
	})
})

describe('localDateTime', () => {
	const date = { year: 2027, month: 1, day: 4, hour: 9, minute: 5, second: 0, timezoneId: 'Europe/Berlin' }

	it('keeps the wall time of timed events', () => {
		expect(localDateTime({ ...date, isDate: false })).toBe('2027-01-04T09:05:00')
	})

	it('drops the time of all-day events', () => {
		expect(localDateTime({ ...date, isDate: true, timezoneId: 'floating' })).toBe('2027-01-04')
	})
})
