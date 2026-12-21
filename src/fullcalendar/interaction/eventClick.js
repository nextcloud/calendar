/**
 * SPDX-FileCopyrightText: 2019 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
import { showInfo } from '@nextcloud/dialogs'
import { emit } from '@nextcloud/event-bus'
import { translate as t } from '@nextcloud/l10n'
import { generateUrl, getBaseUrl } from '@nextcloud/router'
import { errorCatchAsync } from '@/fullcalendar/utils/errors.js'
import useCalendarsStore from '@/store/calendars.js'
import useSettingsStore from '@/store/settings.js'
import useUiStore from '@/store/ui.ts'
import { isDeckCalendar } from '@/utils/calendar.ts'
import {
	getViewMode,
	ViewMode,
} from '@/utils/router.js'
import { parseTaskDavUrl } from '@/utils/tasks.ts'

/**
 * Returns a function for click action on event. This will open the editor.
 * Either the popover or the full, based on the user's preference.
 *
 * @param {object} route The current Vue route
 * @param {Window} window The window object
 * @param {boolean} isWidget Whether the calendar is embedded in a widget
 * @param {function(object): Promise<boolean>} showReference Show a reference in a popover, resolves to false if it can't be shown
 * @return {(info: {event: EventDef}) => Promise<void>}
 */
export default function(route, window, isWidget = false, showReference = undefined) {
	const calendarsStore = useCalendarsStore()
	return errorCatchAsync(async function({ el, event, jsEvent }) {
		switch (event.extendedProps.objectType) {
			case 'VEVENT':
				await handleEventClick(event, window)
				break

			case 'VTODO': {
				const calendar = calendarsStore.getCalendarById(event.extendedProps.calendarId)
				if (calendar && isDeckCalendar(calendar) && showReference) {
					const { taskId } = parseTaskDavUrl(event.extendedProps.davUrl)
					const cardId = /^card-(\d+)\.ics$/.exec(taskId)?.[1]
					if (cardId) {
						const url = generateUrl('/apps/deck/card/{cardId}', { cardId }, { baseURL: getBaseUrl() })
						jsEvent.preventDefault()
						if (await showReference({ url, el })) {
							break
						}
					}
				}
				handleToDoClick(event, el, route, window, jsEvent, isWidget)
				break
			}
		}
	}, 'eventClick')
}

/**
 * Handle eventClick for VEVENT
 *
 * @param {EventDef} event FullCalendar event
 * @param {Window} window The window object
 * @return {Promise<void>}
 */
async function handleEventClick(event, window) {
	const uiStore = useUiStore()
	await uiStore.openEditor({
		mode: 'edit',
		objectId: event.extendedProps.objectId,
		recurrenceId: String(event.extendedProps.recurrenceId),
	}, uiStore.resolveEditorKind(window))
}

/**
 * Handle eventClick for VTODO
 *
 * @param {EventDef} event FullCalendar event
 * @param {HTMLElement} el The HTML element of the event
 * @param {object} route The current Vue route
 * @param {Window} window The window object
 * @param {MouseEvent} jsEvent The native click event
 * @param {boolean} isWidget Whether the calendar is embedded as a widget
 */
function handleToDoClick(event, el, route, window, jsEvent, isWidget = false) {
	const settingsStore = useSettingsStore()

	if (getViewMode(route.name, isWidget) !== ViewMode.USER) {
		jsEvent?.preventDefault()
		return
	}

	const { calendarId, taskId } = parseTaskDavUrl(event.extendedProps.davUrl)

	emit('calendar:handle-todo-click', { calendarId, taskId })

	if (!settingsStore.tasksEnabled) {
		jsEvent?.preventDefault()
		showInfo(t('calendar', 'Please ask your administrator to enable the Tasks App.'))
		return
	}

	// In the list view, FullCalendar navigates in the same tab when the row is clicked,
	// ignoring the target of the link. Open the task in a new tab instead.
	if (event.url && el?.classList?.contains('fc-list-event')) {
		jsEvent?.preventDefault()
		window.open(event.url, '_blank', 'noopener')
	}
}
