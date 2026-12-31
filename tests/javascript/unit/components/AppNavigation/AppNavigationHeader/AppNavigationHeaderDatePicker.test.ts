/*!
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { isRTL } from '@nextcloud/l10n'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import AppNavigationHeaderDatePicker from '@/components/AppNavigation/AppNavigationHeader/AppNavigationHeaderDatePicker.vue'
import useSettingsStore from '@/store/settings.js'

const push = vi.fn()
const route = { name: 'CalendarView', params: { view: 'timeGridDay', firstDay: 'now' }, query: {} }

vi.mock('@nextcloud/l10n', async (importOriginal) => ({
	...(await importOriginal()),
	isRTL: vi.fn(() => false),
}))
vi.mock('vue-router', async (importOriginal) => ({
	...(await importOriginal()),
	useRoute: () => route,
	useRouter: () => ({ push }),
}))

/**
 * Mount the date picker on a date, December 18, 2026 is a Friday
 *
 * @param firstDay The date in the URL
 * @param options The settings and view to use
 * @param options.showWeekends Whether weekends are shown
 * @param options.view The calendar view
 */
function mountDatePicker(firstDay: string, { showWeekends = false, view = 'timeGridDay' } = {}) {
	useSettingsStore().showWeekends = showWeekends
	route.params = { view, firstDay }

	return mount(AppNavigationHeaderDatePicker, {
		global: { stubs: { NcDateTimePicker: true } },
	})
}

describe('components/AppNavigation/AppNavigationHeader/AppNavigationHeaderDatePicker', () => {
	let wrapper: ReturnType<typeof mountDatePicker>

	beforeEach(() => {
		setActivePinia(createPinia())
		vi.clearAllMocks()
		vi.mocked(isRTL).mockReturnValue(false)
	})

	afterEach(() => {
		wrapper.unmount()
	})

	it.each([
		['from Friday to Monday', '2026-12-18', '2026-12-21'],
		['from Monday to Tuesday', '2026-12-21', '2026-12-22'],
		['from a hidden Saturday, shown as Monday, to Tuesday', '2026-12-19', '2026-12-22'],
		['from a hidden Sunday, shown as Monday, to Tuesday', '2026-12-20', '2026-12-22'],
	])('goes forward %s in the day view when weekends are hidden', async (name, from, to) => {
		wrapper = mountDatePicker(from)

		await wrapper.findAll('button').at(-1)!.trigger('click')

		expect(push).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ params: { view: 'timeGridDay', firstDay: to } }))
	})

	it.each([
		['from Monday to Friday', '2026-12-21', '2026-12-18'],
		['from Friday to Thursday', '2026-12-18', '2026-12-17'],
		['from a hidden Saturday, shown as Monday, to Friday', '2026-12-19', '2026-12-18'],
		['from a hidden Sunday, shown as Monday, to Friday', '2026-12-20', '2026-12-18'],
	])('goes backward %s in the day view when weekends are hidden', async (name, from, to) => {
		wrapper = mountDatePicker(from)

		await wrapper.findAll('button').at(0)!.trigger('click')

		expect(push).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ params: { view: 'timeGridDay', firstDay: to } }))
	})

	it.each([
		['n', '2026-12-18', '2026-12-21'],
		['j', '2026-12-18', '2026-12-21'],
		['p', '2026-12-21', '2026-12-18'],
		['k', '2026-12-21', '2026-12-18'],
	])('skips hidden weekends with the shortcut %s', (key, from, to) => {
		wrapper = mountDatePicker(from)

		document.body.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))

		expect(push).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ params: { view: 'timeGridDay', firstDay: to } }))
	})

	it('skips hidden weekends in right-to-left languages', async () => {
		vi.mocked(isRTL).mockReturnValue(true)
		wrapper = mountDatePicker('2026-12-18')

		await wrapper.find('.datepicker-button-section__left').trigger('click')

		expect(push).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ params: { view: 'timeGridDay', firstDay: '2026-12-21' } }))
	})

	it('goes to Saturday when weekends are shown', async () => {
		wrapper = mountDatePicker('2026-12-18', { showWeekends: true })

		await wrapper.findAll('button').at(-1)!.trigger('click')

		expect(push).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ params: { view: 'timeGridDay', firstDay: '2026-12-19' } }))
	})

	it('moves the week view by seven days when weekends are hidden', async () => {
		wrapper = mountDatePicker('2026-12-19', { view: 'timeGridWeek' })

		await wrapper.findAll('button').at(-1)!.trigger('click')

		expect(push).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ params: { view: 'timeGridWeek', firstDay: '2026-12-26' } }))
	})
})
