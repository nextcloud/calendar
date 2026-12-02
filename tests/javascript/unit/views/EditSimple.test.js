/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
import EditSimple from '@/views/EditSimple.vue'

vi.mock('@/components/Editor/AddTalkModal.vue', () => ({ default: {} }))

describe('views/EditSimple', () => {
	describe('startEditing', () => {
		it('chooses the mode before switching to editing mode', () => {
			const vm = {
				isViewing: true,
				requiresActionOnRouteLeave: false,
				beginEdit: vi.fn(),
			}

			EditSimple.methods.startEditing.call(vm, 'future')

			expect(vm.beginEdit).toHaveBeenCalledWith('future')
			expect(vm.isViewing).toBe(false)
			expect(vm.requiresActionOnRouteLeave).toBe(true)
		})

		it('stays in viewing mode when the mode is refused', () => {
			const vm = {
				isViewing: true,
				beginEdit: vi.fn(() => {
					throw new Error('Not allowed')
				}),
			}

			expect(() => EditSimple.methods.startEditing.call(vm, 'future')).toThrow()
			expect(vm.isViewing).toBe(true)
		})
	})

	describe('saveAndView', () => {
		/**
		 * @param {object} overrides Properties to override
		 * @return {object} The component instance
		 */
		function setUpVm(overrides = {}) {
			return {
				isNew: false,
				isViewing: false,
				requiresActionOnRouteLeave: true,
				save: vi.fn().mockResolvedValue(true),
				saveAndLeave: vi.fn(),
				closeEditor: vi.fn(),
				calendarObjectInstanceStore: { finishEdit: vi.fn().mockReturnValue(true) },
				...overrides,
			}
		}

		it('saves and leaves a new event', async () => {
			const vm = setUpVm({ isNew: true })

			await EditSimple.methods.saveAndView.call(vm)

			expect(vm.saveAndLeave).toHaveBeenCalled()
			expect(vm.save).not.toHaveBeenCalled()
		})

		it('returns to viewing the occurrence after saving', async () => {
			const vm = setUpVm()

			await EditSimple.methods.saveAndView.call(vm)

			expect(vm.calendarObjectInstanceStore.finishEdit).toHaveBeenCalled()
			expect(vm.isViewing).toBe(true)
			expect(vm.requiresActionOnRouteLeave).toBe(false)
			expect(vm.closeEditor).not.toHaveBeenCalled()
		})

		it('closes the editor when the occurrence no longer exists after saving', async () => {
			const vm = setUpVm()
			vm.calendarObjectInstanceStore.finishEdit.mockReturnValue(false)

			await EditSimple.methods.saveAndView.call(vm)

			expect(vm.closeEditor).toHaveBeenCalled()
			expect(vm.isViewing).toBe(false)
		})

		it.each([
			['the user cancelled saving', vi.fn().mockResolvedValue(false)],
			['saving failed', vi.fn().mockRejectedValue(new Error('Failed'))],
		])('stays in editing mode when %s', async (description, save) => {
			const vm = setUpVm({ save })

			await EditSimple.methods.saveAndView.call(vm)

			expect(vm.isViewing).toBe(false)
			expect(vm.requiresActionOnRouteLeave).toBe(true)
			expect(vm.calendarObjectInstanceStore.finishEdit).not.toHaveBeenCalled()
		})
	})
})
