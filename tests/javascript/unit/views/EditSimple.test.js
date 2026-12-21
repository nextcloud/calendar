/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { DateTimeValue } from '@nextcloud/calendar-js'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import router from '@/router.js'
import useUiStore from '@/store/ui.ts'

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

const { default: EditSimple } = await import('@/views/EditSimple.vue')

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
	const uiStore = useUiStore()
	uiStore.setHost('router', router)
	const vm = {
		uiStore,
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
		window.innerHeight = 1080
		setActivePinia(createPinia())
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

	describe('getDomElementForPopover', () => {
		let anchorRoot

		beforeEach(() => {
			anchorRoot = document.createElement('div')
			anchorRoot.innerHTML = `
				<div class="fc-event" data-object-id="object-1" data-recurrence-id="1778576400"></div>
				<div class="fc-highlight"></div>`
			document.body.append(anchorRoot)
		})

		afterEach(() => {
			anchorRoot.remove()
		})

		/**
		 * @param {object|null} target The event shown in the editor
		 * @param {HTMLElement|null} root The element to anchor in
		 * @return {Element}
		 */
		function getAnchor(target, root = anchorRoot) {
			const vm = { anchorRoot: root, uiStore: { editor: target && { kind: 'popover', target } } }
			return EditSimple.methods.getDomElementForPopover.call(vm)
		}

		it('anchors an existing event at its occurrence', () => {
			expect(getAnchor({ mode: 'edit', objectId: 'object-1', recurrenceId: '1778576400' }))
				.toBe(anchorRoot.querySelector('.fc-event'))
		})

		it('anchors a new event at the selected time range', () => {
			expect(getAnchor({ mode: 'new', allDay: false, start: 1, end: 2 }))
				.toBe(anchorRoot.querySelector('.fc-highlight'))
		})

		it('only looks for the occurrence inside its own calendar, e.g. of one of several widgets', () => {
			const otherRoot = document.createElement('div')
			document.body.append(otherRoot)

			expect(getAnchor({ mode: 'edit', objectId: 'object-1', recurrenceId: '1778576400' }, otherRoot))
				.toBe(document.body)
			otherRoot.remove()
		})
	})

	describe('startEditing', () => {
		it('chooses the mode before switching to editing mode', () => {
			const vm = {
				isViewing: true,
				requiresActionOnRouteLeave: false,
				beginEdit: vi.fn(),
			}

			EditSimple.methods.startEditing.call(vm, 'future')

			expect(vm.beginEdit).toHaveBeenCalledWith('future')
			expect(vm.isViewing).toBe(false)
			expect(vm.requiresActionOnRouteLeave).toBe(true)
		})

		it('stays in viewing mode when the mode is refused', () => {
			const vm = {
				isViewing: true,
				beginEdit: vi.fn(() => {
					throw new Error('Not allowed')
				}),
			}

			expect(() => EditSimple.methods.startEditing.call(vm, 'future')).toThrow()
			expect(vm.isViewing).toBe(true)
		})
	})

	describe('saveAndView', () => {
		/**
		 * @param {object} overrides Properties to override
		 * @return {object} The component instance
		 */
		function setUpVm(overrides = {}) {
			return {
				isNew: false,
				isViewing: false,
				requiresActionOnRouteLeave: true,
				save: vi.fn().mockResolvedValue(true),
				saveAndLeave: vi.fn(),
				closeEditor: vi.fn(),
				calendarObjectInstanceStore: { finishEdit: vi.fn().mockReturnValue(true) },
				...overrides,
			}
		}

		it('saves and leaves a new event', async () => {
			const vm = setUpVm({ isNew: true })

			await EditSimple.methods.saveAndView.call(vm)

			expect(vm.saveAndLeave).toHaveBeenCalled()
			expect(vm.save).not.toHaveBeenCalled()
		})

		it('returns to viewing the occurrence after saving', async () => {
			const vm = setUpVm()

			await EditSimple.methods.saveAndView.call(vm)

			expect(vm.calendarObjectInstanceStore.finishEdit).toHaveBeenCalled()
			expect(vm.isViewing).toBe(true)
			expect(vm.requiresActionOnRouteLeave).toBe(false)
			expect(vm.closeEditor).not.toHaveBeenCalled()
		})

		it('closes the editor when the occurrence no longer exists after saving', async () => {
			const vm = setUpVm()
			vm.calendarObjectInstanceStore.finishEdit.mockReturnValue(false)

			await EditSimple.methods.saveAndView.call(vm)

			expect(vm.closeEditor).toHaveBeenCalled()
			expect(vm.isViewing).toBe(false)
		})

		it.each([
			['the user cancelled saving', vi.fn().mockResolvedValue(false)],
			['saving failed', vi.fn().mockRejectedValue(new Error('Failed'))],
		])('stays in editing mode when %s', async (description, save) => {
			const vm = setUpVm({ save })

			await EditSimple.methods.saveAndView.call(vm)

			expect(vm.isViewing).toBe(false)
			expect(vm.requiresActionOnRouteLeave).toBe(true)
			expect(vm.calendarObjectInstanceStore.finishEdit).not.toHaveBeenCalled()
		})
	})
})
