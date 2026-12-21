/*!
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { DurationValue, getParserManager } from '@nextcloud/calendar-js'
import { describe, expect, it } from 'vitest'
import {
	getAllowedEditModes,
	getBaseComponent,
	getOrphanedRecurrenceExceptions,
	isBaseOccurrence,
} from '@/utils/calendarObject.js'

/**
 * @param {string} ics Raw ICS text
 * @return {object} calendarObject Fake calendar-object model wrapping the parsed calendarComponent
 */
function parseCalendarObject(ics) {
	const parser = getParserManager().getParserForFileType('text/calendar')
	parser.parse(ics)
	const calendarComponent = parser.getItemIterator().next().value
	return { calendarComponent }
}

describe('utils/calendarObject isBaseOccurrence', () => {
	it('returns true for the first occurrence of a simple weekly series', () => {
		const calendarObject = parseCalendarObject([
			'BEGIN:VCALENDAR',
			'VERSION:2.0',
			'PRODID:-//Nextcloud Tests//calendar-js//EN',
			'BEGIN:VEVENT',
			'UID:primary-occurrence-test',
			'DTSTART:20260907T100000Z',
			'DTEND:20260907T110000Z',
			'DTSTAMP:20260901T000000Z',
			'SUMMARY:Test',
			'RRULE:FREQ=WEEKLY;COUNT=5',
			'END:VEVENT',
			'END:VCALENDAR',
		].join('\r\n'))
		const baseComponent = getBaseComponent(calendarObject, 'VEVENT')

		const firstOccurrence = baseComponent.recurrenceManager.getOccurrenceAtExactly(baseComponent.startDate)

		expect(isBaseOccurrence(calendarObject, firstOccurrence)).toBe(true)
	})

	it('returns false for a later occurrence of a simple weekly series', () => {
		const calendarObject = parseCalendarObject([
			'BEGIN:VCALENDAR',
			'VERSION:2.0',
			'PRODID:-//Nextcloud Tests//calendar-js//EN',
			'BEGIN:VEVENT',
			'UID:primary-occurrence-test',
			'DTSTART:20260907T100000Z',
			'DTEND:20260907T110000Z',
			'DTSTAMP:20260901T000000Z',
			'SUMMARY:Test',
			'RRULE:FREQ=WEEKLY;COUNT=5',
			'END:VEVENT',
			'END:VCALENDAR',
		].join('\r\n'))
		const baseComponent = getBaseComponent(calendarObject, 'VEVENT')
		const rangeEnd = baseComponent.startDate.clone()
		rangeEnd.year += 1
		const secondOccurrence = baseComponent.recurrenceManager.getAllOccurrencesBetween(baseComponent.startDate, rangeEnd)[1]

		expect(isBaseOccurrence(calendarObject, secondOccurrence)).toBe(false)
	})

	it('returns true for the real first occurrence even when DTSTART does not match the RRULE (e.g. BYDAY excludes it)', () => {
		// DTSTART is a Thursday, but the rule only ever generates Mondays - DTSTART
		// itself is never a valid occurrence, so the real first occurrence is later.
		const calendarObject = parseCalendarObject([
			'BEGIN:VCALENDAR',
			'VERSION:2.0',
			'PRODID:-//Nextcloud Tests//calendar-js//EN',
			'BEGIN:VEVENT',
			'UID:misaligned-dtstart-test',
			'DTSTART:20260903T100000Z',
			'DTEND:20260903T110000Z',
			'DTSTAMP:20260901T000000Z',
			'SUMMARY:Test',
			'RRULE:FREQ=WEEKLY;COUNT=5;BYDAY=MO',
			'END:VEVENT',
			'END:VCALENDAR',
		].join('\r\n'))
		const baseComponent = getBaseComponent(calendarObject, 'VEVENT')

		expect(baseComponent.recurrenceManager.getOccurrenceAtExactly(baseComponent.startDate)).toBeNull()

		const realFirstOccurrence = baseComponent.recurrenceManager.getClosestOccurrence(baseComponent.startDate)

		expect(isBaseOccurrence(calendarObject, realFirstOccurrence)).toBe(true)
	})

	it('returns false for an already-existing recurrence exception loaded fresh (never forked this session)', () => {
		// Regression test for a real bug: an already-existing exception can't
		// itself create further exceptions (calendar-js's
		// canCreateRecurrenceExceptions() is false for it, since neither it nor
		// its primaryItem carries an RRULE/RDATE), so getOccurrenceAtExactly()
		// returns the raw, stored exception component directly - it's never
		// forked at all. That means its primaryItem stays null and its
		// originalRecurrenceId was never set (not reset - simply never
		// touched), which the old isBaseOccurrence() implementation misread as
		// "never forked, therefore the primary occurrence". Deleting or saving
		// this exception was wrongly refused with "Only series can be...".
		const calendarObject = parseCalendarObject([
			'BEGIN:VCALENDAR',
			'VERSION:2.0',
			'PRODID:-//Nextcloud Tests//calendar-js//EN',
			'BEGIN:VEVENT',
			'UID:existing-exception-test',
			'DTSTART:20260907T100000Z',
			'DTEND:20260907T110000Z',
			'DTSTAMP:20260901T000000Z',
			'SUMMARY:Test',
			'RRULE:FREQ=WEEKLY;COUNT=5',
			'END:VEVENT',
			'BEGIN:VEVENT',
			'UID:existing-exception-test',
			'RECURRENCE-ID:20260914T100000Z',
			'DTSTART:20260915T120000Z',
			'DTEND:20260915T130000Z',
			'DTSTAMP:20260901T000000Z',
			'SUMMARY:Moved occurrence',
			'END:VEVENT',
			'END:VCALENDAR',
		].join('\r\n'))
		const baseComponent = getBaseComponent(calendarObject, 'VEVENT')
		const secondOccurrenceRecurrenceId = baseComponent.startDate.clone()
		secondOccurrenceRecurrenceId.addDuration(DurationValue.fromSeconds(60 * 60 * 24 * 7))

		const exceptionComponent = baseComponent.recurrenceManager.getOccurrenceAtExactly(secondOccurrenceRecurrenceId)

		expect(exceptionComponent.isRecurrenceException()).toBe(true)
		expect(exceptionComponent.primaryItem).toBeNull()
		expect(exceptionComponent.originalRecurrenceId).toBeNull()
		expect(isBaseOccurrence(calendarObject, exceptionComponent)).toBe(false)
	})

	it('returns false for a freshly-created exception at a non-primary occurrence, even after calendar-js clears its originalRecurrenceId', () => {
		// A different path to the same rule: this exception was just created
		// in this session via createRecurrenceException() (the "this
		// occurrence" save path), which resets a fork's originalRecurrenceId
		// to null once it turns it into a real exception, regardless of which
		// occurrence it actually was. isRecurrenceException() must catch this
		// case too, independent of the "never forked" scenario above.
		const calendarObject = parseCalendarObject([
			'BEGIN:VCALENDAR',
			'VERSION:2.0',
			'PRODID:-//Nextcloud Tests//calendar-js//EN',
			'BEGIN:VEVENT',
			'UID:exception-after-create-test',
			'DTSTART:20260907T100000Z',
			'DTEND:20260907T110000Z',
			'DTSTAMP:20260901T000000Z',
			'SUMMARY:Test',
			'RRULE:FREQ=WEEKLY;COUNT=5',
			'END:VEVENT',
			'END:VCALENDAR',
		].join('\r\n'))
		const baseComponent = getBaseComponent(calendarObject, 'VEVENT')
		const rangeEnd = baseComponent.startDate.clone()
		rangeEnd.year += 1
		const secondOccurrence = baseComponent.recurrenceManager.getAllOccurrencesBetween(baseComponent.startDate, rangeEnd)[1]

		secondOccurrence.updatePropertyWithValue('SUMMARY', 'Moved')
		secondOccurrence.markDirty()
		secondOccurrence.createRecurrenceException(false)

		expect(secondOccurrence.originalRecurrenceId).toBeNull()
		expect(isBaseOccurrence(calendarObject, secondOccurrence)).toBe(false)
	})

	it('returns false for a non-recurring event', () => {
		const calendarObject = parseCalendarObject([
			'BEGIN:VCALENDAR',
			'VERSION:2.0',
			'PRODID:-//Nextcloud Tests//calendar-js//EN',
			'BEGIN:VEVENT',
			'UID:non-recurring-test',
			'DTSTART:20260907T100000Z',
			'DTEND:20260907T110000Z',
			'DTSTAMP:20260901T000000Z',
			'SUMMARY:Test',
			'END:VEVENT',
			'END:VCALENDAR',
		].join('\r\n'))
		const baseComponent = getBaseComponent(calendarObject, 'VEVENT')

		expect(isBaseOccurrence(calendarObject, baseComponent)).toBe(false)
	})
})

/**
 * Weekly series of five occurrences, the third of which is a recurrence-exception
 */
const SERIES_WITH_EXCEPTION_ICS = [
	'BEGIN:VCALENDAR',
	'VERSION:2.0',
	'PRODID:-//Nextcloud Tests//calendar-js//EN',
	'BEGIN:VEVENT',
	'UID:series-with-exception-test',
	'DTSTART:20260907T100000Z',
	'DTEND:20260907T110000Z',
	'DTSTAMP:20260901T000000Z',
	'SUMMARY:Series',
	'RRULE:FREQ=WEEKLY;COUNT=5',
	'END:VEVENT',
	'BEGIN:VEVENT',
	'UID:series-with-exception-test',
	'RECURRENCE-ID:20260921T100000Z',
	'DTSTART:20260921T120000Z',
	'DTEND:20260921T130000Z',
	'DTSTAMP:20260901T000000Z',
	'SUMMARY:Moved occurrence',
	'END:VEVENT',
	'END:VCALENDAR',
].join('\r\n')

describe('utils/calendarObject getBaseComponent', () => {
	it('returns the component without a RECURRENCE-ID', () => {
		const calendarObject = parseCalendarObject(SERIES_WITH_EXCEPTION_ICS)

		const masterComponent = getBaseComponent(calendarObject, 'VEVENT')

		expect(masterComponent.hasProperty('RECURRENCE-ID')).toBe(false)
		expect(masterComponent.title).toBe('Series')
	})

	it('returns null when there is no component of that name', () => {
		const calendarObject = parseCalendarObject(SERIES_WITH_EXCEPTION_ICS)

		expect(getBaseComponent(calendarObject, 'VTODO')).toBeNull()
	})
})

describe('utils/calendarObject getAllowedEditModes', () => {
	const generatedOccurrence = {
		isReadOnly: false,
		isViewedByAttendee: false,
		isPartOfRecurrenceSet: true,
		isRecurrenceException: false,
		isBaseOccurrence: false,
	}

	it.each([
		['read-only', { isReadOnly: true }, []],
		['non-recurring', { isPartOfRecurrenceSet: false }, ['series']],
		['a later generated occurrence', {}, ['occurrence', 'future', 'series']],
		['the first occurrence', { isBaseOccurrence: true }, ['occurrence', 'series']],
		['an existing exception', { isRecurrenceException: true }, ['occurrence', 'series']],
		['a generated occurrence viewed by an attendee', { isViewedByAttendee: true }, ['series']],
		['an exception viewed by an attendee', { isViewedByAttendee: true, isRecurrenceException: true }, ['occurrence']],
	])('allows the expected modes for %s', (description, overrides, expected) => {
		expect(getAllowedEditModes({ ...generatedOccurrence, ...overrides })).toEqual(expected)
	})
})

describe('utils/calendarObject getOrphanedRecurrenceExceptions', () => {
	it('returns nothing while the recurrence rule still generates every exception', () => {
		const calendarObject = parseCalendarObject(SERIES_WITH_EXCEPTION_ICS)
		const masterComponent = getBaseComponent(calendarObject, 'VEVENT')

		expect(getOrphanedRecurrenceExceptions(masterComponent)).toEqual([])
	})

	it('returns exceptions the changed recurrence rule no longer generates', () => {
		const calendarObject = parseCalendarObject(SERIES_WITH_EXCEPTION_ICS)
		const masterComponent = getBaseComponent(calendarObject, 'VEVENT')
		masterComponent.getFirstPropertyFirstValue('RRULE').count = 2

		const orphanedExceptions = getOrphanedRecurrenceExceptions(masterComponent)

		expect(orphanedExceptions).toHaveLength(1)
		expect(orphanedExceptions[0].title).toBe('Moved occurrence')
	})

	it('keeps exceptions when the series is shifted in time', () => {
		const calendarObject = parseCalendarObject(SERIES_WITH_EXCEPTION_ICS)
		const masterComponent = getBaseComponent(calendarObject, 'VEVENT')
		const startDate = masterComponent.startDate.clone()
		startDate.addDuration(DurationValue.fromSeconds(30 * 60))
		masterComponent.startDate = startDate

		expect(getOrphanedRecurrenceExceptions(masterComponent)).toEqual([])
	})
})
