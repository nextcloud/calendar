/**
 * SPDX-FileCopyrightText: 2019 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
import { showConfirmation } from '@nextcloud/dialogs'
import { loadState } from '@nextcloud/initial-state'
import EditorMixin from '@/mixins/EditorMixin.js'
import { checkResourceAvailability } from '@/services/freeBusyService.js'
import { ViewMode } from '@/utils/router.js'

vi.mock('@nextcloud/dialogs')
vi.mock('@nextcloud/initial-state')
vi.mock('@/services/freeBusyService.js')

/**
 * @param {object} overrides Properties to override on the attendee stub
 * @return {object} An attendee stub
 */
function createAttendee(overrides = {}) {
	const { userType = 'ROOM', scheduleStatus = null, ...rest } = overrides
	return {
		uri: 'mailto:room1@localhost',
		commonName: 'Room 1',
		participationStatus: 'NEEDS-ACTION',
		attendeeProperty: {
			userType,
			getParameterFirstValue: () => scheduleStatus,
		},
		...rest,
	}
}

/**
 * @param {object[]} attendees Attendees of the event
 * @param {object} overrides Properties to override on the component stub
 * @return {object} A component stub for confirmBookedResources
 */
function createConfirmVm(attendees, overrides = {}) {
	return {
		isReadOnly: false,
		isViewedByOrganizer: true,
		calendarObjectInstance: {
			attendees,
			eventComponent: { startDate: 'start', endDate: 'end' },
		},
		principalsStore: { getCurrentUserPrincipalEmail: 'user@localhost' },
		...overrides,
	}
}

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
	})

	describe('confirmBookedResources', () => {
		beforeEach(() => {
			vi.clearAllMocks()
			loadState.mockReturnValue(true)
		})

		it('continues without asking when all pending resources are available', async () => {
			checkResourceAvailability.mockResolvedValue()
			const vm = createConfirmVm([createAttendee()])

			await expect(EditorMixin.methods.confirmBookedResources.call(vm)).resolves.toBe(true)

			expect(checkResourceAvailability).toHaveBeenCalledWith(
				[{ email: 'room1@localhost', displayName: 'Room 1', isAvailable: true }],
				'user@localhost',
				'start',
				'end',
			)
			expect(showConfirmation).not.toHaveBeenCalled()
		})

		it.each([
			[true],
			[false],
		])('asks the user when a pending resource is already booked and returns the answer (%s)', async (answer) => {
			checkResourceAvailability.mockImplementation(async (options) => {
				options[0].isAvailable = false
			})
			showConfirmation.mockResolvedValue(answer)
			const vm = createConfirmVm([
				createAttendee(),
				createAttendee({ uri: 'mailto:room2@localhost', commonName: 'Room 2' }),
			])

			await expect(EditorMixin.methods.confirmBookedResources.call(vm)).resolves.toBe(answer)

			expect(showConfirmation).toHaveBeenCalledOnce()
			expect(showConfirmation.mock.calls[0][0].text).toContain('Room 1')
			expect(showConfirmation.mock.calls[0][0].text).not.toContain('Room 2')
		})

		it('does not save when the dialog is closed without an answer', async () => {
			checkResourceAvailability.mockImplementation(async (options) => {
				options[0].isAvailable = false
			})
			showConfirmation.mockRejectedValue(new Error('Dialog closed'))
			const vm = createConfirmVm([createAttendee()])

			await expect(EditorMixin.methods.confirmBookedResources.call(vm)).resolves.toBe(false)
		})

		it('continues when the availability check fails', async () => {
			checkResourceAvailability.mockRejectedValue(new Error('Network error'))
			const vm = createConfirmVm([createAttendee()])

			await expect(EditorMixin.methods.confirmBookedResources.call(vm)).resolves.toBe(true)

			expect(showConfirmation).not.toHaveBeenCalled()
		})

		it.each([
			['individual attendees', [createAttendee({ userType: 'INDIVIDUAL' })]],
			['accepted resources', [createAttendee({ participationStatus: 'ACCEPTED' })]],
			['declined resources', [createAttendee({ participationStatus: 'DECLINED' })]],
			['resources with a scheduling result', [createAttendee({ scheduleStatus: '1.2' })]],
		])('does not check %s', async (_, attendees) => {
			const vm = createConfirmVm(attendees)

			await expect(EditorMixin.methods.confirmBookedResources.call(vm)).resolves.toBe(true)

			expect(checkResourceAvailability).not.toHaveBeenCalled()
		})

		it.each([
			['the event is read-only', { isReadOnly: true }],
			['the user is not the organizer', { isViewedByOrganizer: false }],
		])('does not check resources when %s', async (_, overrides) => {
			const vm = createConfirmVm([createAttendee()], overrides)

			await expect(EditorMixin.methods.confirmBookedResources.call(vm)).resolves.toBe(true)

			expect(checkResourceAvailability).not.toHaveBeenCalled()
		})

		it('does not check resources when resource booking is disabled', async () => {
			loadState.mockReturnValue(false)
			const vm = createConfirmVm([createAttendee()])

			await expect(EditorMixin.methods.confirmBookedResources.call(vm)).resolves.toBe(true)

			expect(checkResourceAvailability).not.toHaveBeenCalled()
		})
	})

	describe('saveAndLeave', () => {
		it('does not save or close the editor when the user cancels because of booked resources', async () => {
			const vm = {
				confirmBookedResources: vi.fn().mockResolvedValue(false),
				save: vi.fn(),
				closeEditor: vi.fn(),
				requiresActionOnRouteLeave: true,
			}

			await EditorMixin.methods.saveAndLeave.call(vm, 'occurrence')

			expect(vm.save).not.toHaveBeenCalled()
			expect(vm.closeEditor).not.toHaveBeenCalled()
			expect(vm.requiresActionOnRouteLeave).toBe(true)
		})

		it('saves and closes the editor when confirmed', async () => {
			const vm = {
				confirmBookedResources: vi.fn().mockResolvedValue(true),
				save: vi.fn().mockResolvedValue(),
				closeEditor: vi.fn(),
				requiresActionOnRouteLeave: true,
			}

			await EditorMixin.methods.saveAndLeave.call(vm, 'series')

			expect(vm.save).toHaveBeenCalledWith('series')
			expect(vm.closeEditor).toHaveBeenCalled()
			expect(vm.requiresActionOnRouteLeave).toBe(false)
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
})
