/*!
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { mount } from '@vue/test-utils'
import AttendeeDisplay from '@/components/Editor/Invitees/AttendeeDisplay.vue'

describe('components/Editor/Invitees/AttendeeDisplay', () => {
	it('shows name and email address', () => {
		const wrapper = mount(AttendeeDisplay, { props: { displayName: 'Alice', email: 'alice@example.com' } })

		expect(wrapper.get('.attendee-display__name').text()).toBe('Alicealice@example.com')
	})

	it('hides the email address for groups with members', () => {
		const wrapper = mount(AttendeeDisplay, { props: { displayName: 'Team', email: 'team@example.com', hasMembers: true } })

		expect(wrapper.text()).toBe('Team')
	})
})
