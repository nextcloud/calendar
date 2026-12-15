/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import type { FreeBusyAttendee } from '@/types/editor/freeBusy.ts'

import { defineComponent, h } from 'vue'

/**
 * Create an attendee object
 *
 * @param email Address of the attendee
 * @param commonName Name of the attendee
 * @param role Role of the attendee
 */
export function getAttendee(email: string, commonName: string | null = null, role = 'REQ-PARTICIPANT'): FreeBusyAttendee {
	return {
		attendeeProperty: { email: `mailto:${email}`, commonName: commonName ?? undefined, userType: 'INDIVIDUAL' },
		commonName,
		uri: `mailto:${email}`,
		role,
	}
}

/**
 * Create a fake FullCalendar API and a component that exposes it like FullCalendar does
 */
export function createFullCalendarStub() {
	const selectedSlot = {
		setDates: vi.fn(),
		setStart: vi.fn(),
		setEnd: vi.fn(),
	}
	const api = {
		addEvent: vi.fn(),
		getEventById: vi.fn(() => selectedSlot),
		changeView: vi.fn(),
		today: vi.fn(),
		prev: vi.fn(),
		next: vi.fn(),
		gotoDate: vi.fn(),
		getDate: vi.fn(() => new Date()),
		updateSize: vi.fn(),
		scrollToTime: vi.fn(),
		view: { activeStart: new Date(2026, 10, 16), activeEnd: new Date(2026, 10, 23) },
	}
	const component = defineComponent({
		name: 'FullCalendar',
		props: {
			options: {
				type: Object,
				required: true,
			},
		},

		setup(_, { expose }) {
			expose({ getApi: () => api })
			return () => h('div')
		},
	})

	return { api, selectedSlot, component }
}
