/*!
 * SPDX-FileCopyrightText: 2019 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { createEvent, DateTimeValue } from '@nextcloud/calendar-js'
import { createPinia, setActivePinia } from 'pinia'
import { markRaw } from 'vue'
import { useDialog } from '@/composables/useDialog'
import EditorMixin from '@/mixins/EditorMixin.js'
import useCalendarObjectInstanceStore from '@/store/calendarObjectInstance.js'
import { ViewMode } from '@/utils/router.js'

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
		 * @param {string} principalEmail Current user's principal address
		 */
		function editor(organizerUri, attendeeUris, principalEmail = 'mailto:user@example.com') {
			const vm = {
				isReadOnly: false,
				principalsStore: { getCurrentUserPrincipalEmail: principalEmail },
				calendarObjectInstance: {
					organizer: { uri: organizerUri },
					attendees: attendeeUris.map((uri) => ({ uri })),
				},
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
	})

	describe('canDelete', () => {
		it.each([
			[{ calendarObject: null }, 'occurrence', false],
			[{ calendarObject: { existsOnServer: false } }, 'occurrence', false],
			[{ isReadOnly: true }, 'occurrence', false],
			[{ isLoading: true }, 'occurrence', false],
			[{ isRecurringInstance: false }, 'occurrence', true],
			[{ isRecurringInstance: false }, 'series', false],
		])('restricts deletion by availability and recurrence', (overrides, scope, expected) => {
			const vm = {
				calendarObject: { existsOnServer: true },
				isReadOnly: false,
				isLoading: false,
				isRecurringInstance: false,
				allowedEditModes: ['occurrence', 'future', 'series'],
				...overrides,
			}
			expect(EditorMixin.methods.canDelete.call(vm, scope)).toBe(expected)
		})

		it.each([
			[['occurrence', 'future', 'series'], 'future', true],
			[['occurrence', 'series'], 'occurrence', true],
			[['occurrence', 'series'], 'future', false],
			[['series'], 'occurrence', false],
			[['series'], 'series', true],
		])('allows a recurring occurrence with edit modes %o to be deleted with scope %s: %s', (allowedEditModes, scope, expected) => {
			const vm = {
				calendarObject: { existsOnServer: true },
				isReadOnly: false,
				isLoading: false,
				isRecurringInstance: true,
				allowedEditModes,
			}
			expect(EditorMixin.methods.canDelete.call(vm, scope)).toBe(expected)
		})
	})

	describe('delete', () => {
		/**
		 * @param {boolean} canDelete Whether the deletion is allowed
		 * @param {Function} deleteCalendarObjectInstance Store action mock
		 * @return {object} The component instance
		 */
		function setUpVm(canDelete, deleteCalendarObjectInstance) {
			return {
				calendarObject: {},
				isReadOnly: false,
				isViewedByAttendee: false,
				canDelete: vi.fn().mockReturnValue(canDelete),
				calendarObjectInstanceStore: { deleteCalendarObjectInstance },
				isLoading: false,
			}
		}

		it('does not execute a disallowed deletion scope', async () => {
			const vm = setUpVm(false, vi.fn())

			await EditorMixin.methods.delete.call(vm, 'occurrence')

			expect(vm.calendarObjectInstanceStore.deleteCalendarObjectInstance).not.toHaveBeenCalled()
			expect(vm.isLoading).toBe(false)
		})

		it('executes an allowed deletion scope with the viewer state', async () => {
			const vm = setUpVm(true, vi.fn().mockResolvedValue())

			await EditorMixin.methods.delete.call(vm, 'series')

			expect(vm.calendarObjectInstanceStore.deleteCalendarObjectInstance).toHaveBeenCalledWith({
				scope: 'series',
				isReadOnly: false,
				isViewedByAttendee: false,
			})
			expect(vm.isLoading).toBe(false)
		})

		it('stops loading when the deletion fails', async () => {
			const vm = setUpVm(true, vi.fn().mockRejectedValue(new Error('Failed')))

			await expect(EditorMixin.methods.delete.call(vm, 'series')).rejects.toThrow()
			expect(vm.isLoading).toBe(false)
		})
	})

	describe('saveButtonLabel', () => {
		it.each([
			[true, 'Save'],
			[false, 'Update'],
		])('when the event is new: %s, is labelled %s', (isNew, label) => {
			expect(EditorMixin.computed.saveButtonLabel.call({ isNew })).toBe(label)
		})
	})

	describe('canSave', () => {
		it.each([
			[{ calendarObject: null }, false],
			[{ isReadOnly: true }, false],
			[{ isLoading: true }, false],
			[{ editMode: null }, false],
			[{ calendarObject: { existsOnServer: false } }, false],
			[{ calendarObject: { existsOnServer: false }, isNew: true }, true],
			[{}, true],
		])('requires a writable, loaded event with a chosen edit mode', (overrides, expected) => {
			const vm = {
				calendarObject: { existsOnServer: true },
				isReadOnly: false,
				isLoading: false,
				isNew: false,
				editMode: 'occurrence',
				...overrides,
			}
			expect(EditorMixin.computed.canSave.call(vm)).toBe(expected)
		})
	})

	describe('canModifyCalendar and canModifyRecurrence', () => {
		it.each([
			[null, false, false],
			['occurrence', false, false],
			['future', false, true],
			['series', true, true],
		])('in mode %s allow changing the calendar: %s, the recurrence: %s', (editMode, canModifyCalendar, canModifyRecurrence) => {
			expect(EditorMixin.computed.canModifyCalendar.call({ editMode })).toBe(canModifyCalendar)
			expect(EditorMixin.computed.canModifyRecurrence.call({ editMode })).toBe(canModifyRecurrence)
		})
	})

	describe('allowedEditModes', () => {
		it('asks the store with the viewer state', () => {
			const getAllowedEditModes = vi.fn().mockReturnValue(['series'])
			const vm = {
				isReadOnly: false,
				isViewedByAttendee: true,
				calendarObjectInstanceStore: { getAllowedEditModes },
			}

			expect(EditorMixin.computed.allowedEditModes.call(vm)).toEqual(['series'])
			expect(getAllowedEditModes).toHaveBeenCalledWith({ isReadOnly: false, isViewedByAttendee: true })
		})
	})

	describe('editModeOptions', () => {
		it('labels each allowed mode in order', () => {
			const options = EditorMixin.computed.editModeOptions.call({ allowedEditModes: ['occurrence', 'future', 'series'] })

			expect(options.map((option) => option.mode)).toEqual(['occurrence', 'future', 'series'])
			expect(options.map((option) => option.label)).toEqual([
				'Edit this occurrence',
				'Edit this and future occurrences',
				'Edit entire series',
			])
		})
	})

	describe('editModeHint', () => {
		it('is only shown for recurring events with a chosen mode', () => {
			const recurring = { isPartOfRecurrenceSet: () => true }
			const single = { isPartOfRecurrenceSet: () => false }

			expect(EditorMixin.computed.editModeHint.call({ selectedInstance: single, editMode: 'series' })).toBeNull()
			expect(EditorMixin.computed.editModeHint.call({ selectedInstance: recurring, editMode: null })).toBeNull()
			expect(EditorMixin.computed.editModeHint.call({ selectedInstance: recurring, editMode: 'occurrence' })).toBe('Changes apply to this occurrence only')
		})
	})

	describe('beginEdit', () => {
		it('passes the viewer state to the store', () => {
			const beginEdit = vi.fn()
			const vm = {
				isReadOnly: false,
				isViewedByAttendee: false,
				calendarObjectInstanceStore: { beginEdit },
			}

			EditorMixin.methods.beginEdit.call(vm, 'future')

			expect(beginEdit).toHaveBeenCalledWith({ mode: 'future', isReadOnly: false, isViewedByAttendee: false })
		})
	})

	describe('save', () => {
		/**
		 * @param {object} overrides Properties to override
		 * @return {object} The component instance
		 */
		function setUpVm(overrides = {}) {
			const vm = {
				calendarObject: {},
				calendarId: 'calendar-1',
				canSave: true,
				isNew: false,
				isLoading: false,
				isSaving: false,
				calendarObjectInstance: { eventComponent: { markDirty: vi.fn() } },
				calendarObjectInstanceStore: {
					getOrphanedRecurrenceExceptions: vi.fn().mockReturnValue([]),
					saveCalendarObjectInstance: vi.fn().mockResolvedValue(),
				},
				...overrides,
			}
			vm.confirmOrphanedExceptionsRemoval = EditorMixin.methods.confirmOrphanedExceptionsRemoval.bind(vm)
			return vm
		}

		it('does nothing but allows leaving when saving is not possible', async () => {
			const vm = setUpVm({ canSave: false })

			await expect(EditorMixin.methods.save.call(vm)).resolves.toBe(true)
			expect(vm.calendarObjectInstanceStore.saveCalendarObjectInstance).not.toHaveBeenCalled()
		})

		it('saves in the chosen mode', async () => {
			const vm = setUpVm()

			await expect(EditorMixin.methods.save.call(vm)).resolves.toBe(true)
			expect(vm.calendarObjectInstanceStore.saveCalendarObjectInstance).toHaveBeenCalledWith({ calendarId: 'calendar-1' })
			expect(vm.isLoading).toBe(false)
			expect(vm.isSaving).toBe(false)
		})

		it.each([
			[false, false],
			[true, true],
		])('when exceptions would be removed and the user confirms: %s, it saves: %s', async (confirmed, saved) => {
			const vm = setUpVm()
			vm.calendarObjectInstanceStore.getOrphanedRecurrenceExceptions.mockReturnValue([{}, {}])
			const { dialogCurrent, answerDialog, closeDialog } = useDialog()

			const result = EditorMixin.methods.save.call(vm)
			expect(dialogCurrent.value?.options.name).toBe('Remove modified occurrences?')
			expect(dialogCurrent.value?.options.message).toBe('2 modified occurrences no longer match the new recurrence and will be removed.')
			answerDialog(confirmed ? 'confirm' : undefined)
			closeDialog()

			await expect(result).resolves.toBe(saved)
			expect(vm.calendarObjectInstanceStore.saveCalendarObjectInstance).toHaveBeenCalledTimes(saved ? 1 : 0)
		})
	})

	describe('saveAndLeave', () => {
		it.each([
			[true, true],
			[false, false],
		])('when saving returns %s, it closes the editor: %s', async (saved, closed) => {
			const vm = {
				requiresActionOnRouteLeave: true,
				save: vi.fn().mockResolvedValue(saved),
				closeEditor: vi.fn(),
			}

			await EditorMixin.methods.saveAndLeave.call(vm)

			expect(vm.closeEditor).toHaveBeenCalledTimes(closed ? 1 : 0)
			expect(vm.requiresActionOnRouteLeave).toBe(!closed)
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
		it('saves only when saving is possible', () => {
			const saveAndLeave = vi.fn()
			EditorMixin.methods.keyboardSaveEvent.call({ canSave: false, saveAndLeave })
			expect(saveAndLeave).not.toHaveBeenCalled()

			EditorMixin.methods.keyboardSaveEvent.call({ canSave: true, saveAndLeave })
			expect(saveAndLeave).toHaveBeenCalledWith()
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
				keyboardCloseEditor: vi.fn(),
				keyboardSaveEvent: vi.fn(),
				keyboardDeleteEvent: vi.fn(),
				keyboardDuplicateEvent: vi.fn(),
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

	describe('beforeRouteLeave', () => {
		/**
		 * @param {object} overrides Properties to override
		 * @return {object} The component instance
		 */
		function setUpVm(overrides = {}) {
			return {
				requiresActionOnRouteLeave: true,
				save: vi.fn().mockResolvedValue(true),
				calendarObjectInstanceStore: { resetCalendarObjectInstanceObjectIdAndRecurrenceId: vi.fn() },
				...overrides,
			}
		}

		const from = { name: 'EditPopoverView' }
		const to = { name: 'CalendarView' }

		it('saves and ends the edit when leaving the editor', async () => {
			const vm = setUpVm()
			const next = vi.fn()

			await EditorMixin.beforeRouteLeave.call(vm, to, from, next)

			expect(vm.save).toHaveBeenCalled()
			expect(vm.calendarObjectInstanceStore.resetCalendarObjectInstanceObjectIdAndRecurrenceId).toHaveBeenCalled()
			expect(next).toHaveBeenCalledWith()
		})

		it('stays in the editor with its edit when saving was cancelled', async () => {
			const vm = setUpVm({ save: vi.fn().mockResolvedValue(false) })
			const next = vi.fn()

			await EditorMixin.beforeRouteLeave.call(vm, to, from, next)

			expect(vm.calendarObjectInstanceStore.resetCalendarObjectInstanceObjectIdAndRecurrenceId).not.toHaveBeenCalled()
			expect(next).toHaveBeenCalledWith(false)
		})

		it('hands the edit over without saving when opening more details', async () => {
			const vm = setUpVm({ requiresActionOnRouteLeave: false })
			const next = vi.fn()

			await EditorMixin.beforeRouteLeave.call(vm, { name: 'EditFullView' }, from, next)

			expect(vm.save).not.toHaveBeenCalled()
			expect(vm.calendarObjectInstanceStore.resetCalendarObjectInstanceObjectIdAndRecurrenceId).not.toHaveBeenCalled()
			expect(next).toHaveBeenCalledWith()
		})
	})
})
