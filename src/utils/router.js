/**
 * SPDX-FileCopyrightText: 2020 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
import { loadState } from '@nextcloud/initial-state'
import {
	dateFactory,
	getUnixTimestampFromDate,
} from '@/utils/date.js'
import logger from '@/utils/logger.js'

export const ROLLING_YEAR_LIST_VIEW = 'listRollingYear'

/**
 * Resolves the FullCalendar view for a calendar URL.
 *
 * @param {string} view The view in the URL
 * @param {unknown} show The optional show query parameter
 * @return {string}
 */
export function getCalendarView(view = 'dayGridMonth', show) {
	return view === 'listMonth' && show === 'year' ? ROLLING_YEAR_LIST_VIEW : view
}

/**
 * Builds the location for a view selected from the calendar navigation.
 *
 * @param {object} route The current route
 * @param {string} view The selected view
 * @return {object|null}
 */
export function getViewSelectionLocation(route, view) {
	const showYear = view === 'listMonth'
	if (route.params.view === view && (!showYear || route.query.show === 'year')) {
		return null
	}

	return {
		name: route.name,
		params: { ...route.params, view },
		query: { ...route.query, show: showYear ? 'year' : undefined },
	}
}

/**
 * Gets the initial view
 *
 * @return {string}
 */
export function getInitialView() {
	try {
		return loadState('calendar', 'initial_view')
	} catch (error) {
		logger.error('Failed to load initial view state', { error })
		return 'dayGridMonth'
	}
}

/**
 * Gets the editor to open, based on the user's preference and the window size
 *
 * @param {boolean} skipPopover Whether the user prefers the full editor
 * @param {{innerWidth: number, innerHeight: number}} win The window to fit the editor into
 * @return {'popover'|'full'}
 */
export function getPreferredEditorKind(skipPopover, win = window) {
	// The popover (max. 516 px wide) does not fit next to the navigation (300 px) on narrow
	// screens, and is uncomfortable to use on short ones
	if (skipPopover || win.innerWidth <= 850 || win.innerHeight <= 400) {
		return 'full'
	}

	return 'popover'
}

/**
 * Gets the editor state (kind and target) a route describes
 *
 * @param {object} route The route
 * @return {{kind: 'popover'|'full', target: object}|null} null if the route shows no editor
 */
export function getEditorStateFromRoute(route) {
	const name = route?.name?.replace(/^(Public|Embed)/, '')
	const match = /^(Edit|New)(Popover|Full)View$/.exec(name ?? '')
	if (!match) {
		return null
	}

	const kind = match[2] === 'Popover' ? 'popover' : 'full'
	if (match[1] === 'Edit') {
		return {
			kind,
			target: {
				mode: 'edit',
				objectId: route.params.object,
				recurrenceId: route.params.recurrenceId,
			},
		}
	}

	return {
		kind,
		target: {
			mode: 'new',
			allDay: route.params.allDay === '1',
			start: parseInt(route.params.dtstart, 10),
			end: parseInt(route.params.dtend, 10),
		},
	}
}

/**
 * Builds the location that shows the given editor, or no editor, on top of the current calendar view
 *
 * @param {object} route The current route
 * @param {'popover'|'full'} kind The editor to show
 * @param {object|null} target The event to show, null to show no editor
 * @return {object}
 */
export function getEditorLocation(route, kind, target) {
	const params = { ...route.params }
	for (const param of ['object', 'recurrenceId', 'allDay', 'dtstart', 'dtend']) {
		delete params[param]
	}

	let name = 'CalendarView'
	if (target?.mode === 'edit') {
		name = kind === 'full' ? 'EditFullView' : 'EditPopoverView'
		params.object = target.objectId
		params.recurrenceId = String(target.recurrenceId)
	} else if (target?.mode === 'new') {
		name = kind === 'full' ? 'NewFullView' : 'NewPopoverView'
		params.allDay = target.allDay ? '1' : '0'
		params.dtstart = String(target.start)
		params.dtend = String(target.end)
	}

	return {
		name: getPrefixedRoute(route.name, name),
		params,
		query: route.query,
	}
}

/**
 * Gets a key identifying the event an editor shows. All new events share one key,
 * as changing the time range of a new event keeps editing it.
 *
 * @param {object} target The event the editor shows
 * @return {string}
 */
export function getEditorTargetKey(target) {
	if (target.mode === 'new') {
		return 'new'
	}

	return `edit/${target.objectId}/${target.recurrenceId}`
}

/**
 * Gets the default start-date for a new event
 *
 * @return {string}
 */
export function getDefaultStartDateForNewEvent() {
	const start = dateFactory()
	start.setHours(start.getHours() + Math.ceil(start.getMinutes() / 60))
	start.setMinutes(0)

	return String(getUnixTimestampFromDate(start))
}

/**
 * Gets the default end-date for a new event
 *
 * @return {string}
 */
export function getDefaultEndDateForNewEvent() {
	// When we have a setting for default event duration,
	// this needs to be taken into consideration here
	const start = getDefaultStartDateForNewEvent()
	const end = new Date(Number(start) * 1000)
	end.setHours(end.getHours() + 1)

	return String(getUnixTimestampFromDate(end))
}

/**
 * Prefixes a desired route name based on the current route
 *
 * @param {string} currentRouteName The name of the current route
 * @param {string} toRouteName The name of the desired route
 * @return {string}
 */
export function getPrefixedRoute(currentRouteName, toRouteName) {
	if (currentRouteName.startsWith('Embed')) {
		return 'Embed' + toRouteName
	}

	if (currentRouteName.startsWith('Public')) {
		return 'Public' + toRouteName
	}

	return toRouteName
}

/**
 * The different modes the calendar app can be rendered in.
 * This is the single source of truth for what "public", "embedded"
 * and "widget" mean across the app - components should derive their
 * behaviour from this instead of re-deriving it from route names or
 * calendar permissions.
 */
export const ViewMode = Object.freeze({
	// A normal, authenticated user viewing their own calendars
	USER: 'user',
	// A public share link (/p/:tokens/...)
	PUBLIC: 'public',
	// An embedded share link (/embed/:tokens/...)
	EMBEDDED: 'embedded',
	// A dashboard / Talk / Text reference widget (no vue-router present)
	WIDGET: 'widget',
})

/**
 * Determines the view mode the calendar is currently rendered in.
 *
 * @param {string|undefined|null} routeName Name of the current vue-router route, if any
 * @param {boolean} isWidget Whether the calendar is rendered as a reference widget
 * @return {string} One of ViewMode
 */
export function getViewMode(routeName, isWidget = false) {
	if (isWidget) {
		return ViewMode.WIDGET
	}

	if (routeName?.startsWith('Embed')) {
		return ViewMode.EMBEDDED
	}

	if (routeName?.startsWith('Public')) {
		return ViewMode.PUBLIC
	}

	return ViewMode.USER
}
