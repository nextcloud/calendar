/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { NcActionButton, NcActionRadio } from '@nextcloud/vue'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import AvatarParticipationStatus from '@/components/Editor/AvatarParticipationStatus.vue'
import InviteesListItem from '@/components/Editor/Invitees/InviteesListItem.vue'
import { getAttendee } from './fixtures.ts'
import { getAttendeeDetails } from '@/services/attendeeDetails.js'
import useCalendarObjectInstanceStore from '@/store/calendarObjectInstance.js'

vi.mock('@/services/attendeeDetails.js', () => ({
	getAttendeeDetails: vi.fn(),
}))

describe('components/Editor/Invitees/InviteesListItem', () => {
	let store: ReturnType<typeof useCalendarObjectInstanceStore>

	/**
	 * Mounts the item with its actions rendered inline instead of in a popover menu
	 *
	 * @param props Props to override
	 */
	function mountItem(props = {}) {
		return mount(InviteesListItem, {
			props: {
				attendee: getAttendee('alice@example.com', { commonName: 'Alice' }),
				organizerDisplayName: 'Me',
				isReadOnly: false,
				isViewedByOrganizer: true,
				...props,
			},
			global: {
				stubs: {
					AvatarParticipationStatus: true,
					NcActions: { template: '<div><slot /></div>' },
				},
			},
		})
	}

	beforeEach(() => {
		setActivePinia(createPinia())
		store = useCalendarObjectInstanceStore()
		store.calendarObjectInstance = { isAllDay: false }
		vi.mocked(getAttendeeDetails).mockReset().mockResolvedValue({ timezone: 'Asia/Tokyo' })
	})

	it('shows the timezone of the attendee for timed events', async () => {
		const wrapper = mountItem()
		await flushPromises()

		expect(getAttendeeDetails).toHaveBeenCalledWith('mailto:alice@example.com')
		expect(wrapper.findComponent(AvatarParticipationStatus).props('timezone')).toBe('Asia/Tokyo')
	})

	it('follows switching the event between all-day and timed', async () => {
		store.calendarObjectInstance.isAllDay = true
		const wrapper = mountItem()
		await flushPromises()
		expect(getAttendeeDetails).not.toHaveBeenCalled()

		store.calendarObjectInstance.isAllDay = false
		await flushPromises()
		expect(wrapper.findComponent(AvatarParticipationStatus).props('timezone')).toBe('Asia/Tokyo')

		store.calendarObjectInstance.isAllDay = true
		await flushPromises()
		expect(wrapper.findComponent(AvatarParticipationStatus).props('timezone')).toBeNull()
	})

	it('changes the role of the attendee', () => {
		const changeAttendeesRole = vi.spyOn(store, 'changeAttendeesRole').mockImplementation(() => {})
		const wrapper = mountItem()

		wrapper.findAllComponents(NcActionRadio)[2].vm.$emit('update:modelValue', 'OPT-PARTICIPANT')

		expect(changeAttendeesRole).toHaveBeenCalledWith({ attendee: wrapper.props('attendee'), role: 'OPT-PARTICIPANT' })
	})

	it('emits removeAttendee for the attendee and for its members', () => {
		const member = getAttendee('bob@example.com')
		const wrapper = mountItem({ members: [member] })
		const memberItem = wrapper.findAllComponents(InviteesListItem).find((item) => item.props('attendee') === member)!

		wrapper.findAllComponents(NcActionButton)[0].vm.$emit('click')
		memberItem.findComponent(NcActionButton).vm.$emit('click')

		expect(wrapper.emitted<[{ uri: string }]>('removeAttendee')!.map(([attendee]) => attendee.uri)).toEqual(['mailto:alice@example.com', 'mailto:bob@example.com'])
	})

	it('offers no actions to attendees who are not the organizer', () => {
		const wrapper = mountItem({ isViewedByOrganizer: false })

		expect(wrapper.findAllComponents(NcActionButton)).toHaveLength(0)
	})

	it('names groups with their member count', () => {
		const wrapper = mountItem({
			attendee: getAttendee('team@example.com', { commonName: 'Team' }, 'GROUP'),
			members: [getAttendee('bob@example.com'), getAttendee('carol@example.com')],
		})

		expect(wrapper.get('.attendee-display__name').text().replace(/\s+/g, ' ')).toBe('Team (2 members)')
		expect(wrapper.findAllComponents(NcActionButton)[0].text()).toBe('Remove group')
	})
})
