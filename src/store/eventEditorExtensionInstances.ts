/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import type { EventEditor, EventEditorEvent, EventEditorExtension } from '@nextcloud/calendar-integration'
import type { ExtensionInstance } from '@/services/eventEditorExtensions/instance'
import type { EditorPropertyName } from '@/services/eventEditorExtensions/properties'

import { defineStore } from 'pinia'
import { computed, shallowReactive, watch } from 'vue'
import { dispose, notifyBeforeSave, notifyPropertyChange, notifyViewChange, setUp } from '@/services/eventEditorExtensions/instance'
import useEventEditorExtensionsStore from '@/store/eventEditorExtensions'
import logger from '@/utils/logger.js'

/**
 * Access of the current user to the edited event, which determines how they may change it.
 */
export type EventEditorEventAccess = EventEditor['access']

/**
 * How the editor is shown.
 */
export type EventEditorView = EventEditor['view']

/**
 * What part of the event is saved, as passed to the extensions.
 */
export type EventEditorSaveScope = Parameters<Parameters<EventEditorEvent['onSave']>[0]['callback']>[0]['scope']

/**
 * What part of the event is saved, as the scope of `save` in `src/mixins/EditorMixin.js`.
 */
export type EditorSaveScope = 'occurrence' | 'future' | 'series'

/**
 * The scope passed to the extensions for each scope of the editor.
 * The extensions get their own names, so that the API does not depend on how the editor names them.
 */
const EVENT_EDITOR_SAVE_SCOPES: Record<EditorSaveScope, EventEditorSaveScope> = {
	occurrence: 'this',
	future: 'this-and-future',
	series: 'all',
}

/**
 * Calendar object of the edited event (see `src/models/calendarObject.js`),
 * typed only as far as it is used here.
 */
export interface EventEditorCalendarObject {
	id?: string | null
	uid: string
	calendarId: string
}

/**
 * Event component of `@nextcloud/calendar-js` of the edited occurrence,
 * typed only as far as it is used here.
 */
export interface EventEditorEventComponent {
	/**
	 * Set a property, replacing the first property with the same name, and mark the event as changed.
	 *
	 * @param propertyName - Name of the property
	 * @param value - Value of the property
	 */
	updatePropertyWithValue(propertyName: string, value: string): void

	/**
	 * Get the first value of the first property with the given name.
	 *
	 * @param propertyName - Name of the property
	 * @return The value, `null` if the property is not set
	 */
	getFirstPropertyFirstValue(propertyName: string): unknown
}

/**
 * State of the open event editor.
 */
export interface EventEditorExtensionState {
	/**
	 * Calendar object of the edited event, the editor changes it in place.
	 */
	calendarObject: EventEditorCalendarObject
	/** Event component of the edited occurrence, the editor changes it in place */
	eventComponent: EventEditorEventComponent
	/** Access of the current user to the event, which determines how they may change it */
	access: EventEditorEventAccess
	/** How the editor is shown */
	view: EventEditorView
	/**
	 * Change a property the editor manages, so that the editor shows the change.
	 * The editor reports the change with `notifyEditorPropertyChange`.
	 */
	changeEditorProperty: ChangeEditorProperty
}

/**
 * Change a property the editor manages through the editor.
 */
export type ChangeEditorProperty = (name: EditorPropertyName, value: string) => void

/**
 * Keeps track of the registered event editor extensions set up in the open event editor.
 *
 * At most one editor is open at a time.
 * The editors report each change of their state with `setEventEditorState`,
 * and the store decides whether the extensions keep their instances or are set up again.
 */
export default defineStore('eventEditorExtensionInstances', () => {
	const eventEditorExtensionsStore = useEventEditorExtensionsStore()

	// Not reactive: it is only used to call into the extensions.
	let editorState: EventEditorExtensionState | null = null
	// Shallow: the instances are only tracked to render their fields.
	const instances = shallowReactive(new Map<EventEditorExtension, ExtensionInstance>())

	/**
	 * Fields of all extensions shown in the open editor, sorted by their order.
	 * The sort is stable, so fields with the same order stay in the order
	 * the extensions were registered and then the fields were added.
	 */
	const fields = computed(() => [...instances.values()]
		.flatMap((instance) => instance.fields.value)
		.sort((a, b) => a.order - b.order))

	/**
	 * Actions of all extensions for the menu of each attendee, sorted by their order like the fields.
	 * Each attendee item decides which of them to show for its attendee.
	 */
	const attendeeActions = computed(() => [...instances.values()]
		.flatMap((instance) => instance.attendeeActions.value)
		.sort((a, b) => a.order - b.order))

	/**
	 * Dispose the instances of all extensions, and set up all registered extensions again if an editor is open.
	 *
	 * @param state - The state of the open editor, or `null` if no editor is open
	 */
	function recreateExtensions(state: EventEditorExtensionState | null): void {
		for (const instance of instances.values()) {
			dispose(instance)
		}
		instances.clear()
		if (state === null) {
			return
		}
		for (const extension of eventEditorExtensionsStore.extensions) {
			instances.set(extension, setUp(extension, state, notifyInstancesOnPropertyChange))
		}
	}

	/**
	 * Dispose the instances of unregistered extensions and set up newly registered extensions in the open editor.
	 * The instances of the other extensions are kept.
	 *
	 * @param extensions - The registered extensions, in registration order
	 */
	function updateExtensions(extensions: readonly EventEditorExtension[]): void {
		if (editorState === null) {
			return
		}
		const registered = new Set(extensions)
		for (const [extension, instance] of instances) {
			if (!registered.has(extension)) {
				dispose(instance)
			}
		}
		const state = editorState
		const updatedInstances = extensions.map((extension) => [extension, instances.get(extension) ?? setUp(extension, state, notifyInstancesOnPropertyChange)] as const)
		// Inserted again to keep the fields in registration order.
		instances.clear()
		for (const [extension, instance] of updatedInstances) {
			instances.set(extension, instance)
		}
	}

	watch(() => eventEditorExtensionsStore.extensions, updateExtensions)

	/**
	 * Report that the editor was opened, changed or closed.
	 *
	 * The extensions keep their instances while the same event stays open, e.g. while the event is saved,
	 * and are notified when the view of the editor changes.
	 * Otherwise, the extensions of the previous event are disposed, and set up again once another event is shown.
	 *
	 * @param state - The state of the open editor, or `null` if it was closed
	 */
	function setEventEditorState(state: EventEditorExtensionState | null): void {
		const previousState = editorState
		editorState = state

		// Opened or closed.
		if (previousState === null || state === null) {
			recreateExtensions(state)
			return
		}

		// Another event.
		// The editor changes both objects in place, e.g. a new event gets its id when it is saved.
		// The event component is compared as well, as the occurrences of a recurring event share their calendar object.
		if (previousState.calendarObject !== state.calendarObject || previousState.eventComponent !== state.eventComponent) {
			recreateExtensions(state)
			return
		}

		// Same event, but the access changed.
		// It is not expected for the `access` to change.
		// If this ever becomes possible, the extension context should provide means to subscribe to it.
		if (previousState.access !== state.access) {
			logger.error('Unexpected behavior: the access to the open event changed. Please report this as a bug.', {
				previousAccess: previousState.access,
				access: state.access,
			})
			recreateExtensions(state)
			return
		}

		// Same event and view: nothing to do.
		if (previousState.view === state.view) {
			return
		}

		// Same event, but the view changed: keep the instances and notify them.
		notifyInstancesOnViewChange(state.view)
	}

	/**
	 * Notify extension instances that the view of the editor changed.
	 *
	 * @param view - The new view of the editor
	 */
	function notifyInstancesOnViewChange(view: EventEditorView): void {
		for (const instance of instances.values()) {
			notifyViewChange(instance, view)
		}
	}

	/**
	 * Notify the instances of all extensions about a property an extension changed.
	 *
	 * @param name - Name of the changed property
	 * @param value - New value of the property
	 */
	function notifyInstancesOnPropertyChange(name: string, value: string | null): void {
		for (const instance of instances.values()) {
			notifyPropertyChange(instance, name, value)
		}
	}

	/**
	 * Notify the instances of all extensions about a property the editor manages that changed,
	 * by the user or by an extension.
	 * Changes of another event than the one of the open editor are ignored,
	 * e.g. when the editor loads another event before it reports its new state.
	 *
	 * @param eventComponent - Event component of the changed event
	 * @param name - Name of the changed property
	 * @param value - New value of the property, `null` if it is not set
	 */
	function notifyEditorPropertyChange(eventComponent: EventEditorEventComponent, name: EditorPropertyName, value: string | null): void {
		if (editorState === null || editorState.eventComponent !== eventComponent) {
			return
		}
		notifyInstancesOnPropertyChange(name, value)
	}

	/**
	 * Notify extension instances before event is saved.
	 *
	 * @param editorScope - What part of the event is saved, as the scope of the editor
	 */
	function notifyInstancesBeforeSave(editorScope: EditorSaveScope): void {
		const scope = EVENT_EDITOR_SAVE_SCOPES[editorScope]
		for (const instance of instances.values()) {
			notifyBeforeSave(instance, scope)
		}
	}

	return {
		setEventEditorState,
		notifyBeforeSave: notifyInstancesBeforeSave,
		notifyEditorPropertyChange,
		fields,
		attendeeActions,
	}
})
