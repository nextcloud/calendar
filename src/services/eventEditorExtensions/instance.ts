/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import type { EventEditor, EventEditorEvent, EventEditorExtension } from '@nextcloud/calendar-integration'
import type { ShallowRef } from 'vue'
import type { ExtensionAttendeeAction } from '@/services/eventEditorExtensions/attendeeActions'
import type { ChangeEditorProperty, EventEditorEventAccess, EventEditorExtensionState, EventEditorSaveScope, EventEditorView } from '@/store/eventEditorExtensionInstances'

import { shallowRef } from 'vue'
import { callSafely } from '@/services/eventEditorExtensions/callSafely'
import { createEventEditorExtensionContext } from '@/services/eventEditorExtensions/context'

/**
 * A subscription of an extension to the changes of a property.
 */
export interface PropertyChangeSubscription {
	/** Name of the property, as the extension subscribed to it */
	name: string
	callback: PropertyChangeCallback
}

/**
 * Report a changed property to the instances of all extensions in the open editor.
 */
export type NotifyPropertyChange = (name: string, value: string | null) => void

/**
 * How the properties extensions change get to the editor and the other extensions.
 */
export interface PropertyHooks {
	/** Report a non-standard property an extension changed to the instances of all extensions */
	notifyPropertyChange: NotifyPropertyChange
	/** Change a property the editor manages through the editor, which reports the change itself */
	changeEditorProperty: ChangeEditorProperty
}

// `@nextcloud/calendar-integration` does not export the types of the callbacks, so they are derived from the methods taking them.
type SaveCallback = Parameters<EventEditorEvent['onSave']>[0]['callback']
type SaveDetails = Parameters<SaveCallback>[0]
type ViewChangeCallback = Parameters<EventEditor['onViewChange']>[0]['callback']
type ViewChangeDetails = Parameters<ViewChangeCallback>[0]
type PropertyChangeCallback = Parameters<EventEditorEvent['onPropertyChange']>[0]['callback']
type PropertyChangeDetails = Parameters<PropertyChangeCallback>[0]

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
export interface ExtensionField {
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
	propertyChangeSubscriptions: PropertyChangeSubscription[]
	/** Current view of the editor */
	view: EventEditorView
	/** Access of the current user to the event, fixed while the instance is set up */
	access: EventEditorEventAccess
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
 * @param state - State of the open editor
 * @param notifyPropertyChange - Report a property the extension changed to the instances of all extensions
 * @return The set up instance of the extension
 */
export function setUp(extension: EventEditorExtension, state: EventEditorExtensionState, notifyPropertyChange: NotifyPropertyChange): ExtensionInstance {
	const instance: ExtensionInstance = {
		extension,
		saveCallbacks: [],
		viewChangeCallbacks: [],
		propertyChangeSubscriptions: [],
		view: state.view,
		access: state.access,
		fields: shallowRef([]),
		attendeeActions: shallowRef([]),
		isDisposed: false,
	}
	const propertyHooks: PropertyHooks = {
		notifyPropertyChange,
		changeEditorProperty: state.changeEditorProperty,
	}
	const context = createEventEditorExtensionContext(instance, state.eventComponent, propertyHooks)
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
	instance.propertyChangeSubscriptions = []
	instance.fields.value = []
	instance.attendeeActions.value = []
}

/**
 * Update the view of an instance of an extension and call its view change callbacks.
 *
 * @param instance - The instance to notify
 * @param view - The new view of the editor
 */
export function notifyViewChange(instance: ExtensionInstance, view: EventEditorView): void {
	instance.view = view
	const details: ViewChangeDetails = { view }
	for (const callback of instance.viewChangeCallbacks) {
		callSafely(instance.extension, 'onViewChange', () => callback(details))
	}
}

/**
 * Call the callbacks an instance of an extension subscribed to the changes of a property with.
 * Property names are case-insensitive in iCalendar, so they are matched regardless of case.
 *
 * @param instance - The instance to notify
 * @param name - Name of the changed property
 * @param value - New value of the property
 */
export function notifyPropertyChange(instance: ExtensionInstance, name: string, value: string | null): void {
	const upperCaseName = name.toUpperCase()
	for (const subscription of instance.propertyChangeSubscriptions) {
		if (subscription.name.toUpperCase() !== upperCaseName) {
			continue
		}
		const details: PropertyChangeDetails = { name: subscription.name, value }
		callSafely(instance.extension, 'onPropertyChange', () => subscription.callback(details))
	}
}

/**
 * Call the save callbacks of an instance of an extension before the event is saved.
 *
 * @param instance - The instance to notify
 * @param scope - What part of the event is saved
 */
export function notifyBeforeSave(instance: ExtensionInstance, scope: EventEditorSaveScope): void {
	const details: SaveDetails = { scope }
	for (const callback of instance.saveCallbacks) {
		callSafely(instance.extension, 'onSave', () => callback(details))
	}
}
