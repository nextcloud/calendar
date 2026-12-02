/*!
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import EditFull from '@/views/EditFull.vue'

vi.mock('@/components/Editor/AddTalkModal.vue', () => ({ default: {} }))

describe('views/EditFull', () => {
	const loaded = {
		isLoading: false,
		isError: false,
		calendarObjectInstance: {},
		editMode: null,
	}

	describe('requiresEditMode', () => {
		it.each([
			[{}, true],
			[{ isLoading: true }, false],
			[{ isError: true }, false],
			[{ calendarObjectInstance: null }, false],
			[{ editMode: 'series' }, false],
		])('is only true for a loaded event without a chosen mode', (overrides, expected) => {
			expect(EditFull.computed.requiresEditMode.call({ ...loaded, ...overrides })).toBe(expected)
		})
	})

	describe('singleEditMode', () => {
		it.each([
			[false, ['series'], null],
			[true, [], null],
			[true, ['series'], 'series'],
			[true, ['occurrence', 'future', 'series'], null],
		])('with requiresEditMode %s and modes %o, picks %s', (requiresEditMode, allowedEditModes, singleMode) => {
			expect(EditFull.computed.singleEditMode.call({ requiresEditMode, allowedEditModes })).toBe(singleMode)
		})
	})

	describe('isViewing and isReadOnlyOrViewing', () => {
		it.each([
			[null, false, true, true],
			['occurrence', false, false, false],
			['series', true, false, true],
		])('with edit mode %s and read-only %s, is viewing: %s, read-only or viewing: %s', (editMode, isReadOnly, isViewing, isReadOnlyOrViewing) => {
			expect(EditFull.computed.isViewing.call({ editMode })).toBe(isViewing)
			expect(EditFull.computed.isReadOnlyOrViewing.call({ isReadOnly, isViewing })).toBe(isReadOnlyOrViewing)
		})
	})

	describe('singleEditMode watcher', () => {
		it('chooses the only mode without asking', () => {
			const vm = { beginEdit: vi.fn() }

			EditFull.watch.singleEditMode.handler.call(vm, 'series')
			EditFull.watch.singleEditMode.handler.call(vm, null)

			expect(vm.beginEdit).toHaveBeenCalledTimes(1)
			expect(vm.beginEdit).toHaveBeenCalledWith('series')
		})
	})
})
