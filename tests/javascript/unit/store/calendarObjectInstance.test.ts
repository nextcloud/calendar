/*!
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { createEvent, DateTimeValue } from '@nextcloud/calendar-js'
import { createPinia, setActivePinia } from 'pinia'
import { describe, expect, it, vi } from 'vitest'
import { markRaw } from 'vue'
import { mapAlarmComponentToAlarmObject } from '@/models/alarm.js'
import { copyCalendarObjectInstanceIntoEventComponent, mapEventComponentToEventObject } from '@/models/event.js'
import { updateRoomParticipantsFromEvent } from '@/services/talkService'
import useCalendarObjectInstanceStore from '@/store/calendarObjectInstance.js'
import useCalendarObjectsStore from '@/store/calendarObjects.js'
import { getObjectAtRecurrenceId, isBaseOccurrence } from '@/utils/calendarObject.js'

vi.mock('@/models/alarm.js')
vi.mock('@/models/event.js')
vi.mock('@/services/talkService')
vi.mock('@/utils/calendarObject.js', async (importOriginal) => ({
	...await importOriginal<object>(),
	getObjectAtRecurrenceId: vi.fn(),
	isBaseOccurrence: vi.fn(),
}))
vi.mock('@nextcloud/l10n')

const mockedMapAlarmComponentToAlarmObject = vi.mocked(mapAlarmComponentToAlarmObject)
const mockedCopyCalendarObjectInstanceIntoEventComponent = vi.mocked(copyCalendarObjectInstanceIntoEventComponent)
const mockedMapEventComponentToEventObject = vi.mocked(mapEventComponentToEventObject)
const mockedGetObjectAtRecurrenceId = vi.mocked(getObjectAtRecurrenceId)
const mockedisBaseOccurrence = vi.mocked(isBaseOccurrence)

describe('store/calendarObjectInstance test suite', () => {
	beforeEach(() => {
		setActivePinia(createPinia())

		mockedMapAlarmComponentToAlarmObject.mockReset()
		mockedCopyCalendarObjectInstanceIntoEventComponent.mockReset()
		mockedMapEventComponentToEventObject.mockReset().mockReturnValue({ eventComponent: {} })
		mockedGetObjectAtRecurrenceId.mockReset().mockReturnValue({})
		mockedisBaseOccurrence.mockReset()
		vi.mocked(updateRoomParticipantsFromEvent).mockClear()
	})

	describe('duplicateCalendarObjectInstance', () => {
		/**
		 * @param store The calendarObjectInstance store
		 * @param calendarId The id of the calendar the source event lives in
		 */
		function setUpSourceEvent(store: ReturnType<typeof useCalendarObjectInstanceStore>, calendarId: string) {
			store.calendarObject = { calendarId }
			store.calendarObjectInstance = {
				eventComponent: {
					startDate: {
						timezoneId: 'UTC',
						getInUTC: () => ({ unixTime: 1000, jsDate: new Date(1000 * 1000) }),
					},
					endDate: {
						getInUTC: () => ({ unixTime: 2000 }),
					},
					isAllDay: () => false,
				},
			}
		}

		it('duplicates into the explicitly given calendar instead of the source calendar', async () => {
			const store = useCalendarObjectInstanceStore()
			const calendarObjectsStore = useCalendarObjectsStore()
			setUpSourceEvent(store, 'readonly-calendar')
			vi.spyOn(calendarObjectsStore, 'createNewEvent').mockResolvedValue({ calendarComponent: {} })

			await store.duplicateCalendarObjectInstance({ calendarId: 'writable-calendar' })

			expect(calendarObjectsStore.createNewEvent).toHaveBeenCalledWith(expect.objectContaining({ calendarId: 'writable-calendar' }))
		})

		it('marks the duplicated event as a new, unsaved calendar-object', async () => {
			const store = useCalendarObjectInstanceStore()
			const calendarObjectsStore = useCalendarObjectsStore()
			setUpSourceEvent(store, 'source-calendar')
			const newCalendarObject = { calendarComponent: {} }
			vi.spyOn(calendarObjectsStore, 'createNewEvent').mockResolvedValue(newCalendarObject)

			await store.duplicateCalendarObjectInstance({ calendarId: 'writable-calendar' })

			expect(store.isNew).toBe(true)
			expect(store.calendarObject).toStrictEqual(newCalendarObject)
		})
	})

	describe('addAlarmToCalendarObjectInstance', () => {
		it('adds the alarm to an explicitly given calendar-object-instance instead of the store state', () => {
			const store = useCalendarObjectInstanceStore()
			// No event is currently loaded into the store, e.g. when creating the very first event of a session
			store.calendarObjectInstance = null

			const alarmComponent = { addProperty: vi.fn(), toICALJs: vi.fn().mockReturnValue({ toString: () => '' }) }
			const eventComponent = { addRelativeAlarm: vi.fn().mockReturnValue(alarmComponent) }
			const calendarObjectInstance = { eventComponent, alarms: [] }
			const alarmObject = { alarmComponent }
			mockedMapAlarmComponentToAlarmObject.mockReturnValue(alarmObject)

			expect(() => store.addAlarmToCalendarObjectInstance({
				calendarObjectInstance,
				type: 'DISPLAY',
				totalSeconds: -600,
			})).not.toThrow()

			expect(calendarObjectInstance.alarms).toContain(alarmObject)
		})

		it('falls back to the calendar-object-instance in the store when none is given', () => {
			const store = useCalendarObjectInstanceStore()
			const alarmComponent = { addProperty: vi.fn(), toICALJs: vi.fn().mockReturnValue({ toString: () => '' }) }
			const eventComponent = { addRelativeAlarm: vi.fn().mockReturnValue(alarmComponent) }
			store.calendarObjectInstance = { eventComponent, alarms: [] }
			const alarmObject = { alarmComponent }
			mockedMapAlarmComponentToAlarmObject.mockReturnValue(alarmObject)

			store.addAlarmToCalendarObjectInstance({
				type: 'DISPLAY',
				totalSeconds: -600,
			})

			expect(store.calendarObjectInstance.alarms).toContainEqual(alarmObject)
		})
	})

	describe('removeAlarmFromCalendarObjectInstance', () => {
		it('removes the alarm from an explicitly given calendar-object-instance instead of the store state', () => {
			const store = useCalendarObjectInstanceStore()
			// No event is currently loaded into the store, e.g. when creating the very first event of a session
			store.calendarObjectInstance = null

			const matchedAlarmComponent = { trigger: { value: { totalSeconds: -600 } }, action: 'DISPLAY' }
			const eventComponent = {
				getAlarmIterator: () => [matchedAlarmComponent],
				removeAlarm: vi.fn(),
			}
			const alarm = { alarmComponent: matchedAlarmComponent }
			const calendarObjectInstance = { eventComponent, alarms: [alarm] }

			expect(() => store.removeAlarmFromCalendarObjectInstance({
				calendarObjectInstance,
				alarm,
			})).not.toThrow()

			expect(eventComponent.removeAlarm).toHaveBeenCalledWith(matchedAlarmComponent)
			expect(calendarObjectInstance.alarms).not.toContain(alarm)
		})
	})

	describe('saveAttendeeParticipationResponse', () => {
		it('updates the recurring master when responding to a generated occurrence', async () => {
			const store = useCalendarObjectInstanceStore()
			const calendarObjectsStore = useCalendarObjectsStore()
			const masterAttendee = {
				email: 'attendee@example.com',
				participationStatus: 'NEEDS-ACTION',
			}
			const masterComponent = {
				name: 'VEVENT',
				hasProperty: vi.fn().mockReturnValue(false),
				getAttendeeIterator: vi.fn().mockReturnValue([masterAttendee]),
			}
			const occurrenceAttendee = {
				email: 'ATTENDEE@example.com',
				participationStatus: 'NEEDS-ACTION',
			}
			const eventComponent = {
				name: 'VEVENT',
				isRecurrenceException: vi.fn().mockReturnValue(false),
			}
			const attendee = {
				attendeeProperty: occurrenceAttendee,
				participationStatus: 'NEEDS-ACTION',
			}
			const calendarObject = {
				calendarComponent: {
					getComponentIterator: vi.fn().mockReturnValue([masterComponent]),
				},
			}
			store.calendarObject = calendarObject
			store.calendarObjectInstance = { eventComponent }
			vi.spyOn(calendarObjectsStore, 'updateCalendarObject').mockResolvedValue()

			await store.saveAttendeeParticipationResponse({
				attendee,
				participationStatus: 'ACCEPTED',
			})

			expect(masterAttendee.participationStatus).toBe('ACCEPTED')
			expect(occurrenceAttendee.participationStatus).toBe('NEEDS-ACTION')
			expect(attendee.participationStatus).toBe('ACCEPTED')
			expect(calendarObjectsStore.updateCalendarObject).toHaveBeenCalledWith({ calendarObject })
		})

		it('updates an existing recurrence exception without changing the master', async () => {
			const store = useCalendarObjectInstanceStore()
			const calendarObjectsStore = useCalendarObjectsStore()
			const masterAttendee = {
				email: 'attendee@example.com',
				participationStatus: 'ACCEPTED',
			}
			const exceptionAttendee = {
				email: 'attendee@example.com',
				participationStatus: 'NEEDS-ACTION',
			}
			const eventComponent = {
				name: 'VEVENT',
				isRecurrenceException: vi.fn().mockReturnValue(true),
			}
			const attendee = {
				attendeeProperty: exceptionAttendee,
				participationStatus: 'NEEDS-ACTION',
			}
			const calendarObject = {
				calendarComponent: {
					getComponentIterator: vi.fn().mockReturnValue([{
						name: 'VEVENT',
						getAttendeeIterator: vi.fn().mockReturnValue([masterAttendee]),
					}]),
				},
			}
			store.calendarObject = calendarObject
			store.calendarObjectInstance = { eventComponent }
			vi.spyOn(calendarObjectsStore, 'updateCalendarObject').mockResolvedValue()

			await store.saveAttendeeParticipationResponse({
				attendee,
				participationStatus: 'DECLINED',
			})

			expect(exceptionAttendee.participationStatus).toBe('DECLINED')
			expect(masterAttendee.participationStatus).toBe('ACCEPTED')
			expect(attendee.participationStatus).toBe('DECLINED')
			expect(calendarObject.calendarComponent.getComponentIterator).not.toHaveBeenCalled()
			expect(calendarObjectsStore.updateCalendarObject).toHaveBeenCalledWith({ calendarObject })
		})
	})

	describe('deleteCalendarObjectInstance', () => {
		/**
		 * @param isPartOfRecurrenceSet Whether eventComponent belongs to a recurring series
		 */
		function setUpEventComponent(isPartOfRecurrenceSet: boolean) {
			return {
				isDirty: vi.fn().mockReturnValue(false),
				isPartOfRecurrenceSet: vi.fn().mockReturnValue(isPartOfRecurrenceSet),
				isRecurrenceException: vi.fn().mockReturnValue(false),
				removeThisOccurrence: vi.fn().mockReturnValue(false),
			}
		}

		it('deletes the whole calendar-object for a non-recurring event', async () => {
			const store = useCalendarObjectInstanceStore()
			const calendarObjectsStore = useCalendarObjectsStore()
			const eventComponent = setUpEventComponent(false)
			const calendarObject = {}
			store.calendarObject = calendarObject
			store.calendarObjectInstance = { eventComponent }
			store.selectedInstance = eventComponent
			vi.spyOn(calendarObjectsStore, 'deleteCalendarObject').mockResolvedValue()
			vi.spyOn(calendarObjectsStore, 'updateCalendarObject').mockResolvedValue()

			await store.deleteCalendarObjectInstance({ scope: 'occurrence' })

			expect(calendarObjectsStore.deleteCalendarObject).toHaveBeenCalledWith({ calendarObject })
			expect(eventComponent.removeThisOccurrence).not.toHaveBeenCalled()
			expect(calendarObjectsStore.updateCalendarObject).not.toHaveBeenCalled()
		})

		it('deletes the whole calendar-object when scope is "series", even for a recurring event', async () => {
			const store = useCalendarObjectInstanceStore()
			const calendarObjectsStore = useCalendarObjectsStore()
			const eventComponent = setUpEventComponent(true)
			const calendarObject = {}
			store.calendarObject = calendarObject
			store.calendarObjectInstance = { eventComponent }
			store.selectedInstance = eventComponent
			vi.spyOn(calendarObjectsStore, 'deleteCalendarObject').mockResolvedValue()

			await store.deleteCalendarObjectInstance({ scope: 'series' })

			expect(calendarObjectsStore.deleteCalendarObject).toHaveBeenCalledWith({ calendarObject })
			expect(eventComponent.removeThisOccurrence).not.toHaveBeenCalled()
		})

		it('removes only the single occurrence when deleting an existing recurrence exception', async () => {
			// Regression test for a real bug: isRecurring() only checks whether the
			// component itself carries RRULE/RDATE. A recurrence-exception's own VEVENT
			// never does (only the master does), so isRecurring() was always false for
			// an exception - which made the "singleton event" guard fire for
			// scope: 'occurrence' too, deleting the entire calendar-object instead of
			// just that occurrence. isPartOfRecurrenceSet() resolves through to the
			// master and is unaffected by which component (master, generated occurrence,
			// or exception) eventComponent actually is.
			const store = useCalendarObjectInstanceStore()
			const calendarObjectsStore = useCalendarObjectsStore()
			const eventComponent = setUpEventComponent(true)
			const calendarObject = {}
			store.calendarObject = calendarObject
			store.calendarObjectInstance = { eventComponent }
			store.selectedInstance = eventComponent
			vi.spyOn(calendarObjectsStore, 'deleteCalendarObject').mockResolvedValue()
			vi.spyOn(calendarObjectsStore, 'updateCalendarObject').mockResolvedValue()

			await store.deleteCalendarObjectInstance({ scope: 'occurrence' })

			expect(eventComponent.removeThisOccurrence).toHaveBeenCalledWith(false)
			expect(calendarObjectsStore.updateCalendarObject).toHaveBeenCalledWith({ calendarObject })
			expect(calendarObjectsStore.deleteCalendarObject).not.toHaveBeenCalled()
		})

		it('passes thisAndAllFuture=true to removeThisOccurrence when scope is "future"', async () => {
			const store = useCalendarObjectInstanceStore()
			const calendarObjectsStore = useCalendarObjectsStore()
			const eventComponent = setUpEventComponent(true)
			store.calendarObject = {}
			store.calendarObjectInstance = { eventComponent }
			store.selectedInstance = eventComponent
			vi.spyOn(calendarObjectsStore, 'updateCalendarObject').mockResolvedValue()

			await store.deleteCalendarObjectInstance({ scope: 'future' })

			expect(eventComponent.removeThisOccurrence).toHaveBeenCalledWith(true)
		})

		it('deletes the whole calendar-object when removing the last remaining occurrence empties the recurrence set', async () => {
			const store = useCalendarObjectInstanceStore()
			const calendarObjectsStore = useCalendarObjectsStore()
			const eventComponent = setUpEventComponent(true)
			eventComponent.removeThisOccurrence.mockReturnValue(true)
			const calendarObject = {}
			store.calendarObject = calendarObject
			store.calendarObjectInstance = { eventComponent }
			store.selectedInstance = eventComponent
			vi.spyOn(calendarObjectsStore, 'deleteCalendarObject').mockResolvedValue()
			vi.spyOn(calendarObjectsStore, 'updateCalendarObject').mockResolvedValue()

			await store.deleteCalendarObjectInstance({ scope: 'occurrence' })

			expect(calendarObjectsStore.deleteCalendarObject).toHaveBeenCalledWith({ calendarObject })
			expect(calendarObjectsStore.updateCalendarObject).not.toHaveBeenCalled()
		})

		it('removes only the primary occurrence of a series with occurrence scope', async () => {
			const store = useCalendarObjectInstanceStore()
			const calendarObjectsStore = useCalendarObjectsStore()
			const eventComponent = setUpEventComponent(true)
			const calendarObject = {}
			store.calendarObject = calendarObject
			store.calendarObjectInstance = { eventComponent }
			store.selectedInstance = eventComponent
			vi.spyOn(calendarObjectsStore, 'deleteCalendarObject').mockResolvedValue()
			vi.spyOn(calendarObjectsStore, 'updateCalendarObject').mockResolvedValue()
			mockedisBaseOccurrence.mockReturnValue(true)

			await store.deleteCalendarObjectInstance({ scope: 'occurrence', isReadOnly: false, isViewedByAttendee: false })

			expect(eventComponent.removeThisOccurrence).toHaveBeenCalledWith(false)
			expect(calendarObjectsStore.updateCalendarObject).toHaveBeenCalledWith({ calendarObject })
			expect(calendarObjectsStore.deleteCalendarObject).not.toHaveBeenCalled()
		})

		it.each([
			['future scope from the primary occurrence', { isBaseOccurrence: true }, 'future'],
			['future scope from an existing exception', { isRecurrenceException: true }, 'future'],
			['occurrence scope from a generated occurrence as attendee', { isViewedByAttendee: true }, 'occurrence'],
		])('refuses %s', async (description, { isBaseOccurrence = false, isRecurrenceException = false, isViewedByAttendee = false }, scope) => {
			const store = useCalendarObjectInstanceStore()
			const calendarObjectsStore = useCalendarObjectsStore()
			const eventComponent = setUpEventComponent(true)
			eventComponent.isRecurrenceException.mockReturnValue(isRecurrenceException)
			store.calendarObject = {}
			store.calendarObjectInstance = { eventComponent }
			store.selectedInstance = eventComponent
			vi.spyOn(calendarObjectsStore, 'deleteCalendarObject').mockResolvedValue()
			vi.spyOn(calendarObjectsStore, 'updateCalendarObject').mockResolvedValue()
			mockedisBaseOccurrence.mockReturnValue(isBaseOccurrence)

			await expect(store.deleteCalendarObjectInstance({ scope, isReadOnly: false, isViewedByAttendee })).rejects.toThrow()

			expect(eventComponent.removeThisOccurrence).not.toHaveBeenCalled()
			expect(calendarObjectsStore.deleteCalendarObject).not.toHaveBeenCalled()
			expect(calendarObjectsStore.updateCalendarObject).not.toHaveBeenCalled()
		})

		it('removes the selected occurrence instead of the edited master component, discarding pending edits', async () => {
			const store = useCalendarObjectInstanceStore()
			const calendarObjectsStore = useCalendarObjectsStore()
			const selectedInstance = setUpEventComponent(true)
			const reloadedOccurrence = setUpEventComponent(true)
			const masterComponent = setUpEventComponent(true)
			masterComponent.isDirty.mockReturnValue(true)
			const calendarObject = {}
			store.calendarObject = calendarObject
			store.calendarObjectInstance = { eventComponent: masterComponent }
			store.selectedInstance = selectedInstance
			store.existingEvent.recurrenceId = 1789034400
			mockedGetObjectAtRecurrenceId.mockReturnValue(reloadedOccurrence)
			vi.spyOn(calendarObjectsStore, 'resetCalendarObjectToDavMutation').mockReturnValue()
			vi.spyOn(calendarObjectsStore, 'updateCalendarObject').mockResolvedValue()

			await store.deleteCalendarObjectInstance({ scope: 'occurrence' })

			expect(calendarObjectsStore.resetCalendarObjectToDavMutation).toHaveBeenCalledWith({ calendarObject })
			expect(mockedGetObjectAtRecurrenceId).toHaveBeenCalledWith(calendarObject, new Date(1789034400 * 1000))
			expect(reloadedOccurrence.removeThisOccurrence).toHaveBeenCalledWith(false)
			expect(selectedInstance.removeThisOccurrence).not.toHaveBeenCalled()
			expect(masterComponent.removeThisOccurrence).not.toHaveBeenCalled()
		})
	})

	describe('removeAttendee', () => {
		it('removes the members when a group is removed', () => {
			const start = DateTimeValue.fromJSDate(new Date('2026-09-07T10:00:00Z'), true)
			const end = DateTimeValue.fromJSDate(new Date('2026-09-07T11:00:00Z'), true)
			const calendarComponent = createEvent(start, end)
			const calendarObject = { calendarComponent, calendarId: 'personal', existsOnServer: false }
			const eventComponent = calendarComponent.getVObjectIterator().next().value
			const store = useCalendarObjectInstanceStore()
			store.calendarObject = calendarObject
			store.calendarObjectInstance = markRaw({ eventComponent: markRaw(eventComponent), attendees: [] })
			store.addAttendee({
				commonName: 'Team X',
				uri: 'mailto:team-x@example.com',
				calendarUserType: 'GROUP',
				member: undefined,
				organizer: {
					displayname: 'User A',
					emailAddress: 'user-a@example.com',
				},
			})
			store.addAttendee({
				commonName: 'User B',
				uri: 'mailto:user-b@example.com',
				calendarUserType: 'INDIVIDUAL',
				member: ['mailto:team-x@example.com'],
				organizer: {
					displayname: 'User A',
					emailAddress: 'user-a@example.com',
				},
			})
			store.addAttendee({
				commonName: 'User C',
				uri: 'mailto:user-c@example.com',
				calendarUserType: 'INDIVIDUAL',
				member: ['mailto:team-x@example.com'],
				organizer: {
					displayname: 'User A',
					emailAddress: 'user-a@example.com',
				},
			})
			const members = store.calendarObjectInstance.attendees.filter((attendee) => attendee.attendeeProperty.userType === 'INDIVIDUAL')
			const group = store.calendarObjectInstance.attendees.find((attendee) => attendee.attendeeProperty.userType === 'GROUP')
			group.members = members

			store.removeAttendee({ attendee: group })

			expect(store.calendarObjectInstance.attendees).toHaveLength(0)
			expect([...store.calendarObjectInstance.eventComponent.getAttendeeIterator()]).toHaveLength(0)
		})
	})
})
