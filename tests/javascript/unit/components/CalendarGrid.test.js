/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { shallowMount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import CalendarGrid from '@/components/CalendarGrid.vue'
import useCalendarsStore from '@/store/calendars.js'

/**
 * Mounts the grid as a widget, which skips the router setup
 */
function mountGrid() {
	return shallowMount(CalendarGrid, {
		props: {
			isWidget: true,
			isAuthenticatedUser: true,
		},
	})
}

describe('components/CalendarGrid', () => {
	beforeEach(() => {
		setActivePinia(createPinia())
		vi.useFakeTimers()
	})

	afterEach(() => {
		vi.unstubAllGlobals()
		vi.useRealTimers()
	})

	it('colors events without a calendar like the calendar new events are created in', () => {
		const calendarsStore = useCalendarsStore()
		calendarsStore.calendars = [
			{ id: 'read-only', color: '#ff0000', order: 0, supportsEvents: true },
			{ id: 'tasks', color: '#00ff00', order: 1, supportsEvents: false, canCreateObject: true },
			{ id: 'work', color: '#0000ff', order: 3, supportsEvents: true, canCreateObject: true },
			{ id: 'personal', color: '#0082c9', order: 2, supportsEvents: true, canCreateObject: true },
		]

		const wrapper = mountGrid()

		expect(wrapper.vm.options.eventColor).toBe('#0082c9')
	})

	it('leaves the theme color when there is no writable calendar', () => {
		const wrapper = mountGrid()

		expect(wrapper.vm.options.eventColor).toBeUndefined()
	})

	it('stops following its size and the date when it is unmounted', () => {
		const disconnect = vi.fn()
		let resize
		vi.stubGlobal('ResizeObserver', class {
			disconnect = disconnect
			observe = vi.fn()

			constructor(callback) {
				resize = callback
			}
		})
		const wrapper = mountGrid()
		resize()

		wrapper.unmount()

		expect(disconnect).toHaveBeenCalledOnce()
		expect(vi.getTimerCount()).toBe(0)
	})
})
