/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import type { ImportFileParser, ImportFileSummary, ImportFormat } from '@/types/import'

const XCAL_NAMESPACE = 'urn:ietf:params:xml:ns:icalendar-2.0'

// Candidates in order of precedence, matching calendar-js
const NAME_PROPERTIES = ['NAME', 'X-WR-CALNAME']
const COLOR_PROPERTIES = ['COLOR', 'X-APPLE-CALENDAR-COLOR']
const CALENDAR_PROPERTIES = [...NAME_PROPERTIES, ...COLOR_PROPERTIES]

/**
 * Map a file MIME type to the backend import format
 *
 * @param type MIME type of the imported file
 */
export function determineFileFormat(type: string): ImportFormat {
	switch (type) {
		case 'application/calendar+json':
			return 'jcal'
		case 'application/calendar+xml':
			return 'xcal'
		default:
			return 'ical'
	}
}

/**
 * Collect the summary of a file that was fully parsed by calendar-js
 *
 * @param parser Parser that already parsed the file
 */
export function readSummaryFromParser(parser: ImportFileParser): ImportFileSummary {
	return {
		name: parser.getName?.() ?? null,
		color: parser.getColor?.() ?? null,
		containsVEvents: parser.containsVEvents(),
		containsVTodos: parser.containsVTodos(),
		containsVJournals: parser.containsVJournals(),
	}
}

/**
 * Summarize a calendar file without building a full object model of it
 *
 * @param contents File contents
 * @param format Format of the file
 * @throws {Error} If the contents are not a calendar of the given format
 */
export function inspectImportFile(contents: string, format: ImportFormat): ImportFileSummary {
	switch (format) {
		case 'jcal':
			return inspectJCalendar(contents)
		case 'xcal':
			return inspectXCalendar(contents)
		default:
			return inspectICalendar(contents)
	}
}

/**
 * @param contents iCalendar text (RFC 5545)
 */
function inspectICalendar(contents: string): ImportFileSummary {
	const summary = createEmptySummary()
	const properties = new Map<string, string>()
	let foundCalendar = false
	// 0 = outside VCALENDAR, 1 = calendar level, 2+ = inside a component
	let depth = 0
	// Calendar-level property whose folded continuation lines are being collected
	let unfolding: string | null = null

	for (const line of iterateLines(contents)) {
		if (line.startsWith(' ') || line.startsWith('\t')) {
			if (unfolding !== null) {
				properties.set(unfolding, properties.get(unfolding) + line.slice(1))
			}
			continue
		}
		unfolding = null

		const upper = line.toUpperCase()
		if (upper.startsWith('BEGIN:')) {
			const component = upper.slice(6).trim()
			if (component === 'VCALENDAR') {
				foundCalendar = true
			} else if (depth === 1) {
				markComponent(summary, component)
			}
			depth++
			continue
		}
		if (upper.startsWith('END:')) {
			depth = Math.max(0, depth - 1)
			continue
		}
		if (depth !== 1) {
			continue
		}

		const valueStart = findValueStart(line)
		if (valueStart === -1) {
			continue
		}
		const semicolon = line.indexOf(';')
		const nameEnd = semicolon !== -1 && semicolon < valueStart ? semicolon : valueStart
		const name = upper.slice(0, nameEnd)
		if (CALENDAR_PROPERTIES.includes(name) && !properties.has(name)) {
			properties.set(name, line.slice(valueStart + 1))
			unfolding = name
		}
	}

	if (!foundCalendar) {
		throw new Error('No VCALENDAR found')
	}

	const name = pickFirst(properties, NAME_PROPERTIES)
	summary.name = name !== null ? unescapeText(name) : null
	summary.color = pickFirst(properties, COLOR_PROPERTIES)
	return summary
}

/**
 * @param contents jCal JSON (RFC 7265)
 */
function inspectJCalendar(contents: string): ImportFileSummary {
	const data = JSON.parse(contents)
	if (!Array.isArray(data) || String(data[0]).toLowerCase() !== 'vcalendar') {
		throw new Error('No vcalendar found')
	}

	const summary = createEmptySummary()
	const properties = new Map<string, string>()
	const [, calendarProperties = [], components = []] = data

	for (const property of calendarProperties) {
		// [name, parameters, type, value, ...]
		const name = String(property[0]).toUpperCase()
		if (CALENDAR_PROPERTIES.includes(name) && !properties.has(name) && typeof property[3] === 'string') {
			properties.set(name, property[3])
		}
	}
	for (const component of components) {
		markComponent(summary, String(component[0]).toUpperCase())
	}

	summary.name = pickFirst(properties, NAME_PROPERTIES)
	summary.color = pickFirst(properties, COLOR_PROPERTIES)
	return summary
}

/**
 * @param contents xCal XML (RFC 6321)
 */
function inspectXCalendar(contents: string): ImportFileSummary {
	const document = new DOMParser().parseFromString(contents, 'application/xml')
	if (document.getElementsByTagName('parsererror').length > 0) {
		throw new Error('Invalid XML')
	}
	const calendars = document.getElementsByTagNameNS(XCAL_NAMESPACE, 'vcalendar')
	if (calendars.length === 0) {
		throw new Error('No vcalendar found')
	}

	const summary = createEmptySummary()
	const properties = new Map<string, string>()

	for (const calendar of calendars) {
		for (const section of calendar.children) {
			if (section.localName === 'properties') {
				for (const property of section.children) {
					const name = property.localName.toUpperCase()
					// <name><text>value</text></name>
					const value = property.firstElementChild?.textContent ?? null
					if (CALENDAR_PROPERTIES.includes(name) && !properties.has(name) && value !== null) {
						properties.set(name, value)
					}
				}
			} else if (section.localName === 'components') {
				for (const component of section.children) {
					markComponent(summary, component.localName.toUpperCase())
				}
			}
		}
	}

	summary.name = pickFirst(properties, NAME_PROPERTIES)
	summary.color = pickFirst(properties, COLOR_PROPERTIES)
	return summary
}

/**
 * Yield lines without copying the whole file into an array
 *
 * @param contents Text to split
 * @yields {string} Each line without its line break
 */
function* iterateLines(contents: string): Generator<string> {
	let start = 0
	while (start < contents.length) {
		let end = contents.indexOf('\n', start)
		if (end === -1) {
			end = contents.length
		}
		const lineEnd = end > start && contents[end - 1] === '\r' ? end - 1 : end
		yield contents.slice(start, lineEnd)
		start = end + 1
	}
}

/**
 * Index of the colon that separates name and parameters from the value,
 * skipping colons inside quoted parameter values
 *
 * @param line Unfolded content line
 */
function findValueStart(line: string): number {
	let quoted = false
	for (let i = 0; i < line.length; i++) {
		if (line[i] === '"') {
			quoted = !quoted
		} else if (line[i] === ':' && !quoted) {
			return i
		}
	}
	return -1
}

/**
 * @param value TEXT value as escaped in iCalendar
 */
function unescapeText(value: string): string {
	return value.replace(/\\([\\;,nN])/g, (_, char) => (char === 'n' || char === 'N' ? '\n' : char))
}

/**
 * @param properties Collected properties
 * @param names Candidates in order of precedence
 */
function pickFirst(properties: Map<string, string>, names: string[]): string | null {
	for (const name of names) {
		const value = properties.get(name)
		if (value !== undefined) {
			return value
		}
	}
	return null
}

/**
 * @param summary Summary to update
 * @param component Upper-case component name
 */
function markComponent(summary: ImportFileSummary, component: string): void {
	if (component === 'VEVENT') {
		summary.containsVEvents = true
	} else if (component === 'VTODO') {
		summary.containsVTodos = true
	} else if (component === 'VJOURNAL') {
		summary.containsVJournals = true
	}
}

/**
 * Summary of a calendar without name, color or components
 */
function createEmptySummary(): ImportFileSummary {
	return {
		name: null,
		color: null,
		containsVEvents: false,
		containsVTodos: false,
		containsVJournals: false,
	}
}
