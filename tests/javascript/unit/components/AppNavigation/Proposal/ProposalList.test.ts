/*!
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { showError } from '@nextcloud/dialogs'
import { flushPromises, shallowMount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import ProposalList from '@/components/AppNavigation/Proposal/ProposalList.vue'
import useProposalStore from '@/store/proposalStore'
import logger from '@/utils/logger.js'

vi.mock('@nextcloud/dialogs')
vi.mock('@/utils/logger.js', () => ({ default: { error: vi.fn() } }))
vi.mock('@/composables/useDialog', () => ({ useDialog: () => ({ confirm: async () => true }) }))
vi.mock('@/store/principals', () => ({
	default: () => ({ getCurrentUserPrincipal: { emailAddress: 'user@example.com' } }),
}))

const error = new Error('Request failed')
const proposal = { id: 1, title: 'Planning', participants: [] }

describe('components/AppNavigation/Proposal/ProposalList', () => {
	beforeEach(() => {
		setActivePinia(createPinia())
		vi.clearAllMocks()
	})

	it('logs and shows an error when the proposals cannot be retrieved', async () => {
		vi.spyOn(useProposalStore(), 'listProposals').mockRejectedValue(error)

		shallowMount(ProposalList)
		await flushPromises()

		expect(logger.error).toHaveBeenCalledExactlyOnceWith('Failed to retrieve proposals', { error })
		expect(showError).toHaveBeenCalledExactlyOnceWith('Failed to retrieve proposals')
	})

	it('logs and shows an error when a proposal cannot be deleted', async () => {
		const proposalStore = useProposalStore()
		vi.spyOn(proposalStore, 'listProposals').mockResolvedValue([proposal])
		vi.spyOn(proposalStore, 'destroyProposal').mockRejectedValue(error)
		const wrapper = shallowMount(ProposalList, {
			global: { renderStubDefaultSlot: true, stubs: { NcAppNavigationItem: { template: '<div><slot name="actions" /></div>' } } },
		})
		await flushPromises()

		const deleteButton = wrapper.findAllComponents({ name: 'NcActionButton' }).at(-1)!
		deleteButton.vm.$emit('click')
		await flushPromises()

		expect(logger.error).toHaveBeenCalledExactlyOnceWith('Failed to delete proposal', { error })
		expect(showError).toHaveBeenCalledExactlyOnceWith('Failed to delete proposal')
	})
})
