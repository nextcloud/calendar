/*!
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import HttpClient from '@nextcloud/axios'
import { NcSelect } from '@nextcloud/vue'
import { flushPromises, shallowMount } from '@vue/test-utils'
import InviteesListSearch from '@/components/Editor/Invitees/InviteesListSearch.vue'
import { getAttendee } from './fixtures.ts'

vi.mock('@nextcloud/axios')
vi.mock('@nextcloud/dialogs')

/**
 * @param props Props to override
 */
function mountSearch(props = {}) {
	return shallowMount(InviteesListSearch, {
		props: { alreadyInvitedEmails: ['taken@example.com'], ...props },
	})
}

/**
 * Types a query and waits for the debounced search
 *
 * @param wrapper The mounted search
 * @param query The search term
 */
async function search(wrapper: ReturnType<typeof mountSearch>, query: string) {
	wrapper.findComponent(NcSelect).vm.$emit('search', query)
	await vi.advanceTimersByTimeAsync(500)
	await flushPromises()
	return wrapper.findComponent(NcSelect).props('options')
}

describe('components/Editor/Invitees/InviteesListSearch', () => {
	beforeEach(() => {
		vi.useFakeTimers()
		vi.mocked(HttpClient.post).mockReset()
	})

	afterEach(() => {
		vi.useRealTimers()
	})

	it('lists one result per email address, without already invited ones', async () => {
		vi.mocked(HttpClient.post).mockResolvedValue({
			data: [
				{ name: 'Alice', emails: ['alice@example.com', 'alice@home.example'], source: 'system' },
				{ name: 'Taken', emails: ['taken@example.com'] },
				{ name: 'Team', emails: ['team@example.com'], type: 'contactsgroup', members: 3 },
			],
		})
		const wrapper = mountSearch()

		const options = await search(wrapper, 'a')

		expect(options.map(({ dropdownName, isUser, type, subtitle }) => ({ dropdownName, isUser, type, subtitle }))).toEqual([
			{ dropdownName: 'Alice (alice@example.com) alice@example.com', isUser: true, type: undefined, subtitle: undefined },
			{ dropdownName: 'Alice (alice@home.example) alice@home.example', isUser: true, type: undefined, subtitle: undefined },
			{ dropdownName: 'Team team@example.com', isUser: false, type: 'contactsgroup', subtitle: '3 members' },
		])
	})

	it('offers a typed email address that was not found', async () => {
		vi.mocked(HttpClient.post).mockResolvedValue({ data: [] })
		const wrapper = mountSearch()

		const options = await search(wrapper, 'new@example.com')

		expect(options).toMatchObject([{ commonName: 'new@example.com', email: 'new@example.com', calendarUserType: 'INDIVIDUAL' }])
	})

	it.each([
		['leading space', ' new@example.com'],
		['trailing space', 'new@example.com '],
		['surrounding whitespace and a non-breaking space', '\u00A0 new@example.com\n'],
		['a mailto prefix', 'mailto:new@example.com'],
		['angle brackets', '<new@example.com>'],
	])('offers a pasted email address with %s', async (_name, pasted) => {
		vi.mocked(HttpClient.post).mockResolvedValue({ data: [] })
		const wrapper = mountSearch()

		const options = await search(wrapper, pasted)

		expect(options).toMatchObject([{ commonName: 'new@example.com', email: 'new@example.com', calendarUserType: 'INDIVIDUAL' }])
	})

	it('searches contacts with the trimmed query', async () => {
		vi.mocked(HttpClient.post).mockResolvedValue({ data: [] })
		const wrapper = mountSearch()

		await search(wrapper, ' alice ')

		expect(vi.mocked(HttpClient.post).mock.calls[0][1]).toMatchObject({ search: 'alice' })
	})

	it('explains why an invalid email address is not offered', async () => {
		vi.mocked(HttpClient.post).mockResolvedValue({ data: [] })
		const wrapper = mountSearch()

		expect(await search(wrapper, ' new@example ')).toEqual([])
		expect(wrapper.vm.isInvalidEmail).toBe(true)

		await search(wrapper, 'new@example.com')
		expect(wrapper.vm.isInvalidEmail).toBe(false)
	})

	it('clears the results for an empty query', async () => {
		vi.mocked(HttpClient.post).mockResolvedValue({ data: [] })
		const wrapper = mountSearch()

		expect(await search(wrapper, '')).toEqual([])
		expect(HttpClient.post).not.toHaveBeenCalled()
	})

	it('adds a selected user', () => {
		const wrapper = mountSearch()
		const result = { commonName: 'Alice', email: 'alice@example.com', calendarUserType: 'INDIVIDUAL' }

		wrapper.findComponent(NcSelect).vm.$emit('option:selected', result)

		expect(wrapper.emitted('addAttendee')).toEqual([[result]])
	})

	it('adds a contact group and its members, except the organizer', async () => {
		vi.mocked(HttpClient.post).mockResolvedValue({
			data: [
				{ commonName: 'Bob', email: 'bob@example.com', calendarUserType: 'INDIVIDUAL' },
				{ commonName: 'Me', email: 'mailto:me@example.com', calendarUserType: 'INDIVIDUAL' },
			],
		})
		const wrapper = mountSearch({ organizer: getAttendee('me@example.com') })

		wrapper.findComponent(NcSelect).vm.$emit('option:selected', {
			commonName: 'Team',
			email: 'team@example.com',
			calendarUserType: 'GROUP',
			dropdownName: 'Team team@example.com',
			subtitle: '2 members',
			type: 'contactsgroup',
		})
		await flushPromises()

		expect(HttpClient.post).toHaveBeenCalledWith(expect.stringContaining('/v1/autocompletion/groupmembers'), { groupName: 'Team' })
		expect(wrapper.emitted('addAttendee')!.map(([attendee]) => attendee.email)).toEqual(['team@example.com', 'bob@example.com'])
		expect(wrapper.emitted('addAttendee')![0][0]).toMatchObject({ calendarUserType: 'GROUP', type: 'contactsgroup', isUser: false })
	})
})
