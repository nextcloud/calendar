/*!
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import HttpClient from '@nextcloud/axios'
import { translate } from '@nextcloud/l10n'
import { NcSelect } from '@nextcloud/vue'
import { flushPromises, shallowMount } from '@vue/test-utils'
import InviteesListSearch from '@/components/Editor/Invitees/InviteesListSearch.vue'

vi.mock('@nextcloud/axios')
vi.mock('@nextcloud/dialogs')

/**
 * Mounts the search with no attendees invited yet
 */
function mountSearch() {
	return shallowMount(InviteesListSearch, {
		props: { alreadyInvitedEmails: [] },
		global: { mocks: { $t: translate } },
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
		vi.mocked(HttpClient.post).mockResolvedValue({ data: [] })
	})

	afterEach(() => {
		vi.useRealTimers()
	})

	it.each([
		['a typed email address', 'new@example.com'],
		['leading space', ' new@example.com'],
		['trailing space', 'new@example.com '],
		['surrounding whitespace and a non-breaking space', '\u00A0 new@example.com\n'],
		['a mailto prefix', 'mailto:new@example.com'],
		['angle brackets', '<new@example.com>'],
	])('offers an email address with %s', async (_name, typed) => {
		const wrapper = mountSearch()

		const options = await search(wrapper, typed)

		expect(options).toMatchObject([{ commonName: 'new@example.com', email: 'new@example.com', calendarUserType: 'INDIVIDUAL' }])
	})

	it('searches contacts with the trimmed query', async () => {
		const wrapper = mountSearch()

		await search(wrapper, ' alice ')

		expect(vi.mocked(HttpClient.post).mock.calls[0][1]).toMatchObject({ search: 'alice' })
	})

	it('explains why an invalid email address is not offered', async () => {
		const wrapper = mountSearch()

		expect(await search(wrapper, ' new@example ')).toEqual([])
		expect(wrapper.vm.isInvalidEmail).toBe(true)

		await search(wrapper, 'new@example.com')
		expect(wrapper.vm.isInvalidEmail).toBe(false)
	})
})
