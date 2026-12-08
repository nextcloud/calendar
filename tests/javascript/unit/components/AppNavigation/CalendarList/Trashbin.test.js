/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import Trashbin from '@/components/AppNavigation/CalendarList/Trashbin.vue'
import { useDialog } from '@/composables/useDialog'

// Trashbin uses the global translation function of Nextcloud server
vi.stubGlobal('t', (app, text) => text)

describe('components/AppNavigation/CalendarList/Trashbin', () => {
	describe('onEmptyTrashBin', () => {
		/**
		 * @return {object} Trash bin with one deletable and one protected item
		 */
		function trashbin() {
			return {
				items: [
					{ url: 'deletable', canDelete: true },
					{ url: 'protected', canDelete: false },
				],
				onDeletePermanently: vi.fn(),
			}
		}

		it('deletes every deletable item once the user confirms', async () => {
			const vm = trashbin()
			const { dialogCurrent, answerDialog, closeDialog } = useDialog()

			const emptied = Trashbin.methods.onEmptyTrashBin.call(vm)
			expect(dialogCurrent.value?.options.name).toBe('Empty trash bin')
			answerDialog('confirm')
			closeDialog()
			await emptied

			expect(vm.onDeletePermanently).toHaveBeenCalledTimes(1)
			expect(vm.onDeletePermanently).toHaveBeenCalledWith(vm.items[0])
		})

		it('deletes nothing when the user cancels', async () => {
			const vm = trashbin()
			const { answerDialog, closeDialog } = useDialog()

			const emptied = Trashbin.methods.onEmptyTrashBin.call(vm)
			answerDialog()
			closeDialog()
			await emptied

			expect(vm.onDeletePermanently).not.toHaveBeenCalled()
		})
	})
})
