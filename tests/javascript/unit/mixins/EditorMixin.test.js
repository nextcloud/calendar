/**
 * SPDX-FileCopyrightText: 2019 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
import EditorMixin from '@/mixins/EditorMixin.js'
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
		it('does not execute a disallowed deletion mode', async () => {
			const deleteCalendarObjectInstance = vi.fn()
			const vm = {
				calendarObject: {},
				canDelete: vi.fn().mockReturnValue(false),
				calendarObjectInstanceStore: { deleteCalendarObjectInstance },
				isLoading: false,
			}

			await EditorMixin.methods.delete.call(vm, 'occurrence')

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

			await EditorMixin.methods.delete.call(vm, 'series')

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
			// Once the user chose which occurrences to edit, only that scope can be saved
			[{ isRecurringInstance: true, editScope: 'occurrence' }, 'occurrence', true],
			[{ isRecurringInstance: true, editScope: 'occurrence' }, 'future', false],
			[{ isRecurringInstance: true, editScope: 'occurrence' }, 'series', false],
			[{ isRecurringInstance: true, editScope: 'future' }, 'occurrence', false],
			[{ isRecurringInstance: true, editScope: 'future' }, 'future', true],
			[{ isRecurringInstance: true, editScope: 'future' }, 'series', false],
			// A change of the recurrence rule still forces "this and future"
			[{ isRecurringInstance: true, editScope: 'occurrence', requiresFutureUpdate: true }, 'future', true],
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

	describe('needsEditScope', () => {
		it.each([
			[{ canUpdate: () => true }, true],
			[{ canUpdate: () => true, editScope: 'future' }, false],
			// The first occurrence and recurrence exceptions only allow one scope
			[{ canUpdate: (scope) => scope === 'series' }, false],
			[{ canUpdate: (scope) => scope === 'occurrence' }, false],
			[{ canUpdate: () => false }, false],
		])('asks for the scope only when all scopes are possible and none was chosen', (vm, expected) => {
			expect(EditorMixin.computed.needsEditScope.call({ editScope: null, ...vm })).toBe(expected)
		})
	})

	describe('editScopeButtons', () => {
		it.each([
			[0, 'occurrence'],
			[1, 'future'],
			[2, 'series'],
		])('button %i picks the %s scope', (index, scope) => {
			const vm = { editScopeChoice: null }

			EditorMixin.computed.editScopeButtons.call(vm)[index].callback()

			expect(vm.editScopeChoice).toBe(scope)
		})
	})

	describe('editScopeDialogClosed', () => {
		it('applies the picked scope once the dialog has closed', () => {
			const vm = { editScopeChoice: 'future', chooseEditScope: vi.fn(), dismissEditScope: vi.fn() }

			EditorMixin.methods.editScopeDialogClosed.call(vm, false)

			expect(vm.chooseEditScope).toHaveBeenCalledWith('future')
			expect(vm.dismissEditScope).not.toHaveBeenCalled()
			expect(vm.editScopeChoice).toBeNull()
		})

		it('leaves editing when the dialog was closed without picking a scope', () => {
			const vm = { editScopeChoice: null, chooseEditScope: vi.fn(), dismissEditScope: vi.fn() }

			EditorMixin.methods.editScopeDialogClosed.call(vm, false)

			expect(vm.chooseEditScope).not.toHaveBeenCalled()
			expect(vm.dismissEditScope).toHaveBeenCalled()
		})

		it('does nothing while the dialog is open', () => {
			const vm = { editScopeChoice: null, chooseEditScope: vi.fn(), dismissEditScope: vi.fn() }

			EditorMixin.methods.editScopeDialogClosed.call(vm, true)

			expect(vm.chooseEditScope).not.toHaveBeenCalled()
			expect(vm.dismissEditScope).not.toHaveBeenCalled()
		})
	})

	describe('chooseEditScope', () => {
		/**
		 * @param {object} firstOccurrence The first occurrence of the series
		 * @return {object} The editor's vm
		 */
		function getVm(firstOccurrence) {
			return {
				requiresActionOnRouteLeave: true,
				calendarObject: {
					calendarComponent: {
						* getComponentIterator() {
							yield {
								name: 'VEVENT',
								hasProperty: () => false,
								startDate: 'master-dtstart',
								recurrenceManager: { getClosestOccurrence: () => firstOccurrence },
							}
						},
					},
				},
				eventComponent: { name: 'VEVENT' },
				calendarObjectInstanceStore: { setEditScope: vi.fn() },
				openSeriesEditor: vi.fn(),
			}
		}

		it.each(['occurrence', 'future'])('keeps editing the opened occurrence for %s', (scope) => {
			const vm = getVm(null)

			EditorMixin.methods.chooseEditScope.call(vm, scope)

			expect(vm.calendarObjectInstanceStore.setEditScope).toHaveBeenCalledWith(scope)
			expect(vm.openSeriesEditor).not.toHaveBeenCalled()
		})

		it('opens the series itself (its first occurrence) for the entire series', () => {
			const vm = getVm({
				isRecurrenceException: () => false,
				getReferenceRecurrenceId: () => ({ unixTime: 1788775200 }),
			})

			EditorMixin.methods.chooseEditScope.call(vm, 'series')

			expect(vm.openSeriesEditor).toHaveBeenCalledWith('1788775200')
		})

		it('keeps editing the opened occurrence when the first occurrence is a recurrence exception', () => {
			const vm = getVm({ isRecurrenceException: () => true })

			EditorMixin.methods.chooseEditScope.call(vm, 'series')

			expect(vm.calendarObjectInstanceStore.setEditScope).toHaveBeenCalledWith('series')
			expect(vm.openSeriesEditor).not.toHaveBeenCalled()
		})
	})

	describe('openSeriesEditor', () => {
		it('opens the full editor on the given occurrence without saving', () => {
			const vm = {
				requiresActionOnRouteLeave: true,
				$route: { name: 'EditFullView', params: { object: 'object-1', recurrenceId: '1789898400', view: 'timeGridWeek' } },
				$router: { push: vi.fn() },
			}

			EditorMixin.methods.openSeriesEditor.call(vm, '1788775200')

			expect(vm.requiresActionOnRouteLeave).toBe(false)
			expect(vm.$router.push).toHaveBeenCalledWith({
				name: 'EditFullView',
				params: { object: 'object-1', recurrenceId: '1788775200', view: 'timeGridWeek' },
			})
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
				isEditingBaseInstance : false,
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
			expect(vm.isEditingBaseInstance ).toBe(true)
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
			const saveCalendarObjectInstance = vi.fn().mockResolvedValue()
			const vm = {
				calendarObject: {},
				calendarId: 'calendar-1',
				requiresFutureUpdate: false,
				canUpdate: vi.fn().mockReturnValue(true),
				calendarObjectInstanceStore: { saveCalendarObjectInstance },
				isLoading: false,
				isSaving: false,
			}

			await EditorMixin.methods.save.call(vm, 'series')

			expect(saveCalendarObjectInstance).toHaveBeenCalledWith({
				scope: 'series',
				calendarId: 'calendar-1',
			})
			expect(vm.isLoading).toBe(false)
			expect(vm.isSaving).toBe(false)
		})

		it('saves with the scope chosen before editing when no scope is given (e.g. when leaving the editor)', async () => {
			const saveCalendarObjectInstance = vi.fn().mockResolvedValue()
			const vm = {
				calendarObject: {},
				calendarId: 'calendar-1',
				editScope: 'future',
				requiresFutureUpdate: false,
				canUpdate: vi.fn().mockReturnValue(true),
				calendarObjectInstanceStore: { saveCalendarObjectInstance },
				isLoading: false,
				isSaving: false,
			}

			await EditorMixin.methods.save.call(vm)

			expect(vm.canUpdate).toHaveBeenCalledWith('future')
			expect(saveCalendarObjectInstance).toHaveBeenCalledWith({
				scope: 'future',
				calendarId: 'calendar-1',
			})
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

	describe('keyboardCloseEditor', () => {
		it('cancels the editor', () => {
			const cancel = vi.fn()
			EditorMixin.methods.keyboardCloseEditor.call({ cancel })

			expect(cancel).toHaveBeenCalledWith(false)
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
})
