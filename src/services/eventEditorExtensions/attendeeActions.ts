/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import type { EventEditor, EventEditorExtension } from '@nextcloud/calendar-integration'

import { callSafely } from '@/services/eventEditorExtensions/callSafely'

// `@nextcloud/calendar-integration` does not export the types of the options, so they are derived from the method taking them.
type AddAttendeeActionOptions = Parameters<EventEditor['addAttendeeAction']>[0]

/**
 * Types of the actions extensions can add to the menu of an attendee.
 */
export const ATTENDEE_ACTION_TYPES = ['checkbox'] as const

export type AttendeeActionType = typeof ATTENDEE_ACTION_TYPES[number]

/**
 * What an extension gets to know about an attendee, see `EventEditorAttendee` of `@nextcloud/calendar-integration`.
 * A copy, so that extensions cannot change the attendee in the editor.
 */
export type AttendeeInfo = Parameters<NonNullable<AddAttendeeActionOptions['filter']>>[0]

/**
 * Details passed to the change callback of a checkbox.
 */
export type AttendeeCheckboxChangeDetails = Parameters<AddAttendeeActionOptions['onChange']>[0]

/**
 * A checkbox an extension added to the menu of the attendees.
 */
export interface ExtensionAttendeeCheckbox {
	/** Unique id of the action, e.g. to key it when rendering */
	id: number
	type: 'checkbox'
	/** The extension that added the checkbox, to log its errors */
	extension: EventEditorExtension
	/** Text of the checkbox, translated by the extension */
	label: string
	/** Position of the action among the actions of all extensions, ascending; `0` if not given by the extension */
	order: number
	/** Value of the checkbox for attendees the user has not changed it for */
	defaultValue: boolean
	/** Whether to show the checkbox for an attendee; shown for all attendees if not given by the extension */
	filter: ((attendee: AttendeeInfo) => boolean) | null
	/** Called when the user changes the checkbox of an attendee */
	onChange: (details: AttendeeCheckboxChangeDetails) => void
	/**
	 * Values the user set, by address of the attendee.
	 * Reactive, so that the checkbox shows the changed value.
	 */
	values: Map<string, boolean>
}

export type ExtensionAttendeeAction = ExtensionAttendeeCheckbox

/**
 * Attendee as kept by the editor (see `src/models/attendee.js`), typed only as far as it is used here.
 */
export interface EditorAttendee {
	uri: string | null
}

/**
 * Get what an extension gets to know about an attendee of the editor.
 *
 * @param attendee - The attendee as kept by the editor
 * @return The info about the attendee for extensions
 */
export function toAttendeeInfo(attendee: EditorAttendee): AttendeeInfo {
	return { uri: attendee.uri ?? '' }
}

/**
 * Whether to show an action for an attendee.
 * An action whose filter throws is not shown, so that a broken extension does not break the editor.
 *
 * @param action - The action
 * @param attendee - The attendee
 * @return Whether to show the action
 */
export function isAttendeeActionShown(action: ExtensionAttendeeAction, attendee: AttendeeInfo): boolean {
	const { filter } = action
	if (filter === null) {
		return true
	}
	let isShown = false
	callSafely(action.extension, 'filter of an attendee action', () => {
		// Passing a copy, so that the filter cannot change what is passed to other filters.
		isShown = filter({ ...attendee }) === true
	})
	return isShown
}

/**
 * Get the value of a checkbox for an attendee.
 *
 * @param checkbox - The checkbox
 * @param attendee - The attendee
 * @return The value the user set, or the default value
 */
export function getAttendeeCheckboxValue(checkbox: ExtensionAttendeeCheckbox, attendee: AttendeeInfo): boolean {
	return checkbox.values.get(attendee.uri) ?? checkbox.defaultValue
}

/**
 * Set the value of a checkbox for an attendee and call its change callback.
 *
 * @param checkbox - The checkbox
 * @param attendee - The attendee
 * @param value - The new value
 */
export function changeAttendeeCheckboxValue(checkbox: ExtensionAttendeeCheckbox, attendee: AttendeeInfo, value: boolean): void {
	checkbox.values.set(attendee.uri, value)
	callSafely(checkbox.extension, 'onChange of an attendee checkbox', () => checkbox.onChange({
		attendee: { ...attendee },
		value,
	}))
}
