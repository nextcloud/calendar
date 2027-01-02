/*!
 * SPDX-FileCopyrightText: 2019 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { createEvent, DateTimeValue } from '@nextcloud/calendar-js'
import { showError } from '@nextcloud/dialogs'
import { createPinia, setActivePinia } from 'pinia'
import { markRaw } from 'vue'
import { useDialog } from '@/composables/useDialog'
import EditorMixin from '@/mixins/EditorMixin.js'
import useCalendarObjectInstanceStore from '@/store/calendarObjectInstance.js'
import { ViewMode } from '@/utils/router.js'

vi.mock('@nextcloud/dialogs', () => ({ showError: vi.fn(), showSuccess: vi.fn() }))

describe('mixins/EditorMixin test suite', () => {
	describe('viewMode', () => {
		it('is WIDGET whenever rendered as a widget, regardless of route', () => {
			const vm = { isWidget: true, $route: { name: 'PublicCalendarView' } }
			expect(EditorMixin.computed.viewMode.call(vm)).toEqual(ViewMode.WIDGET)
		})

		it('is derived from the route name otherwise', () => {
			expect(EditorMixin.computed.viewMode.call({ isWidget: false, $route: { name: 'PublicEditPopoverView' } })).toEqual(ViewMode.PUBLIC)
			expect(EditorMixin.computed.viewMode.call({ isWidget: false, $route: { name: 'EmbedEditFullView' } })).toEqual(ViewMode.EMBEDDED)
			expect(EditorMixin.computed.viewMode.call({ isWidget: false, $route: { name: 'EditPopoverView' } })).toEqual(ViewMode.USER)
		})
	})

	describe('canDuplicate', () => {
		it('is true only in USER mode', () => {
			expect(EditorMixin.computed.canDuplicate.call({ viewMode: ViewMode.USER })).toEqual(true)
			expect(EditorMixin.computed.canDuplicate.call({ viewMode: ViewMode.PUBLIC })).toEqual(false)
			expect(EditorMixin.computed.canDuplicate.call({ viewMode: ViewMode.EMBEDDED })).toEqual(false)
			expect(EditorMixin.computed.canDuplicate.call({ viewMode: ViewMode.WIDGET })).toEqual(false)
		})
	})

	describe('isRecurringInstance', () => {
		it.each([
			[false, false, false],
			[true, false, true],
			[false, true, true],
		])('returns the recurrence state for generated and exception instances', (canCreateRecurrenceException, isEditingExceptionInstance, expected) => {
			expect(EditorMixin.computed.isRecurringInstance.call({
				canCreateRecurrenceException,
				isEditingExceptionInstance,
			})).toBe(expected)
		})
	})

	describe('userAsAttendee', () => {
		/**
		 * @param {string} organizerUri ORGANIZER of the event
		 * @param {string[]} attendeeUris ATTENDEEs of the event
		 * @param {string|null} principalEmail Current user's principal address
		 * @param {string[]=} calendarUserAddressSet Addresses advertised by DAV
		 * @param {object} overrides Additional editor state
		 */
		function editor(organizerUri, attendeeUris, principalEmail = 'mailto:user@example.com', calendarUserAddressSet = undefined, overrides = {}) {
			const vm = {
				isReadOnly: false,
				principalsStore: {
					getCurrentUserPrincipalEmail: principalEmail,
					getCurrentUserPrincipal: { dav: { calendarUserAddressSet } },
					getPrincipalByUrl: () => ({ emailAddress: 'organizer@example.com' }),
				},
				calendarObjectInstance: {
					organizer: { uri: organizerUri },
					attendees: attendeeUris.map((uri) => ({ uri })),
				},
				...overrides,
			}
			vm.isViewedByOrganizer = EditorMixin.computed.isViewedByOrganizer.call(vm)
			vm.userAsAttendee = EditorMixin.computed.userAsAttendee.call(vm)
			return vm
		}

		it('returns the attendee matching the current user', () => {
			const vm = editor('mailto:organizer@example.com', ['mailto:other@example.com', 'mailto:user@example.com'])
			expect(vm.userAsAttendee).toEqual({ uri: 'mailto:user@example.com' })
			expect(EditorMixin.computed.isViewedByAttendee.call(vm)).toBe(true)
		})

		it.each([
			['mailto:user@example.com'],
			['MAILTO:user@example.com'],
			['user@example.com'],
		])('is null for the organizer listed as an attendee too (%s)', (organizerUri) => {
			const vm = editor(organizerUri, ['mailto:user@example.com', 'mailto:other@example.com'])
			expect(vm.isViewedByOrganizer).toBe(true)
			expect(vm.userAsAttendee).toBeNull()
			expect(EditorMixin.computed.isViewedByAttendee.call(vm)).toBe(false)
		})

		it('is null when the current user is not invited', () => {
			expect(editor('mailto:organizer@example.com', ['mailto:other@example.com']).userAsAttendee).toBeNull()
		})

		it.each(['user@example.com', null])('returns the actual attendee for an additional address (primary: %s)', (primaryEmail) => {
			const vm = editor('mailto:organizer@example.com', ['mailto:other@example.com', 'MAILTO:User@Brand.Example'], primaryEmail, [
				'mailto:user@first.example',
				'Mailto:user@brand.example',
			])

			expect(vm.userAsAttendee).toBe(vm.calendarObjectInstance.attendees[1])
			expect(EditorMixin.computed.isViewedByAttendee.call(vm)).toBe(true)
		})

		it.each([
			['mailto:user%2bwork@example.com', 'mailto:user+work@example.com'],
			['mailto:user%work@example.com', 'mailto:user%work@example.com'],
		])('matches the DAV alias %s to the invited attendee', (alias, attendee) => {
			const vm = editor('mailto:organizer@example.com', [attendee], undefined, [alias])

			expect(vm.userAsAttendee).toBe(vm.calendarObjectInstance.attendees[0])
		})

		it('keeps RSVP hidden for an organizer with a percent-encoded DAV alias', () => {
			const vm = editor('mailto:user+work@example.com', ['mailto:user@example.com'], undefined, ['mailto:user%2bwork@example.com'])

			expect(vm.userAsAttendee).toBeNull()
		})

		it('preserves the primary attendee when both addresses are invited', () => {
			const vm = editor('mailto:organizer@example.com', ['mailto:user@brand.example', 'mailto:user@example.com'], undefined, ['mailto:user@brand.example'])

			expect(vm.userAsAttendee).toBe(vm.calendarObjectInstance.attendees[1])
		})

		it('ignores non-mailto DAV addresses', () => {
			const principalUri = '/remote.php/dav/principals/users/user/'
			const vm = editor('mailto:organizer@example.com', [principalUri], undefined, [principalUri])

			expect(vm.userAsAttendee).toBeNull()
		})

		it.each([
			['an organizer using their alias', 'mailto:user@brand.example', {}],
			['a read-only viewer', 'mailto:organizer@example.com', { isReadOnly: true }],
			['a write delegate acting for the organizer', 'mailto:organizer@example.com', {
				selectedCalendar: { isDelegated: true, canModifyObject: true, delegatorUrl: '/principals/users/organizer/' },
			}],
		])('keeps RSVP hidden for %s', (_role, organizerUri, overrides) => {
			const vm = editor(organizerUri, ['mailto:user@brand.example'], undefined, ['mailto:user@brand.example'], overrides)

			expect(vm.userAsAttendee).toBeNull()
		})
	})

	describe('canDelete', () => {
		it.each([
			[{ calendarObject: null }, 'occurrence', false],
			[{ calendarObject: { existsOnServer: false } }, 'occurrence', false],
			[{ isReadOnly: true }, 'occurrence', false],
			[{ isLoading: true }, 'occurrence', false],
			[{ isRecurringInstance: false }, 'occurrence', true],
			[{ isRecurringInstance: false }, 'series', false],
			[{ isRecurringInstance: true }, 'occurrence', true],
			[{ isRecurringInstance: true }, 'future', true],
			[{ isRecurringInstance: true }, 'series', true],
			[{ isRecurringInstance: true, isViewedByAttendee: true }, 'occurrence', false],
			[{ isRecurringInstance: true, isViewedByAttendee: true }, 'future', false],
			[{ isRecurringInstance: true, isViewedByAttendee: true }, 'series', true],
			[{ isRecurringInstance: true, isEditingExceptionInstance: true, isViewedByAttendee: true }, 'occurrence', true],
			[{ isRecurringInstance: true, isEditingExceptionInstance: true, isViewedByAttendee: true }, 'future', false],
			// An existing exception has nothing of its own to delete "the rest of the series"
			// from - only "this occurrence" (the exception itself) applies here, regardless
			// of viewer role.
			[{ isRecurringInstance: true, isEditingExceptionInstance: true }, 'occurrence', true],
			[{ isRecurringInstance: true, isEditingExceptionInstance: true }, 'future', false],
			[{ isRecurringInstance: true, isEditingExceptionInstance: true }, 'series', false],
			// The primary occurrence IS the whole series - deleting "just this occurrence"
			// or "this and future" doesn't offer anything meaningfully different from
			// deleting "the whole series" here (for the organizer; an attendee's own
			// RSVP scope is unrelated and stays governed by isViewedByAttendee above).
			[{ isRecurringInstance: true, isEditingBaseInstance: true }, 'occurrence', false],
			[{ isRecurringInstance: true, isEditingBaseInstance: true }, 'future', false],
			[{ isRecurringInstance: true, isEditingBaseInstance: true }, 'series', true],
			// isEditingBaseInstance is purely position-based, so it can also be true for an
			// exception that happens to sit at the primary occurrence's own position - the
			// exception check must stay the sole authority there, not this one, so
			// "occurrence" (the only scope an exception allows) must not get blocked too.
			[{ isRecurringInstance: true, isEditingExceptionInstance: true, isEditingBaseInstance: true }, 'occurrence', true],
			[{ isRecurringInstance: true, isEditingExceptionInstance: true, isEditingBaseInstance: true }, 'series', false],
		])('restricts deletion by availability, recurrence, and attendee state', (overrides, scope, expected) => {
			const vm = {
				calendarObject: { existsOnServer: true },
				isReadOnly: false,
				isLoading: false,
				isRecurringInstance: false,
				isEditingExceptionInstance: false,
				isEditingBaseInstance: false,
				isViewedByAttendee: false,
				...overrides,
			}
			expect(EditorMixin.methods.canDelete.call(vm, scope)).toBe(expected)
		})
	})

	describe('delete', () => {
		it('does not delete without a calendar object', async () => {
			const deleteCalendarObjectInstance = vi.fn()
			const vm = {
				calendarObject: null,
				canDelete: vi.fn(),
				calendarObjectInstanceStore: { deleteCalendarObjectInstance },
				isLoading: false,
			}

			const result = await EditorMixin.methods.delete.call(vm, 'occurrence')

			expect(result).toBe(false)
			expect(vm.canDelete).not.toHaveBeenCalled()
			expect(deleteCalendarObjectInstance).not.toHaveBeenCalled()
			expect(vm.isLoading).toBe(false)
		})

		it('does not execute a disallowed deletion mode', async () => {
			const deleteCalendarObjectInstance = vi.fn()
			const vm = {
				calendarObject: {},
				canDelete: vi.fn().mockReturnValue(false),
				calendarObjectInstanceStore: { deleteCalendarObjectInstance },
				isLoading: false,
			}

			const result = await EditorMixin.methods.delete.call(vm, 'occurrence')

			expect(result).toBe(false)
			expect(deleteCalendarObjectInstance).not.toHaveBeenCalled()
			expect(vm.isLoading).toBe(false)
		})

		it('executes an allowed deletion mode', async () => {
			const deleteCalendarObjectInstance = vi.fn().mockResolvedValue()
			const vm = {
				calendarObject: {},
				canDelete: vi.fn().mockReturnValue(true),
				calendarObjectInstanceStore: { deleteCalendarObjectInstance },
				isLoading: false,
			}

			const result = await EditorMixin.methods.delete.call(vm, 'series')

			expect(result).toBe(true)
			expect(deleteCalendarObjectInstance).toHaveBeenCalledWith({ scope: 'series' })
			expect(vm.isLoading).toBe(false)
		})
	})

	describe('canUpdate', () => {
		it.each([
			[{ calendarObject: null }, 'occurrence', false],
			[{ calendarObject: { existsOnServer: false } }, 'occurrence', false],
			[{ isReadOnly: true }, 'occurrence', false],
			[{ isLoading: true }, 'occurrence', false],
			[{ isNew: true }, 'occurrence', true],
			[{ isNew: true }, 'series', false],
			[{ requiresFutureUpdate: true }, 'occurrence', false],
			[{ requiresFutureUpdate: true }, 'future', true],
			[{ isRecurringInstance: false }, 'occurrence', true],
			[{ isRecurringInstance: false }, 'series', false],
			[{ isRecurringInstance: true }, 'occurrence', true],
			[{ isRecurringInstance: true }, 'future', true],
			[{ isRecurringInstance: true }, 'series', true],
			[{ isRecurringInstance: true, isViewedByAttendee: true }, 'occurrence', false],
			[{ isRecurringInstance: true, isViewedByAttendee: true }, 'future', false],
			[{ isRecurringInstance: true, isViewedByAttendee: true }, 'series', true],
			[{ isRecurringInstance: true, isEditingExceptionInstance: true, isViewedByAttendee: true }, 'occurrence', true],
			[{ isRecurringInstance: true, isEditingExceptionInstance: true, isViewedByAttendee: true }, 'future', false],
			// An existing exception never carries its own RRULE/RDATE/EXDATE, so neither
			// "series" nor "future" (which also needs a recurrence rule to split off of)
			// is offered while editing one - regardless of viewer role.
			[{ isRecurringInstance: true, isEditingExceptionInstance: true }, 'occurrence', true],
			[{ isRecurringInstance: true, isEditingExceptionInstance: true }, 'future', false],
			[{ isRecurringInstance: true, isEditingExceptionInstance: true }, 'series', false],
			[{ isRecurringInstance: true, isEditingExceptionInstance: true, isViewedByAttendee: true }, 'series', false],
			// The primary occurrence IS the whole series - "this occurrence" and "this and
			// future" aren't offered there, only "series" (for the organizer; an attendee's
			// own RSVP scope is unrelated and stays governed by isViewedByAttendee above).
			[{ isRecurringInstance: true, isEditingBaseInstance: true }, 'occurrence', false],
			[{ isRecurringInstance: true, isEditingBaseInstance: true }, 'future', false],
			[{ isRecurringInstance: true, isEditingBaseInstance: true }, 'series', true],
			// isEditingBaseInstance is purely position-based, so it can also be true for an
			// exception that happens to sit at the primary occurrence's own position - the
			// exception check must stay the sole authority there, not this one, so
			// "occurrence" (the only scope an exception allows) must not get blocked too.
			[{ isRecurringInstance: true, isEditingExceptionInstance: true, isEditingBaseInstance: true }, 'occurrence', true],
			[{ isRecurringInstance: true, isEditingExceptionInstance: true, isEditingBaseInstance: true }, 'series', false],
		])('restricts updates by availability, recurrence, and attendee state', (overrides, scope, expected) => {
			const vm = {
				calendarObject: { existsOnServer: true },
				isReadOnly: false,
				isLoading: false,
				isNew: false,
				requiresFutureUpdate: false,
				isRecurringInstance: false,
				isEditingExceptionInstance: false,
				isEditingBaseInstance: false,
				isViewedByAttendee: false,
				...overrides,
			}
			expect(EditorMixin.methods.canUpdate.call(vm, scope)).toBe(expected)
		})
	})

	describe('requireFutureUpdate', () => {
		it('marks future updates as required', () => {
			const vm = { requiresFutureUpdate: false }

			EditorMixin.methods.requireFutureUpdate.call(vm)

			expect(vm.requiresFutureUpdate).toBe(true)
		})
	})

	describe('created', () => {
		it('marks a new event as its own master item', async () => {
			const vm = {
				isWidget: false,
				isLoading: true,
				isEditingBaseInstance: false,
				calendarId: null,
				$route: { name: 'NewFullView', params: { allDay: '0', dtstart: '1000', dtend: '2000' } },
				settingsStore: { getResolvedTimezone: 'UTC' },
				calendarObjectInstanceStore: {
					getCalendarObjectInstanceForNewEvent: vi.fn().mockResolvedValue(),
				},
				loadingCalendars: vi.fn().mockResolvedValue(),
				addDelegatorAsAttendeeIfNeeded: vi.fn(),
				calendarObject: { calendarId: 'calendar-1' },
				selectedCalendar: {},
			}

			await EditorMixin.created.call(vm)

			// Without this, a recurrence-rule change on a brand new event is
			// wrongly treated as requiring a future-only update, which a new
			// event can never satisfy, silently blocking the save.
			expect(vm.isEditingBaseInstance).toBe(true)
		})
	})

	describe('save', () => {
		it('does not execute a disallowed update scope', async () => {
			const saveCalendarObjectInstance = vi.fn()
			const vm = {
				calendarObject: {},
				requiresFutureUpdate: false,
				canUpdate: vi.fn().mockReturnValue(false),
				calendarObjectInstanceStore: { saveCalendarObjectInstance },
				isLoading: false,
				isSaving: false,
			}

			await EditorMixin.methods.save.call(vm, 'occurrence')

			expect(saveCalendarObjectInstance).not.toHaveBeenCalled()
			expect(vm.isLoading).toBe(false)
			expect(vm.isSaving).toBe(false)
		})

		it('executes an allowed update scope', async () => {
			const notifyBeforeSave = vi.fn()
			const saveCalendarObjectInstance = vi.fn().mockResolvedValue()
			const vm = {
				calendarObject: {},
				calendarId: 'calendar-1',
				requiresFutureUpdate: false,
				canUpdate: vi.fn().mockReturnValue(true),
				calendarObjectInstanceStore: { saveCalendarObjectInstance },
				eventEditorExtensionInstancesStore: { notifyBeforeSave },
				isLoading: false,
				isSaving: false,
			}

			await EditorMixin.methods.save.call(vm, 'series')

			expect(saveCalendarObjectInstance).toHaveBeenCalledWith({
				scope: 'series',
				calendarId: 'calendar-1',
			})
			// Changes the event editor extensions make before saving are saved with the event
			expect(notifyBeforeSave).toHaveBeenCalledExactlyOnceWith()
			expect(notifyBeforeSave.mock.invocationCallOrder[0]).toBeLessThan(saveCalendarObjectInstance.mock.invocationCallOrder[0])
			expect(vm.isLoading).toBe(false)
			expect(vm.isSaving).toBe(false)
		})
	})

	describe('duplicateEvent', () => {
		it('does nothing when duplication is not allowed in the current view (e.g. public/embedded/widget)', async () => {
			const duplicateCalendarObjectInstance = vi.fn()
			const vm = {
				canDuplicate: false,
				calendarObjectInstanceStore: { duplicateCalendarObjectInstance },
			}

			await EditorMixin.methods.duplicateEvent.call(vm)

			expect(duplicateCalendarObjectInstance).not.toHaveBeenCalled()
		})

		it('duplicates into the current calendar when it is writable', async () => {
			const duplicateCalendarObjectInstance = vi.fn()
			const vm = {
				canDuplicate: true,
				isReadOnly: false,
				calendarObject: { calendarId: 'calendar-1' },
				calendarObjectInstanceStore: { duplicateCalendarObjectInstance },
				calendarsStore: { sortedCalendars: [] },
			}

			await EditorMixin.methods.duplicateEvent.call(vm)

			expect(duplicateCalendarObjectInstance).toHaveBeenCalledWith({ calendarId: 'calendar-1' })
		})

		it('falls back to the first writable calendar when the source calendar is read-only', async () => {
			const duplicateCalendarObjectInstance = vi.fn()
			const vm = {
				canDuplicate: true,
				isReadOnly: true,
				calendarObject: { calendarId: 'calendar-1' },
				calendarObjectInstanceStore: { duplicateCalendarObjectInstance },
				calendarsStore: { sortedCalendars: [{ id: 'calendar-2' }] },
			}

			await EditorMixin.methods.duplicateEvent.call(vm)

			expect(duplicateCalendarObjectInstance).toHaveBeenCalledWith({ calendarId: 'calendar-2' })
		})
	})

	describe('cancel', () => {
		/**
		 * @param {boolean} isDirty Whether the event has unsaved changes
		 */
		function editor(isDirty) {
			const vm = {
				isLoading: false,
				calendarObject: { id: 'calendar-object-1' },
				calendarObjectInstanceStore: {
					calendarObjectInstance: { eventComponent: { isDirty: () => isDirty } },
				},
				calendarObjectsStore: { resetCalendarObjectToDavMutation: vi.fn() },
				requiresActionOnRouteLeave: true,
				closeEditor: vi.fn(),
			}
			vm.cancel = (force) => EditorMixin.methods.cancel.call(vm, force)
			return vm
		}

		it('closes an unchanged event without asking', async () => {
			const vm = editor(false)

			await vm.cancel(false)

			expect(useDialog().dialogCurrent.value).toBeNull()
			expect(vm.calendarObjectsStore.resetCalendarObjectToDavMutation).toHaveBeenCalledWith({ calendarObject: vm.calendarObject })
			expect(vm.closeEditor).toHaveBeenCalled()
		})

		it('discards the changes once the user confirms', async () => {
			const vm = editor(true)
			const { dialogCurrent, answerDialog, closeDialog } = useDialog()

			const cancelled = vm.cancel(false)
			expect(dialogCurrent.value?.options.name).toBe('Discard changes?')
			answerDialog('confirm')
			closeDialog()
			await cancelled

			expect(vm.calendarObjectsStore.resetCalendarObjectToDavMutation).toHaveBeenCalledWith({ calendarObject: vm.calendarObject })
			expect(vm.requiresActionOnRouteLeave).toBe(false)
			expect(vm.closeEditor).toHaveBeenCalled()
		})

		it('keeps the editor open when the user does not discard', async () => {
			const vm = editor(true)
			const { answerDialog, closeDialog } = useDialog()

			const cancelled = vm.cancel(false)
			answerDialog()
			closeDialog()
			await cancelled

			expect(vm.calendarObjectsStore.resetCalendarObjectToDavMutation).not.toHaveBeenCalled()
			expect(vm.closeEditor).not.toHaveBeenCalled()
		})
	})

	describe('updateDates', () => {
		/**
		 * @param {Date} start Start of the event being edited
		 * @param {Date} end End of the event being edited
		 */
		function editor(start, end) {
			setActivePinia(createPinia())
			const calendarComponent = createEvent(DateTimeValue.fromJSDate(start), DateTimeValue.fromJSDate(end))
			const eventComponent = calendarComponent.getVObjectIterator().next().value
			const store = useCalendarObjectInstanceStore()
			store.calendarObjectInstance = markRaw({ eventComponent: markRaw(eventComponent), startDate: start, endDate: end })

			const { updateDates, updateStartDate, updateStartTime, updateEndDate, updateEndTime } = EditorMixin.methods
			return {
				calendarObjectInstanceStore: store,
				get calendarObjectInstance() {
					return store.calendarObjectInstance
				},
				updateDates,
				updateStartDate,
				updateStartTime,
				updateEndDate,
				updateEndTime,
			}
		}

		it.each([
			['a shorter slot on another day', new Date(2026, 10, 18, 9, 0), new Date(2026, 10, 18, 10, 0), new Date(2026, 10, 19, 13, 0), new Date(2026, 10, 19, 13, 30)],
			['a slot ending before the old end time', new Date(2026, 10, 18, 9, 0), new Date(2026, 10, 18, 17, 0), new Date(2026, 10, 19, 10, 0), new Date(2026, 10, 19, 10, 30)],
			['a longer slot on an earlier day', new Date(2026, 10, 18, 14, 0), new Date(2026, 10, 18, 14, 30), new Date(2026, 10, 16, 8, 0), new Date(2026, 10, 16, 11, 0)],
		])('moves the event to %s', (_, oldStart, oldEnd, start, end) => {
			const vm = editor(oldStart, oldEnd)

			vm.updateDates({ start: new Date(start), end: new Date(end) })

			expect(vm.calendarObjectInstance.startDate).toEqual(start)
			expect(vm.calendarObjectInstance.endDate).toEqual(end)
			expect(vm.calendarObjectInstance.eventComponent.startDate.jsDate).toEqual(start)
			expect(vm.calendarObjectInstance.eventComponent.endDate.jsDate).toEqual(end)
		})
	})

	describe('keyboardCloseEditor', () => {
		it('cancels the editor', () => {
			const cancel = vi.fn()
			EditorMixin.methods.keyboardCloseEditor.call({ cancel })

			expect(cancel).toHaveBeenCalledWith(false)
		})

		it('leaves Escape to an open dialog', async () => {
			const { dialog, answerDialog, closeDialog } = useDialog()
			const answer = dialog({ name: 'Discard changes?', message: '', actions: [] })
			const cancel = vi.fn()

			EditorMixin.methods.keyboardCloseEditor.call({ cancel })

			expect(cancel).not.toHaveBeenCalled()
			answerDialog()
			closeDialog()
			await answer
		})
	})

	describe('keyboardSaveEvent', () => {
		it('does not save when read-only or editing a recurrence exception', () => {
			const saveAndLeave = vi.fn()
			EditorMixin.methods.keyboardSaveEvent.call({ isRecurringInstance: false, canUpdate: () => false, saveAndLeave })
			EditorMixin.methods.keyboardSaveEvent.call({ isRecurringInstance: true, canUpdate: () => true, saveAndLeave })

			expect(saveAndLeave).not.toHaveBeenCalled()
		})

		it('saves when allowed', () => {
			const saveAndLeave = vi.fn()
			EditorMixin.methods.keyboardSaveEvent.call({ isRecurringInstance: false, canUpdate: () => true, saveAndLeave })

			expect(saveAndLeave).toHaveBeenCalledWith('occurrence')
		})
	})

	describe('keyboardDeleteEvent', () => {
		it('does not delete when not allowed or editing a recurrence exception', () => {
			const deleteAndLeave = vi.fn()
			EditorMixin.methods.keyboardDeleteEvent.call({ isRecurringInstance: false, canDelete: () => false, deleteAndLeave })
			EditorMixin.methods.keyboardDeleteEvent.call({ isRecurringInstance: true, canDelete: () => true, deleteAndLeave })

			expect(deleteAndLeave).not.toHaveBeenCalled()
		})

		it('deletes when allowed', () => {
			const deleteAndLeave = vi.fn()
			EditorMixin.methods.keyboardDeleteEvent.call({ isRecurringInstance: false, canDelete: () => true, deleteAndLeave })

			expect(deleteAndLeave).toHaveBeenCalledWith('occurrence')
		})
	})

	describe('keyboardDuplicateEvent', () => {
		it('does not trigger a duplication when it is not allowed in the current view', () => {
			const duplicateEvent = vi.fn()
			const vm = {
				isNew: false,
				canDuplicate: false,
				duplicateEvent,
			}

			EditorMixin.methods.keyboardDuplicateEvent.call(vm)

			expect(duplicateEvent).not.toHaveBeenCalled()
		})

		it('triggers a duplication when allowed', () => {
			const duplicateEvent = vi.fn()
			const vm = {
				isNew: false,
				canDuplicate: true,
				duplicateEvent,
			}

			EditorMixin.methods.keyboardDuplicateEvent.call(vm)

			expect(duplicateEvent).toHaveBeenCalled()
		})
	})

	describe('beforeRouteEnter', () => {
		it('preserves the yearly list when resolving the next recurrence', async () => {
			const recurrenceId = Date.UTC(2026, 11, 29, 9) / 1000
			const route = {
				name: 'EmbedEditFullView',
				params: {
					tokens: 'shared-calendar',
					view: 'listMonth',
					firstDay: 'now',
					object: 'event-1',
					recurrenceId: 'next',
				},
				query: { show: 'year' },
			}
			const next = vi.fn()
			const replace = vi.fn()
			const vm = {
				$route: route,
				$router: { replace },
				resetState: vi.fn(),
				loadingCalendars: vi.fn().mockResolvedValue(undefined),
				calendarObjectInstanceStore: {
					resolveClosestRecurrenceIdForCalendarObject: vi.fn().mockResolvedValue(recurrenceId),
					getCalendarObjectInstanceByObjectIdAndRecurrenceId: vi.fn().mockResolvedValue(undefined),
				},
				calendarObject: { calendarId: 'calendar-1' },
				eventComponent: { isPartOfRecurrenceSet: () => true, isRecurrenceException: () => true },
			}

			await EditorMixin.beforeRouteEnter(route, {}, next)
			await next.mock.calls[0][0](vm)

			expect(replace).toHaveBeenCalledExactlyOnceWith({
				name: 'EmbedEditFullView',
				params: { ...route.params, recurrenceId },
				query: { show: 'year' },
			})
		})
	})

	describe('mounted/beforeUnmount hotkey wiring', () => {
		it('registers hotkeys on mount and removes them on unmount', () => {
			const duplicateEvent = vi.fn()
			const vm = {
				...EditorMixin.methods,
				isNew: false,
				canDuplicate: true,
				duplicateEvent,
				hotKeysRegister: [],
				eventEditorExtensionInstancesStore: { releaseEventEditorState: vi.fn() },
			}

			EditorMixin.mounted.call(vm)
			expect(vm.hotKeysRegister).toHaveLength(4)

			document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'd', ctrlKey: true, bubbles: true }))
			expect(duplicateEvent).toHaveBeenCalledTimes(1)

			EditorMixin.beforeUnmount.call(vm)

			document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'd', ctrlKey: true, bubbles: true }))
			expect(duplicateEvent).toHaveBeenCalledTimes(1)
		})

		it.each([
			[false, 1],
			[true, 0],
		])('leaves the shortcuts to the page a widget is embedded in: %s', (isWidget, calls) => {
			const vm = {
				isWidget,
				isEditorEscape: EditorMixin.methods.isEditorEscape,
				keyboardCloseEditor: vi.fn(),
				keyboardSaveEvent: vi.fn(),
				keyboardDeleteEvent: vi.fn(),
				keyboardDuplicateEvent: vi.fn(),
				eventEditorExtensionInstancesStore: { releaseEventEditorState: vi.fn() },
			}

			EditorMixin.mounted.call(vm)
			for (const key of ['Enter', 'Delete', 'd']) {
				document.body.dispatchEvent(new KeyboardEvent('keydown', { key, ctrlKey: true, bubbles: true }))
			}
			document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
			EditorMixin.beforeUnmount.call(vm)

			expect(vm.keyboardSaveEvent).toHaveBeenCalledTimes(calls)
			expect(vm.keyboardDeleteEvent).toHaveBeenCalledTimes(calls)
			expect(vm.keyboardDuplicateEvent).toHaveBeenCalledTimes(calls)
			expect(vm.keyboardCloseEditor).toHaveBeenCalledTimes(1)
		})
	})

	describe('save conflict recovery', () => {
		const createEditor = () => ({
			calendarObject: { id: 'event-1', calendarId: 'calendar-1', existsOnServer: true },
			calendarId: 'calendar-2',
			calendarObjectInstance: { eventComponent: { markDirty: vi.fn() } },
			calendarObjectInstanceStore: { saveCalendarObjectInstance: vi.fn().mockResolvedValue() },
			eventEditorExtensionInstancesStore: { notifyBeforeSave: vi.fn() },
			canUpdate: vi.fn().mockReturnValue(true),
			closeEditor: vi.fn(),
			requiresActionOnRouteLeave: true,
		})

		beforeEach(() => {
			vi.clearAllMocks()
		})

		it('shows the conflict and closes the editor on 412', async () => {
			const vm = createEditor()
			const error = { status: 412 }
			const eventComponent = vm.calendarObjectInstance.eventComponent
			vm.calendarObjectInstanceStore.saveCalendarObjectInstance.mockRejectedValue(error)
			vm.closeEditor.mockImplementation(() => {
				expect(vm.requiresActionOnRouteLeave).toBe(false)
				expect(showError).toHaveBeenCalledExactlyOnceWith('Your changes could not be saved because the event changed or was deleted. Reopen it if available and try again.')
				vm.calendarObjectInstance = null
			})

			await expect(EditorMixin.methods.save.call(vm)).rejects.toBe(error)

			expect(vm.closeEditor).toHaveBeenCalledOnce()
			expect(eventComponent.markDirty).not.toHaveBeenCalled()
			expect(vm.isSaving).toBe(false)
			expect(vm.isLoading).toBe(false)
		})

		it.each([403, 500, -1])('preserves save failures for status %s', async (status) => {
			const vm = createEditor()
			const error = { status }
			vm.calendarObjectInstanceStore.saveCalendarObjectInstance.mockRejectedValue(error)

			await expect(EditorMixin.methods.save.call(vm)).rejects.toBe(error)

			expect(showError).toHaveBeenCalledExactlyOnceWith('Failed to save event')
			expect(vm.calendarObjectInstance.eventComponent.markDirty).toHaveBeenCalledOnce()
			expect(vm.closeEditor).not.toHaveBeenCalled()
			expect(vm.isSaving).toBe(false)
			expect(vm.isLoading).toBe(false)
		})

		it('does not run the saveAndLeave success path after a failed save', async () => {
			const error = { status: 412 }
			const vm = { save: vi.fn().mockRejectedValue(error), closeEditor: vi.fn(), requiresActionOnRouteLeave: true }

			await expect(EditorMixin.methods.saveAndLeave.call(vm)).rejects.toBe(error)

			expect(vm.closeEditor).not.toHaveBeenCalled()
			expect(vm.requiresActionOnRouteLeave).toBe(true)
		})

		it.each(['beforeRouteUpdate', 'beforeRouteLeave'])('cancels %s when its automatic save rejects', async (guard) => {
			const vm = { save: vi.fn().mockRejectedValue({ status: 412 }), resetState: vi.fn(), requiresActionOnRouteLeave: true }
			const next = vi.fn()
			const from = { name: 'EditPopoverView', params: { object: 'event-1' } }
			const to = { name: 'EditPopoverView', params: { object: 'event-2' } }

			await EditorMixin[guard].call(vm, to, from, next)

			expect(next).toHaveBeenCalledExactlyOnceWith(false)
			expect(vm.resetState).not.toHaveBeenCalled()
		})
	})

	describe('deletion failure recovery', () => {
		beforeEach(() => {
			vi.clearAllMocks()
		})

		it('restores the editor after a failed deletion', async () => {
			const vm = {
				calendarObject: {},
				canDelete: vi.fn().mockReturnValue(true),
				calendarObjectInstanceStore: { deleteCalendarObjectInstance: vi.fn().mockRejectedValue({ status: 403 }) },
				isLoading: false,
			}

			const result = await EditorMixin.methods.delete.call(vm, 'series')

			expect(result).toBe(false)
			expect(vm.isLoading).toBe(false)
			expect(showError).toHaveBeenCalledExactlyOnceWith('Failed to delete event')
		})

		it.each([true, false])('closes the editor only after a successful deletion (%s)', async (result) => {
			const vm = { delete: vi.fn().mockResolvedValue(result), closeEditor: vi.fn(), requiresActionOnRouteLeave: true }

			await EditorMixin.methods.deleteAndLeave.call(vm, 'series')

			expect(vm.delete).toHaveBeenCalledWith('series')
			expect(vm.closeEditor).toHaveBeenCalledTimes(result ? 1 : 0)
			expect(vm.requiresActionOnRouteLeave).toBe(!result)
		})
	})

	describe('closeEditor', () => {
		it.each([
			['a route', {}],
			['a widget', { isWidget: true }],
			['a dialog', { isDialog: true }],
		])('disposes the event editor extensions in %s', (_, props) => {
			const setEventEditorState = vi.fn()
			const vm = {
				...props,
				$route: { name: 'EditPopoverView', params: { object: 'object', recurrenceId: 'recurrenceId' } },
				$router: { push: vi.fn() },
				$emit: vi.fn(),
				widgetStore: { closeWidgetEventDetails: vi.fn() },
				calendarObjectInstanceStore: { resetCalendarObjectInstanceObjectIdAndRecurrenceId: vi.fn() },
				eventEditorExtensionInstancesStore: { setEventEditorState },
			}

			EditorMixin.methods.closeEditor.call(vm)

			expect(setEventEditorState).toHaveBeenCalledExactlyOnceWith(null)
		})
	})

	describe('beforeRouteLeave', () => {
		/**
		 * Leave the editor route of a vm that saves successfully or fails to save.
		 *
		 * @param toName Name of the route to navigate to
		 * @param saveFails Whether saving the event fails
		 */
		async function leave(toName, saveFails = false) {
			const setEventEditorState = vi.fn()
			const next = vi.fn()
			const vm = {
				requiresActionOnRouteLeave: true,
				save: saveFails ? vi.fn().mockRejectedValue(new Error('Failed')) : vi.fn().mockResolvedValue(),
				eventEditorExtensionInstancesStore: { setEventEditorState },
			}
			await EditorMixin.beforeRouteLeave.call(vm, { name: toName }, { name: 'EditPopoverView' }, next)
			return { setEventEditorState, next }
		}

		it('disposes the event editor extensions when leaving to a route without editor', async () => {
			const { setEventEditorState, next } = await leave('CalendarView')
			expect(setEventEditorState).toHaveBeenCalledExactlyOnceWith(null)
			expect(next).toHaveBeenCalledExactlyOnceWith()
		})

		it('keeps the event editor extensions when another editor takes over the event', async () => {
			const { setEventEditorState, next } = await leave('EditFullView')
			expect(setEventEditorState).not.toHaveBeenCalled()
			expect(next).toHaveBeenCalledExactlyOnceWith()
		})

		it('keeps the event editor extensions when the editor stays open, as saving failed', async () => {
			const { setEventEditorState, next } = await leave('CalendarView', true)
			expect(setEventEditorState).not.toHaveBeenCalled()
			expect(next).toHaveBeenCalledExactlyOnceWith(false)
		})
	})
})
