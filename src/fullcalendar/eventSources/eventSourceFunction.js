/*!
 * SPDX-FileCopyrightText: 2019 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { translate as t } from '@nextcloud/l10n'
import usePrincipalsStore from '@/store/principals.js'
import useSettingsStore from '@/store/settings.js'
import useTasksStore from '@/store/unscheduledTasks.js'
import { isDeckCalendar } from '@/utils/calendar.ts'
import { getAllObjectsInTimeRange } from '@/utils/calendarObject.js'
import {
	getHexForColorName,
} from '@/utils/color.js'
import logger from '@/utils/logger.js'
import { generateTaskUrl } from '@/utils/tasks.ts'
/**
 * convert an array of calendar-objects to events
 *
 * @param {CalendarObject[]} calendarObjects Array of calendar-objects to turn into fc events
 * @param {object} calendar The calendar object
 * @param {Date} start Start of time-range
 * @param {Date} end End of time-range
 * @param {Timezone} timezone Desired time-zone
 * @return {object}[]
 */
export function eventSourceFunction(calendarObjects, calendar, start, end, timezone) {
	const principalsStore = usePrincipalsStore()
	const tasksStore = useTasksStore()
	const settingsStore = useSettingsStore()
	tasksStore.emptyCalendar(calendar.id)

	const searchTerms = settingsStore.searchQuery.trim().toLowerCase().split(/\s+/).filter(Boolean)

	const fcEvents = []
	for (const calendarObject of calendarObjects) {
		let allObjectsInTimeRange
		try {
			allObjectsInTimeRange = getAllObjectsInTimeRange(calendarObject, start, end)
		} catch (error) {
			logger.error(error.message)
			continue
		}
		for (const object of allObjectsInTimeRange) {
			const isCompletedTask = object.name === 'VTODO'
				&& (object.percent === 100 || object.status === 'COMPLETED')
			if (isCompletedTask && settingsStore.showCompletedTasks === false) {
				continue
			}

			const classNames = []

			// You are an organizer
			if (object.getFirstPropertyFirstValue('ORGANIZER') === `mailto:${principalsStore.getCurrentUserPrincipalEmail}`) {
				// Check if all the attendees have declined the event
				if (object.hasProperty('ATTENDEE')) {
					let didEveryoneDecline = true
					for (const attendeeProperty of object.getPropertyIterator('ATTENDEE')) {
						const hasDeclined = attendeeProperty.participationStatus === 'DECLINED'
						if (!hasDeclined) {
							didEveryoneDecline = false
						}
					}
					if (didEveryoneDecline) {
						classNames.push('fc-event-nc-all-declined')
					}
				}
			}

			if (object.status === 'CANCELLED') {
				classNames.push('fc-event-nc-cancelled')
			} else if (object.status === 'TENTATIVE') {
				classNames.push('fc-event-nc-tentative')
			}

			let declined = false

			// You are invited
			for (const attendeeProperty of object.getPropertyIterator('ATTENDEE')) {
				if (attendeeProperty.email === `mailto:${principalsStore.getCurrentUserPrincipalEmail}`) {
					if (attendeeProperty.participationStatus === 'DECLINED') {
						classNames.push('fc-event-nc-declined')
						declined = true
					} else if (attendeeProperty.participationStatus === 'TENTATIVE') {
						classNames.push('fc-event-nc-tentative')
					} else if (attendeeProperty.participationStatus === 'NEEDS-ACTION') {
						classNames.push('fc-event-nc-needs-action')
					}

					break
				}
			}

			if (declined && settingsStore.showDeclined === false) {
				continue
			}

			if (object.hasComponent('VALARM')) {
				classNames.push('fc-event-nc-alarms')
			}

			if (object.name === 'VEVENT' && object.getFirstPropertyFirstValue('TRANSP') === 'TRANSPARENT') {
				classNames.push('fc-event-nc-free')
			}

			let jsStart, jsEnd
			if (object.name === 'VEVENT') {
				jsStart = object.startDate.getInTimezone(timezone).jsDate
				jsEnd = object.endDate.getInTimezone(timezone).jsDate
			} else if (object.name === 'VTODO') {
				// For tasks, we only want to display when it is due,
				// not for how long it has been in progress already
				// if there is no due date, we store the task in the
				// tasksstore, so user can add it to the calendar if
				// he wants
				jsStart = null
				jsEnd = null
				// Pick up the start and end dates if available.
				if (object.startDate) {
					jsStart = object.startDate.getInTimezone(timezone).jsDate
				}
				if (object.endDate) {
					jsEnd = object.endDate.getInTimezone(timezone).jsDate
				}
				let hasOnlyOneDate = false
				if (jsStart === null && jsEnd !== null) {
					// Task has no start date.  Display the start
					// of the task as its due date.
					jsStart = new Date(jsEnd)
					hasOnlyOneDate = true
				} else if (jsStart !== null && jsEnd === null) {
					// Task has no due date.  Display the end of
					// the task as its start date.
					jsEnd = new Date(jsStart)
					hasOnlyOneDate = true
				}
				if (hasOnlyOneDate && !object.isAllDay()) {
					// A timed task with only one date would otherwise render as
					// a zero-length slot in the time grid, too short for its
					// checkbox and title to be legible. Give it a visible
					// minimum span instead.
					jsEnd = new Date(jsEnd.getTime() + 30 * 60 * 1000)
				}
			} else {
				// We do not want to display anything that's neither
				// an event nor a task
				continue
			}

			// Technically, an event's end is not allowed to be equal to it's start,
			// because the event's end is exclusive. Most calendar applications
			// (including all big ones) allow creating such events anyway (we do too).
			// If the event's start is equal to it's end, fullcalendar is giving
			// the event a default length of one hour. We are preventing that by
			// adding one second to the end in that case.
			if (jsStart && jsEnd && jsStart.getTime() === jsEnd.getTime()) {
				jsEnd.setSeconds(jsEnd.getSeconds() + 1)
			}

			if (object.name === 'VTODO') {
				classNames.push('fc-event-nc-task')
				if (isCompletedTask) {
					classNames.push('fc-event-nc-task-completed')
				}
			}

			let title
			if (object.name === 'VEVENT') {
				if (object.title) {
					title = object.title.replace(/\n/g, ' ')
				} else {
					title = t('calendar', 'Untitled event')
				}
			} else {
				if (object.title) {
					title = object.title.replace(/\n/g, ' ')
				} else {
					title = t('calendar', 'Untitled task')
				}

				if (object.percent !== null) {
					title += ` (${object.percent}%)`
				}
			}

			const attendeeCount = object.hasComponent('ATTENDEE')
				? [...object.getPropertyIterator('ATTENDEE')].length
				: 0

			const fcEvent = {
				id: [calendarObject.id, object.id].join('###'),
				title,
				allDay: object.isAllDay(),
				start: jsStart,
				end: jsEnd,
				// start: formatLocal(jsStart, object.isAllDay()),
				// end: formatLocal(jsEnd, object.isAllDay()),
				classNames,
				extendedProps: {
					objectId: calendarObject.id,
					vobjectId: object.id,
					recurrenceId: object.getReferenceRecurrenceId()
						? object.getReferenceRecurrenceId().unixTime
						: null,
					canModifyAllDay: object.canModifyAllDay(),
					calendarOrder: calendar.order,
					calendarName: calendar.displayName,
					calendarId: calendar.id,
					objectType: object.name,
					percent: object.percent || null,
					davUrl: calendarObject.dav.url,
					location: object.location,
					description: object.description,
					attendeeCount,
				},
			}

			if (object.name === 'VTODO'
				&& settingsStore.tasksEnabled
				&& !isDeckCalendar(calendar)) {
				fcEvent.url = generateTaskUrl(calendarObject.dav.url)
			}

			if (object.color) {
				const customColor = getHexForColorName(object.color)
				if (customColor) {
					fcEvent.backgroundColor = customColor
					fcEvent.borderColor = customColor
				}
			}
			if (searchTerms.length > 0) {
				const organizerProperty = object.getFirstProperty('ORGANIZER')
				const organizerText = organizerProperty
					? [organizerProperty.commonName, organizerProperty.email?.replace('mailto:', '')].filter(Boolean).join(' ')
					: ''
				const attendeeText = [...object.getPropertyIterator('ATTENDEE')]
					.map((a) => [a.commonName, a.email?.replace('mailto:', '')].filter(Boolean).join(' '))
					.join(' ')
				const haystack = [title, object.location, object.description, organizerText, attendeeText]
					.filter(Boolean).join(' ').toLowerCase()
				if (!searchTerms.some((term) => haystack.includes(term))) {
					continue
				}
			}

			if (object.name === 'VTODO' && object.startDate === null && object.endDate === null && !isCompletedTask) {
				fcEvent.create = true
				tasksStore.appendTask(calendar.id, fcEvent)
			} else {
				fcEvents.push(fcEvent)
			}
		}
		tasksStore.finishCalendar(calendar.id)
	}

	return fcEvents
}
