/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { emit } from '@nextcloud/event-bus'
import { flushPromises, mount } from '@vue/test-utils'
import { ref } from 'vue'
import AppNavigationHeaderNewEvent from '@/components/AppNavigation/AppNavigationHeader/AppNavigationHeaderNewEvent.vue'

const isMobile = ref(false)
const push = vi.fn()

vi.mock('@nextcloud/event-bus', async (importOriginal) => ({
	...(await importOriginal()),
	emit: vi.fn(),
}))
vi.mock('@nextcloud/vue/composables/useIsMobile', () => ({ useIsMobile: () => isMobile }))
vi.mock('vue-router', async (importOriginal) => ({
	...(await importOriginal()),
	useRoute: () => ({ params: { view: 'timeGridWeek' }, query: {} }),
	useRouter: () => ({ push }),
}))

describe('components/AppNavigation/AppNavigationHeader/AppNavigationHeaderNewEvent', () => {
	beforeEach(() => {
		vi.clearAllMocks()
	})

	it('closes the navigation on mobile when creating an event', async () => {
		isMobile.value = true
		const wrapper = mount(AppNavigationHeaderNewEvent)

		await wrapper.find('button').trigger('click')
		await flushPromises()

		expect(emit).toHaveBeenCalledWith('toggle-navigation', { open: false })
		expect(push).toHaveBeenCalledWith({ path: '/new/timeGridWeek', query: {} })
	})

	it('keeps the navigation open on desktop', async () => {
		isMobile.value = false
		const wrapper = mount(AppNavigationHeaderNewEvent)

		await wrapper.find('button').trigger('click')
		await flushPromises()

		expect(emit).not.toHaveBeenCalled()
		expect(push).toHaveBeenCalled()
	})
})
