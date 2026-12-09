/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { NcAvatar } from '@nextcloud/vue'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import IconAccepted from 'vue-material-design-icons/CheckCircleOutline.vue'
import IconDeclined from 'vue-material-design-icons/CloseCircleOutline.vue'
import IconNoResponse from 'vue-material-design-icons/MinusCircleOutline.vue'
import AvatarParticipationStatus from '@/components/Editor/AvatarParticipationStatus.vue'
import { adjustAttendeeTime } from '@/services/attendeeDetails'
import useCalendarObjectInstanceStore from '@/store/calendarObjectInstance.js'

vi.mock('@/services/attendeeDetails', () => ({
	adjustAttendeeTime: vi.fn(),
}))

describe('components/Editor/AvatarParticipationStatus', () => {
	const startDate = new Date(2026, 10, 19, 13, 0)

	/**
	 * Mounts the status of an attendee
	 *
	 * @param props Props to override
	 */
	function mountStatus(props = {}) {
		return mount(AvatarParticipationStatus, {
			props: {
				participationStatus: 'NEEDS-ACTION',
				commonName: 'Alice',
				isViewedByOrganizer: true,
				isResource: false,
				attendeeIsOrganizer: false,
				organizerDisplayName: 'Me',
				...props,
			},
		})
	}

	/**
	 * Text of the status
	 *
	 * @param props Props to override
	 */
	function statusText(props = {}): string {
		return mountStatus(props).find('.avatar-participation-status__text').text()
	}

	beforeEach(() => {
		setActivePinia(createPinia())
		useCalendarObjectInstanceStore().calendarObjectInstance = { startDate }
		vi.mocked(adjustAttendeeTime).mockReset().mockReturnValue(null)
	})

	it.each([
		[{ isSuggestion: true, participationStatus: 'DECLINED' }, 'Suggested'],
		[{ participationStatus: 'ACCEPTED', isResource: true }, 'Available'],
		[{ participationStatus: 'ACCEPTED', attendeeIsOrganizer: true }, 'Invitation accepted'],
		[{ participationStatus: 'ACCEPTED' }, 'Accepted Me\'s invitation'],
		[{ participationStatus: 'TENTATIVE' }, 'Participation marked as tentative'],
		[{ participationStatus: 'DELEGATED' }, 'Invitation is delegated'],
		[{ participationStatus: 'DECLINED', isResource: true }, 'Not available'],
		[{ participationStatus: 'DECLINED' }, 'Invitation declined'],
		[{ participationStatus: 'DECLINED', isViewedByOrganizer: false }, 'Declined Me\'s invitation'],
		[{}, 'Invitation will be sent'],
		[{ scheduleStatus: '1.0' }, 'Invitation will be sent'],
		[{ isResource: true }, 'Will be booked after saving, if available'],
		[{ isResource: true, availability: 'available' }, 'Still available'],
		[{ isResource: true, availability: 'unavailable' }, 'Already booked'],
		[{ isResource: true, availability: 'checking' }, 'Checking availability'],
		[{ scheduleStatus: '3.7' }, 'Failed to deliver invitation'],
		[{ scheduleStatus: '5.1', isResource: true }, 'Failed to check availability'],
		[{ scheduleStatus: '2.0' }, 'Awaiting response'],
		[{ isViewedByOrganizer: false, isResource: true }, 'Checking availability'],
		[{ isViewedByOrganizer: false }, 'Has not responded to Me\'s invitation yet'],
	])('describes the status %o', (props, expected) => {
		expect(statusText(props)).toBe(expected)
	})

	it.each([
		[{ participationStatus: 'ACCEPTED' }, IconAccepted, 'var(--color-success-text)'],
		[{ participationStatus: 'DECLINED' }, IconDeclined, 'var(--color-error-text)'],
		[{}, IconNoResponse, 'var(--color-text-maxcontrast)'],
		[{ isResource: true, availability: 'checking' }, IconNoResponse, 'currentColor'],
	])('shows the icon of the status %o', (props, icon, fillColor) => {
		const indicator = mountStatus(props).findComponent(icon)

		expect(indicator.exists()).toBe(true)
		expect(indicator.props('fillColor')).toBe(fillColor)
	})

	it('shows the avatar of the attendee', () => {
		const avatar = mountStatus().findComponent(NcAvatar)

		expect(avatar.props('displayName')).toBe('Alice')
		expect(avatar.props('user')).toBe('Alice')
		expect(avatar.props('isNoUser')).toBe(true)
	})

	it('shows only a group icon for groups', () => {
		const wrapper = mountStatus({ isGroup: true })

		expect(wrapper.findComponent(NcAvatar).props('displayName')).toBeUndefined()
		expect(wrapper.find('.avatar-participation-status__text').exists()).toBe(false)
	})

	it('shows the local time of the attendee', () => {
		vi.mocked(adjustAttendeeTime).mockReturnValue('21:00')

		const text = mountStatus({ timezone: 'Asia/Tokyo' }).find('.avatar-participation-status__text')

		expect(adjustAttendeeTime).toHaveBeenCalledWith(startDate, 'Asia/Tokyo')
		expect(text.text()).toBe('21:00 local time, Invitation will be sent')
		expect(text.attributes('title')).toBe('21:00 local time, Invitation will be sent')
	})

	it('shows the full status as tooltip', () => {
		expect(mountStatus().find('.avatar-participation-status__text').attributes('title')).toBe('Invitation will be sent')
	})
})
