/*!
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import type { EventEditor, EventEditorExtension } from '@nextcloud/calendar-integration'
import type { ExtensionInstance, NotifyPropertyChange } from '@/services/eventEditorExtensions/instance'
import type { ChangeEditorProperty } from '@/services/eventEditorExtensions/properties'

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { shallowRef } from 'vue'
import { createEventEditorExtensionContext } from '@/services/eventEditorExtensions/context'

/**
 * Create an event component keeping its properties by name, case-insensitive like `@nextcloud/calendar-js`.
 *
 * @param properties - Initial values of the properties by name
 */
function createEventComponent(properties: Record<string, unknown> = {}) {
	const values = new Map(Object.entries(properties).map(([name, value]) => [name.toUpperCase(), value]))
	return {
		getPropertyIterator: vi.fn((name: string) => {
			const value = values.get(name.toUpperCase())
			return value === undefined ? [] : [{ value, getParametersIterator: () => [] }]
		}),
		updatePropertyWithValue: vi.fn((name: string, value: string) => {
			values.set(name.toUpperCase(), value)
		}),
		getFirstPropertyFirstValue: vi.fn((name: string) => values.get(name.toUpperCase()) ?? null),
	}
}

let eventComponent: ReturnType<typeof createEventComponent>
let notifyPropertyChange: ReturnType<typeof vi.fn<NotifyPropertyChange>>
let changeEditorProperty: ReturnType<typeof vi.fn<ChangeEditorProperty>>

/**
 * Create an instance of an extension and the context passed to its setup.
 *
 * @param access - Access of the user to the event
 */
function createContext(access: EventEditor['access'] = 'full') {
	const instance: ExtensionInstance = {
		extension: { app: 'test', name: 'test', setup: () => {} } as EventEditorExtension,
		saveCallbacks: [],
		viewChangeCallbacks: [],
		propertyChangeSubscriptions: [],
		disposeCallbacks: [],
		view: 'simple',
		access,
		fields: shallowRef([]),
		attendeeActions: shallowRef([]),
		isDisposed: false,
	}
	const context = createEventEditorExtensionContext(instance, eventComponent, { notifyPropertyChange, changeEditorProperty })
	return { instance, context }
}

// Extensions are plain JavaScript, so the tests pass values the types do not allow, cast with `as any`.

describe('services/eventEditorExtensions/context', () => {
	beforeEach(() => {
		eventComponent = createEventComponent()
		notifyPropertyChange = vi.fn<NotifyPropertyChange>()
		changeEditorProperty = vi.fn<ChangeEditorProperty>()
	})

	describe('setProperty', () => {
		it.each(['X-MYAPP-EXAMPLE', 'x-myapp-example', 'X-NCX'])('sets the property `%s`', (name) => {
			const { context } = createContext()

			context.event.setProperty({ name, value: 'value' })

			expect(eventComponent.updatePropertyWithValue).toHaveBeenCalledExactlyOnceWith(name, 'value')
		})

		it.each(['DTSTART', 'X-NC-EXAMPLE', 'x-nc-example'])('refuses to set the property `%s`', (name) => {
			const { context } = createContext()

			expect(() => context.event.setProperty({ name, value: 'value' })).toThrow(Error)
			expect(eventComponent.updatePropertyWithValue).not.toHaveBeenCalled()
		})

		it.each([undefined, 'X-MYAPP-EXAMPLE'])('throws if the property is `%s`', (property) => {
			const { context } = createContext()

			expect(() => context.event.setProperty(property as any)).toThrow(TypeError)
			expect(eventComponent.updatePropertyWithValue).not.toHaveBeenCalled()
		})

		it.each([
			{ name: 1, value: 'value' },
			{ name: 'X-MYAPP-EXAMPLE', value: undefined },
		])('throws if the name or value is not a string: %o', (property) => {
			const { context } = createContext()

			expect(() => context.event.setProperty(property as any)).toThrow(TypeError)
			expect(eventComponent.updatePropertyWithValue).not.toHaveBeenCalled()
		})

		it('throws if the user can only view the event', () => {
			const { context } = createContext('view')

			expect(() => context.event.setProperty({ name: 'X-MYAPP-EXAMPLE', value: 'value' })).toThrow(Error)
			expect(eventComponent.updatePropertyWithValue).not.toHaveBeenCalled()
		})

		it('reports a changed value', () => {
			eventComponent = createEventComponent({ 'X-MYAPP-EXAMPLE': 'old' })
			const { context } = createContext()

			context.event.setProperty({ name: 'X-MYAPP-EXAMPLE', value: 'new' })

			expect(notifyPropertyChange).toHaveBeenCalledExactlyOnceWith('X-MYAPP-EXAMPLE', 'new')
		})

		it('does not report an unchanged value', () => {
			eventComponent = createEventComponent({ 'X-MYAPP-EXAMPLE': 'value' })
			const { context } = createContext()

			context.event.setProperty({ name: 'X-MYAPP-EXAMPLE', value: 'value' })

			expect(notifyPropertyChange).not.toHaveBeenCalled()
		})
	})

	describe('setProperty of a property the editor manages', () => {
		it.each(['SUMMARY', 'location', 'Description'])('sets the property `%s` through the editor', (name) => {
			const { context } = createContext()

			context.event.setProperty({ name, value: 'value' })

			// The editor reports the change itself.
			expect(changeEditorProperty).toHaveBeenCalledExactlyOnceWith(name.toUpperCase(), 'value')
			expect(eventComponent.updatePropertyWithValue).not.toHaveBeenCalled()
			expect(notifyPropertyChange).not.toHaveBeenCalled()
		})

		it('does not set an unchanged value', () => {
			eventComponent = createEventComponent({ LOCATION: 'Meeting room' })
			const { context } = createContext()

			context.event.setProperty({ name: 'LOCATION', value: 'Meeting room' })

			expect(changeEditorProperty).not.toHaveBeenCalled()
		})

		it('sets the description of an event the user can only respond to', () => {
			const { context } = createContext('respond')

			context.event.setProperty({ name: 'DESCRIPTION', value: 'value' })

			expect(changeEditorProperty).toHaveBeenCalledExactlyOnceWith('DESCRIPTION', 'value')
		})

		it.each(['SUMMARY', 'LOCATION'])('refuses to set the property `%s` of an event the user can only respond to', (name) => {
			const { context } = createContext('respond')

			const setProperty = () => context.event.setProperty({ name, value: 'value' })

			expect(setProperty).toThrow(Error)
			expect(changeEditorProperty).not.toHaveBeenCalled()
		})

		it('refuses to set the property of an event the user can only view', () => {
			const { context } = createContext('view')

			const setProperty = () => context.event.setProperty({ name: 'DESCRIPTION', value: 'value' })

			expect(setProperty).toThrow(Error)
			expect(changeEditorProperty).not.toHaveBeenCalled()
		})
	})

	describe('getProperty', () => {
		it.each(['SUMMARY', 'LOCATION', 'DESCRIPTION'])('gets the value of the property `%s` the editor manages', (name) => {
			eventComponent = createEventComponent({ [name]: 'value' })
			const { context } = createContext()

			const value = context.event.getProperty({ name })

			expect(value).toBe('value')
		})

		it('gets the value of the property, regardless of the case of its name', () => {
			eventComponent = createEventComponent({ 'X-MYAPP-EXAMPLE': 'value' })
			const { context } = createContext()

			const value = context.event.getProperty({ name: 'x-myapp-example' })

			expect(value).toBe('value')
		})

		it('gets the value the extension set', () => {
			const { context } = createContext()
			context.event.setProperty({ name: 'X-MYAPP-EXAMPLE', value: 'value' })

			const value = context.event.getProperty({ name: 'X-MYAPP-EXAMPLE' })

			expect(value).toBe('value')
		})

		it.each([
			['not set', {}],
			['not a string', { 'X-MYAPP-EXAMPLE': 1 }],
		])('gets `null` if the property is %s', (_, properties) => {
			eventComponent = createEventComponent(properties)
			const { context } = createContext()

			const value = context.event.getProperty({ name: 'X-MYAPP-EXAMPLE' })

			expect(value).toBeNull()
		})

		it.each(['DTSTART', 'X-NC-EXAMPLE', 'x-nc-example'])('refuses to get the property `%s`', (name) => {
			const { context } = createContext()

			const getProperty = () => context.event.getProperty({ name })

			expect(getProperty).toThrow(Error)
		})

		it.each([undefined, { name: 1 }])('throws if the options are not valid: %o', (options) => {
			const { context } = createContext()

			const getProperty = () => context.event.getProperty(options as any)

			expect(getProperty).toThrow(TypeError)
		})
	})

	describe('onPropertyChange', () => {
		it('subscribes the callback to the property', () => {
			const { instance, context } = createContext()
			const callback = vi.fn()

			context.event.onPropertyChange({ name: 'X-MYAPP-EXAMPLE', callback })

			expect(instance.propertyChangeSubscriptions).toEqual([{ name: 'X-MYAPP-EXAMPLE', callback }])
		})

		it('unsubscribes only this subscription, even if the callback is subscribed twice', () => {
			const { instance, context } = createContext()
			const callback = vi.fn()
			const first = context.event.onPropertyChange({ name: 'X-MYAPP-EXAMPLE', callback })
			context.event.onPropertyChange({ name: 'X-MYAPP-EXAMPLE', callback })

			first.unsubscribe()

			expect(instance.propertyChangeSubscriptions).toHaveLength(1)
		})

		it('does not subscribe after the instance was disposed', () => {
			const { instance, context } = createContext()
			instance.isDisposed = true

			const subscription = context.event.onPropertyChange({ name: 'X-MYAPP-EXAMPLE', callback: vi.fn() })
			subscription.unsubscribe()

			expect(instance.propertyChangeSubscriptions).toEqual([])
		})

		it.each(['DTSTART', 'X-NC-EXAMPLE'])('refuses to subscribe to the property `%s`', (name) => {
			const { instance, context } = createContext()

			const subscribe = () => context.event.onPropertyChange({ name, callback: vi.fn() })

			expect(subscribe).toThrow(Error)
			expect(instance.propertyChangeSubscriptions).toEqual([])
		})

		it.each([
			undefined,
			{ name: 1, callback: () => {} },
			{ name: 'X-MYAPP-EXAMPLE', callback: 'callback' },
		])('throws if the options are not valid: %o', (options) => {
			const { instance, context } = createContext()

			const subscribe = () => context.event.onPropertyChange(options as any)

			expect(subscribe).toThrow(TypeError)
			expect(instance.propertyChangeSubscriptions).toEqual([])
		})
	})

	describe('onDispose', () => {
		it('unsubscribes only this registration, even if the callback is registered twice', () => {
			const { instance, context } = createContext()
			const callback = vi.fn()
			context.onDispose({ callback })
			const { unsubscribe } = context.onDispose({ callback })

			unsubscribe()

			expect(instance.disposeCallbacks).toHaveLength(1)
		})

		it('calls the callback right away after the instance was disposed', () => {
			const { instance, context } = createContext()
			instance.isDisposed = true
			const callback = vi.fn()

			context.onDispose({ callback })

			expect(callback).toHaveBeenCalledOnce()
			expect(instance.disposeCallbacks).toEqual([])
		})

		it.each([undefined, null, {}, { callback: 'callback' }])('throws for the invalid options `%o`', (options) => {
			const { instance, context } = createContext()

			expect(() => context.onDispose(options as any)).toThrow(TypeError)
			expect(instance.disposeCallbacks).toEqual([])
		})
	})

	describe('addCustomField', () => {
		it('adds the field', () => {
			const { instance, context } = createContext()
			const field = document.createElement('div')

			context.editor.addCustomField({ element: field })

			expect(instance.fields.value).toMatchObject([{ element: field, order: 0, placement: 'main-end' }])
		})

		it('adds the field with the given order', () => {
			const { instance, context } = createContext()
			const field = document.createElement('div')

			context.editor.addCustomField({ element: field, order: -5 })

			expect(instance.fields.value).toMatchObject([{ element: field, order: -5 }])
		})

		it.each(['main-start', 'main-end', 'side-start', 'side-end'] as const)('adds the field with the placement `%s`', (placement) => {
			const { instance, context } = createContext()
			const field = document.createElement('div')

			context.editor.addCustomField({ element: field, placement })

			expect(instance.fields.value).toMatchObject([{ element: field, placement }])
		})

		it.each([
			undefined,
			{ element: 'element' },
			{ element: document.createElement('div'), order: '1' },
			{ element: document.createElement('div'), order: Number.NaN },
			{ element: document.createElement('div'), order: Number.POSITIVE_INFINITY },
			{ element: document.createElement('div'), placement: 'center-end' },
			{ element: document.createElement('div'), placement: null },
		])('throws if the options are not valid: %o', (options) => {
			const { instance, context } = createContext()

			expect(() => context.editor.addCustomField(options as any)).toThrow(TypeError)
			expect(instance.fields.value).toEqual([])
		})
	})

	describe('addAttendeeAction', () => {
		/**
		 * Add an attendee action through the context, with options the types might not allow.
		 *
		 * @param context - The context of the extension
		 * @param options - The options of the action
		 */
		function addAttendeeAction(context: ReturnType<typeof createContext>['context'], options: unknown) {
			return context.editor.addAttendeeAction(options as any)
		}

		it('adds a checkbox with the defaults', () => {
			const { instance, context } = createContext()
			const onChange = vi.fn()

			addAttendeeAction(context, { type: 'checkbox', label: 'Add as co-host', onChange })

			expect(instance.attendeeActions.value).toMatchObject([{
				type: 'checkbox',
				extension: instance.extension,
				label: 'Add as co-host',
				order: 0,
				defaultValue: false,
				filter: null,
				onChange,
			}])
		})

		it('adds a checkbox with the given options', () => {
			const { instance, context } = createContext()
			const filter = vi.fn()

			addAttendeeAction(context, { type: 'checkbox', label: 'Add as co-host', defaultValue: true, order: -1, filter, onChange: vi.fn() })

			expect(instance.attendeeActions.value).toMatchObject([{ defaultValue: true, order: -1, filter }])
		})

		it('removes the checkbox', () => {
			const { instance, context } = createContext()
			const added = addAttendeeAction(context, { type: 'checkbox', label: 'Add as co-host', onChange: vi.fn() })

			added.remove()

			expect(instance.attendeeActions.value).toEqual([])
		})

		it('does not add the checkbox after the instance was disposed', () => {
			const { instance, context } = createContext()
			instance.isDisposed = true

			addAttendeeAction(context, { type: 'checkbox', label: 'Add as co-host', onChange: vi.fn() }).remove()

			expect(instance.attendeeActions.value).toEqual([])
		})

		const valid = { type: 'checkbox', label: 'Add as co-host', onChange: () => {} }
		it.each([
			undefined,
			{ ...valid, type: undefined },
			{ ...valid, type: 'radio' },
			{ ...valid, label: undefined },
			{ ...valid, defaultValue: 'true' },
			{ ...valid, order: Number.NaN },
			{ ...valid, filter: true },
			{ ...valid, onChange: undefined },
		])('throws if the options are not valid: %o', (options) => {
			const { instance, context } = createContext()

			expect(() => addAttendeeAction(context, options)).toThrow(TypeError)
			expect(instance.attendeeActions.value).toEqual([])
		})
	})

	describe.each(['onSave', 'onViewChange'] as const)('%s', (method) => {
		it.each([undefined, { callback: 'callback' }])('throws if the options are not valid: %o', (options) => {
			const { instance, context } = createContext()
			const target: any = method === 'onSave' ? context.event : context.editor

			expect(() => target[method](options)).toThrow(TypeError)
			expect(instance.saveCallbacks).toEqual([])
			expect(instance.viewChangeCallbacks).toEqual([])
		})
	})
})
