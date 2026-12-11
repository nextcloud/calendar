/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import type { useDialog as UseDialog } from '@/composables/useDialog'

import { nextTick } from 'vue'

type Dialogs = ReturnType<typeof UseDialog>

/**
 * Load the composable with a fresh, empty dialog queue
 *
 * @return The dialog functions and state
 */
async function loadDialogs(): Promise<Dialogs> {
	vi.resetModules()
	const { useDialog } = await import('@/composables/useDialog')
	return useDialog()
}

/**
 * Answer the open dialog and let it finish closing, like CalendarDialog does
 *
 * @param dialogs The dialog functions and state
 * @param key Key of the clicked action, undefined to dismiss the dialog
 */
async function answerAndClose(dialogs: Dialogs, key?: string): Promise<void> {
	dialogs.answerDialog(key)
	dialogs.closeDialog()
	await nextTick()
}

const actions = [
	{ key: 'keep', label: 'Keep' },
	{ key: 'delete', label: 'Delete' },
]

describe('composables/useDialog', () => {
	it('resolves with the key of the clicked action', async () => {
		const dialogs = await loadDialogs()

		const answer = dialogs.dialog({ name: 'Delete?', message: 'Sure?', actions })
		await answerAndClose(dialogs, 'delete')

		await expect(answer).resolves.toBe('delete')
	})

	it('resolves with the dismiss value when closed without an action', async () => {
		const dialogs = await loadDialogs()

		const answer = dialogs.dialog({ name: 'Delete?', message: 'Sure?', actions, dismissValue: 'keep' })
		await answerAndClose(dialogs)

		await expect(answer).resolves.toBe('keep')
	})

	it('resolves with null when closed without an action or dismiss value', async () => {
		const dialogs = await loadDialogs()

		const answer = dialogs.dialog({ name: 'Delete?', message: 'Sure?', actions })
		await answerAndClose(dialogs)

		await expect(answer).resolves.toBeNull()
	})

	it('keeps the first answer when the dialog is dismissed while closing', async () => {
		const dialogs = await loadDialogs()

		const answer = dialogs.dialog({ name: 'Delete?', message: 'Sure?', actions, dismissValue: 'keep' })
		dialogs.answerDialog('delete')
		dialogs.answerDialog()
		dialogs.closeDialog()

		await expect(answer).resolves.toBe('delete')
	})

	it('shows queued dialogs one after another', async () => {
		const dialogs = await loadDialogs()

		const first = dialogs.dialog({ name: 'First', message: '', actions })
		const second = dialogs.dialog({ name: 'Second', message: '', actions })
		expect(dialogs.dialogCurrent.value?.options.name).toBe('First')

		await answerAndClose(dialogs, 'keep')
		expect(dialogs.dialogCurrent.value?.options.name).toBe('Second')

		await answerAndClose(dialogs, 'delete')
		expect(dialogs.dialogCurrent.value).toBeNull()
		await expect(first).resolves.toBe('keep')
		await expect(second).resolves.toBe('delete')
	})

	it.each([
		['confirm', true],
		['cancel', false],
		[undefined, false],
	])('confirm resolves to %s -> %s', async (key, expected) => {
		const dialogs = await loadDialogs()

		const confirmed = dialogs.confirm({ name: 'Revoke?', message: 'Sure?', confirmLabel: 'Revoke' })
		await answerAndClose(dialogs, key)

		await expect(confirmed).resolves.toBe(expected)
	})

	it('confirm shows cancel first and the confirm button with its variant', async () => {
		const dialogs = await loadDialogs()

		dialogs.confirm({ name: 'Revoke?', message: 'Sure?', confirmLabel: 'Revoke', confirmVariant: 'error' })

		expect(dialogs.dialogCurrent.value?.options.actions).toEqual([
			{ key: 'cancel', label: 'Cancel' },
			{ key: 'confirm', label: 'Revoke', variant: 'error' },
		])
	})
})
