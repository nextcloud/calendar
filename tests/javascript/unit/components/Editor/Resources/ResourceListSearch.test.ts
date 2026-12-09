/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import type { ResourceOption } from '@/types/editor/resources.ts'

import { NcActionCheckbox, NcSelect } from '@nextcloud/vue'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import ResourceListSearch from '@/components/Editor/Resources/ResourceListSearch.vue'
import ResourceRoomType from '@/components/Editor/Resources/ResourceRoomType.vue'
import ResourceSeatingCapacity from '@/components/Editor/Resources/ResourceSeatingCapacity.vue'
import { advancedPrincipalPropertySearch } from '@/services/caldavService.js'
import { checkResourceAvailability } from '@/services/freeBusyService.js'
import useCalendarObjectInstanceStore from '@/store/calendarObjectInstance.js'
import usePrincipalsStore from '@/store/principals.js'

vi.mock('@/services/caldavService.js', () => ({
	advancedPrincipalPropertySearch: vi.fn(),
}))
vi.mock('@/services/freeBusyService.js', () => ({
	checkResourceAvailability: vi.fn(),
}))

const start = { date: 'start' }
const end = { date: 'end' }

describe('components/Editor/Resources/ResourceListSearch', () => {
	/**
	 * Mounts the search with its filter actions rendered inline instead of in a popover menu
	 *
	 * @param alreadyInvitedEmails Addresses of resources already on the event
	 */
	function mountSearch(alreadyInvitedEmails: string[] = []) {
		return mount(ResourceListSearch, {
			props: { alreadyInvitedEmails },
			global: {
				stubs: {
					NcActions: { template: '<div><slot /></div>' },
				},
			},
		})
	}

	/**
	 * Type a query and wait for the debounced search to finish
	 *
	 * @param wrapper The mounted search
	 * @param query Text to search for
	 */
	async function search(wrapper: ReturnType<typeof mountSearch>, query: string) {
		wrapper.findComponent(NcSelect).vm.$emit('search', query)
		await vi.advanceTimersByTimeAsync(500)
		await flushPromises()
	}

	/**
	 * Names of the current search results
	 *
	 * @param wrapper The mounted search
	 */
	function resultNames(wrapper: ReturnType<typeof mountSearch>): string[] {
		return wrapper.findComponent(NcSelect).props('options').map((option: ResourceOption) => option.displayName)
	}

	beforeEach(() => {
		vi.useFakeTimers()
		setActivePinia(createPinia())
		useCalendarObjectInstanceStore().calendarObjectInstance = {
			eventComponent: { startDate: start, endDate: end },
		}
		const principalsStore = usePrincipalsStore()
		principalsStore.principalsById = { me: { id: 'me', emailAddress: 'me@example.com' } }
		principalsStore.currentUserPrincipal = 'me'

		vi.mocked(advancedPrincipalPropertySearch).mockReset().mockResolvedValue([
			{ displayname: 'Room A', email: 'room-a@example.com', calendarUserType: 'ROOM', roomSeatingCapacity: 8, roomAddress: 'Main street 1' },
			{ displayname: null, email: 'beamer@example.com', calendarUserType: 'RESOURCE' },
			{ displayname: 'Room B', email: 'room-b@example.com', calendarUserType: 'ROOM' },
			{ displayname: 'Booked room', email: 'booked@example.com', calendarUserType: 'ROOM' },
			{ displayname: 'No email', email: null, calendarUserType: 'ROOM' },
			{ displayname: 'Bob', email: 'bob@example.com', calendarUserType: 'INDIVIDUAL' },
		])
		vi.mocked(checkResourceAvailability).mockReset().mockImplementation(async (options) => {
			for (const option of options) {
				if (option.email === 'booked@example.com') {
					option.isAvailable = false
				}
			}
		})
	})

	afterEach(() => {
		vi.useRealTimers()
	})

	it('lists rooms and resources that are not invited yet', async () => {
		const wrapper = mountSearch(['room-b@example.com'])

		await search(wrapper, 'room')

		expect(resultNames(wrapper)).toEqual(['Room A', 'beamer@example.com', 'Booked room'])
		expect(wrapper.findComponent(NcSelect).props('options')[0]).toEqual({
			commonName: 'Room A',
			email: 'room-a@example.com',
			calendarUserType: 'ROOM',
			displayName: 'Room A',
			subLine: '8 seats - Main street 1',
			isAvailable: true,
			roomAddress: 'Main street 1',
		})
	})

	it('debounces the search', async () => {
		const wrapper = mountSearch()

		wrapper.findComponent(NcSelect).vm.$emit('search', 'r')
		await vi.advanceTimersByTimeAsync(300)
		await search(wrapper, 'room')

		expect(advancedPrincipalPropertySearch).toHaveBeenCalledTimes(1)
		expect(advancedPrincipalPropertySearch).toHaveBeenCalledWith(expect.objectContaining({ displayName: 'room' }))
	})

	it('clears the results when the query is emptied', async () => {
		const wrapper = mountSearch()
		await search(wrapper, 'room')

		await search(wrapper, '')

		expect(resultNames(wrapper)).toEqual([])
		expect(advancedPrincipalPropertySearch).toHaveBeenCalledTimes(1)
	})

	it('checks the availability for the time of the event', async () => {
		const wrapper = mountSearch()

		await search(wrapper, 'room')

		expect(checkResourceAvailability).toHaveBeenCalledWith(expect.any(Array), 'me@example.com', start, end)
		const booked = wrapper.findComponent(NcSelect).props('options').find((option: ResourceOption) => option.email === 'booked@example.com')
		expect(booked.isAvailable).toBe(false)
	})

	it('searches with the selected filters', async () => {
		const wrapper = mountSearch()
		wrapper.findComponent(ResourceSeatingCapacity).vm.$emit('update:modelValue', 10)
		wrapper.findComponent(ResourceRoomType).vm.$emit('update:modelValue', 'meeting-room')
		const checkboxes = wrapper.findAllComponents(NcActionCheckbox)
		checkboxes[1].vm.$emit('update:modelValue', true)
		checkboxes[3].vm.$emit('update:modelValue', true)

		await search(wrapper, 'room')

		expect(advancedPrincipalPropertySearch).toHaveBeenCalledWith({
			displayName: 'room',
			capacity: 10,
			features: ['WHEELCHAIR-ACCESSIBLE', 'PROJECTOR'],
			roomType: 'meeting-room',
		})
	})

	it('hides booked rooms when only available ones are wanted', async () => {
		const wrapper = mountSearch()
		wrapper.findAllComponents(NcActionCheckbox)[0].vm.$emit('update:modelValue', true)

		await search(wrapper, 'room')

		expect(resultNames(wrapper)).toEqual(['Room A', 'beamer@example.com', 'Room B'])
	})

	it('shows nothing when the search fails', async () => {
		vi.mocked(advancedPrincipalPropertySearch).mockRejectedValue(new Error('network'))
		const wrapper = mountSearch()

		await search(wrapper, 'room')

		expect(resultNames(wrapper)).toEqual([])
		expect(checkResourceAvailability).not.toHaveBeenCalled()
	})

	it('emits the selected resource and clears the selection', async () => {
		const wrapper = mountSearch()
		await search(wrapper, 'room')
		const select = wrapper.findComponent(NcSelect)
		const roomA = select.props('options')[0]

		select.vm.$emit('update:modelValue', roomA)
		await flushPromises()

		expect(wrapper.emitted('addResource')).toEqual([[roomA]])
		expect(select.props('modelValue')).toBeNull()
	})
})
