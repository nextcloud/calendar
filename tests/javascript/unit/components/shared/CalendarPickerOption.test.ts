/*!
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { NcAvatar } from '@nextcloud/vue'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import CalendarPickerOption from '@/components/Shared/CalendarPickerOption.vue'
import usePrincipalsStore from '@/store/principals.js'

describe('components/Shared/CalendarPickerOption', () => {
	const local = '/remote.php/dav/principals/users/bob/'
	const remote = '/remote.php/dav/principals/remote-users/YWxpY2VAY2xvdWQuZXhhbXBsZS5jb20=/'

	beforeEach(() => {
		setActivePinia(createPinia())
		usePrincipalsStore().principals = [
			{ url: local, userId: 'bob', displayname: 'Bob', isUser: true },
			{ url: remote, userId: 'YWxpY2VAY2xvdWQuZXhhbXBsZS5jb20=', displayname: 'alice@cloud.example.com', isUser: false },
		]
	})

	it.each([
		['local', local, 'bob'],
		['federated', remote, undefined],
	])('shows the owner of a %s calendar', (_, owner, user) => {
		const wrapper = mount(CalendarPickerOption, {
			props: { color: '#0082c9', displayName: 'Shared', owner, isSharedWithMe: true },
		})

		expect(wrapper.findComponent(NcAvatar).props('user')).toBe(user)
	})

	it('renders while the owner is still loading', () => {
		usePrincipalsStore().principals = []

		const wrapper = mount(CalendarPickerOption, {
			props: { color: '#0082c9', displayName: 'Shared', owner: remote, isSharedWithMe: true },
		})

		expect(wrapper.findComponent(NcAvatar).props()).toMatchObject({ user: undefined, displayName: undefined })
	})
})
