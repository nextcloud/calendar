/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { NcActionButton, NcActionLink } from '@nextcloud/vue'
import { mount } from '@vue/test-utils'
import OrganizerListItem from '@/components/Editor/Invitees/OrganizerListItem.vue'
import { getAttendee } from './fixtures.ts'
import { copyAttendeeToClipboard } from '@/utils/clipboard.ts'

vi.mock('@/utils/clipboard.ts', () => ({
	copyAttendeeToClipboard: vi.fn(),
}))

const me = { id: 'me', label: 'Me', address: 'me@example.com' }
const owner = { id: 'owner', label: 'Owner', address: 'owner@example.com' }

/**
 * Mounts the item with its actions rendered inline instead of in a popover menu
 *
 * @param props Props to override
 */
function mountItem(props = {}) {
	return mount(OrganizerListItem, {
		props: {
			organizer: getAttendee('me@example.com', { commonName: 'Me' }),
			organizerSelection: [owner, me],
			isReadOnly: false,
			isSharedWithMe: true,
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

describe('components/Editor/Invitees/OrganizerListItem', () => {
	it('offers to make everyone except the current organizer the organizer', () => {
		const wrapper = mountItem()

		expect(wrapper.findAllComponents(NcActionButton).map((button) => button.text())).toEqual([
			'Copy name and email address',
			'Make Owner the organizer',
			'Make Owner the organizer and attend',
		])
	})

	it.each([
		[1, false],
		[2, true],
	])('emits changeOrganizer for action %i (attend: %s)', (index, attend) => {
		const wrapper = mountItem()

		wrapper.findAllComponents(NcActionButton)[index].vm.$emit('click')

		expect(wrapper.emitted('changeOrganizer')).toEqual([[owner, attend]])
	})

	it.each([
		[{ isReadOnly: true }],
		[{ isSharedWithMe: false }],
	])('offers only contact actions for %o', (props) => {
		const wrapper = mountItem(props)

		expect(wrapper.findAllComponents(NcActionButton).map((button) => button.text())).toEqual(['Copy name and email address'])
	})

	it('offers to email and copy the organizer', () => {
		const wrapper = mountItem()

		wrapper.findAllComponents(NcActionButton)[0].vm.$emit('click')

		expect(wrapper.getComponent(NcActionLink).props('href')).toBe('mailto:me@example.com')
		expect(copyAttendeeToClipboard).toHaveBeenCalledWith('Me', 'me@example.com')
	})

	it('falls back to the address without mailto prefix as name', () => {
		const wrapper = mountItem({ organizer: getAttendee('me@example.com') })

		expect(wrapper.get('.attendee-display__name').text()).toBe('me@example.comme@example.com')
	})
})
