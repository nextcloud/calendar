/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { getParserManager } from '@nextcloud/calendar-js'
import { inspectImportFile } from '@/utils/importFile.ts'

const EVENT = [
	'BEGIN:VEVENT',
	'UID:e1',
	'DTSTAMP:20260101T000000Z',
	'DTSTART:20260102T100000Z',
	'SUMMARY:x',
	'BEGIN:VALARM',
	'ACTION:DISPLAY',
	'TRIGGER:-PT5M',
	'END:VALARM',
	'END:VEVENT',
]
const TODO = ['BEGIN:VTODO', 'UID:t1', 'DTSTAMP:20260101T000000Z', 'SUMMARY:x', 'END:VTODO']
const JOURNAL = ['BEGIN:VJOURNAL', 'UID:j1', 'DTSTAMP:20260101T000000Z', 'SUMMARY:x', 'END:VJOURNAL']

/**
 * @param calendarLines Calendar-level property lines
 * @param body Component lines
 */
function ics(calendarLines: string[], body: string[]): string {
	return [
		'BEGIN:VCALENDAR',
		'VERSION:2.0',
		'PRODID:-//test//EN',
		...calendarLines,
		...body,
		'END:VCALENDAR',
	].join('\r\n')
}

/**
 * Summary as the calendar-js parser reports it
 *
 * @param contents iCalendar text
 */
function viaCalendarJs(contents: string) {
	const parser = getParserManager().getParserForFileType('text/calendar', {
		extractGlobalProperties: true,
		includeTimezones: true,
		removeRSVPForAttendees: true,
	})
	parser.parse(contents)
	return {
		name: parser.getName(),
		color: parser.getColor(),
		containsVEvents: parser.containsVEvents(),
		containsVTodos: parser.containsVTodos(),
		containsVJournals: parser.containsVJournals(),
	}
}

describe('utils/importFile', () => {
	describe('ical', () => {
		const cases: Record<string, string> = {
			'events with x-wr-calname and apple color': ics(['X-WR-CALNAME:Work', 'X-APPLE-CALENDAR-COLOR:#FF0000'], EVENT),
			'NAME and COLOR take precedence': ics(['X-WR-CALNAME:Old', 'NAME:New', 'X-APPLE-CALENDAR-COLOR:#000000', 'COLOR:turquoise'], [...EVENT, ...TODO]),
			'parameter with a quoted colon': ics(['X-WR-CALNAME;X-FOO="a:b":Quoted'], TODO),
			'no calendar properties': ics([], [...EVENT, ...TODO, ...JOURNAL]),
			'LF line endings': ics(['X-WR-CALNAME:Unix'], EVENT).replaceAll('\r\n', '\n'),
			'properties inside components': ics([], [
				'BEGIN:VEVENT',
				'UID:e1',
				'DTSTAMP:20260101T000000Z',
				'DTSTART:20260102T100000Z',
				'NAME:not-calendar',
				'END:VEVENT',
			]),
		}
		for (const [label, contents] of Object.entries(cases)) {
			it(`matches calendar-js: ${label}`, () => {
				expect(inspectImportFile(contents, 'ical')).toEqual(viaCalendarJs(contents))
			})
		}

		it('unfolds and unescapes the name', () => {
			const contents = ics(['X-WR-CALNAME:Team\\, planning\\; long ', ' name'], JOURNAL)
			expect(inspectImportFile(contents, 'ical').name).toBe('Team, planning; long name')
		})

		it('rejects text without a calendar', () => {
			expect(() => inspectImportFile('id,title\n1,foo', 'ical')).toThrow()
		})
	})

	describe('jcal', () => {
		it('reads calendar properties and top-level components', () => {
			const jcal = JSON.stringify(['vcalendar', [
				['version', {}, 'text', '2.0'],
				['x-wr-calname', {}, 'text', 'Work'],
				['color', {}, 'text', 'red'],
			], [
				['vevent', [['uid', {}, 'text', 'e1']], [['valarm', [], []]]],
				['vtodo', [], []],
			]])

			expect(inspectImportFile(jcal, 'jcal')).toEqual({
				name: 'Work',
				color: 'red',
				containsVEvents: true,
				containsVTodos: true,
				containsVJournals: false,
			})
		})

		it('rejects JSON that is not jCal', () => {
			expect(() => inspectImportFile('{"a":1}', 'jcal')).toThrow()
			expect(() => inspectImportFile('not json', 'jcal')).toThrow()
		})
	})

	describe('xcal', () => {
		it('reads calendar properties and top-level components', () => {
			const xcal = `<?xml version="1.0" encoding="utf-8"?>
<icalendar xmlns="urn:ietf:params:xml:ns:icalendar-2.0">
	<vcalendar>
		<properties>
			<version><text>2.0</text></version>
			<x-wr-calname><text>Old</text></x-wr-calname>
			<name><text>Work</text></name>
			<x-apple-calendar-color><text>#00FF00</text></x-apple-calendar-color>
		</properties>
		<components>
			<vjournal><properties><name><text>inner</text></name></properties></vjournal>
			<vevent><properties/><components><valarm/></components></vevent>
		</components>
	</vcalendar>
</icalendar>`

			expect(inspectImportFile(xcal, 'xcal')).toEqual({
				name: 'Work',
				color: '#00FF00',
				containsVEvents: true,
				containsVTodos: false,
				containsVJournals: true,
			})
		})

		it('rejects XML that is not xCal', () => {
			expect(() => inspectImportFile('<a/>', 'xcal')).toThrow()
			expect(() => inspectImportFile('<a', 'xcal')).toThrow()
		})
	})
})
