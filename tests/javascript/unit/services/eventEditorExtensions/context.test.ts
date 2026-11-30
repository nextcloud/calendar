/*!
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import type { EventEditor, EventEditorExtension } from '@nextcloud/calendar-integration'
import type { ExtensionInstance } from '@/services/eventEditorExtensions/instance'

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { shallowRef } from 'vue'
import { createEventEditorExtensionContext } from '@/services/eventEditorExtensions/context'

let eventComponent: { getPropertyIterator: ReturnType<typeof vi.fn>, updatePropertyWithValue: ReturnType<typeof vi.fn> }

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
		view: 'simple',
		access,
		fields: shallowRef([]),
		attendeeActions: shallowRef([]),
		isDisposed: false,
	}
	return { instance, context: createEventEditorExtensionContext(instance, eventComponent) }
}

// Extensions are plain JavaScript, so the tests pass values the types do not allow, cast with `as any`.

describe('services/eventEditorExtensions/context', () => {
	beforeEach(() => {
		eventComponent = { getPropertyIterator: vi.fn(() => []), updatePropertyWithValue: vi.fn() }
	})

	describe('setProperty', () => {
		it.each(['X-MYAPP-EXAMPLE', 'x-myapp-example', 'X-NCX'])('sets the property `%s`', (name) => {
			const { context } = createContext()

			context.event.setProperty({ name, value: 'value' })

			expect(eventComponent.updatePropertyWithValue).toHaveBeenCalledExactlyOnceWith(name, 'value')
		})

		it.each(['SUMMARY', 'X-NC-EXAMPLE', 'x-nc-example'])('refuses to set the property `%s`', (name) => {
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
