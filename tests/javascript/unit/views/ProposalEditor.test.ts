/*!
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { flushPromises, shallowMount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import InviteesListSearch from '@/components/Editor/Invitees/InviteesListSearch.vue'
import ProposalEditor from '@/views/Proposal/ProposalEditor.vue'
import useProposalStore from '@/store/proposalStore'

vi.mock('@fullcalendar/vue3', () => ({
	default: { name: 'FullCalendar', template: '<div />', methods: { getApi: () => null } },
}))

describe('views/ProposalEditor test suite', () => {
	it.for([
		['de-DE', 'de-DE'],
		['', null],
		[undefined, null],
	])('should send the language %s of an added participant as %s', async ([language, expected]) => {
		setActivePinia(createPinia())
		const proposalStore = useProposalStore()
		const wrapper = shallowMount(ProposalEditor, {
			global: {
				stubs: {
					NcModal: { template: '<div><slot /></div>' },
					FullCalendar: false,
				},
			},
		})
		proposalStore.showModal('create')
		await flushPromises()

		wrapper.findComponent(InviteesListSearch).vm.$emit('addAttendee', {
			calendarUserType: 'INDIVIDUAL',
			commonName: 'Alice',
			email: 'alice@example.com',
			language,
		})

		expect(proposalStore.modalProposal!.toJson().participants).toMatchObject([
			{ address: 'alice@example.com', language: expected },
		])
	})
})
