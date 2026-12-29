/*!
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import type { CalendarInterface } from '@/types/calendar.ts'

import { t } from '@nextcloud/l10n'
import { NcActionButton, NcActions, NcAvatar } from '@nextcloud/vue'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import CalendarPickerHeader from '@/components/Editor/CalendarPickerHeader.vue'
import usePrincipalsStore from '@/store/principals.js'

/**
 * Create a calendar
 *
 * @param id Id of the calendar
 * @param props Properties to override
 */
function getCalendar(id: string, props: Partial<CalendarInterface> = {}): CalendarInterface {
	return {
		id,
		displayName: `Calendar ${id}`,
		color: '#0082c9',
		owner: '/remote.php/dav/principals/users/me/',
		delegatorUrl: '',
		isDelegated: false,
		isSharedWithMe: false,
		...props,
	} as CalendarInterface
}

describe('components/Editor/CalendarPickerHeader', () => {
	const personal = getCalendar('personal')
	const shared = getCalendar('shared', { isSharedWithMe: true, owner: '/remote.php/dav/principals/users/bob/' })
	const delegated = getCalendar('delegated', { isDelegated: true, delegatorUrl: '/remote.php/dav/principals/users/carol/' })

	/**
	 * Mounts the picker with its menu rendered inline
	 *
	 * @param props Props to override
	 */
	function mountPicker(props = {}) {
		return mount(CalendarPickerHeader, {
			props: {
				value: personal,
				calendars: [personal, shared, delegated],
				isReadOnly: false,
				isViewedByAttendee: false,
				...props,
			},
			global: {
				mocks: { $t: t },
				stubs: {
					NcActions: {
						name: 'NcActions',
						props: ['menuName', 'disabled'],
						template: '<div><slot name="icon" /><slot /></div>',
					},
				},
			},
		})
	}

	beforeEach(() => {
		setActivePinia(createPinia())
		usePrincipalsStore().principals = [
			{ url: '/remote.php/dav/principals/users/bob/', userId: 'bob', displayname: 'Bob', isUser: true },
			{ url: '/remote.php/dav/principals/users/carol/', userId: 'carol', displayname: null, isUser: true },
		]
	})

	it('shows the selected calendar', () => {
		const wrapper = mountPicker()

		expect(wrapper.findComponent(NcActions).props('menuName')).toBe('Calendar personal')
		expect(wrapper.find('.calendar-picker-header__icon__dot').attributes('style')).toContain('background-color: rgb(0, 130, 201)')
		expect(wrapper.find('.calendar-picker-header__avatar').exists()).toBe(false)
	})

	it('offers all calendars, marking shared and delegated ones', () => {
		const options = mountPicker().findAllComponents(NcActionButton)

		expect(options.map((option) => option.find('.calendar-picker-header__picker__option__label').text())).toEqual([
			'Calendar personal',
			'Calendar shared',
			'Calendar delegated (delegated by carol)',
		])
		expect(options[0].findComponent(NcAvatar).exists()).toBe(false)
		expect(options[1].findComponent(NcAvatar).props()).toMatchObject({ user: 'bob', displayName: 'Bob' })
		expect(options[2].findComponent(NcAvatar).props()).toMatchObject({ user: 'carol', displayName: 'carol' })
	})

	it('emits the picked calendar', () => {
		const wrapper = mountPicker()

		wrapper.findAllComponents(NcActionButton)[1].vm.$emit('click')

		expect(wrapper.emitted('update:value')).toEqual([[shared]])
	})

	it('shows the owner of a shared calendar', () => {
		const avatar = mountPicker({ value: shared }).findAll('.calendar-picker-header__avatar')

		expect(avatar).toHaveLength(1)
		expect(avatar[0].attributes('title')).toBe('Bob')
	})

	it('does not look up the owner of a federated calendar as a local user', async () => {
		const url = '/remote.php/dav/principals/remote-users/YWxpY2VAY2xvdWQuZXhhbXBsZS5jb20=/'
		usePrincipalsStore().principals = [
			{ url, userId: 'YWxpY2VAY2xvdWQuZXhhbXBsZS5jb20=', displayname: 'alice@cloud.example.com', isUser: false },
		]
		const federated = getCalendar('federated', { isSharedWithMe: true, owner: url })

		const avatars = mountPicker({ value: federated, calendars: [personal, federated] }).findAllComponents(NcAvatar)
		await nextTick()

		expect(avatars).toHaveLength(2)
		for (const avatar of avatars) {
			expect(avatar.props('user')).toBeUndefined()
			expect(avatar.text()).toBe('A')
		}
	})

	it('renders while the owner of a shared calendar is still loading', () => {
		usePrincipalsStore().principals = []

		const avatar = mountPicker({ value: shared, calendars: [shared] }).findComponent(NcAvatar)

		expect(avatar.props()).toMatchObject({ user: undefined, displayName: undefined })
	})

	it('shows the delegator of a delegated calendar', () => {
		const wrapper = mountPicker({ value: delegated })

		expect(wrapper.findComponent(NcActions).props('menuName')).toBe('Calendar delegated (delegated by carol)')
		expect(wrapper.find('.calendar-picker-header__avatar').attributes('title')).toBe('carol')
	})

	it('keeps the name of a delegated calendar whose delegator is unknown', () => {
		const unknown = getCalendar('unknown', { isDelegated: true, delegatorUrl: '/remote.php/dav/principals/users/dave/' })

		expect(mountPicker({ value: unknown }).findComponent(NcActions).props('menuName')).toBe('Calendar unknown')
	})

	it.each([
		[{ isReadOnly: true }, true],
		[{ calendars: [personal] }, true],
		[{}, false],
	])('disables the picker %o', (props, disabled) => {
		expect(mountPicker(props).findComponent(NcActions).props('disabled')).toBe(disabled)
	})

	it('marks read-only events and events viewed by an attendee', () => {
		expect(mountPicker({ isReadOnly: true, isViewedByAttendee: true }).classes()).toEqual(expect.arrayContaining([
			'calendar-picker-header--readonly',
			'calendar-picker-header--has-warning',
		]))
	})

	it('provides the menu icon to the stylesheet', () => {
		const wrapper = mountPicker()

		expect((wrapper.element as HTMLElement).style.getPropertyValue('--mdi-menu-down')).toMatch(/^url\(data:image\/svg\+xml;base64,/)
	})
})
