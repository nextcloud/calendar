/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
import Trashbin from '@/components/AppNavigation/CalendarList/Trashbin.vue'

describe('components/AppNavigation/CalendarList/Trashbin', () => {
	const ownCalendar = { isSharedWithMe: false, readOnly: false }
	const readOnlyShare = { isSharedWithMe: true, readOnly: true }

	const writable = { vobject: { calendar: ownCalendar }, canDelete: true, canRestore: true }
	const readOnly = { vobject: { calendar: readOnlyShare }, canDelete: false, canRestore: false }
	const unknownCalendar = { vobject: { calendar: undefined }, canDelete: undefined, canRestore: undefined }
	const collectionWithoutWrite = { calendar: {}, canDelete: false, canRestore: false }
	const deleteOnly = { vobject: { calendar: ownCalendar }, canDelete: true, canRestore: false }
	const restoreOnly = { vobject: { calendar: ownCalendar }, canDelete: false, canRestore: true }

	/**
	 * Compute the footer state for the given trash bin items.
	 *
	 * @param {Array} items Formatted trash bin items
	 * @return {object} Footer state
	 */
	function getFooterState(items) {
		const vm = { items }

		return {
			canEmpty: Trashbin.computed.hasDeletableItems.call(vm),
			showReadOnlyHint: Trashbin.computed.hasReadOnlyItems.call(vm),
		}
	}

	it.each([
		['only writable items', [writable, writable], { canEmpty: true, showReadOnlyHint: false }],
		['only items of a read-only share', [readOnly, readOnly], { canEmpty: false, showReadOnlyHint: true }],
		['items of an unknown calendar', [unknownCalendar], { canEmpty: false, showReadOnlyHint: false }],
		['a deleted calendar without write privileges', [collectionWithoutWrite], { canEmpty: false, showReadOnlyHint: false }],
		['writable and read-only shared items', [readOnly, writable], { canEmpty: true, showReadOnlyHint: true }],
		['items that can only be deleted', [deleteOnly], { canEmpty: true, showReadOnlyHint: false }],
		['items that can only be restored', [restoreOnly], { canEmpty: false, showReadOnlyHint: false }],
	])('footer for %s', (_, items, expected) => {
		expect(getFooterState(items)).toEqual(expected)
	})
})
