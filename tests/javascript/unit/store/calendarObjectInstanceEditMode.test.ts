/*!
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { getParserManager } from '@nextcloud/calendar-js'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { markRaw } from 'vue'
import { mapEventComponentToEventObject } from '@/models/event.js'
import useCalendarObjectInstanceStore from '@/store/calendarObjectInstance.js'
import useCalendarObjectsStore from '@/store/calendarObjects.js'
import useCalendarsStore from '@/store/calendars.js'
import { getObjectAtRecurrenceId } from '@/utils/calendarObject.js'

vi.mock('@/models/event.js')
vi.mock('@/services/talkService')

// Weekly series of five occurrences starting 2026-09-07 10:00 UTC,
// whose third occurrence (2026-09-21) was moved to 12:00
const SERIES_ICS = [
	'BEGIN:VCALENDAR',
	'VERSION:2.0',
	'PRODID:-//Nextcloud Tests//calendar-js//EN',
	'BEGIN:VEVENT',
	'UID:edit-mode-test',
	'DTSTART:20260907T100000Z',
	'DTEND:20260907T110000Z',
	'DTSTAMP:20260901T000000Z',
	'SUMMARY:Series',
	'RRULE:FREQ=WEEKLY;COUNT=5',
	'END:VEVENT',
	'BEGIN:VEVENT',
	'UID:edit-mode-test',
	'RECURRENCE-ID:20260921T100000Z',
	'DTSTART:20260921T120000Z',
	'DTEND:20260921T130000Z',
	'DTSTAMP:20260901T000000Z',
	'SUMMARY:Moved occurrence',
	'END:VEVENT',
	'END:VCALENDAR',
].join('\r\n')

const FIRST_OCCURRENCE = Date.UTC(2026, 8, 7, 10) / 1000
const SECOND_OCCURRENCE = Date.UTC(2026, 8, 14, 10) / 1000
const EXCEPTION_OCCURRENCE = Date.UTC(2026, 8, 21, 10) / 1000
const FOURTH_OCCURRENCE = Date.UTC(2026, 8, 28, 10) / 1000

const notAttendee = { isReadOnly: false, isViewedByAttendee: false }

/**
 * @return The parsed calendar-object model
 */
function parseCalendarObject() {
	const parser = getParserManager().getParserForFileType('text/calendar')
	parser.parse(SERIES_ICS)
	return {
		id: 'object-1',
		calendarId: 'personal',
		existsOnServer: true,
		calendarComponent: markRaw(parser.getItemIterator().next().value),
	}
}

/**
 * Opens the occurrence at the given recurrence-id the same way the editor does
 *
 * @param recurrenceId Recurrence-id of the occurrence (unix time)
 */
function openOccurrence(recurrenceId: number) {
	const store = useCalendarObjectInstanceStore()
	const calendarObject = parseCalendarObject()
	const eventComponent = getObjectAtRecurrenceId(calendarObject, new Date(recurrenceId * 1000))
	store.setCalendarObjectInstanceForExistingEvent({
		calendarObject,
		calendarObjectInstance: { eventComponent },
		objectId: calendarObject.id,
		recurrenceId,
	})
	return { store, calendarObject }
}

/**
 * Stores the calendar-object as fetched from the server, so it can be reset to its server state
 *
 * @param calendarObject Calendar-object model
 */
function registerAsFetched(calendarObject) {
	calendarObject.dav = { data: SERIES_ICS }
	useCalendarObjectsStore().calendarObjects[calendarObject.id] = calendarObject
}

/**
 * Starts editing the series from its second occurrence and renames it without saving
 *
 * @return The store and the calendar-object
 */
function renameSeriesWithoutSaving() {
	const { store, calendarObject } = openOccurrence(SECOND_OCCURRENCE)
	registerAsFetched(calendarObject)
	store.beginEdit({ mode: 'series', ...notAttendee })
	store.calendarObjectInstance.eventComponent.title = 'Unsaved title'
	return { store, calendarObject }
}

/**
 * @param calendarObject Calendar-object model
 * @return The title of the base component of the series
 */
function getSeriesTitle(calendarObject) {
	return getComponents(calendarObject).find((component) => !component.hasProperty('RECURRENCE-ID')).title
}

/**
 * @param calendarObject Calendar-object model
 * @return All VEVENT components of the calendar-object
 */
function getComponents(calendarObject) {
	return [...calendarObject.calendarComponent.getComponentIterator()]
}

describe('store/calendarObjectInstance edit modes', () => {
	let calendarObjectsStore

	beforeEach(() => {
		setActivePinia(createPinia())
		vi.mocked(mapEventComponentToEventObject).mockReset().mockImplementation((eventComponent) => ({ eventComponent }))

		calendarObjectsStore = useCalendarObjectsStore()
		vi.spyOn(calendarObjectsStore, 'updateCalendarObject').mockResolvedValue()
		vi.spyOn(calendarObjectsStore, 'createCalendarObjectFromFork').mockResolvedValue()
		vi.spyOn(calendarObjectsStore, 'moveCalendarObject').mockResolvedValue()
		vi.spyOn(calendarObjectsStore, 'deleteCalendarObject').mockResolvedValue()
	})

	describe('getAllowedEditModes', () => {
		it.each([
			[FIRST_OCCURRENCE, ['occurrence', 'series']],
			[SECOND_OCCURRENCE, ['occurrence', 'future', 'series']],
			[EXCEPTION_OCCURRENCE, ['occurrence', 'series']],
		])('allows the expected modes for the occurrence at %i', (recurrenceId, expected) => {
			const { store } = openOccurrence(recurrenceId)

			expect(store.getAllowedEditModes(notAttendee)).toEqual(expected)
		})

		it('allows nothing while no occurrence is open', () => {
			expect(useCalendarObjectInstanceStore().getAllowedEditModes(notAttendee)).toEqual([])
		})
	})

	describe('beginEdit', () => {
		it('edits the master component itself in the series mode', () => {
			const { store, calendarObject } = openOccurrence(SECOND_OCCURRENCE)
			const selectedInstance = store.selectedInstance

			store.beginEdit({ mode: 'series', ...notAttendee })

			const masterComponent = getComponents(calendarObject).find((component) => !component.hasProperty('RECURRENCE-ID'))
			expect(store.editMode).toBe('series')
			expect(store.calendarObjectInstance.eventComponent).toBe(masterComponent)
			expect(store.selectedInstance).toBe(selectedInstance)
		})

		it.each(['occurrence', 'future'])('keeps editing the selected occurrence in the %s mode', (mode) => {
			const { store } = openOccurrence(SECOND_OCCURRENCE)
			const selectedInstance = store.selectedInstance

			store.beginEdit({ mode, ...notAttendee })

			expect(store.editMode).toBe(mode)
			expect(store.calendarObjectInstance.eventComponent).toBe(selectedInstance)
		})

		it('refuses a mode that is not allowed for the occurrence', () => {
			const { store } = openOccurrence(EXCEPTION_OCCURRENCE)

			expect(() => store.beginEdit({ mode: 'future', ...notAttendee })).toThrow()
			expect(store.editMode).toBeNull()
		})

		it('refuses to change a mode that was already chosen', () => {
			const { store } = openOccurrence(SECOND_OCCURRENCE)
			store.beginEdit({ mode: 'occurrence', ...notAttendee })

			expect(() => store.beginEdit({ mode: 'series', ...notAttendee })).toThrow()
			expect(store.editMode).toBe('occurrence')
		})

		it('refuses to choose a mode after changes were made', () => {
			const { store } = openOccurrence(SECOND_OCCURRENCE)
			store.calendarObjectInstance.eventComponent.title = 'Edited'

			expect(() => store.beginEdit({ mode: 'series', ...notAttendee })).toThrow()
		})
	})

	describe('saveCalendarObjectInstance', () => {
		it('refuses to save without a chosen mode', async () => {
			const { store } = openOccurrence(SECOND_OCCURRENCE)

			await expect(store.saveCalendarObjectInstance({ calendarId: 'personal' })).rejects.toThrow()
			expect(calendarObjectsStore.updateCalendarObject).not.toHaveBeenCalled()
		})

		it('saves the series without touching its recurrence rule', async () => {
			const { store, calendarObject } = openOccurrence(SECOND_OCCURRENCE)
			store.beginEdit({ mode: 'series', ...notAttendee })
			const masterComponent = store.calendarObjectInstance.eventComponent

			masterComponent.title = 'Edited series'
			await store.saveCalendarObjectInstance({ calendarId: 'personal' })

			expect(masterComponent.title).toBe('Edited series')
			expect(masterComponent.getFirstPropertyFirstValue('RRULE').count).toBe(5)
			expect(getComponents(calendarObject)).toHaveLength(2)
			expect(calendarObjectsStore.updateCalendarObject).toHaveBeenCalledWith({ calendarObject })
			expect(calendarObjectsStore.moveCalendarObject).not.toHaveBeenCalled()
		})

		it('keeps exceptions when the start of the series is changed in the editor', async () => {
			const { store, calendarObject } = openOccurrence(SECOND_OCCURRENCE)
			store.beginEdit({ mode: 'series', ...notAttendee })

			// The editor passes dates in the local timezone
			store.changeStartDateMutation({ startDate: new Date(2026, 8, 7, 10, 30) })

			expect(store.getOrphanedRecurrenceExceptions()).toEqual([])
			await store.saveCalendarObjectInstance({ calendarId: 'personal' })

			const exception = getComponents(calendarObject).find((component) => component.hasProperty('RECURRENCE-ID'))
			expect(exception.title).toBe('Moved occurrence')
			expect(exception.recurrenceId.unixTime).toBe(EXCEPTION_OCCURRENCE + 30 * 60)
			expect(exception.startDate.unixTime).toBe(Date.UTC(2026, 8, 21, 12) / 1000)
		})

		it('keeps the exceptions of the series when the start of an occurrence is changed', async () => {
			const { store, calendarObject } = openOccurrence(SECOND_OCCURRENCE)
			store.beginEdit({ mode: 'occurrence', ...notAttendee })

			store.changeStartDateMutation({ startDate: new Date(2026, 8, 14, 10, 30) })
			await store.saveCalendarObjectInstance({ calendarId: 'personal' })

			const exceptions = getComponents(calendarObject).filter((component) => component.hasProperty('RECURRENCE-ID'))
			expect(exceptions.map((exception) => exception.recurrenceId.unixTime)).toEqual([EXCEPTION_OCCURRENCE, SECOND_OCCURRENCE])
		})

		it('removes exceptions the changed recurrence rule no longer generates', async () => {
			const { store, calendarObject } = openOccurrence(FIRST_OCCURRENCE)
			store.beginEdit({ mode: 'series', ...notAttendee })
			const masterComponent = store.calendarObjectInstance.eventComponent

			masterComponent.getFirstPropertyFirstValue('RRULE').count = 2
			masterComponent.markDirty()
			expect(store.getOrphanedRecurrenceExceptions()).toHaveLength(1)
			await store.saveCalendarObjectInstance({ calendarId: 'personal' })

			expect(getComponents(calendarObject)).toHaveLength(1)
			expect(masterComponent.recurrenceManager.getRecurrenceExceptionList()).toHaveLength(0)
		})

		it('moves the calendar-object to another calendar in the series mode', async () => {
			const { store, calendarObject } = openOccurrence(SECOND_OCCURRENCE)
			store.beginEdit({ mode: 'series', ...notAttendee })

			await store.saveCalendarObjectInstance({ calendarId: 'work' })

			expect(calendarObjectsStore.updateCalendarObject).not.toHaveBeenCalled()
			expect(calendarObjectsStore.moveCalendarObject).toHaveBeenCalledWith({ calendarObject, newCalendarId: 'work' })
		})

		it.each([
			['a later occurrence', SECOND_OCCURRENCE],
			['the first occurrence', FIRST_OCCURRENCE],
		])('creates a recurrence-exception for %s in the occurrence mode', async (description, recurrenceId) => {
			const { store, calendarObject } = openOccurrence(recurrenceId)
			store.beginEdit({ mode: 'occurrence', ...notAttendee })

			store.calendarObjectInstance.eventComponent.title = 'Edited occurrence'
			await store.saveCalendarObjectInstance({ calendarId: 'work' })

			const exception = getComponents(calendarObject).find((component) => component.hasProperty('RECURRENCE-ID') && component.title === 'Edited occurrence')
			const masterComponent = getComponents(calendarObject).find((component) => !component.hasProperty('RECURRENCE-ID'))
			expect(getComponents(calendarObject)).toHaveLength(3)
			expect(exception.recurrenceId.unixTime).toBe(recurrenceId)
			expect(masterComponent.title).toBe('Series')
			expect(masterComponent.startDate.unixTime).toBe(FIRST_OCCURRENCE)
			expect(calendarObjectsStore.createCalendarObjectFromFork).not.toHaveBeenCalled()
			expect(calendarObjectsStore.moveCalendarObject).not.toHaveBeenCalled()
		})

		it('edits an existing recurrence-exception in place in the occurrence mode', async () => {
			const { store, calendarObject } = openOccurrence(EXCEPTION_OCCURRENCE)
			store.beginEdit({ mode: 'occurrence', ...notAttendee })

			store.calendarObjectInstance.eventComponent.title = 'Edited exception'
			await store.saveCalendarObjectInstance({ calendarId: 'personal' })

			const exceptions = getComponents(calendarObject).filter((component) => component.hasProperty('RECURRENCE-ID'))
			expect(exceptions).toHaveLength(1)
			expect(exceptions[0].title).toBe('Edited exception')
		})

		it('splits the series in the future mode and keeps the new series in the same calendar', async () => {
			const { store, calendarObject } = openOccurrence(SECOND_OCCURRENCE)
			store.beginEdit({ mode: 'future', ...notAttendee })
			const fork = store.calendarObjectInstance.eventComponent

			fork.title = 'New series'
			await store.saveCalendarObjectInstance({ calendarId: 'work' })

			const masterComponent = getComponents(calendarObject).find((component) => !component.hasProperty('RECURRENCE-ID'))
			expect(masterComponent.title).toBe('Series')
			expect(masterComponent.getFirstPropertyFirstValue('RRULE').until.unixTime).toBe(SECOND_OCCURRENCE - 1)
			expect(calendarObjectsStore.createCalendarObjectFromFork).toHaveBeenCalledWith({ eventComponent: fork, calendarId: 'personal' })
			expect(calendarObjectsStore.moveCalendarObject).not.toHaveBeenCalled()
		})
	})

	describe('deleteCalendarObjectInstance', () => {
		it('deletes only the first occurrence in the occurrence scope', async () => {
			const { store, calendarObject } = openOccurrence(FIRST_OCCURRENCE)

			await store.deleteCalendarObjectInstance({ scope: 'occurrence', ...notAttendee })

			const masterComponent = getComponents(calendarObject).find((component) => !component.hasProperty('RECURRENCE-ID'))
			const exceptionDates = [...masterComponent.recurrenceManager.getRecurrenceDateIterator(true)]
			expect(exceptionDates.map((date) => date.unixTime)).toEqual([FIRST_OCCURRENCE])
			expect(masterComponent.startDate.unixTime).toBe(FIRST_OCCURRENCE)
			expect(calendarObjectsStore.updateCalendarObject).toHaveBeenCalledWith({ calendarObject })
			expect(calendarObjectsStore.deleteCalendarObject).not.toHaveBeenCalled()
		})

		it('deletes the entire series from an existing recurrence-exception', async () => {
			const { store, calendarObject } = openOccurrence(EXCEPTION_OCCURRENCE)

			await store.deleteCalendarObjectInstance({ scope: 'series', ...notAttendee })

			expect(calendarObjectsStore.deleteCalendarObject).toHaveBeenCalledWith({ calendarObject })
		})

		it('refuses to delete this and future occurrences from an existing recurrence-exception', async () => {
			const { store, calendarObject } = openOccurrence(EXCEPTION_OCCURRENCE)

			await expect(store.deleteCalendarObjectInstance({ scope: 'future', ...notAttendee })).rejects.toThrow()

			expect(getComponents(calendarObject)).toHaveLength(2)
			expect(calendarObjectsStore.updateCalendarObject).not.toHaveBeenCalled()
			expect(calendarObjectsStore.deleteCalendarObject).not.toHaveBeenCalled()
		})
	})

	describe('finishEdit', () => {
		it('views the saved recurrence-exception after saving the occurrence mode', async () => {
			const { store } = openOccurrence(SECOND_OCCURRENCE)
			store.beginEdit({ mode: 'occurrence', ...notAttendee })
			store.calendarObjectInstance.eventComponent.title = 'Edited occurrence'
			await store.saveCalendarObjectInstance({ calendarId: 'personal' })

			expect(store.finishEdit()).toBe(true)

			expect(store.editMode).toBeNull()
			expect(store.selectedInstance.isRecurrenceException()).toBe(true)
			expect(store.calendarObjectInstance.eventComponent).toBe(store.selectedInstance)
		})

		it('views the selected occurrence again after saving the series mode', async () => {
			const { store } = openOccurrence(SECOND_OCCURRENCE)
			store.beginEdit({ mode: 'series', ...notAttendee })
			store.calendarObjectInstance.eventComponent.title = 'Edited series'
			await store.saveCalendarObjectInstance({ calendarId: 'personal' })

			expect(store.finishEdit()).toBe(true)

			expect(store.calendarObjectInstance.eventComponent.startDate.unixTime).toBe(SECOND_OCCURRENCE)
			expect(store.calendarObjectInstance.eventComponent.title).toBe('Edited series')
		})

		it('reports when the selected occurrence no longer exists after splitting the series', async () => {
			const { store } = openOccurrence(SECOND_OCCURRENCE)
			store.beginEdit({ mode: 'future', ...notAttendee })
			store.calendarObjectInstance.eventComponent.title = 'New series'
			await store.saveCalendarObjectInstance({ calendarId: 'personal' })

			expect(store.finishEdit()).toBe(false)
		})
	})

	describe('getCalendarObjectInstanceByObjectIdAndRecurrenceId', () => {
		it('keeps the edit mode and changes when the same occurrence opens in the full editor', async () => {
			const { store, calendarObject } = renameSeriesWithoutSaving()
			const eventComponent = store.calendarObjectInstance.eventComponent
			const getEventByObjectId = vi.spyOn(useCalendarsStore(), 'getEventByObjectId')

			await store.getCalendarObjectInstanceByObjectIdAndRecurrenceId({
				objectId: calendarObject.id,
				recurrenceId: SECOND_OCCURRENCE,
			})

			expect(getEventByObjectId).not.toHaveBeenCalled()
			expect(store.editMode).toBe('series')
			expect(store.calendarObjectInstance.eventComponent).toBe(eventComponent)
			expect(eventComponent.title).toBe('Unsaved title')
		})

		it('keeps the open occurrence while no edit mode was chosen', async () => {
			const { store, calendarObject } = openOccurrence(SECOND_OCCURRENCE)
			const eventComponent = store.calendarObjectInstance.eventComponent
			const getEventByObjectId = vi.spyOn(useCalendarsStore(), 'getEventByObjectId')

			await store.getCalendarObjectInstanceByObjectIdAndRecurrenceId({
				objectId: calendarObject.id,
				recurrenceId: SECOND_OCCURRENCE,
			})

			expect(getEventByObjectId).not.toHaveBeenCalled()
			expect(store.calendarObjectInstance.eventComponent).toBe(eventComponent)
		})
	})

	describe('unfinished edits', () => {
		it('discards an unsaved series edit when another occurrence is opened', async () => {
			const { store, calendarObject } = renameSeriesWithoutSaving()
			vi.spyOn(useCalendarsStore(), 'getEventByObjectId').mockResolvedValue(calendarObject)

			await store.getCalendarObjectInstanceByObjectIdAndRecurrenceId({
				objectId: calendarObject.id,
				recurrenceId: FOURTH_OCCURRENCE,
			})
			store.beginEdit({ mode: 'occurrence', ...notAttendee })
			store.calendarObjectInstance.eventComponent.location = 'Room 2'
			await store.saveCalendarObjectInstance({ calendarId: 'personal' })

			expect(store.calendarObjectInstance.eventComponent.title).toBe('Series')
			expect(getSeriesTitle(calendarObject)).toBe('Series')
		})

		it('discards an unsaved series edit after duplicating it', async () => {
			const { store, calendarObject } = renameSeriesWithoutSaving()
			vi.spyOn(calendarObjectsStore, 'createNewEvent').mockResolvedValue({ ...parseCalendarObject(), id: 'object-2', existsOnServer: false })

			await store.duplicateCalendarObjectInstance({ calendarId: 'personal' })

			expect(store.isNew).toBe(true)
			expect(getSeriesTitle(calendarObject)).toBe('Series')
		})

		it('discards an unsaved series edit when the editor is closed', () => {
			const { store, calendarObject } = renameSeriesWithoutSaving()

			store.resetCalendarObjectInstanceObjectIdAndRecurrenceId()

			expect(getSeriesTitle(calendarObject)).toBe('Series')
		})

		it('keeps the calendar-object while viewing an occurrence', () => {
			const { store, calendarObject } = openOccurrence(SECOND_OCCURRENCE)
			registerAsFetched(calendarObject)
			const calendarComponent = calendarObject.calendarComponent

			store.resetCalendarObjectInstanceObjectIdAndRecurrenceId()

			expect(calendarObject.calendarComponent).toBe(calendarComponent)
		})
	})

	describe('setCalendarObjectInstanceForNewEvent', () => {
		it('edits a new event in the series mode', () => {
			const store = useCalendarObjectInstanceStore()
			const eventComponent = {}

			store.setCalendarObjectInstanceForNewEvent({
				calendarObject: {},
				calendarObjectInstance: { eventComponent },
			})

			expect(store.editMode).toBe('series')
			expect(store.selectedInstance).toBe(eventComponent)
		})
	})
})
