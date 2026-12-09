/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { generateUrl } from '@nextcloud/router'
import { mount } from '@vue/test-utils'
import OrganizerNoEmailError from '@/components/Editor/OrganizerNoEmailError.vue'

describe('components/Editor/OrganizerNoEmailError', () => {
	it('links to the personal settings to add an email address', () => {
		const wrapper = mount(OrganizerNoEmailError)

		const link = wrapper.find('a')
		expect(link.attributes('href')).toBe(generateUrl('settings/user'))
		expect(link.attributes('target')).toBe('_blank')
		expect(link.text()).toBe('add your email address in personal settings')
		expect(wrapper.text()).toBe('To send out invitations and handle responses, add your email address in personal settings.')
	})
})
