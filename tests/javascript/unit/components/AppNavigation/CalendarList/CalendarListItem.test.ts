/*!
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import type { CalendarInterface } from '@/types/calendar.ts'

import { NcAvatar } from '@nextcloud/vue'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import CalendarListItem from '@/components/AppNavigation/CalendarList/CalendarListItem.vue'
import usePrincipalsStore from '@/store/principals.js'

describe('components/AppNavigation/CalendarList/CalendarListItem', () => {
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
		const wrapper = mount(CalendarListItem, {
			props: {
				calendar: {
					id: 'shared',
					displayName: 'Shared',
					color: '#0082c9',
					enabled: true,
					owner,
					isSharedWithMe: true,
					shares: [],
					publishURL: null,
				} as unknown as CalendarInterface,
			},
			global: {
				stubs: {
					NcAppNavigationItem: { template: '<div><slot name="counter" /><slot name="actions" /></div>' },
				},
			},
		})

		const avatars = wrapper.findAllComponents(NcAvatar)
		expect(avatars).toHaveLength(2)
		for (const avatar of avatars) {
			expect(avatar.props('user')).toBe(user)
		}
	})
})
