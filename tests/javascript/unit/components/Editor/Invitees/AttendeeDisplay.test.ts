/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { showError, showSuccess } from '@nextcloud/dialogs'
import { flushPromises, mount } from '@vue/test-utils'
import AttendeeDisplay from '@/components/Editor/Invitees/AttendeeDisplay.vue'

vi.mock('@nextcloud/dialogs')

/**
 * @param writeText Implementation of the clipboard write
 */
async function copy(writeText: () => Promise<void>) {
	Object.defineProperty(navigator, 'clipboard', { value: { writeText: vi.fn(writeText) }, configurable: true })
	const wrapper = mount(AttendeeDisplay, { props: { displayName: 'Alice', email: 'alice@example.com' } })
	await wrapper.get('button').trigger('click')
	await flushPromises()
	return wrapper
}

describe('components/Editor/Invitees/AttendeeDisplay', () => {
	it('copies name and email address', async () => {
		await copy(() => Promise.resolve())

		expect(navigator.clipboard.writeText).toHaveBeenCalledWith('Alice <alice@example.com>')
		expect(showSuccess).toHaveBeenCalledWith('Copied to clipboard')
	})

	it('reports when copying fails', async () => {
		await copy(() => Promise.reject(new Error('denied')))

		expect(showError).toHaveBeenCalledWith('Failed to copy')
	})

	it('links to an email to the attendee', () => {
		const wrapper = mount(AttendeeDisplay, { props: { displayName: 'Alice', email: 'alice@example.com' } })

		expect(wrapper.get('a').attributes('href')).toBe('mailto:alice@example.com')
	})

	it('hides email and buttons for groups with members', () => {
		const wrapper = mount(AttendeeDisplay, { props: { displayName: 'Team', email: 'team@example.com', hasMembers: true } })

		expect(wrapper.text()).toBe('Team')
		expect(wrapper.find('button').exists()).toBe(false)
	})
})
