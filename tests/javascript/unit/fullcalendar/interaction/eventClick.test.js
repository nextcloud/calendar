/**
 * SPDX-FileCopyrightText: 2019 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
import { showInfo } from '@nextcloud/dialogs'
import { emit } from '@nextcloud/event-bus'
import { translate } from '@nextcloud/l10n'
import { createPinia, setActivePinia } from 'pinia'
import eventClick from '@/fullcalendar/interaction/eventClick.js'
import useCalendarsStore from '@/store/calendars.js'
import useSettingsStore from '@/store/settings.js'
import useUiStore from '@/store/ui.ts'
import {
	getViewMode,
	ViewMode,
} from '@/utils/router.js'

vi.mock('@/utils/router.js')
vi.mock('@nextcloud/l10n')
vi.mock('@nextcloud/dialogs')
vi.mock('@nextcloud/event-bus')

describe('fullcalendar/eventClick test suite', () => {
	beforeEach(() => {
		getViewMode.mockClear()
		// Default to a normal authenticated view so tests that don't care
		// about public/embedded/widget behaviour don't need to set this up.
		getViewMode.mockReturnValue(ViewMode.USER)
		translate.mockClear()
		showInfo.mockClear()
		emit.mockClear()

		setActivePinia(createPinia())
	})

	it.each([
		[false, { innerWidth: 1920, innerHeight: 1080 }, 'popover'],
		[true, { innerWidth: 1920, innerHeight: 1080 }, 'full'],
		[false, { innerWidth: 800, innerHeight: 1080 }, 'full'],
	])('should open the editor of the clicked occurrence (skip popover: %s, %j): %s', async (skipPopover, window, kind) => {
		useSettingsStore().skipPopover = skipPopover
		const uiStore = useUiStore()
		const openEditor = vi.spyOn(uiStore, 'openEditor').mockResolvedValue()
		const resolveEditorKind = vi.spyOn(uiStore, 'resolveEditorKind').mockReturnValue(kind)

		const route = { name: 'CalendarView', params: { otherParam: '456' } }
		const eventClickFunction = eventClick(route, window)
		await eventClickFunction({ event: {
			extendedProps: {
				objectId: 'object123',
				recurrenceId: 1735722000,
				objectType: 'VEVENT',
			},
		} })

		expect(resolveEditorKind).toHaveBeenCalledExactlyOnceWith(window)
		expect(openEditor).toHaveBeenCalledExactlyOnceWith({
			mode: 'edit',
			objectId: 'object123',
			recurrenceId: '1735722000',
		}, kind)
	})

	it('should let the task link handle navigation if enabled', () => {
		const settingsStore = useSettingsStore()
		settingsStore.tasksEnabled = true

		const route = {
			name: 'EditFullView',
			params: {
				object: 'object123',
				otherParam: '456',
				recurrenceId: 'recurrence456',
			},
		}
		const window = {
			innerWidth: 1920,
			location: {
				protocol: 'http:',
				host: 'nextcloud.testing',
			},
		}
		const jsEvent = { preventDefault: vi.fn() }

		const eventClickFunction = eventClick(route, window)
		eventClickFunction({ event: {
			extendedProps: {
				davUrl: '/remote.php/dav/calendars/admin/reminders/EAFB112A-4556-404A-B807-B1E040D0F7A0.ics',
				object: 'object123',
				recurrenceId: 'recurrence456',
				objectType: 'VTODO',
			},
		}, jsEvent })

		expect(jsEvent.preventDefault).not.toHaveBeenCalled()
		expect(emit).toHaveBeenCalledWith('calendar:handle-todo-click', {
			calendarId: 'reminders',
			taskId: 'EAFB112A-4556-404A-B807-B1E040D0F7A0.ics',
		})
	})

	it.each([
		[true, 0],
		[false, 1],
	])('should open a Deck card in a popover (shown: %s)', async (shown, emitCalls) => {
		const settingsStore = useSettingsStore()
		settingsStore.tasksEnabled = true
		const calendarsStore = useCalendarsStore()
		const calendar = {
			id: 'deck',
			url: '/remote.php/dav/calendars/admin/app-generated--deck--board-12/',
		}
		calendarsStore.addCalendarMutation({ calendar })

		const route = { name: 'CalendarView', params: { otherParam: '456' } }
		const window = { innerWidth: 1920, innerHeight: 1080 }
		const showReference = vi.fn().mockResolvedValue(shown)
		const el = document.createElement('div')
		const jsEvent = { preventDefault: vi.fn() }

		const eventClickFunction = eventClick(route, window, false, showReference)
		await eventClickFunction({ el, jsEvent, event: {
			extendedProps: {
				calendarId: 'deck',
				davUrl: '/remote.php/dav/calendars/admin/app-generated--deck--board-12/card-34.ics',
				objectType: 'VTODO',
			},
		} })

		expect(showReference).toHaveBeenCalledWith({
			url: expect.stringMatching(/\/apps\/deck\/card\/34$/),
			el,
		})
		expect(jsEvent.preventDefault).toHaveBeenCalled()
		expect(useUiStore().isEditorOpen).toBe(false)
		expect(emit).toHaveBeenCalledTimes(emitCalls)
	})

	it('should do nothing when tasks is disabled and route is public', () => {
		const settingsStore = useSettingsStore()
		settingsStore.tasksEnabled = false

		const route = {
			name: 'EditFullView',
			params: {
				object: 'object123',
				otherParam: '456',
				recurrenceId: 'recurrence456',
			},
		}
		const window = {
			innerWidth: 1920,
			location: {
				protocol: 'http:',
				host: 'nextcloud.testing',
			},
		}
		const jsEvent = { preventDefault: vi.fn() }

		getViewMode
			.mockReturnValueOnce(ViewMode.PUBLIC)

		const eventClickFunction = eventClick(route, window)
		eventClickFunction({ event: {
			extendedProps: {
				davUrl: '/remote.php/dav/calendars/admin/reminders/EAFB112A-4556-404A-B807-B1E040D0F7A0.ics',
				object: 'object123',
				recurrenceId: 'recurrence456',
				objectType: 'VTODO',
			},
		}, jsEvent })

		expect(getViewMode).toHaveBeenCalledTimes(1)
		expect(getViewMode).toHaveBeenNthCalledWith(1, 'EditFullView', false)

		expect(jsEvent.preventDefault).toHaveBeenCalledTimes(1)
	})

	it('should show a hint to enable tasks app, when disabled but not public', () => {
		const settingsStore = useSettingsStore()
		settingsStore.tasksEnabled = false

		const route = {
			name: 'EditFullView',
			params: {
				object: 'object123',
				otherParam: '456',
				recurrenceId: 'recurrence456',
			},
		}
		const window = {
			innerWidth: 1920,
			location: {
				protocol: 'http:',
				host: 'nextcloud.testing',
			},
		}
		const jsEvent = { preventDefault: vi.fn() }

		getViewMode
			.mockReturnValueOnce(ViewMode.USER)
		translate
			.mockReturnValue('translated hint')

		const eventClickFunction = eventClick(route, window)
		eventClickFunction({ event: {
			extendedProps: {
				davUrl: '/remote.php/dav/calendars/admin/reminders/EAFB112A-4556-404A-B807-B1E040D0F7A0.ics',
				object: 'object123',
				recurrenceId: 'recurrence456',
				objectType: 'VTODO',
			},
		}, jsEvent })

		expect(translate).toHaveBeenCalledTimes(1)
		expect(translate).toHaveBeenNthCalledWith(1, 'calendar', 'Please ask your administrator to enable the Tasks App.')

		expect(showInfo).toHaveBeenCalledTimes(1)
		expect(showInfo).toHaveBeenNthCalledWith(1, 'translated hint')

		expect(getViewMode).toHaveBeenCalledTimes(1)
		expect(getViewMode).toHaveBeenNthCalledWith(1, 'EditFullView', false)

		expect(jsEvent.preventDefault).toHaveBeenCalledTimes(1)
	})
})
