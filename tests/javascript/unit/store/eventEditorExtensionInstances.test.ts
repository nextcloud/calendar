/*!
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import type { EventEditorExtension, EventEditorExtensionContext } from '@nextcloud/calendar-integration'
import type { EventEditorExtensionState } from '@/store/eventEditorExtensionInstances'

import { registerEventEditorExtension } from '@nextcloud/calendar-integration'
import { getParserManager } from '@nextcloud/calendar-js'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import useEventEditorExtensionInstancesStore from '@/store/eventEditorExtensionInstances'
import logger from '@/utils/logger.js'

vi.mock('@/utils/logger.js', () => ({
	default: { error: vi.fn(), warn: vi.fn(), info: vi.fn(), debug: vi.fn() },
}))

let pinia: ReturnType<typeof createPinia>
let registrations: ReturnType<typeof registerEventEditorExtension>[]

/**
 * Register an extension whose setup records its context and the order of calls.
 *
 * @param name - Name of the extension
 * @param setup - Setup of the extension
 */
function register(name: string, setup: (ctx: EventEditorExtensionContext) => void = () => {}) {
	const extension = {
		app: 'test',
		name,
		setup: vi.fn(setup),
	} satisfies EventEditorExtension
	registrations.push(registerEventEditorExtension(extension as EventEditorExtension))
	return extension
}

/**
 * Create an event component keeping its properties by name, case-insensitive like `@nextcloud/calendar-js`.
 */
function createEventComponent() {
	const values = new Map<string, string>()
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

/**
 * Create the state of an editor showing a new event.
 *
 * @param overrides - Properties to override
 */
function createState(overrides: Partial<EventEditorExtensionState> = {}): EventEditorExtensionState {
	return {
		calendarObject: { id: 'object-1', uid: 'uid-1', calendarId: 'calendar-1' },
		eventComponent: createEventComponent(),
		access: 'full',
		view: 'simple',
		changeEditorProperty: vi.fn(),
		...overrides,
	}
}

/**
 * Get the context of the n-th setup of an extension.
 *
 * @param extension - The extension
 * @param call - Index of the setup call
 */
function contextOf(extension: ReturnType<typeof register>, call = 0): EventEditorExtensionContext {
	return extension.setup.mock.calls[call][0]
}

/**
 * Add a field to the editor through the context of an extension.
 *
 * @param ctx - Context of the extension
 * @param order - Order of the field, not passed if not given
 */
function addCustomField(ctx: EventEditorExtensionContext, order?: number): HTMLElement {
	const field = document.createElement('div')
	ctx.editor.addCustomField({ element: field, order })
	return field
}

describe('store/eventEditorExtensionInstances', () => {
	beforeEach(() => {
		pinia = createPinia()
		setActivePinia(pinia)
		registrations = []
		vi.clearAllMocks()
	})

	afterEach(() => {
		// Stop the stores first, so they do not react to the extensions being unregistered.
		pinia._e.stop()
		for (const registration of registrations) {
			registration.unregister()
		}
	})

	describe('opening and closing the editor', () => {
		it('sets up the registered extensions in registration order when the editor is opened', () => {
			const first = register('first')
			const second = register('second')
			const store = useEventEditorExtensionInstancesStore()

			store.setEventEditorState(createState())

			expect(first.setup).toHaveBeenCalledOnce()
			expect(second.setup).toHaveBeenCalledOnce()
			expect(first.setup).toHaveBeenCalledBefore(second.setup)
		})

		it('does not set up extensions while no editor is open', () => {
			const extension = register('extension')
			useEventEditorExtensionInstancesStore()

			expect(extension.setup).not.toHaveBeenCalled()
		})

		it('disposes the extensions when the editor is closed', () => {
			const extension = register('extension')
			const store = useEventEditorExtensionInstancesStore()
			store.setEventEditorState(createState())
			const ctx = contextOf(extension)
			addCustomField(ctx)
			const onSave = vi.fn()
			ctx.event.onSave({ callback: onSave })

			store.setEventEditorState(null)

			expect(store.fields).toEqual([])
			store.notifyBeforeSave('occurrence')
			expect(onSave).not.toHaveBeenCalled()
			// A disposed instance ignores late calls, e.g. of an async setup.
			addCustomField(ctx)
			expect(store.fields).toEqual([])
		})

		it('lists the fields of all extensions in the order they were set up', () => {
			const first = register('first')
			const second = register('second')
			const store = useEventEditorExtensionInstancesStore()
			store.setEventEditorState(createState())

			const secondField = addCustomField(contextOf(second))
			const firstField = addCustomField(contextOf(first))

			expect(store.fields.map(({ element }) => element)).toEqual([firstField, secondField])
		})

		it('sorts the fields by their order, and fields with the same order by extension and then by adding', () => {
			const first = register('first')
			const second = register('second')
			const store = useEventEditorExtensionInstancesStore()
			store.setEventEditorState(createState())

			const secondDefault = addCustomField(contextOf(second))
			const secondLate = addCustomField(contextOf(second), 10)
			const firstDefault = addCustomField(contextOf(first), 0)
			const firstEarly = addCustomField(contextOf(first), -1)
			const secondDefaultAgain = addCustomField(contextOf(second))
			const firstLate = addCustomField(contextOf(first), 10)

			expect(store.fields.map(({ element }) => element)).toEqual([
				firstEarly,
				firstDefault,
				secondDefault,
				secondDefaultAgain,
				firstLate,
				secondLate,
			])
		})
	})

	describe('changing the state of the open editor', () => {
		it('sets up the extensions again when another event is opened', () => {
			const extension = register('extension')
			const store = useEventEditorExtensionInstancesStore()
			store.setEventEditorState(createState())
			const onSave = vi.fn()
			contextOf(extension).event.onSave({ callback: onSave })

			store.setEventEditorState(createState())

			expect(extension.setup).toHaveBeenCalledTimes(2)
			store.notifyBeforeSave('occurrence')
			expect(onSave).not.toHaveBeenCalled()
		})

		it('sets up the extensions again when another occurrence of the same calendar object is opened', () => {
			const extension = register('extension')
			const store = useEventEditorExtensionInstancesStore()
			const state = createState()
			store.setEventEditorState(state)

			store.setEventEditorState(createState({ calendarObject: state.calendarObject }))

			expect(extension.setup).toHaveBeenCalledTimes(2)
		})

		it('keeps the extensions while the same event stays open', () => {
			const extension = register('extension')
			const store = useEventEditorExtensionInstancesStore()
			const state = createState()
			store.setEventEditorState(state)
			const field = addCustomField(contextOf(extension))

			// The editor changes the calendar object in place, e.g. a new event gets its id when it is saved.
			state.calendarObject.id = 'object-2'
			store.setEventEditorState({ ...state })

			expect(extension.setup).toHaveBeenCalledOnce()
			expect(store.fields.map((f) => f.element)).toEqual([field])
		})

		it('keeps the extensions and notifies them when the view changes', () => {
			const extension = register('extension')
			const store = useEventEditorExtensionInstancesStore()
			const state = createState()
			store.setEventEditorState(state)
			const ctx = contextOf(extension)
			const onViewChange = vi.fn()
			ctx.editor.onViewChange({ callback: onViewChange })

			store.setEventEditorState({ ...state, view: 'full' })

			expect(extension.setup).toHaveBeenCalledOnce()
			expect(onViewChange).toHaveBeenCalledExactlyOnceWith({ view: 'full' })
			expect(ctx.editor.view).toBe('full')
		})

		it('does not notify the extensions when the view stays the same', () => {
			const extension = register('extension')
			const store = useEventEditorExtensionInstancesStore()
			const state = createState()
			store.setEventEditorState(state)
			const onViewChange = vi.fn()
			contextOf(extension).editor.onViewChange({ callback: onViewChange })

			store.setEventEditorState({ ...state })

			expect(onViewChange).not.toHaveBeenCalled()
		})

		it('logs an error and sets up the extensions again when the access changes', () => {
			const extension = register('extension')
			const store = useEventEditorExtensionInstancesStore()
			const state = createState({ access: 'full' })
			store.setEventEditorState(state)

			store.setEventEditorState({ ...state, access: 'view' })

			expect(logger.error).toHaveBeenCalledExactlyOnceWith('Unexpected behavior: the access to the open event changed. Please report this as a bug.', {
				previousAccess: 'full',
				access: 'view',
			})
			expect(extension.setup).toHaveBeenCalledTimes(2)
			expect(contextOf(extension, 1).editor.access).toBe('view')
		})
	})

	describe('registering and unregistering extensions', () => {
		it('sets up an extension registered while the editor is open', async () => {
			const store = useEventEditorExtensionInstancesStore()
			store.setEventEditorState(createState())

			const extension = register('extension')
			await nextTick()

			expect(extension.setup).toHaveBeenCalledOnce()
		})

		it('does not set up an extension registered while no editor is open', async () => {
			useEventEditorExtensionInstancesStore()

			const extension = register('extension')
			await nextTick()

			expect(extension.setup).not.toHaveBeenCalled()
		})

		it('disposes an extension unregistered while the editor is open', async () => {
			const extension = register('extension')
			const store = useEventEditorExtensionInstancesStore()
			store.setEventEditorState(createState())
			addCustomField(contextOf(extension))
			expect(store.fields).toHaveLength(1)

			registrations[0].unregister()
			await nextTick()

			expect(store.fields).toEqual([])
		})

		it('keeps the other extensions when one is registered, and lists its fields in registration order', async () => {
			const first = register('first')
			const store = useEventEditorExtensionInstancesStore()
			store.setEventEditorState(createState())
			const firstField = addCustomField(contextOf(first))

			const second = register('second')
			await nextTick()
			const secondField = addCustomField(contextOf(second))

			expect(first.setup).toHaveBeenCalledOnce()
			expect(second.setup).toHaveBeenCalledOnce()
			expect(store.fields.map(({ element }) => element)).toEqual([firstField, secondField])
		})

		it('keeps the other extensions when one is unregistered', async () => {
			const first = register('first')
			const second = register('second')
			const store = useEventEditorExtensionInstancesStore()
			store.setEventEditorState(createState())
			const firstField = addCustomField(contextOf(first))
			addCustomField(contextOf(second))

			registrations[1].unregister()
			await nextTick()

			expect(first.setup).toHaveBeenCalledOnce()
			expect(store.fields.map(({ element }) => element)).toEqual([firstField])
		})
	})

	describe('attendee actions', () => {
		/**
		 * Add a checkbox to the menu of the attendees through the context of an extension.
		 *
		 * @param ctx - Context of the extension
		 * @param label - Label of the checkbox
		 * @param order - Order of the checkbox, not passed if not given
		 */
		function addAttendeeCheckbox(ctx: EventEditorExtensionContext, label: string, order?: number): void {
			ctx.editor.addAttendeeAction({ type: 'checkbox', label, order, onChange: () => {} })
		}

		it('lists the actions of all extensions sorted by their order', () => {
			const first = register('first')
			const second = register('second')
			const store = useEventEditorExtensionInstancesStore()
			store.setEventEditorState(createState())

			addAttendeeCheckbox(contextOf(second), 'second default')
			addAttendeeCheckbox(contextOf(first), 'first late', 10)
			addAttendeeCheckbox(contextOf(first), 'first default')
			addAttendeeCheckbox(contextOf(second), 'second early', -1)

			expect(store.attendeeActions.map(({ label }) => label)).toEqual([
				'second early',
				'first default',
				'second default',
				'first late',
			])
		})

		it('removes the actions when the editor is closed', () => {
			const extension = register('extension')
			const store = useEventEditorExtensionInstancesStore()
			store.setEventEditorState(createState())
			addAttendeeCheckbox(contextOf(extension), 'checkbox')
			expect(store.attendeeActions).toHaveLength(1)

			store.setEventEditorState(null)

			expect(store.attendeeActions).toEqual([])
		})
	})

	describe('notifying before save', () => {
		it('calls the save callbacks of all extensions', () => {
			const first = register('first')
			const second = register('second')
			const store = useEventEditorExtensionInstancesStore()
			store.setEventEditorState(createState())
			const firstOnSave = vi.fn()
			const secondOnSave = vi.fn()
			contextOf(first).event.onSave({ callback: firstOnSave })
			contextOf(second).event.onSave({ callback: secondOnSave })

			store.notifyBeforeSave('occurrence')

			expect(firstOnSave).toHaveBeenCalledExactlyOnceWith({ scope: 'this' })
			expect(secondOnSave).toHaveBeenCalledExactlyOnceWith({ scope: 'this' })
			expect(firstOnSave).toHaveBeenCalledBefore(secondOnSave)
		})

		// A dirty event is saved, e.g. automatically when the editor is closed,
		// so an extension setting its property on each save must not make the event dirty by itself.
		describe('dirty state of the event when a save callback sets a property', () => {
			/**
			 * Open the editor with a loaded event and an extension that sets `X-MYAPP-EXAMPLE` on save, and save.
			 *
			 * @param properties - Lines of the properties of the loaded event
			 * @param value - Value the extension sets
			 * @return The event component of the event
			 */
			function saveWithProperty(properties: string[], value: string) {
				const parser = getParserManager().getParserForFileType('text/calendar')
				parser.parse(['BEGIN:VCALENDAR', 'BEGIN:VEVENT', 'UID:uid-1', 'DTSTART:20260101T100000Z', ...properties, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n'))
				const eventComponent = parser.getAllItems()[0].getVObjectIterator().next().value
				register('extension', ({ event }) => {
					event.onSave({ callback: () => event.setProperty({ name: 'X-MYAPP-EXAMPLE', value }) })
				})
				const store = useEventEditorExtensionInstancesStore()
				store.setEventEditorState(createState({ eventComponent }))
				store.notifyBeforeSave('occurrence')
				return eventComponent
			}

			it('does not mark the event as dirty if the value did not change', () => {
				const eventComponent = saveWithProperty(['X-MYAPP-EXAMPLE:value'], 'value')

				expect(eventComponent.isDirty()).toBe(false)
			})

			it.each([
				{ description: 'the value changed', properties: ['X-MYAPP-EXAMPLE:value'], value: 'changed' },
				{ description: 'the property was not set', properties: [], value: 'value' },
				{ description: 'the property has parameters', properties: ['X-MYAPP-EXAMPLE;X-MYAPP-PARAMETER=parameter:value'], value: 'value' },
				{ description: 'the property is set more than once', properties: ['X-MYAPP-EXAMPLE:value', 'X-MYAPP-EXAMPLE:other'], value: 'value' },
			])('marks the event as dirty if $description', ({ properties, value }) => {
				const eventComponent = saveWithProperty(properties, value)

				expect(eventComponent.isDirty()).toBe(true)
			})
		})

		it.each([
			['occurrence', 'this'],
			['future', 'this-and-future'],
			['series', 'all'],
		] as const)('passes the editor scope `%s` as `%s` to the save callbacks', (editorScope, scope) => {
			const extension = register('extension')
			const store = useEventEditorExtensionInstancesStore()
			store.setEventEditorState(createState())
			const onSave = vi.fn()
			contextOf(extension).event.onSave({ callback: onSave })

			store.notifyBeforeSave(editorScope)

			expect(onSave).toHaveBeenCalledExactlyOnceWith({ scope })
		})
	})

	describe('property changes', () => {
		/**
		 * Get the event of the context of an extension.
		 *
		 * @param extension - The extension
		 */
		function eventOf(extension: ReturnType<typeof register>) {
			return contextOf(extension).event
		}

		it('calls the callbacks of all extensions subscribed to a property an extension changed', () => {
			const setter = register('setter')
			const subscriber = register('subscriber')
			const store = useEventEditorExtensionInstancesStore()
			store.setEventEditorState(createState())
			const setterCallback = vi.fn()
			const subscriberCallback = vi.fn()
			eventOf(setter).onPropertyChange({ name: 'X-MYAPP-EXAMPLE', callback: setterCallback })
			eventOf(subscriber).onPropertyChange({ name: 'x-myapp-example', callback: subscriberCallback })

			eventOf(setter).setProperty({ name: 'X-MYAPP-EXAMPLE', value: 'value' })

			expect(setterCallback).toHaveBeenCalledExactlyOnceWith({ name: 'X-MYAPP-EXAMPLE', value: 'value' })
			// With the name as the extension subscribed to it.
			expect(subscriberCallback).toHaveBeenCalledExactlyOnceWith({ name: 'x-myapp-example', value: 'value' })
		})

		it('does not call the callbacks of other properties or after unsubscribing', () => {
			const extension = register('extension')
			const store = useEventEditorExtensionInstancesStore()
			store.setEventEditorState(createState())
			const otherPropertyCallback = vi.fn()
			const unsubscribedCallback = vi.fn()
			eventOf(extension).onPropertyChange({ name: 'X-MYAPP-OTHER', callback: otherPropertyCallback })
			const subscription = eventOf(extension).onPropertyChange({ name: 'X-MYAPP-EXAMPLE', callback: unsubscribedCallback })
			subscription.unsubscribe()

			eventOf(extension).setProperty({ name: 'X-MYAPP-EXAMPLE', value: 'value' })

			expect(otherPropertyCallback).not.toHaveBeenCalled()
			expect(unsubscribedCallback).not.toHaveBeenCalled()
		})

		it('does not call the callbacks if the value did not change', () => {
			const extension = register('extension')
			const store = useEventEditorExtensionInstancesStore()
			store.setEventEditorState(createState())
			eventOf(extension).setProperty({ name: 'X-MYAPP-EXAMPLE', value: 'value' })
			const callback = vi.fn()
			eventOf(extension).onPropertyChange({ name: 'X-MYAPP-EXAMPLE', callback })

			eventOf(extension).setProperty({ name: 'X-MYAPP-EXAMPLE', value: 'value' })

			expect(callback).not.toHaveBeenCalled()
		})

		it('sets a property the editor manages through the editor', () => {
			const extension = register('extension')
			const store = useEventEditorExtensionInstancesStore()
			const state = createState()
			store.setEventEditorState(state)

			eventOf(extension).setProperty({ name: 'Location', value: 'Meeting room' })

			expect(state.changeEditorProperty).toHaveBeenCalledExactlyOnceWith('LOCATION', 'Meeting room')
		})

		it('calls the callbacks of all extensions subscribed to a property the editor reports as changed', () => {
			const first = register('first')
			const second = register('second')
			const store = useEventEditorExtensionInstancesStore()
			const state = createState()
			store.setEventEditorState(state)
			const firstCallback = vi.fn()
			const secondCallback = vi.fn()
			eventOf(first).onPropertyChange({ name: 'LOCATION', callback: firstCallback })
			eventOf(second).onPropertyChange({ name: 'location', callback: secondCallback })

			store.notifyEditorPropertyChange(state.eventComponent, 'LOCATION', 'Meeting room')

			expect(firstCallback).toHaveBeenCalledExactlyOnceWith({ name: 'LOCATION', value: 'Meeting room' })
			expect(secondCallback).toHaveBeenCalledExactlyOnceWith({ name: 'location', value: 'Meeting room' })
		})

		it('ignores changes the editor reports for another event', () => {
			const extension = register('extension')
			const store = useEventEditorExtensionInstancesStore()
			store.setEventEditorState(createState())
			const callback = vi.fn()
			eventOf(extension).onPropertyChange({ name: 'LOCATION', callback })
			const otherEventComponent = createEventComponent()

			store.notifyEditorPropertyChange(otherEventComponent, 'LOCATION', 'Meeting room')

			expect(callback).not.toHaveBeenCalled()
		})

		it('ignores changes the editor reports while it is closed', () => {
			const store = useEventEditorExtensionInstancesStore()
			const eventComponent = createEventComponent()

			const notify = () => store.notifyEditorPropertyChange(eventComponent, 'LOCATION', 'Meeting room')

			expect(notify).not.toThrow()
		})

		it('does not call the callbacks after the editor was closed', () => {
			const extension = register('extension')
			const store = useEventEditorExtensionInstancesStore()
			store.setEventEditorState(createState())
			const event = eventOf(extension)
			const callback = vi.fn()
			event.onPropertyChange({ name: 'X-MYAPP-EXAMPLE', callback })

			store.setEventEditorState(null)
			event.setProperty({ name: 'X-MYAPP-EXAMPLE', value: 'value' })

			expect(callback).not.toHaveBeenCalled()
		})
	})

	describe('disposing', () => {
		it('calls the dispose callbacks once when the editor is closed', () => {
			const callback = vi.fn()
			register('extension', (ctx) => ctx.onDispose({ callback }))
			const store = useEventEditorExtensionInstancesStore()
			store.setEventEditorState(createState())
			expect(callback).not.toHaveBeenCalled()

			store.setEventEditorState(null)
			store.setEventEditorState(null)

			expect(callback).toHaveBeenCalledOnce()
		})

		it('calls the dispose callbacks before setting up the extension again for another event', () => {
			const callback = vi.fn()
			const extension = register('extension', (ctx) => ctx.onDispose({ callback }))
			const store = useEventEditorExtensionInstancesStore()
			store.setEventEditorState(createState())

			store.setEventEditorState(createState({ calendarObject: { id: 'object-2', uid: 'uid-2', calendarId: 'calendar-1' } }))

			expect(callback).toHaveBeenCalledOnce()
			expect(extension.setup).toHaveBeenCalledTimes(2)
			expect(callback.mock.invocationCallOrder[0]).toBeLessThan(extension.setup.mock.invocationCallOrder[1])
		})

		it('calls only the dispose callbacks of the unregistered extension', async () => {
			const callback = vi.fn()
			const otherCallback = vi.fn()
			register('extension', (ctx) => ctx.onDispose({ callback }))
			register('other', (ctx) => ctx.onDispose({ callback: otherCallback }))
			const store = useEventEditorExtensionInstancesStore()
			store.setEventEditorState(createState())

			registrations[0].unregister()
			await nextTick()

			expect(callback).toHaveBeenCalledOnce()
			expect(otherCallback).not.toHaveBeenCalled()
		})

		it('does not call a dispose callback after unsubscribing', () => {
			const callback = vi.fn()
			const extension = register('extension')
			const store = useEventEditorExtensionInstancesStore()
			store.setEventEditorState(createState())
			const { unsubscribe } = contextOf(extension).onDispose({ callback })

			unsubscribe()
			store.setEventEditorState(null)

			expect(callback).not.toHaveBeenCalled()
		})
	})

	describe('errors of extensions', () => {
		it('logs an error thrown by a dispose callback and still calls the other callbacks', () => {
			const error = new Error('broken')
			const callback = vi.fn()
			register('broken', (ctx) => {
				ctx.onDispose({ callback: () => {
					throw error
				} })
				ctx.onDispose({ callback })
			})
			const store = useEventEditorExtensionInstancesStore()
			store.setEventEditorState(createState())

			store.setEventEditorState(null)

			expect(logger.error).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('onDispose'), { error })
			expect(callback).toHaveBeenCalledOnce()
			expect(store.fields).toEqual([])
		})

		it('logs an error thrown by a setup and still sets up the other extensions', () => {
			const error = new Error('setup failed')
			register('broken', () => {
				throw error
			})
			const other = register('other')
			const store = useEventEditorExtensionInstancesStore()

			expect(() => store.setEventEditorState(createState())).not.toThrow()

			expect(other.setup).toHaveBeenCalledOnce()
			expect(logger.error).toHaveBeenCalledExactlyOnceWith('Event editor extension `broken` of app `test` failed in `setup`', { error })
		})

		it('logs an error thrown by a save callback and still calls the other callbacks', () => {
			const broken = register('broken')
			const other = register('other')
			const store = useEventEditorExtensionInstancesStore()
			store.setEventEditorState(createState())
			const error = new Error('save failed')
			contextOf(broken).event.onSave({
				callback: () => {
					throw error
				},
			})
			const otherOnSave = vi.fn()
			contextOf(other).event.onSave({ callback: otherOnSave })

			expect(() => store.notifyBeforeSave('occurrence')).not.toThrow()

			expect(otherOnSave).toHaveBeenCalledOnce()
			expect(logger.error).toHaveBeenCalledExactlyOnceWith('Event editor extension `broken` of app `test` failed in `onSave`', { error })
		})

		it('logs an error thrown by a view change callback and still calls the other callbacks', () => {
			const broken = register('broken')
			const other = register('other')
			const store = useEventEditorExtensionInstancesStore()
			const state = createState()
			store.setEventEditorState(state)
			const error = new Error('view change failed')
			contextOf(broken).editor.onViewChange({
				callback: () => {
					throw error
				},
			})
			const otherOnViewChange = vi.fn()
			contextOf(other).editor.onViewChange({ callback: otherOnViewChange })

			expect(() => store.setEventEditorState({ ...state, view: 'full' })).not.toThrow()

			expect(otherOnViewChange).toHaveBeenCalledExactlyOnceWith({ view: 'full' })
			expect(logger.error).toHaveBeenCalledExactlyOnceWith('Event editor extension `broken` of app `test` failed in `onViewChange`', { error })
		})

		it('logs an error thrown by a property change callback and still calls the other callbacks', () => {
			const broken = register('broken')
			const other = register('other')
			const store = useEventEditorExtensionInstancesStore()
			store.setEventEditorState(createState())
			const error = new Error('property change failed')
			const brokenEvent = contextOf(broken).event
			const otherEvent = contextOf(other).event
			brokenEvent.onPropertyChange({
				name: 'X-MYAPP-EXAMPLE',
				callback: () => {
					throw error
				},
			})
			const otherCallback = vi.fn()
			otherEvent.onPropertyChange({ name: 'X-MYAPP-EXAMPLE', callback: otherCallback })

			const setProperty = () => otherEvent.setProperty({ name: 'X-MYAPP-EXAMPLE', value: 'value' })

			expect(setProperty).not.toThrow()
			expect(otherCallback).toHaveBeenCalledOnce()
			expect(logger.error).toHaveBeenCalledExactlyOnceWith('Event editor extension `broken` of app `test` failed in `onPropertyChange`', { error })
		})
	})
})
