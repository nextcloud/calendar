/*!
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import type { EventEditor, EventEditorEvent, EventEditorExtension } from '@nextcloud/calendar-integration'
import type { EventComponent } from '@nextcloud/calendar-js'
import type { ShallowRef } from 'vue'
import type { ExtensionAttendeeAction } from '@/services/eventEditorExtensions/attendeeActions'

import { shallowRef } from 'vue'
import { callSafely } from '@/services/eventEditorExtensions/callSafely'
import { createEventEditorExtensionContext } from '@/services/eventEditorExtensions/context'

// `@nextcloud/calendar-integration` does not export the types of the callbacks, so they are derived from the methods taking them.
type SaveCallback = Parameters<EventEditorEvent['onSave']>[0]['callback']
type SaveDetails = Parameters<SaveCallback>[0]
type ViewChangeCallback = Parameters<EventEditor['onViewChange']>[0]['callback']

/**
 * What part of the event is saved, as passed to the extensions.
 */
export type SaveScope = SaveDetails['scope']

/**
 * Where in the editor a field of an extension is placed, see `EventEditorCustomFieldPlacement` of `@nextcloud/calendar-integration`.
 */
export type ExtensionFieldPlacement = NonNullable<Parameters<EventEditor['addCustomField']>[0]['placement']>

/**
 * All placements, to check the ones extensions pass.
 */
export const EXTENSION_FIELD_PLACEMENTS: readonly ExtensionFieldPlacement[] = ['main-start', 'main-end', 'side-start', 'side-end']

/**
 * A field an extension added to the editor.
 */
interface ExtensionField {
	/** Unique id of the field, e.g. to key it when rendering */
	id: number
	/** The element rendering the field */
	element: Element
	/** Position of the field among the fields of all extensions, ascending; `0` if not given by the extension */
	order: number
	/** Where in the editor the field is placed; `main-end` if not given by the extension */
	placement: ExtensionFieldPlacement
}

/**
 * An event editor extension set up in the open editor.
 */
export interface ExtensionInstance {
	extension: EventEditorExtension
	saveCallbacks: SaveCallback[]
	viewChangeCallbacks: ViewChangeCallback[]
	/** Current view of the editor */
	view: EventEditor['view']
	/** Access of the current user to the event, fixed while the instance is set up */
	access: EventEditor['access']
	/**
	 * Fields the extension added to the editor.
	 * The elements are owned by the extension, so they are kept raw instead of deeply reactive.
	 */
	fields: ShallowRef<readonly ExtensionField[]>
	/** Actions the extension added to the menu of the attendees */
	attendeeActions: ShallowRef<readonly ExtensionAttendeeAction[]>
	isDisposed: boolean
}

/**
 * Set up an extension in the open editor.
 *
 * @param extension - The extension to set up
 * @param options - The parts of the editor state the extension is set up with
 * @param options.eventComponent - Event component of the edited occurrence
 * @param options.access - Access of the current user to the event
 * @param options.view - Current view of the editor
 * @return The set up instance of the extension
 */
export function setUp(
	extension: EventEditorExtension,
	{ eventComponent, access, view }: {
		eventComponent: EventComponent
		access: EventEditor['access']
		view: EventEditor['view']
	},
): ExtensionInstance {
	const instance: ExtensionInstance = {
		extension,
		saveCallbacks: [],
		viewChangeCallbacks: [],
		view,
		access,
		fields: shallowRef([]),
		attendeeActions: shallowRef([]),
		isDisposed: false,
	}
	const context = createEventEditorExtensionContext(instance, eventComponent)
	callSafely(extension, 'setup', () => extension.setup(context))
	return instance
}

/**
 * Dispose an instance of an extension: stop calling its callbacks and remove its fields and attendee actions.
 *
 * @param instance - The instance to dispose
 */
export function dispose(instance: ExtensionInstance): void {
	instance.isDisposed = true
	instance.saveCallbacks = []
	instance.viewChangeCallbacks = []
	instance.fields.value = []
	instance.attendeeActions.value = []
}

/**
 * Update the view of an instance of an extension and call its view change callbacks.
 *
 * @param instance - The instance to notify
 * @param view - The new view of the editor
 */
export function notifyViewChange(instance: ExtensionInstance, view: EventEditor['view']): void {
	instance.view = view
	for (const callback of instance.viewChangeCallbacks) {
		callSafely(instance.extension, 'onViewChange', () => callback({ view }))
	}
}

/**
 * Call the save callbacks of an instance of an extension before the event is saved.
 *
 * @param instance - The instance to notify
 * @param scope - What part of the event is saved
 */
export function notifyBeforeSave(instance: ExtensionInstance, scope: SaveScope): void {
	const details: SaveDetails = { scope }
	for (const callback of instance.saveCallbacks) {
		callSafely(instance.extension, 'onSave', () => callback(details))
	}
}
