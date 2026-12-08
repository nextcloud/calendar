/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { flushPromises, mount } from '@vue/test-utils'
import CalendarDialog from '@/components/Shared/CalendarDialog.vue'
import { useDialog } from '@/composables/useDialog'

/**
 * Find a dialog button by its label
 *
 * @param label Label of the button
 * @return The button element
 */
function findButton(label: string): HTMLButtonElement {
	for (const button of document.body.querySelectorAll<HTMLButtonElement>('button')) {
		if (button.textContent?.trim() === label) {
			return button
		}
	}
	throw new Error(`No button labelled ${label}`)
}

describe('components/Shared/CalendarDialog', () => {
	beforeEach(() => {
		vi.useFakeTimers()
	})

	afterEach(() => {
		vi.useRealTimers()
		document.body.innerHTML = ''
	})

	it('renders the open dialog and resolves with the clicked action', async () => {
		const wrapper = mount(CalendarDialog, { attachTo: document.body })
		const { dialog, dialogCurrent } = useDialog()

		const answer = dialog({
			name: 'Delete proposal',
			message: 'Are you sure?',
			actions: [
				{ key: 'delete', label: 'Delete' },
				{ key: 'cancel', label: 'Cancel' },
			],
		})
		await flushPromises()
		expect(document.body.textContent).toContain('Delete proposal')
		expect(document.body.textContent).toContain('Are you sure?')

		findButton('Delete').click()
		await flushPromises()
		await expect(answer).resolves.toBe('delete')

		// NcDialog closes after its leave transition
		vi.runAllTimers()
		await flushPromises()
		expect(dialogCurrent.value).toBeNull()

		wrapper.unmount()
	})
})
