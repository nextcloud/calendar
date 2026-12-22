/*!
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { DateTimeValue } from '@nextcloud/calendar-js'
import { NcDateTimePicker, NcModal, NcSelect } from '@nextcloud/vue'
import { mount } from '@vue/test-utils'
import { createFocusTrap } from 'focus-trap'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import EditorMixin from '@/mixins/EditorMixin.js'
import router from '@/router.js'
import useCalendarObjectInstanceStore from '@/store/calendarObjectInstance.js'
import useWidgetStore from '@/store/widget.js'

vi.mock('@nextcloud/initial-state', () => ({
	loadState: vi.fn().mockImplementation((app, key, fallback) => {
		if (key === 'initial_view') {
			return 'dayGridMonth'
		}

		if (key === 'skip_popover') {
			return false
		}

		return fallback ?? {}
	}),
}))

vi.mock('@/views/Calendar.vue', () => ({ default: { template: '<div/>' } }))
vi.mock('@/views/EditFull.vue', () => ({ default: { template: '<div/>' } }))
vi.mock('@/views/EditSimple.vue', () => ({ default: { template: '<div/>' } }))

const { default: EditSimple } = await vi.importActual('@/views/EditSimple.vue')

/**
 * Build an event component stub with the given time range.
 *
 * @param {boolean} isAllDay Whether the event is all-day
 * @param {DateTimeValue} startDate Start date
 * @param {DateTimeValue} endDate End date
 * @return {object}
 */
function eventComponentStub(isAllDay, startDate, endDate) {
	return {
		isAllDay: () => isAllDay,
		startDate,
		endDate,
	}
}

/**
 * Build a timed date value from a unix time.
 *
 * @param {number} unixTime Unix time
 * @return {DateTimeValue}
 */
function timedDate(unixTime) {
	return DateTimeValue.fromJSDate(new Date(unixTime * 1000), true)
}

/**
 * Call showMore on a minimal editor for the current route.
 *
 * @param {object} overrides Properties to override
 * @return {Promise<void>}
 */
async function showMore(overrides) {
	const vm = {
		$route: router.currentRoute.value,
		$router: router,
		requiresActionOnRouteLeave: true,
		showMask: true,
		isVisible: true,
		...overrides,
	}

	EditSimple.methods.showMore.call(vm)
	await router.isReady()
	await new Promise((resolve) => setTimeout(resolve))
}

/**
 * Position the popover next to an event.
 *
 * @param {boolean} isWidget Whether the popover belongs to a widget
 * @return {object} The styles of the popover
 */
function positionPopover(isWidget) {
	const popover = document.createElement('div')
	const editor = {
		isWidget,
		$refs: { popover },
		popoverReady: false,
		popoverStyle: {},
	}

	EditSimple.methods.calculateAndApplyPosition.call(editor, document.createElement('div'))

	return editor.popoverStyle
}

/**
 * Mount the editor of a widget, which shows an error instead of an event.
 *
 * @return {Promise<object>} The wrapper
 */
async function mountWidgetEditor() {
	const pinia = createPinia()
	setActivePinia(pinia)
	useWidgetStore().setWidgetRef({ widgetRef: document.createElement('div') })
	vi.spyOn(useCalendarObjectInstanceStore(), 'getCalendarObjectInstanceByObjectIdAndRecurrenceId').mockReturnValue(new Promise(() => {}))
	const wrapper = mount(EditSimple, {
		props: { isWidget: true },
		global: {
			plugins: [pinia],
			mocks: { t: (app, text) => text, $t: (app, text) => text },
		},
	})
	await wrapper.setData({ isLoading: false, isError: true })
	return wrapper
}

describe('views/EditSimple', () => {
	beforeEach(() => {
		window.innerWidth = 1920
	})

	it('opens the full editor for a timed event duplicated in the popover', async () => {
		await router.push('/dayGridMonth/2026-05-01/edit/popover/sourceObjectId/1778576400')

		await showMore({ isNew: true, eventComponent: eventComponentStub(false, timedDate(1778580000), timedDate(1778583600)) })

		expect(router.currentRoute.value.name).toBe('NewFullView')
		expect(router.currentRoute.value.params).toEqual({
			view: 'dayGridMonth',
			firstDay: '2026-05-01',
			allDay: '0',
			dtstart: '1778580000',
			dtend: '1778583600',
		})
	})

	describe('in a timezone behind UTC', () => {
		beforeEach(() => {
			vi.stubEnv('TZ', 'America/New_York')
		})

		afterEach(() => {
			vi.unstubAllEnvs()
		})

		it('opens the full editor for an all-day event duplicated in the popover at local midnight', async () => {
			await router.push('/dayGridMonth/2026-05-01/edit/popover/sourceObjectId/1778576400')

			const startDate = DateTimeValue.fromData({ year: 2026, month: 5, day: 12 })
			const endDate = DateTimeValue.fromData({ year: 2026, month: 5, day: 13 })
			await showMore({ isNew: true, eventComponent: eventComponentStub(true, startDate, endDate) })

			// 2026-05-12T00:00 and 2026-05-13T00:00 in America/New_York (UTC-4)
			expect(router.currentRoute.value.name).toBe('NewFullView')
			expect(router.currentRoute.value.params).toEqual({
				view: 'dayGridMonth',
				firstDay: '2026-05-01',
				allDay: '1',
				dtstart: '1778558400',
				dtend: '1778644800',
			})
		})
	})

	it('keeps the selected time range when opening the full editor for a new event', async () => {
		await router.push('/dayGridMonth/2026-05-01/new/popover/0/1778580000/1778583600')

		await showMore({ isNew: true, eventComponent: eventComponentStub(false, timedDate(1778590000), timedDate(1778593600)) })

		expect(router.currentRoute.value.path).toBe('/dayGridMonth/2026-05-01/new/full/0/1778580000/1778583600')
	})

	it('opens the full editor for an existing event', async () => {
		await router.push('/dayGridMonth/2026-05-01/edit/popover/sourceObjectId/1778576400')

		await showMore({ isNew: false })

		expect(router.currentRoute.value.path).toBe('/dayGridMonth/2026-05-01/edit/full/sourceObjectId/1778576400')
	})

	it('should close and reopen the popover of a widget while a part of it takes its element out of the body', async () => {
		const pinia = createPinia()
		setActivePinia(pinia)
		useWidgetStore().setWidgetRef({ widgetRef: document.createElement('div') })
		vi.spyOn(useCalendarObjectInstanceStore(), 'getCalendarObjectInstanceByObjectIdAndRecurrenceId').mockReturnValue(new Promise(() => {}))
		// Stands for the element that an open popover of @nextcloud/vue has in the body until its component is unmounted
		const elementInBody = document.createElement('div')
		const PartWithElementInBody = {
			template: '<div />',
			beforeUnmount: () => elementInBody.remove(),
		}
		const wrapper = mount({
			components: { EditSimple },
			data: () => ({ isOpen: true }),
			template: '<div><EditSimple v-if="isOpen" isWidget /></div>',
		}, {
			global: {
				plugins: [pinia],
				mocks: { t: (app, text) => text, $t: (app, text) => text },
				stubs: { EmptyContent: PartWithElementInBody },
			},
		})
		await wrapper.findComponent(EditSimple).setData({ isLoading: false, isError: true })
		document.body.append(elementInBody)
		expect(elementInBody.previousElementSibling.contains(document.querySelector('.event-popover'))).toBe(true)

		await wrapper.setData({ isOpen: false })
		expect(document.querySelector('.event-popover')).toBeNull()

		await wrapper.setData({ isOpen: true })
		expect(document.querySelector('.event-popover')).not.toBeNull()

		wrapper.unmount()
	})

	describe('Escape', () => {
		let wrapper
		let cancel
		let popover
		const fixtures = []

		beforeEach(async () => {
			cancel = vi.spyOn(EditorMixin.methods, 'keyboardCloseEditor').mockImplementation(() => {})
			wrapper = await mountWidgetEditor()
			popover = document.querySelector('.event-popover')
		})

		afterEach(() => {
			fixtures.splice(0).forEach((fixture) => fixture.unmount())
			wrapper.unmount()
			vi.restoreAllMocks()
			document.body.innerHTML = ''
		})

		/**
		 * @param {Element} target Element that receives the keypress
		 * @param {object} init Extra event properties
		 */
		function press(target, init = { key: 'Escape' }) {
			target.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init }))
		}

		/**
		 * @param {string} tag Tag of the element to add
		 * @param {Element} parent Element to add it to
		 * @return {HTMLElement}
		 */
		function add(tag, parent = popover) {
			const el = document.createElement(tag)
			parent.append(el)
			return el
		}

		/**
		 * Mount a real widget inside a parent element
		 *
		 * @param {object} component Component to mount
		 * @param {object} props Component props
		 * @param {Element} parent Element to mount it in
		 * @return {object} the wrapper
		 */
		function mountIn(component, props, parent = popover) {
			const host = add('div', parent)
			const widget = mount(component, { props, attachTo: host })
			fixtures.push(widget)
			return widget
		}

		it.each(['input', 'textarea', 'button'])('closes once on Escape in a %s of the popover', (tag) => {
			press(add(tag))
			expect(cancel).toHaveBeenCalledTimes(1)
		})

		it('closes once on Escape in a checkbox of the popover', () => {
			const checkbox = add('input')
			checkbox.type = 'checkbox'
			press(checkbox)
			expect(cancel).toHaveBeenCalledTimes(1)
		})

		it('closes once on Escape when focus fell back to the body', () => {
			press(document.body)
			expect(cancel).toHaveBeenCalledTimes(1)
		})

		it('keeps the editor open for other keys in a field', () => {
			const input = add('input')
			for (const key of ['a', 'Enter', 'Tab', 'Backspace', ' ']) {
				press(input, { key })
			}
			expect(cancel).not.toHaveBeenCalled()
		})

		it('keeps the editor open while composing', () => {
			press(add('input'), { key: 'Escape', isComposing: true })
			expect(cancel).not.toHaveBeenCalled()
		})

		it('leaves Escape to the search of a select, open or closed', async () => {
			const select = mountIn(NcSelect, { options: ['a', 'b'] })
			const search = select.find('input[role="combobox"]')
			expect(search.exists()).toBe(true)
			press(search.element)
			await search.trigger('focus')
			await select.find('.vs__dropdown-toggle').trigger('mousedown')
			press(search.element)
			expect(cancel).not.toHaveBeenCalled()
		})

		it('leaves Escape to a date picker', () => {
			const picker = mountIn(NcDateTimePicker, { modelValue: new Date(), type: 'datetime' })
			const input = picker.find('input')
			expect(input.exists()).toBe(true)
			press(input.element)
			expect(cancel).not.toHaveBeenCalled()
		})

		it('leaves Escape to a trigger whose menu is open', () => {
			const trigger = add('button')
			trigger.setAttribute('aria-expanded', 'true')
			press(trigger)
			expect(cancel).not.toHaveBeenCalled()
		})

		it('ignores Escape in a modal opened from the popover', () => {
			const modal = mountIn(NcModal, { show: true, name: 'Repeat' }, document.body)
			const input = document.createElement('input')
			modal.element.parentElement.append(input)
			press(input)
			const button = document.createElement('button')
			document.body.append(button)
			press(button)
			expect(cancel).not.toHaveBeenCalled()
		})

		it('does not close the full editor from a field, but from a button', () => {
			wrapper.unmount()
			const host = {
				mixins: [EditorMixin],
				data: () => ({ isLoading: false }),
				template: '<div><input id="field" /><button id="button" /><div class="vue-date-time-picker"><button id="in-picker" /></div></div>',
			}
			wrapper = mount(host, {
				attachTo: document.body,
				global: { plugins: [createPinia()], mocks: { $route: { name: 'EditFullView', params: {} }, t: (a, t) => t, $t: (a, t) => t } },
			})
			press(document.getElementById('field'))
			expect(cancel).not.toHaveBeenCalled()
			press(document.getElementById('button'))
			press(document.getElementById('in-picker'))
			expect(cancel).toHaveBeenCalledTimes(2)
		})
	})

	describe('popover', () => {
		beforeEach(() => {
			vi.useFakeTimers()
		})

		afterEach(() => {
			vi.useRealTimers()
		})

		it.each([
			[true, 10050],
			[false, 9997],
		])('should show the popover above modals, like the viewer of Text, only in a widget (widget: %s)', (isWidget, zIndex) => {
			expect(positionPopover(isWidget)).toMatchObject({ zIndex })
		})

		describe('focus trap', () => {
			let modalTrap
			let popover

			beforeEach(() => {
				document.body.innerHTML = '<div id="modal" tabindex="-1"><button id="event">Event</button></div><div id="popover" tabindex="-1"><button>Close</button></div><div class="v-popper__popper"><p id="hint">Hint</p></div>'
				const modal = document.getElementById('modal')
				popover = document.getElementById('popover')
				window._nc_focus_trap = []
				modalTrap = createFocusTrap(modal, { trapStack: window._nc_focus_trap, fallbackFocus: modal, escapeDeactivates: false })
				modalTrap.activate()
			})

			afterEach(() => {
				for (const trap of [...window._nc_focus_trap]) {
					trap.deactivate()
				}
				document.body.innerHTML = ''
				vi.restoreAllMocks()
			})

			/**
			 * Create an editor with an open popover.
			 *
			 * @param {boolean} isWidget Whether the popover belongs to a widget
			 * @param {boolean} isLoading Whether the event is loading
			 * @return {object} The editor
			 */
			function createEditor(isWidget, isLoading = false) {
				const editor = { isWidget, isLoading, widgetFocusTrap: null, $refs: { popover }, cancel: vi.fn() }
				EditSimple.methods.activateWidgetFocusTrap.call(editor)
				return editor
			}

			it('should keep the focus in the open popover of a widget and give it back to the modal around the widget', async () => {
				const cancel = vi.spyOn(EditorMixin.methods, 'cancel')
				const event = document.getElementById('event')
				event.focus()
				const focus = vi.spyOn(event, 'focus')
				const wrapper = await mountWidgetEditor()
				await wrapper.setData({ popoverReady: true })

				expect(modalTrap.paused).toBe(true)
				expect(document.activeElement).toBe(document.querySelector('.event-popover'))

				wrapper.unmount()
				expect(modalTrap.paused).toBe(false)
				expect(window._nc_focus_trap).toEqual([modalTrap])
				expect(document.activeElement).toBe(event)
				expect(focus).toHaveBeenCalledExactlyOnceWith({ preventScroll: true })
				expect(cancel).not.toHaveBeenCalled()
			})

			it('should close only the popover of a widget on Escape, not the modal around the widget', async () => {
				const closeModal = vi.fn()
				// Like NcModal, which only closes while its trap is the active one
				const onKeydown = () => window._nc_focus_trap.at(-1) === modalTrap && closeModal()
				window.addEventListener('keydown', onKeydown)
				const cancel = vi.spyOn(EditorMixin.methods, 'cancel').mockImplementation(function() {
					this.widgetFocusTrap.deactivate({ onPostDeactivate: null })
				})
				const wrapper = await mountWidgetEditor()
				await wrapper.setData({ popoverReady: true })

				document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
				window.removeEventListener('keydown', onKeydown)
				wrapper.unmount()

				expect(cancel).toHaveBeenCalledTimes(1)
				expect(closeModal).not.toHaveBeenCalled()
			})

			it('should close the popover of a widget on a click on the page around it', () => {
				const editor = createEditor(true)

				document.getElementById('modal').dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))

				expect(editor.cancel).toHaveBeenCalledExactlyOnceWith(false)
				expect(modalTrap.paused).toBe(false)
			})

			it.each([
				['a popover that belongs to it', 'hint', false],
				['the page around it while it is loading', 'modal', true],
			])('should keep the popover of a widget open on a click on %s', (name, target, isLoading) => {
				const editor = createEditor(true, isLoading)

				document.getElementById(target).dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))

				expect(editor.cancel).not.toHaveBeenCalled()
				expect(editor.widgetFocusTrap.active).toBe(true)
			})

			it('should not trap the focus in the calendar app', () => {
				const editor = createEditor(false)

				expect(window._nc_focus_trap).toEqual([modalTrap])
				expect(editor.widgetFocusTrap).toBeNull()
			})
		})
	})
})
