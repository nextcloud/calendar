/*!
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { translate, translatePlural } from '@nextcloud/l10n'
import { mount } from '@vue/test-utils'
import Trashbin from '@/components/AppNavigation/CalendarList/Trashbin.vue'
import { useDialog } from '@/composables/useDialog'
import useCalendarsStore from '@/store/calendars.js'

vi.mock('@/store/calendars.js', () => {
	const store = {
		sortedDeletedCalendars: [],
		allDeletedCalendarObjects: [],
		trashBin: { retentionDuration: 0 },
	}
	const useStore = () => store
	useStore.$id = 'calendars'
	return { default: useStore }
})

vi.mock('@/store/settings.js', () => {
	const useStore = () => ({ getResolvedTimezoneObject: undefined })
	useStore.$id = 'settings'
	return { default: useStore }
})

describe('components/AppNavigation/CalendarList/Trashbin', () => {
	const ownCalendar = { isSharedWithMe: false, readOnly: false }
	const writableShare = { isSharedWithMe: true, readOnly: false }
	const readOnlyShare = { isSharedWithMe: true, readOnly: true }

	const writable = { vobject: { calendar: ownCalendar }, canDelete: true, canRestore: true }
	const writableShared = { vobject: { calendar: writableShare }, canDelete: true, canRestore: true }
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
		['items of a writable share', [writableShared], { canEmpty: true, showReadOnlyHint: false }],
		['only items of a read-only share', [readOnly, readOnly], { canEmpty: false, showReadOnlyHint: true }],
		['items of an unknown calendar', [unknownCalendar], { canEmpty: false, showReadOnlyHint: false }],
		['a deleted calendar without write privileges', [collectionWithoutWrite], { canEmpty: false, showReadOnlyHint: false }],
		['writable and read-only shared items', [readOnly, writable], { canEmpty: true, showReadOnlyHint: true }],
		['items that can only be deleted', [deleteOnly], { canEmpty: true, showReadOnlyHint: false }],
		['items that can only be restored', [restoreOnly], { canEmpty: false, showReadOnlyHint: false }],
	])('footer for %s', (_, items, expected) => {
		expect(getFooterState(items)).toEqual(expected)
	})

	/**
	 * Build a deleted calendar object as the calendars store lists it.
	 *
	 * @param {object} calendar Properties of the live calendar the object belongs to
	 * @return {object} Deleted calendar object
	 */
	function deletedObject(calendar) {
		return {
			id: 'standup',
			uri: '/remote.php/dav/calendars/admin/trashbin/objects/standup.ics',
			isEvent: false,
			calendar: { displayName: 'Team', color: '#0082c9', ...calendar },
			calendarComponent: {
				getComponentIterator: () => [{ title: 'Standup' }].values(),
			},
			dav: { _props: { '{http://nextcloud.com/ns}deleted-at': 1 } },
		}
	}

	/**
	 * Mount the opened trash bin listing the given deleted calendar objects.
	 *
	 * @param {Array} objects Deleted calendar objects
	 * @return {object} The wrapper
	 */
	function mountOpenTrashbin(objects) {
		vi.stubGlobal('t', translate)
		useCalendarsStore().allDeletedCalendarObjects = objects

		return mount(Trashbin, {
			data: () => ({ showModal: true, loading: false }),
			global: {
				mocks: { t: translate, n: translatePlural },
				stubs: {
					NcAppNavigationItem: { inheritAttrs: false, template: '<div><slot name="extra" /></div>' },
					NcModal: { template: '<div><slot /></div>' },
					NcDateTime: true,
				},
			},
		})
	}

	/**
	 * @param {object} wrapper The mounted trash bin
	 * @return {object} The "Empty trash bin" button
	 */
	function findEmptyButton(wrapper) {
		return wrapper.findAll('button').find((button) => button.text() === 'Empty trash bin')
	}

	it('explains read-only items and disables emptying', () => {
		const wrapper = mountOpenTrashbin([deletedObject({
			isSharedWithMe: true,
			readOnly: true,
			canDeleteObject: false,
			canCreateObject: false,
			canModifyObject: false,
		})])

		expect(wrapper.text()).toContain('Items from calendars that are shared with you as read-only cannot be restored or deleted.')
		expect(findEmptyButton(wrapper).attributes('disabled')).toBeDefined()
	})

	it('allows emptying writable items without the read-only hint', async () => {
		const wrapper = mountOpenTrashbin([deletedObject({
			isSharedWithMe: false,
			readOnly: false,
			canDeleteObject: true,
			canCreateObject: true,
			canModifyObject: true,
		})])

		await findEmptyButton(wrapper).trigger('click')

		expect(wrapper.text()).not.toContain('shared with you as read-only')
		expect(findEmptyButton(wrapper).attributes('disabled')).toBeUndefined()

		const { dialogCurrent, answerDialog, closeDialog } = useDialog()
		expect(dialogCurrent.value?.options.name).toBe('Empty trash bin')
		answerDialog()
		closeDialog()
	})

	describe('onEmptyTrashBin', () => {
		/**
		 * @return {object} Trash bin with one deletable and one protected item
		 */
		function trashbin() {
			vi.stubGlobal('t', translate)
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
			const { answerDialog, closeDialog } = useDialog()

			const emptied = Trashbin.methods.onEmptyTrashBin.call(vm)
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
