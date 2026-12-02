/**
 * SPDX-FileCopyrightText: 2020 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
import { DateTimeValue } from '@nextcloud/calendar-js'

/**
 * Get all recurrence-items in given range
 *
 * @param {object} calendarObject Calendar-object model
 * @param {Date} start Begin of time-range
 * @param {Date} end End of time-range
 * @return {Array}
 */
function getAllObjectsInTimeRange(calendarObject, start, end) {
	const iterator = calendarObject.calendarComponent.getVObjectIterator()
	const firstVObject = iterator.next().value
	if (!firstVObject) {
		return []
	}

	const s = DateTimeValue.fromJSDate(start, true)
	const e = DateTimeValue.fromJSDate(end, true)
	return firstVObject.recurrenceManager.getAllOccurrencesBetween(s, e)
}

/**
 * Get recurrence-item at exactly a given recurrence-Id
 *
 * @param {object} calendarObject Calendar-object model
 * @param {Date} recurrenceId RecurrenceId to retrieve
 * @return {AbstractRecurringComponent|null}
 */
function getObjectAtRecurrenceId(calendarObject, recurrenceId) {
	const iterator = calendarObject.calendarComponent.getVObjectIterator()
	const firstVObject = iterator.next().value
	if (!firstVObject) {
		return null
	}

	const d = DateTimeValue.fromJSDate(recurrenceId, true)
	return firstVObject.recurrenceManager.getOccurrenceAtExactly(d)
}

/**
 * Returns the first occurrence of the recurring series the given event-component
 * belongs to, or null if the series' base component cannot be found.
 *
 * The base component's own DTSTART is not necessarily a valid occurrence
 * itself (e.g. it may not match the RRULE's BYDAY), so this is the actual
 * first occurrence the recurrence-manager generates, rather than the base
 * component's raw start date.
 *
 * @param {object} calendarObject Calendar-object model
 * @param {AbstractRecurringComponent} eventComponent Any occurrence of the series
 * @return {AbstractRecurringComponent|null}
 */
function getFirstOccurrence(calendarObject, eventComponent) {
	// Iterate through the occurrence to find one without a RECURRENCE-ID
	let baseComponent = null
	for (const component of calendarObject.calendarComponent.getComponentIterator()) {
		if (component.name === eventComponent.name && !component.hasProperty('RECURRENCE-ID')) {
			baseComponent = component
			break
		}
	}
	if (!baseComponent) {
		return null
	}

	return baseComponent.recurrenceManager.getClosestOccurrence(baseComponent.startDate)
}

/**
 * Checks whether the given event-component represents the primary (first)
 * occurrence of its recurring series, as opposed to any later occurrence.
 *
 * @param {object} calendarObject Calendar-object model
 * @param {AbstractRecurringComponent} eventComponent The occurrence being edited
 * @return {boolean}
 */
function isBaseOccurrence(calendarObject, eventComponent) {
	// If there are no recurrences this is a base occurrence
	if (!eventComponent.isPartOfRecurrenceSet()) {
		return false
	}
	// A recurrence-exception is never the base occurrence
	if (eventComponent.isRecurrenceException()) {
		return false
	}
	const firstOccurrence = getFirstOccurrence(calendarObject, eventComponent)
	if (!firstOccurrence) {
		return false
	}
	// The first occurrence of the series is the one with the same recurrence-id as the base component's start date
	const firstOccurrenceRecurrenceId = firstOccurrence.getReferenceRecurrenceId()

	return !eventComponent.originalRecurrenceId
		|| eventComponent.originalRecurrenceId.compare(firstOccurrenceRecurrenceId) === 0
}

export {
	getAllObjectsInTimeRange,
	getFirstOccurrence,
	getObjectAtRecurrenceId,
	isBaseOccurrence,
}
