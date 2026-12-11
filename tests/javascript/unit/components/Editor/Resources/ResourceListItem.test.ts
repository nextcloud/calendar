/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { NcActionButton, NcActionCaption } from '@nextcloud/vue'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import AvatarParticipationStatus from '@/components/Editor/AvatarParticipationStatus.vue'
import RoomAvailabilityModal from '@/components/Editor/FreeBusy/RoomAvailabilityModal.vue'
import ResourceListItem from '@/components/Editor/Resources/ResourceListItem.vue'
import { getResource } from './fixtures.ts'
import { principalPropertySearchByDisplaynameOrEmail } from '@/services/caldavService.js'
import useCalendarObjectInstanceStore from '@/store/calendarObjectInstance.js'
import usePrincipalsStore from '@/store/principals.js'

vi.mock('@/services/caldavService.js', () => ({
	principalPropertySearchByDisplaynameOrEmail: vi.fn(),
}))

const roomPrincipal = {
	displayname: 'Room A',
	email: 'room-a@example.com',
	calendarUserType: 'ROOM',
	roomSeatingCapacity: 8,
	roomType: 'meeting-room',
	roomFeatures: 'PROJECTOR,WHEELCHAIR-ACCESSIBLE',
}

describe('components/Editor/Resources/ResourceListItem', () => {
	/**
	 * Mounts the item with its actions rendered inline instead of in a popover menu
	 *
	 * @param props Props to override
	 */
	function mountItem(props = {}) {
		return mount(ResourceListItem, {
			props: {
				resource: getResource('room-a@example.com', { commonName: 'Room A' }),
				organizerDisplayName: 'Me',
				isViewedByOrganizer: true,
				...props,
			},
			global: {
				stubs: {
					AvatarParticipationStatus: true,
					RoomAvailabilityModal: true,
					NcActions: { template: '<div><slot /></div>' },
				},
			},
		})
	}

	/**
	 * Labels of the shown action buttons
	 *
	 * @param wrapper The mounted item
	 */
	function buttonLabels(wrapper: ReturnType<typeof mountItem>): string[] {
		return wrapper.findAllComponents(NcActionButton).map((button) => button.text())
	}

	beforeEach(() => {
		setActivePinia(createPinia())
		useCalendarObjectInstanceStore().calendarObjectInstance = {
			startDate: new Date('2026-01-01T10:00:00Z'),
			endDate: new Date('2026-01-01T11:00:00Z'),
		}
		const principalsStore = usePrincipalsStore()
		principalsStore.principalsById = { me: { id: 'me', emailAddress: 'me@example.com', displayname: 'Me' } }
		principalsStore.currentUserPrincipal = 'me'
		vi.mocked(principalPropertySearchByDisplaynameOrEmail).mockReset().mockResolvedValue([
			{ ...roomPrincipal, email: 'room-a-annex@example.com' },
			roomPrincipal,
		])
	})

	it('shows the common name, or the address when there is none', () => {
		expect(mountItem().find('.resource-list-item__displayname').text()).toBe('Room A')

		const wrapper = mountItem({ resource: getResource('beamer@example.com') })
		expect(wrapper.find('.resource-list-item__displayname').text()).toBe('beamer@example.com')
	})

	it('describes the room by its principal', async () => {
		const wrapper = mountItem()
		await flushPromises()

		expect(principalPropertySearchByDisplaynameOrEmail).toHaveBeenCalledWith('room-a@example.com')
		expect(wrapper.findAllComponents(NcActionCaption).map((caption) => caption.props('name'))).toEqual([
			'8 seats',
			'Meeting room',
			'Has a projector',
			'Wheelchair accessible',
		])
		expect(buttonLabels(wrapper)).toEqual(['Check availability', 'Remove resource'])
	})

	it('only offers to remove a resource without a principal', async () => {
		vi.mocked(principalPropertySearchByDisplaynameOrEmail).mockResolvedValue([])
		const wrapper = mountItem()
		await flushPromises()

		expect(wrapper.findAllComponents(NcActionCaption)).toHaveLength(0)
		expect(buttonLabels(wrapper)).toEqual(['Remove resource'])
	})

	it('fetches the principal again when the resource changes', async () => {
		const wrapper = mountItem()
		await flushPromises()
		vi.mocked(principalPropertySearchByDisplaynameOrEmail).mockResolvedValue([])

		await wrapper.setProps({ resource: getResource('room-b@example.com') })
		await flushPromises()

		expect(principalPropertySearchByDisplaynameOrEmail).toHaveBeenLastCalledWith('room-b@example.com')
		expect(buttonLabels(wrapper)).toEqual(['Remove resource'])
	})

	it('emits the resource to remove', () => {
		const resource = getResource('room-a@example.com')
		const wrapper = mountItem({ resource })

		wrapper.findAllComponents(NcActionButton).at(-1)!.vm.$emit('click')

		expect(wrapper.emitted('removeResource')).toEqual([[resource]])
	})

	it('opens the availability of the room', async () => {
		const wrapper = mountItem()
		await flushPromises()

		wrapper.findAllComponents(NcActionButton)[0].vm.$emit('click')
		await flushPromises()

		const modal = wrapper.findComponent(RoomAvailabilityModal)
		expect(modal.props('rooms')).toEqual([{ displayname: 'Room A', emailAddress: 'room-a@example.com', calendarUserType: 'ROOM' }])
		expect(modal.props('startDate')).toEqual(new Date('2026-01-01T10:00:00Z'))

		modal.vm.$emit('update:show', false)
		await flushPromises()
		expect(wrapper.findComponent(RoomAvailabilityModal).exists()).toBe(false)
	})

	it('offers to add a suggested room', async () => {
		const room = { commonName: 'Room A', email: 'room-a@example.com', uri: 'room-a@example.com', calendarUserType: 'ROOM', displayName: 'Room A', isAvailable: true }
		const wrapper = mountItem({ resource: room, isSuggestion: true })
		await flushPromises()

		expect(buttonLabels(wrapper)).toEqual(['Add resource'])
		expect(wrapper.findComponent(AvatarParticipationStatus).props('participationStatus')).toBe('')

		wrapper.findComponent(NcActionButton).vm.$emit('click')
		expect(wrapper.emitted('addSuggestion')).toEqual([[room]])
	})

	it('passes the booking state to the avatar', () => {
		const resource = getResource('room-a@example.com', { participationStatus: 'DECLINED' }, 'ROOM', '3.7')
		const wrapper = mountItem({ resource, availability: 'unavailable' })

		const avatar = wrapper.findComponent(AvatarParticipationStatus)
		expect(avatar.props('participationStatus')).toBe('DECLINED')
		expect(avatar.props('scheduleStatus')).toBe('3.7')
		expect(avatar.props('availability')).toBe('unavailable')
	})

	it('offers no actions to attendees who are not the organizer', async () => {
		const wrapper = mountItem({ isViewedByOrganizer: false })
		await flushPromises()

		expect(wrapper.findAllComponents(NcActionButton)).toHaveLength(0)
	})
})
