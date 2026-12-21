/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { ref } from 'vue'
import AppNavigationHeaderDatePicker from '@/components/AppNavigation/AppNavigationHeader/AppNavigationHeaderDatePicker.vue'

const today = ref('2026-12-21')
const route = { name: 'CalendarView', params: { view: 'timeGridDay', firstDay: 'now' }, query: {} }
const push = vi.fn()

vi.mock('@/composables/useToday.ts', () => ({ useToday: () => today }))
vi.mock('vue-router', async (importOriginal) => ({
	...(await importOriginal()),
	useRoute: () => route,
	useRouter: () => ({ push }),
}))

describe('components/AppNavigation/AppNavigationHeader/AppNavigationHeaderDatePicker', () => {
	beforeEach(() => {
		setActivePinia(createPinia())
		vi.clearAllMocks()
		today.value = '2026-12-21'
	})

	it('navigates relative to the new day after the date rolled over', async () => {
		const wrapper = mount(AppNavigationHeaderDatePicker, {
			global: { stubs: { NcDateTimePicker: true } },
		})

		today.value = '2026-12-22'
		await wrapper.findAll('button').at(-1)!.trigger('click')
		await flushPromises()

		expect(push).toHaveBeenCalledWith({
			name: 'CalendarView',
			params: { view: 'timeGridDay', firstDay: '2026-12-23' },
			query: {},
		})
	})
})
