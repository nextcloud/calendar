/**
 * SPDX-FileCopyrightText: 2019 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
import { createPinia, setActivePinia } from 'pinia'
import { toRaw } from 'vue'
import useCalendarObjectsStore from '@/store/calendarObjects.js'
import useCalendarsStore from '@/store/calendars.js'
import useFetchedTimeRangesStore from '@/store/fetchedTimeRanges.js'

describe('store/calendarObjects test suite', () => {
	beforeEach(() => {
		setActivePinia(createPinia())
	})

	describe('deleteCalendarObject', () => {
		const createStoredEvent = () => {
			const store = useCalendarObjectsStore()
			const calendarsStore = useCalendarsStore()
			const fetchedTimeRangesStore = useFetchedTimeRangesStore()
			const calendarObject = {
				id: 'event-1',
				calendarId: 'calendar-1',
				existsOnServer: true,
				dav: { delete: vi.fn().mockResolvedValue() },
			}
			store.calendarObjects = { 'event-1': calendarObject, 'event-2': { id: 'event-2' } }
			calendarsStore.addCalendarMutation({ calendar: { id: 'calendar-1' } })
			calendarsStore.calendarsById['calendar-1'].calendarObjects = ['event-1', 'event-2']
			for (const from of [0, 10]) {
				fetchedTimeRangesStore.addTimeRange({
					calendarId: 'calendar-1',
					from,
					to: from + 10,
					lastFetched: 0,
					calendarObjectIds: ['event-1', 'event-2'],
				})
			}
			return { store, calendarsStore, fetchedTimeRangesStore, calendarObject }
		}

		it('evicts a stale event without deleting it on the server', () => {
			const { store, calendarsStore, fetchedTimeRangesStore, calendarObject } = createStoredEvent()

			store.removeCalendarObjectFromStore({ calendarObject })

			expect(calendarObject.dav.delete).not.toHaveBeenCalled()
			expect(store.getCalendarObjectById('event-1')).toBeUndefined()
			expect(store.getCalendarObjectById('event-2')).toEqual({ id: 'event-2' })
			expect(calendarsStore.calendarsById['calendar-1'].calendarObjects).toEqual(['event-2'])
			expect(fetchedTimeRangesStore.fetchedTimeRanges.map((range) => range.calendarObjectIds)).toEqual([['event-2'], ['event-2']])
			expect(store.modificationCount).toBe(1)
		})

		it.each([undefined, 404])('removes the event from all local caches after deletion returns %s', async (status) => {
			const { store, calendarsStore, fetchedTimeRangesStore, calendarObject } = createStoredEvent()
			if (status !== undefined) {
				calendarObject.dav.delete.mockRejectedValue({ status })
			}

			await store.deleteCalendarObject({ calendarObject })

			expect(calendarObject.dav.delete).toHaveBeenCalledOnce()
			expect(store.getCalendarObjectById('event-1')).toBeUndefined()
			expect(store.getCalendarObjectById('event-2')).toEqual({ id: 'event-2' })
			expect(calendarsStore.calendarsById['calendar-1'].calendarObjects).toEqual(['event-2'])
			expect(fetchedTimeRangesStore.fetchedTimeRanges.map((range) => range.calendarObjectIds)).toEqual([['event-2'], ['event-2']])
			expect(store.modificationCount).toBe(1)
		})

		it.each([403, 412, 500, -1])('preserves the event and propagates a deletion failure with status %s', async (status) => {
			const { store, calendarsStore, fetchedTimeRangesStore, calendarObject } = createStoredEvent()
			const error = { status }
			calendarObject.dav.delete.mockRejectedValue(error)

			await expect(store.deleteCalendarObject({ calendarObject })).rejects.toBe(error)

			expect(store.getCalendarObjectById('event-1')).toBeDefined()
			expect(calendarsStore.calendarsById['calendar-1'].calendarObjects).toEqual(['event-1', 'event-2'])
			expect(fetchedTimeRangesStore.fetchedTimeRanges.map((range) => range.calendarObjectIds)).toEqual([['event-1', 'event-2'], ['event-1', 'event-2']])
			expect(store.modificationCount).toBe(0)
		})

		it('removes an unsaved event without contacting the server', async () => {
			const { store, calendarsStore, calendarObject } = createStoredEvent()
			calendarObject.existsOnServer = false

			await store.deleteCalendarObject({ calendarObject })

			expect(calendarObject.dav.delete).not.toHaveBeenCalled()
			expect(store.getCalendarObjectById('event-1')).toBeUndefined()
			expect(calendarsStore.calendarsById['calendar-1'].calendarObjects).toEqual(['event-2'])
		})
	})

	describe('appendOrUpdateCalendarObjectsMutation', () => {
		const makeObject = (id, etag, tag) => ({
			id,
			dav: { etag },
			calendarComponent: {},
			_tag: tag,
		})

		it('appends a calendar-object that is not in the store yet', () => {
			const store = useCalendarObjectsStore()
			const obj = makeObject('a', '"v1"', 'first')

			store.appendOrUpdateCalendarObjectsMutation({ calendarObjects: [obj] })

			expect(store.calendarObjects.a._tag).toBe('first')
			expect(toRaw(store.calendarObjects.a)).toBe(obj)
		})

		it('keeps the existing instance when the ETag is unchanged (no detach)', () => {
			const store = useCalendarObjectsStore()
			const original = makeObject('a', '"v1"', 'original')
			store.appendOrUpdateCalendarObjectsMutation({ calendarObjects: [original] })

			const incoming = makeObject('a', '"v1"', 'incoming')
			store.appendOrUpdateCalendarObjectsMutation({ calendarObjects: [incoming] })

			// Identity must be preserved: the original instance is kept so references
			// held elsewhere (e.g. the open editor) stay attached. See #8367.
			expect(store.calendarObjects.a._tag).toBe('original')
			expect(toRaw(store.calendarObjects.a)).toBe(original)
		})

		it('replaces the instance when the ETag changed', () => {
			const store = useCalendarObjectsStore()
			const original = makeObject('a', '"v1"', 'original')
			store.appendOrUpdateCalendarObjectsMutation({ calendarObjects: [original] })

			const incoming = makeObject('a', '"v2"', 'updated')
			store.appendOrUpdateCalendarObjectsMutation({ calendarObjects: [incoming] })

			expect(store.calendarObjects.a._tag).toBe('updated')
			expect(toRaw(store.calendarObjects.a)).toBe(incoming)
		})
	})
})
