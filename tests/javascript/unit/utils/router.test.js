/**
 * SPDX-FileCopyrightText: 2019 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
import { loadState } from '@nextcloud/initial-state'
import {
	getCalendarView,
	getEditorLocation,
	getEditorStateFromRoute,
	getEditorTargetKey,
	getInitialView,
	getPreferredEditorKind,
	getPrefixedRoute,
	getViewMode,
	getViewSelectionLocation,
	ROLLING_YEAR_LIST_VIEW,
	ViewMode,
} from '@/utils/router.js'

vi.mock('@nextcloud/initial-state')

describe('utils/router test suite', () => {
	beforeEach(() => {
		loadState.mockClear()
	})

	it('should use the rolling year only when the list URL requests it', () => {
		expect(getCalendarView('listMonth', 'year')).toBe(ROLLING_YEAR_LIST_VIEW)
		expect(getCalendarView('listMonth')).toBe('listMonth')
		expect(getCalendarView('listMonth', 'quarter')).toBe('listMonth')
		expect(getCalendarView('dayGridMonth', 'year')).toBe('dayGridMonth')
	})

	it('should open the yearly list from the view selector even on a monthly list URL', () => {
		const route = {
			name: 'EmbedCalendarView',
			params: { tokens: 'shared', view: 'listMonth', firstDay: 'now' },
			query: {},
		}

		expect(getViewSelectionLocation(route, 'listMonth')).toEqual({
			name: route.name,
			params: route.params,
			query: { show: 'year' },
		})
		expect(getViewSelectionLocation({ ...route, query: { show: 'year' } }, 'listMonth')).toBeNull()
	})

	it('should remove the yearly list option when selecting a different view', () => {
		const route = {
			name: 'CalendarView',
			params: { view: 'listMonth', firstDay: 'now' },
			query: { show: 'year' },
		}

		expect(getViewSelectionLocation(route, 'dayGridMonth')).toEqual({
			name: route.name,
			params: { view: 'dayGridMonth', firstDay: 'now' },
			query: { show: undefined },
		})
	})

	it('should get the initial view', () => {
		loadState
			.mockReturnValueOnce('dayGridView')
			.mockImplementationOnce(() => { throw new Error() })

		expect(getInitialView()).toEqual('dayGridView')
		expect(getInitialView()).toEqual('dayGridMonth')

		expect(loadState).toHaveBeenCalledTimes(2)
		expect(loadState).toHaveBeenNthCalledWith(1, 'calendar', 'initial_view')
		expect(loadState).toHaveBeenNthCalledWith(2, 'calendar', 'initial_view')
	})

	it.each([
		[false, 1920, 1080, 'popover'],
		[true, 1920, 1080, 'full'],
		[false, 851, 401, 'popover'],
		[false, 850, 1080, 'full'],
		[false, 1920, 400, 'full'],
	])('should get the preferred editor (skip popover: %s, %ix%i): %s', (skipPopover, innerWidth, innerHeight, expected) => {
		expect(getPreferredEditorKind(skipPopover, { innerWidth, innerHeight })).toEqual(expected)
	})

	it.each([
		['EditPopoverView', 'popover'],
		['PublicEditFullView', 'full'],
		['EmbedEditPopoverView', 'popover'],
	])('should get the editor state of an existing event from the route %s', (name, kind) => {
		const route = { name, params: { view: 'dayGridMonth', firstDay: 'now', object: 'object-1', recurrenceId: '1735722000' } }

		expect(getEditorStateFromRoute(route)).toEqual({
			kind,
			target: { mode: 'edit', objectId: 'object-1', recurrenceId: '1735722000' },
		})
	})

	it('should get the editor state of a new event from the route', () => {
		const route = { name: 'NewFullView', params: { view: 'dayGridMonth', firstDay: 'now', allDay: '1', dtstart: '1735689600', dtend: '1735776000' } }

		expect(getEditorStateFromRoute(route)).toEqual({
			kind: 'full',
			target: { mode: 'new', allDay: true, start: 1735689600, end: 1735776000 },
		})
	})

	it.each([
		[{ name: 'CalendarView', params: {} }],
		[{ name: 'PublicCalendarView', params: {} }],
		[{ name: undefined, params: {} }],
		[undefined],
	])('should get no editor state from a route without editor: %j', (route) => {
		expect(getEditorStateFromRoute(route)).toBeNull()
	})

	it('should build the location of an editor on top of the current view', () => {
		const route = {
			name: 'PublicCalendarView',
			params: { tokens: 'shared', view: 'listMonth', firstDay: 'now' },
			query: { show: 'year' },
		}

		expect(getEditorLocation(route, 'full', { mode: 'edit', objectId: 'object-1', recurrenceId: 1735722000 })).toEqual({
			name: 'PublicEditFullView',
			params: { tokens: 'shared', view: 'listMonth', firstDay: 'now', object: 'object-1', recurrenceId: '1735722000' },
			query: { show: 'year' },
		})
	})

	it('should replace the event of the current editor when building a location', () => {
		const route = {
			name: 'EditPopoverView',
			params: { view: 'timeGridWeek', firstDay: '2026-01-01', object: 'object-1', recurrenceId: '1735722000' },
			query: {},
		}

		expect(getEditorLocation(route, 'popover', { mode: 'new', allDay: false, start: 1735689600, end: 1735693200 })).toEqual({
			name: 'NewPopoverView',
			params: { view: 'timeGridWeek', firstDay: '2026-01-01', allDay: '0', dtstart: '1735689600', dtend: '1735693200' },
			query: {},
		})
		expect(getEditorLocation(route, 'popover', null)).toEqual({
			name: 'CalendarView',
			params: { view: 'timeGridWeek', firstDay: '2026-01-01' },
			query: {},
		})
	})

	it('should identify the event of an editor, sharing one key for all new events', () => {
		expect(getEditorTargetKey({ mode: 'edit', objectId: 'object-1', recurrenceId: '1' }))
			.not.toEqual(getEditorTargetKey({ mode: 'edit', objectId: 'object-1', recurrenceId: '2' }))
		expect(getEditorTargetKey({ mode: 'new', allDay: false, start: 1, end: 2 }))
			.toEqual(getEditorTargetKey({ mode: 'new', allDay: true, start: 3, end: 4 }))
	})

	it('should provide the prefixed route name to navigate to', () => {
		expect(getPrefixedRoute('PublicCalendarView', 'EditPopoverView')).toEqual('PublicEditPopoverView')
		expect(getPrefixedRoute('PublicEditPopoverView', 'CalendarView')).toEqual('PublicCalendarView')

		expect(getPrefixedRoute('EmbedCalendarView', 'EditPopoverView')).toEqual('EmbedEditPopoverView')
		expect(getPrefixedRoute('EmbedEditPopoverView', 'CalendarView')).toEqual('EmbedCalendarView')

		expect(getPrefixedRoute('CalendarView', 'EditPopoverView')).toEqual('EditPopoverView')
		expect(getPrefixedRoute('EditPopoverView', 'CalendarView')).toEqual('CalendarView')
	})

	it('should always report widget mode when isWidget is true, regardless of route', () => {
		expect(getViewMode('PublicCalendarView', true)).toEqual(ViewMode.WIDGET)
		expect(getViewMode('EmbedCalendarView', true)).toEqual(ViewMode.WIDGET)
		expect(getViewMode('CalendarView', true)).toEqual(ViewMode.WIDGET)
		expect(getViewMode(undefined, true)).toEqual(ViewMode.WIDGET)
	})

	it('should derive the view mode from the route name when not a widget', () => {
		expect(getViewMode('PublicCalendarView')).toEqual(ViewMode.PUBLIC)
		expect(getViewMode('PublicEditPopoverView')).toEqual(ViewMode.PUBLIC)

		expect(getViewMode('EmbedCalendarView')).toEqual(ViewMode.EMBEDDED)
		expect(getViewMode('EmbedEditFullView')).toEqual(ViewMode.EMBEDDED)

		expect(getViewMode('CalendarView')).toEqual(ViewMode.USER)
		expect(getViewMode('EditPopoverView')).toEqual(ViewMode.USER)
	})

	it('should default to user mode when there is no route name', () => {
		expect(getViewMode(undefined)).toEqual(ViewMode.USER)
		expect(getViewMode(null)).toEqual(ViewMode.USER)
	})
})
