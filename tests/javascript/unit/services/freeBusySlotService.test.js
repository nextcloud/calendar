/*!
 * SPDX-FileCopyrightText: 2024 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { AttendeeProperty } from '@nextcloud/calendar-js'
import freeBusyResourceEventSourceFunction from '@/fullcalendar/eventSources/freeBusyResourceEventSourceFunction.js'
import { findSchedulingOutbox } from '@/services/caldavService.js'
import { getBusySlots, getFirstFreeSlot } from '@/services/freeBusySlotService.js'

vi.mock('@/services/caldavService.js', () => ({ findSchedulingOutbox: vi.fn() }))
vi.mock('@/fullcalendar/eventSources/freeBusyResourceEventSourceFunction.js', () => ({ default: vi.fn(() => []) }))

describe('services/freeBusySlotService test suite', () => {
	it('should fetch the busy slots of all attendees in one request and name them after their attendee', async () => {
		const organizer = new AttendeeProperty('ORGANIZER', 'mailto:me@example.com')
		const organizerAsAttendee = new AttendeeProperty('ATTENDEE', 'mailto:me@example.com')
		organizerAsAttendee.commonName = 'Me'
		const alice = new AttendeeProperty('ATTENDEE', 'mailto:alice@example.com')
		alice.commonName = 'Alice'
		const freeBusyRequest = vi.fn().mockResolvedValue({
			'mailto:Alice@example.com': { calendarData: 'alice-data', success: true },
			'mailto:me@example.com': { calendarData: 'me-data', success: true },
		})
		findSchedulingOutbox.mockResolvedValue({ freeBusyRequest })

		await getBusySlots(organizer, [alice, organizerAsAttendee], new Date('2024-01-02T00:00:00Z'), new Date('2024-01-09T00:00:00Z'), 'UTC', false)

		expect(freeBusyRequest).toHaveBeenCalledTimes(1)
		const request = freeBusyRequest.mock.calls[0][0]
		expect(request).toContain('ATTENDEE;CN=Alice:mailto:alice@example.com')
		expect(request).toContain('ATTENDEE;CN=Me:mailto:me@example.com')
		expect(freeBusyResourceEventSourceFunction).toHaveBeenCalledWith('mailto:Alice@example.com', 'alice-data', true, expect.anything(), expect.anything(), expect.anything(), 'Alice', false)
		expect(freeBusyResourceEventSourceFunction).toHaveBeenCalledWith('mailto:me@example.com', 'me-data', true, expect.anything(), expect.anything(), expect.anything(), 'Me', true)
	})

	it('should return the first rounded slot after blocking event end', () => {
		const events = [
			{
				start: '2024-01-01T09:00:00Z',
				end: '2024-01-01T10:00:00Z',
			},
		]

		const start = new Date('2024-01-01T08:30:00Z')
		const end = new Date('2024-01-01T09:30:00Z')

		const result = getFirstFreeSlot(start, end, events)

		expect(result[0].start).toEqual(new Date('2024-01-01T10:15:00Z'))
		expect(result[0].end).toEqual(new Date('2024-01-01T11:15:00Z'))
	})

	it('should return the same amount of suggested slots as events plus one if first blocking event starts after searched time', () => {
		// First blocking event starts after the searched time
		const events = [
			{
				start: '2024-01-01T09:00:00Z',
				end: '2024-01-01T10:00:00Z',
			},
			{
				start: '2024-01-01T12:00:00Z',
				end: '2024-01-01T14:00:00Z',
			},
			{
				start: '2024-01-02T18:00:00Z',
				end: '2024-01-02T19:00:00Z',
			},
		]

		const start = new Date('2024-01-01T08:00:00Z')
		const end = new Date('2024-01-01T08:45:00Z')

		const result = getFirstFreeSlot(start, end, events)

		expect(result.length).toEqual(events.length + 1)

		expect(result[3].start).toEqual(new Date('2024-01-02T19:15:00Z'))
		expect(result[3].end).toEqual(new Date('2024-01-02T20:00:00Z'))
	})

	it('should return the same amount of suggested slots as events if first blocking event conflicts with searched time', () => {
		// First blocking event starts before the searched time
		const events = [
			{
				start: '2023-12-31T09:00:00Z',
				end: '2024-01-01T10:00:00Z',
			},
			{
				start: '2024-01-01T12:00:00Z',
				end: '2024-01-01T14:00:00Z',
			},
			{
				start: '2024-01-02T18:00:00Z',
				end: '2024-01-02T19:00:00Z',
			},
		]

		const start = new Date('2024-01-01T08:00:00Z')
		const end = new Date('2024-01-01T08:45:00Z')

		const result = getFirstFreeSlot(start, end, events)

		expect(result.length).toEqual(events.length)

		expect(result[2].start).toEqual(new Date('2024-01-02T19:15:00Z'))
		expect(result[2].end).toEqual(new Date('2024-01-02T20:00:00Z'))
	})

	it('should not give slots between events if the difference is smaller than the searched time duration', () => {
		// First blocking event starts before the searched time
		const events = [
			{
				start: '2024-01-01T12:00:00Z',
				end: '2024-01-01T14:00:00Z',
			},
			{
				start: '2024-01-01T15:30:00Z',
				end: '2024-01-01T16:00:00Z',
			},
		]

		const start = new Date('2024-01-01T11:00:00Z')
		const end = new Date('2024-01-01T12:45:00Z')

		const result = getFirstFreeSlot(start, end, events)

		expect(result[0].start).toEqual(new Date('2024-01-01T16:15:00Z'))
	})
})
