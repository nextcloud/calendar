/*!
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import type { EventEditor } from '@nextcloud/calendar-integration'

/**
 * Standard properties the editor manages that extensions can access, by their upper-case name.
 * Extensions change them through the editor, so that the editor shows the change,
 * and only with the accesses the user can change them with in the editor.
 */
export const EDITOR_PROPERTIES = {
	SUMMARY: { writableWith: ['full'] },
	LOCATION: { writableWith: ['full'] },
	// Attendees can change the description of their copy of the event.
	DESCRIPTION: { writableWith: ['full', 'respond'] },
} as const satisfies Record<string, { writableWith: readonly EventEditor['access'][] }>

export type EditorPropertyName = keyof typeof EDITOR_PROPERTIES

/**
 * Change a property the editor manages through the editor.
 */
export type ChangeEditorProperty = (name: EditorPropertyName, value: string) => void

/**
 * Get the name of a property the editor manages.
 * Property names are case-insensitive in iCalendar, so the lookup is too.
 *
 * @param name - Name of the property
 * @return The upper-case name, `null` if the editor does not manage the property for extensions
 */
export function toEditorPropertyName(name: string): EditorPropertyName | null {
	const upperCaseName = name.toUpperCase()
	return Object.hasOwn(EDITOR_PROPERTIES, upperCaseName) ? upperCaseName as EditorPropertyName : null
}

/**
 * Whether the user can change a property the editor manages with the given access, so the extensions can as well.
 *
 * @param name - Name of the property
 * @param access - Access of the user to the event
 */
export function isEditorPropertyWritable(name: EditorPropertyName, access: EventEditor['access']): boolean {
	return (EDITOR_PROPERTIES[name].writableWith as readonly EventEditor['access'][]).includes(access)
}

/**
 * Whether a property is a non-standard one extensions can access:
 * starting with `X-`, except those reserved for Nextcloud (`X-NC-`).
 * Property names are case-insensitive in iCalendar, so the check is too.
 *
 * @param name - Name of the property
 */
export function isCustomPropertyName(name: string): boolean {
	const upperCaseName = name.toUpperCase()
	return upperCaseName.startsWith('X-') && !upperCaseName.startsWith('X-NC-')
}
