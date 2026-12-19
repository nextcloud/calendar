/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { DateTimeValue } from '@nextcloud/calendar-js'
import { translate } from '@nextcloud/l10n'
import { shallowMount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import EditorMixin from '@/mixins/EditorMixin.js'
import router from '@/router.js'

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
		let originalTz

		beforeEach(() => {
			originalTz = process.env.TZ
			process.env.TZ = 'America/New_York'
		})

		afterEach(() => {
			process.env.TZ = originalTz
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

	describe('Escape in the popover', () => {
		let keyboardCloseEditor
		let wrapper

		beforeEach(() => {
			setActivePinia(createPinia())
			keyboardCloseEditor = vi.spyOn(EditorMixin.methods, 'keyboardCloseEditor').mockImplementation(() => {})
			wrapper = shallowMount(EditSimple, {
				attachTo: document.body,
				global: {
					mocks: {
						t: translate,
						$t: translate,
						$route: { name: 'EditPopoverView', params: { object: 'sourceObjectId', recurrenceId: '1778576400' } },
					},
				},
			})
		})

		afterEach(() => {
			wrapper.unmount()
			keyboardCloseEditor.mockRestore()
		})

		/**
		 * Press Escape on an element placed inside the popover.
		 *
		 * @param {HTMLElement} field Element to append to the popover
		 * @param {object} init Extra event properties
		 * @param {HTMLElement} target Element that receives the keypress, defaults to the field
		 */
		function pressEscapeIn(field, init = {}, target = field) {
			wrapper.find('.event-popover').element.appendChild(field)
			target.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true, ...init }))
		}

		/**
		 * @param {string} type Input type
		 * @return {HTMLInputElement}
		 */
		function input(type = 'text') {
			const el = document.createElement('input')
			el.type = type
			return el
		}

		it.each([
			['text input', () => input()],
			['checkbox', () => input('checkbox')],
			['textarea', () => document.createElement('textarea')],
			['select', () => document.createElement('select')],
		])('closes the editor once on Escape in a %s', (name, createField) => {
			pressEscapeIn(createField())
			expect(keyboardCloseEditor).toHaveBeenCalledTimes(1)
		})

		it('closes the editor once on Escape in a contenteditable element', () => {
			const el = document.createElement('div')
			// jsdom does not implement isContentEditable
			Object.defineProperty(el, 'isContentEditable', { value: true })
			pressEscapeIn(el)
			expect(keyboardCloseEditor).toHaveBeenCalledTimes(1)
		})

		it('closes the editor once on Escape outside form fields', () => {
			const button = document.createElement('button')
			pressEscapeIn(button)
			expect(keyboardCloseEditor).toHaveBeenCalledTimes(1)
		})

		it.each([
			['a select search', (widget) => widget.setAttribute('role', 'combobox')],
			['a date picker', (widget) => widget.classList.add('vue-date-time-picker')],
		])('leaves Escape to %s', (name, markWidget) => {
			const widget = document.createElement('div')
			markWidget(widget)
			const field = input()
			widget.appendChild(field)
			pressEscapeIn(widget, {}, field)
			expect(keyboardCloseEditor).not.toHaveBeenCalled()
		})

		it('ignores Escape while composing', () => {
			pressEscapeIn(input(), { isComposing: true })
			expect(keyboardCloseEditor).not.toHaveBeenCalled()
		})

		it('ignores Escape that a field already handled', () => {
			const field = input()
			field.addEventListener('keydown', (event) => event.preventDefault())
			pressEscapeIn(field)
			expect(keyboardCloseEditor).not.toHaveBeenCalled()
		})
	})
})
