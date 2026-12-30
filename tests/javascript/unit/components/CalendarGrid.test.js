/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { shallowMount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import CalendarGrid from '@/components/CalendarGrid.vue'
import useCalendarsStore from '@/store/calendars.js'
import { ROLLING_YEAR_LIST_VIEW } from '@/utils/router.js'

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

	describe('scrolling to the shown date', () => {
		const scrollIntoView = vi.fn()

		beforeEach(() => {
			Element.prototype.scrollIntoView = scrollIntoView
		})

		afterEach(() => {
			delete Element.prototype.scrollIntoView
			scrollIntoView.mockReset()
		})

		/**
		 * Scroll a grid that shows the given view on December 16, 2026. Its scroller is 300 px high and holds
		 * December 1 and December 17, which is today and 40 px high.
		 *
		 * @param {boolean} isWidget Whether the grid is a widget
		 * @param {string} view The view of the grid
		 * @param {number} todayTop The distance of today from the top of the scroller, in px
		 * @return {{scroller: Element, today: Element}} The scroller of the grid and the element of today
		 */
		function scrollGrid(isWidget, view, todayTop = 400) {
			const element = document.createElement('div')
			element.innerHTML = '<div class="fc-scroller"><div class="fc-list-day" data-date="2026-12-01"></div><div class="fc-list-day fc-day-today" data-date="2026-12-17"></div></div>'
			const scroller = element.querySelector('.fc-scroller')
			const today = scroller.lastElementChild
			scroller.scrollBy = vi.fn()
			scroller.getBoundingClientRect = () => ({ top: 100, bottom: 400 })
			today.getBoundingClientRect = () => ({ top: 100 + todayTop, bottom: 140 + todayTop })
			const calendarApi = {
				view: { type: view },
				getDate: () => new Date('2026-12-16T00:00:00Z'),
				formatIso: () => '2026-12-16',
			}

			CalendarGrid.methods.scrollToCalendarDate.call({
				isWidget,
				scrollToElement: CalendarGrid.methods.scrollToElement,
				$refs: { fullCalendar: { $el: element, getApi: () => calendarApi } },
				$nextTick: (callback) => callback(),
			}, false)

			return { scroller, today }
		}

		it('should scroll the calendar app to the date in the list of a year', () => {
			const { scroller, today } = scrollGrid(false, ROLLING_YEAR_LIST_VIEW)

			expect(scrollIntoView).toHaveBeenCalledOnce()
			expect(scrollIntoView.mock.contexts[0]).toBe(today)
			expect(scroller.scrollBy).not.toHaveBeenCalled()
		})

		it.each([
			['to the date in the list of a year', ROLLING_YEAR_LIST_VIEW, 400, { top: 400 }],
			['to today in the list of a month', 'listMonth', 400, { top: 400, behavior: 'smooth' }],
			['to today below the visible part of a month', 'dayGridMonth', 400, { top: 140, behavior: 'smooth' }],
			['to today above the visible part of a month', 'dayGridMonth', -30, { top: -30, behavior: 'smooth' }],
			['nowhere if a month already shows today', 'dayGridMonth', 200, { top: 0, behavior: 'smooth' }],
		])('should scroll only the grid of a widget, not the page around it, %s', (name, view, todayTop, scroll) => {
			const { scroller } = scrollGrid(true, view, todayTop)

			expect(scroller.scrollBy).toHaveBeenCalledExactlyOnceWith(scroll)
			expect(scrollIntoView).not.toHaveBeenCalled()
		})
	})
})
