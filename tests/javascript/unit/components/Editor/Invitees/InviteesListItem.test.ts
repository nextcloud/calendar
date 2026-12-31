/*!
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { NcActionButton, NcActionLink, NcActionRadio } from '@nextcloud/vue'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import AvatarParticipationStatus from '@/components/Editor/AvatarParticipationStatus.vue'
import AttendeeLanguagePicker from '@/components/Editor/Invitees/AttendeeLanguagePicker.vue'
import InviteesListItem from '@/components/Editor/Invitees/InviteesListItem.vue'
import { getAttendee } from './fixtures.ts'
import { getAttendeeDetails } from '@/services/attendeeDetails.js'
import useCalendarObjectInstanceStore from '@/store/calendarObjectInstance.js'
import { copyAttendeeToClipboard } from '@/utils/clipboard.ts'

vi.mock('@/services/attendeeDetails.js', () => ({
	getAttendeeDetails: vi.fn(),
}))

vi.mock('@/utils/clipboard.ts', () => ({
	copyAttendeeToClipboard: vi.fn(),
}))

/**
 * @param wrapper The mounted item
 * @param text Label of the action
 */
function actionButton(wrapper: ReturnType<typeof mount>, text: string) {
	return wrapper.findAllComponents(NcActionButton).find((button) => button.text() === text)!
}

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

		actionButton(wrapper, 'Remove attendee').vm.$emit('click')
		actionButton(memberItem, 'Remove attendee').vm.$emit('click')

		expect(wrapper.emitted<[{ uri: string }]>('removeAttendee')!.map(([attendee]) => attendee.uri)).toEqual(['mailto:alice@example.com', 'mailto:bob@example.com'])
	})

	it('offers to email and copy the attendee', () => {
		const wrapper = mountItem()

		actionButton(wrapper, 'Copy name and email address').vm.$emit('click')

		expect(wrapper.getComponent(NcActionLink).props('href')).toBe('mailto:alice@example.com')
		expect(copyAttendeeToClipboard).toHaveBeenCalledWith('Alice', 'alice@example.com')
	})

	it('offers only contact actions to attendees who are not the organizer', () => {
		const wrapper = mountItem({ isViewedByOrganizer: false })

		expect(wrapper.findAllComponents(NcActionButton).map((button) => button.text())).toEqual(['Copy name and email address'])
		expect(wrapper.findAllComponents(NcActionRadio)).toHaveLength(0)
	})

	it('offers to pick the invitation language next to the menu', async () => {
		const wrapper = mountItem()

		expect(wrapper.findComponent(AttendeeLanguagePicker).exists()).toBe(false)
		actionButton(wrapper, 'Set invitation language').vm.$emit('click')
		await flushPromises()

		expect(wrapper.getComponent(AttendeeLanguagePicker).props('attendee')).toBe(wrapper.props('attendee'))
	})

	it('names the language action after the current override', () => {
		const wrapper = mountItem({ attendee: getAttendee('alice@example.com', { commonName: 'Alice', language: 'de' }) })

		expect(actionButton(wrapper, 'Invitation language: de')).toBeDefined()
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
