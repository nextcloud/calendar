/*!
 * SPDX-FileCopyrightText: 2019 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { createPinia, setActivePinia } from 'pinia'
import useCalendarObjectsStore from '@/store/calendarObjects.js'
import useCalendarsStore from '@/store/calendars.js'
import useFetchedTimeRangesStore from '@/store/fetchedTimeRanges.js'

describe('store/calendars test suite', () => {
	beforeEach(() => {
		setActivePinia(createPinia())
	})

	it.each([
		['event-1', ['event-2', 'event-3']],
		['event-2', ['event-1', 'event-3']],
		['event-3', ['event-1', 'event-2']],
		['missing', ['event-1', 'event-2', 'event-3']],
	])('removes only the requested calendar object (%s)', (calendarObjectId, expected) => {
		const store = useCalendarsStore()
		store.addCalendarMutation({ calendar: { id: 'calendar-1' } })
		store.calendarsById['calendar-1'].calendarObjects = ['event-1', 'event-2', 'event-3']

		store.deleteCalendarObjectFromCalendarMutation({ calendar: { id: 'calendar-1' }, calendarObjectId })

		expect(store.calendarsById['calendar-1'].calendarObjects).toEqual(expected)
	})

	it('fetches the server copy after evicting an edited event and syncing its calendar', async () => {
		const store = useCalendarsStore()
		const calendarObjectsStore = useCalendarObjectsStore()
		const fetchedTimeRangesStore = useFetchedTimeRangesStore()
		const url = '/calendars/user/personal/event.ics'
		const calendarId = btoa('/calendars/user/personal/')
		const objectId = btoa(url)
		const dav = {
			url,
			data: 'BEGIN:VCALENDAR\r\nVERSION:2.0\r\nBEGIN:VEVENT\r\nUID:event-1\r\nDTSTART:20261217T120000Z\r\nDTEND:20261217T130000Z\r\nSUMMARY:Server title\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n',
		}
		const calendar = { id: calendarId, dav: { syncToken: 'new-token', find: vi.fn().mockResolvedValue(dav) } }
		store.addCalendarMutation({ calendar })
		const staleObject = { id: objectId, calendarId, title: 'Unsaved title' }
		calendarObjectsStore.calendarObjects[objectId] = staleObject
		store.calendarsById[calendarId].calendarObjects = [objectId]
		fetchedTimeRangesStore.addTimeRange({ calendarId, from: 0, to: 10, lastFetched: 0, calendarObjectIds: [objectId] })

		calendarObjectsStore.removeCalendarObjectFromStore({ calendarObject: staleObject })
		store.syncCalendar({ calendar })
		const freshObject = await store.getEventByObjectId({ objectId })

		expect(fetchedTimeRangesStore.getAllTimeRangesForCalendar(calendarId)).toEqual([])
		expect(calendar.dav.find).toHaveBeenCalledExactlyOnceWith('event.ics')
		expect(freshObject.dav.data).toContain('SUMMARY:Server title')
		expect(freshObject).not.toBe(staleObject)
		expect(calendarObjectsStore.getCalendarObjectById(objectId)).toEqual(freshObject)
	})

	it('should provide a getter for all writable calendars sorted', () => {
		const calendarsStore = useCalendarsStore()
		const calendarOrderLast = {
			id: '1',
			order: 2,
			supportsEvents: false,
			supportsJournals: true,
			canCreateObject: true,
		}
		const calendarReadOnly = {
			id: '2',
			supportsEvents: true,
		}
		const calendarOrderFirst = {
			id: '3',
			order: 1,
			supportsEvents: true,
			supportsJournals: false,
			canCreateObject: true,
		}
		calendarsStore.addCalendarMutation({ calendar: calendarOrderLast })
		calendarsStore.addCalendarMutation({ calendar: calendarReadOnly })
		calendarsStore.addCalendarMutation({ calendar: calendarOrderFirst })

		const writableCalendars = calendarsStore.sortedWritableCalendarsEvenWithoutSupportForEvents
		expect(writableCalendars).toMatchObject([calendarOrderFirst, calendarOrderLast])
	})

	it('treats calendars without object permissions as read-only', () => {
		const calendarsStore = useCalendarsStore()
		const own = { id: 'own', order: 0, supportsEvents: true, canCreateObject: true, canModifyObject: true, canDeleteObject: true }
		const writableShare = { id: 'writable-share', order: 1, supportsEvents: true, isSharedWithMe: true, canCreateObject: true, canModifyObject: true, canDeleteObject: true }
		const readOnlyShare = { id: 'read-only-share', order: 2, supportsEvents: true, isSharedWithMe: true }
		const subscription = { id: 'subscription', order: 3, supportsEvents: true }
		const tasks = { id: 'tasks', order: 4, supportsEvents: false, canCreateObject: true }
		for (const calendar of [own, writableShare, readOnlyShare, subscription, tasks]) {
			calendarsStore.addCalendarMutation({ calendar })
		}

		const ids = (calendars) => calendars.map((calendar) => calendar.id)
		expect(ids(calendarsStore.sortedCalendars)).toEqual(['own', 'writable-share'])
		expect(ids(calendarsStore.ownSortedCalendars)).toEqual(['own'])
		expect(ids(calendarsStore.sortedWritableCalendarsEvenWithoutSupportForEvents)).toEqual(['own', 'writable-share', 'tasks'])
		expect(ids(calendarsStore.sortedReadOnlyCalendars)).toEqual(['read-only-share', 'subscription'])
	})
})
