/*!
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import type { EventEditor, EventEditorEvent, EventEditorExtensionContext } from '@nextcloud/calendar-integration'
import type { EventComponent } from '@nextcloud/calendar-js'
import type { ExtensionAttendeeCheckbox } from '@/services/eventEditorExtensions/attendeeActions'
import type {
	ExtensionFieldPlacement,
	ExtensionInstance,
	PropertyChangeSubscription,
	PropertyHooks,
} from '@/services/eventEditorExtensions/instance'

import { reactive } from 'vue'
import { ATTENDEE_ACTION_TYPES } from '@/services/eventEditorExtensions/attendeeActions'
import { callSafely } from '@/services/eventEditorExtensions/callSafely'
import { EXTENSION_FIELD_PLACEMENTS } from '@/services/eventEditorExtensions/instance'
import { EDITOR_PROPERTIES, isCustomPropertyName, isEditorPropertyWritable, toEditorPropertyName } from '@/services/eventEditorExtensions/properties'

// Unique across instances, as the fields of all extensions are rendered together.
let nextFieldId = 0
// Unique across instances, as the attendee actions of all extensions are rendered together.
let nextAttendeeActionId = 0

/*
 * Extensions are plain JavaScript in other apps, so the types of what they pass are not guaranteed.
 * The checks below make misuse fail right away with a clear error,
 * instead of failing later with an obscure one, or not at all and corrupting the event or the editor.
 */

/**
 * Throw if a value passed by an extension is not an object.
 *
 * @param value - The value to check
 * @param description - Description of the value for the error
 */
function assertObject(value: unknown, description: string): asserts value is Record<string, unknown> {
	if (typeof value !== 'object' || value === null) {
		throw new TypeError(`${description} must be an object`)
	}
}

/**
 * Throw if a callback passed by an extension is not a function,
 * so that registering it fails instead of every later call.
 *
 * @param value - The value to check
 * @param description - Description of the value for the error
 */
function assertFunction(value: unknown, description: string): asserts value is (...args: never[]) => unknown {
	if (typeof value !== 'function') {
		throw new TypeError(`${description} must be a function`)
	}
}

/**
 * Throw if a value passed by an extension is not a DOM element, as it is mounted into the editor.
 *
 * @param value - The value to check
 * @param description - Description of the value for the error
 */
function assertElement(value: unknown, description: string): asserts value is Element {
	if (!(value instanceof Element)) {
		throw new TypeError(`${description} must be an \`Element\``)
	}
}

/**
 * Throw if a value passed by an extension is not a string.
 *
 * @param value - The value to check
 * @param description - Description of the value for the error
 */
function assertString(value: unknown, description: string): asserts value is string {
	if (typeof value !== 'string') {
		throw new TypeError(`${description} must be a string`)
	}
}

/**
 * Throw if a value passed by an extension is not a finite number.
 *
 * @param value - The value to check
 * @param description - Description of the value for the error
 */
function assertFiniteNumber(value: unknown, description: string): asserts value is number {
	if (typeof value !== 'number' || !Number.isFinite(value)) {
		throw new TypeError(`${description} must be a finite number`)
	}
}

/**
 * Throw if a value passed by an extension is not a placement of a field.
 *
 * @param value - The value to check
 * @param description - Description of the value for the error
 */
function assertFieldPlacement(value: unknown, description: string): asserts value is ExtensionFieldPlacement {
	if (!(EXTENSION_FIELD_PLACEMENTS as readonly unknown[]).includes(value)) {
		throw new TypeError(`${description} must be one of ${EXTENSION_FIELD_PLACEMENTS.map((p) => `\`${p}\``).join(', ')}`)
	}
}

/**
 * Throw if a value passed by an extension is not a boolean.
 *
 * @param value - The value to check
 * @param description - Description of the value for the error
 */
function assertBoolean(value: unknown, description: string): asserts value is boolean {
	if (typeof value !== 'boolean') {
		throw new TypeError(`${description} must be a boolean`)
	}
}

/**
 * Throw if a value passed by an extension is not a type of attendee action.
 *
 * @param value - The value to check
 * @param description - Description of the value for the error
 */
function assertAttendeeActionType(value: unknown, description: string): asserts value is ExtensionAttendeeCheckbox['type'] {
	if (!(ATTENDEE_ACTION_TYPES as readonly unknown[]).includes(value)) {
		throw new TypeError(`${description} must be one of ${ATTENDEE_ACTION_TYPES.map((t) => `\`${t}\``).join(', ')}`)
	}
}

/**
 * Throw if an extension may not access a property with the given name.
 * Extensions may access the standard properties the editor lets them (see `EDITOR_PROPERTIES`)
 * and non-standard properties (`X-`), except those reserved for Nextcloud (`X-NC-`),
 * so that they cannot break the other properties managed by the editor.
 * Property names are case-insensitive in iCalendar, so the check is too.
 *
 * @param name - Name of the property
 * @param action - What the extension tries to do with the property, for the error
 */
function assertAccessiblePropertyName(name: string, action: string): void {
	if (toEditorPropertyName(name) === null && !isCustomPropertyName(name)) {
		const editorProperties = Object.keys(EDITOR_PROPERTIES).map((p) => `\`${p}\``).join(', ')
		throw new Error(`Cannot ${action} the property \`${name}\`: only ${editorProperties} and properties starting with \`X-\`, but not with \`X-NC-\`, are accessible`)
	}
}

/**
 * Check if setting a property would change the event.
 *
 * @param eventComponent - Event component of the edited occurrence
 * @param name - Name of the property
 * @param value - New value of the property
 */
function newValueChangesProperty(eventComponent: EventComponent, name: string, value: string): boolean {
	const properties = [...eventComponent.getPropertyIterator(name)]
	if (properties.length !== 1) {
		return true
	}
	const [property] = properties
	if (property.value !== value) {
		return true
	}
	if ([...property.getParametersIterator()].length > 0) {
		return true
	}
	return false
}

/**
 * Get the value of a property of the event, if it is a string.
 *
 * @param eventComponent - Event component of the edited occurrence
 * @param name - Name of the property
 * @return The value, `null` if the property is not set or its value is not a string
 */
function getStringProperty(eventComponent: EventComponent, name: string): string | null {
	const value = eventComponent.getFirstPropertyFirstValue(name)
	return typeof value === 'string' ? value : null
}

/**
 * Create the event passed to an extension,
 * through which it registers its event callbacks with its instance and reads and changes the event.
 *
 * @param instance - The instance of the extension being set up
 * @param eventComponent - Event component of the edited occurrence
 * @param propertyHooks - How the properties the extension changes get to the editor and the other extensions
 * @return The event for the extension
 */
export function createEventEditorEvent(instance: ExtensionInstance, eventComponent: EventComponent, propertyHooks: PropertyHooks): EventEditorEvent {
	return {
		getProperty(options) {
			assertObject(options, 'The options of `getProperty`')
			const { name } = options
			assertString(name, 'The name of the property')
			assertAccessiblePropertyName(name, 'get')
			return getStringProperty(eventComponent, name)
		},

		setProperty(property) {
			assertObject(property, 'The property')
			const { name, value } = property
			assertString(name, 'The name of the property')
			assertString(value, `The value of the property \`${name}\``)
			assertAccessiblePropertyName(name, 'set')
			// The extension might keep the context and still set properties after the instance was disposed.
			if (instance.isDisposed) {
				return
			}
			// The event is not saved, so the change would be lost.
			if (instance.access === 'view') {
				throw new Error(`Cannot set the property \`${name}\` of an event the user can only view`)
			}
			// Setting a property marks the event as changed, even if the value is the same,
			// so an extension setting its property on each save would make every save a request to the server.
			if (!newValueChangesProperty(eventComponent, name, value)) {
				return
			}
			const previousValue = getStringProperty(eventComponent, name)
			const editorPropertyName = toEditorPropertyName(name)
			if (editorPropertyName !== null) {
				if (!isEditorPropertyWritable(editorPropertyName, instance.access)) {
					throw new Error(`Cannot set the property \`${name}\` of an event the user can only respond to`)
				}
				// Through the editor, so that it shows the change and reports it to the extensions.
				// Not if unchanged, as the editor also cleans up related properties, e.g. `X-ALT-DESC` of the description.
				if (value !== previousValue) {
					propertyHooks.changeEditorProperty(editorPropertyName, value)
				}
				return
			}
			eventComponent.updatePropertyWithValue(name, value)
			// Only actual changes, so that callbacks setting properties themselves do not call each other endlessly.
			if (value !== previousValue) {
				propertyHooks.notifyPropertyChange(name, value)
			}
		},

		onPropertyChange(options) {
			assertObject(options, 'The options of `onPropertyChange`')
			const { name, callback } = options
			assertString(name, 'The name of the property')
			assertAccessiblePropertyName(name, 'subscribe to')
			assertFunction(callback, 'The callback of `onPropertyChange`')
			// The extension might keep the context and still register callbacks after the instance was disposed.
			if (instance.isDisposed) {
				return { unsubscribe() { } }
			}
			// A new object, so that unsubscribing removes only this registration, even if the callback is registered twice.
			const subscription: PropertyChangeSubscription = { name, callback }
			instance.propertyChangeSubscriptions.push(subscription)
			return {
				unsubscribe() {
					instance.propertyChangeSubscriptions = instance.propertyChangeSubscriptions.filter((s) => s !== subscription)
				},
			}
		},

		onSave(options) {
			assertObject(options, 'The options of `onSave`')
			const { callback } = options
			assertFunction(callback, 'The callback of `onSave`')
			// The extension might keep the context and still register callbacks after the instance was disposed.
			if (instance.isDisposed) {
				return { unsubscribe() { } }
			}
			// Wrapped so that unsubscribing removes only this registration, even if the callback is registered twice.
			const saveCallback: typeof callback = (details) => callback(details)
			instance.saveCallbacks.push(saveCallback)
			return {
				unsubscribe() {
					instance.saveCallbacks = instance.saveCallbacks.filter((c) => c !== saveCallback)
				},
			}
		},
	}
}

/**
 * Create the editor passed to an extension,
 * through which it adds its fields to its instance and follows the view of the editor.
 *
 * @param instance - The instance of the extension being set up
 * @return The editor for the extension
 */
export function createEventEditor(instance: ExtensionInstance): EventEditor {
	return {
		get view() {
			return instance.view
		},

		access: instance.access,

		onViewChange(options) {
			assertObject(options, 'The options of `onViewChange`')
			const { callback } = options
			assertFunction(callback, 'The callback of `onViewChange`')
			// The extension might keep the context and still register callbacks after the instance was disposed.
			if (instance.isDisposed) {
				return { unsubscribe() { } }
			}
			// Wrapped so that unsubscribing removes only this registration, even if the callback is registered twice.
			const viewChangeCallback: typeof callback = (details) => callback(details)
			instance.viewChangeCallbacks.push(viewChangeCallback)
			return {
				unsubscribe() {
					instance.viewChangeCallbacks = instance.viewChangeCallbacks.filter((c) => c !== viewChangeCallback)
				},
			}
		},

		addCustomField(options) {
			assertObject(options, 'The options of `addCustomField`')
			const { element, order = 0, placement = 'main-end' } = options
			assertElement(element, 'The element of the field')
			assertFiniteNumber(order, 'The order of the field')
			assertFieldPlacement(placement, 'The placement of the field')
			// The extension might keep the context and still add fields after the instance was disposed.
			if (instance.isDisposed) {
				return { remove() { } }
			}
			const addedField = { id: nextFieldId++, element, order, placement }
			instance.fields.value = [...instance.fields.value, addedField]
			return {
				remove() {
					instance.fields.value = instance.fields.value.filter((f) => f !== addedField)
				},
			}
		},

		addAttendeeAction(options) {
			assertObject(options, 'The options of `addAttendeeAction`')
			const { type, label, defaultValue = false, order = 0, filter, onChange } = options
			assertAttendeeActionType(type, 'The type of the attendee action')
			assertString(label, 'The label of the attendee action')
			assertBoolean(defaultValue, 'The default value of the attendee action')
			assertFiniteNumber(order, 'The order of the attendee action')
			if (filter !== undefined) {
				assertFunction(filter, 'The filter of the attendee action')
			}
			assertFunction(onChange, 'The `onChange` of the attendee action')
			// The extension might keep the context and still add actions after the instance was disposed.
			if (instance.isDisposed) {
				return { remove() { } }
			}
			const addedAction: ExtensionAttendeeCheckbox = {
				id: nextAttendeeActionId++,
				type,
				extension: instance.extension,
				label,
				order,
				defaultValue,
				filter: filter ?? null,
				onChange,
				values: reactive(new Map()),
			}
			instance.attendeeActions.value = [...instance.attendeeActions.value, addedAction]
			return {
				remove() {
					instance.attendeeActions.value = instance.attendeeActions.value.filter((a) => a !== addedAction)
				},
			}
		},
	}
}

/**
 * Create the context passed to the setup of an extension.
 *
 * @param instance - The instance of the extension being set up
 * @param eventComponent - Event component of the edited occurrence
 * @param propertyHooks - How the properties the extension changes get to the editor and the other extensions
 * @return The context for the extension
 */
export function createEventEditorExtensionContext(instance: ExtensionInstance, eventComponent: EventComponent, propertyHooks: PropertyHooks): EventEditorExtensionContext {
	return {
		event: createEventEditorEvent(instance, eventComponent, propertyHooks),
		editor: createEventEditor(instance),

		onDispose(options) {
			assertObject(options, 'The options of `onDispose`')
			const { callback } = options
			assertFunction(callback, 'The callback of `onDispose`')
			// The extension might finish setting up something asynchronously after the instance was disposed,
			// so it is cleaned up right away.
			if (instance.isDisposed) {
				callSafely(instance.extension, 'onDispose', () => callback())
				return { unsubscribe() { } }
			}
			// Wrapped so that unsubscribing removes only this registration, even if the callback is registered twice.
			const disposeCallback: typeof callback = () => callback()
			instance.disposeCallbacks.push(disposeCallback)
			return {
				unsubscribe() {
					instance.disposeCallbacks = instance.disposeCallbacks.filter((c) => c !== disposeCallback)
				},
			}
		},
	}
}
