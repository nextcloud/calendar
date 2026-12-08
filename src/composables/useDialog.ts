/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import type { ButtonVariant } from '@nextcloud/vue/components/NcButton'

import { t } from '@nextcloud/l10n'
import { nextTick, shallowRef } from 'vue'

export interface DialogAction<K extends string = string> {
	key: K
	label: string
	variant?: ButtonVariant
	/** Raw SVG markup */
	icon?: string
	disabled?: boolean
}

export interface DialogOptions<K extends string = string> {
	name: string
	message: string
	actions: DialogAction<K>[]
	/** What closing the dialog without a button resolves to, null when unset */
	dismissValue?: K | null
	/** Hides the close button and ignores Escape */
	persistent?: boolean
}

export interface ConfirmOptions {
	name: string
	message: string
	confirmLabel: string
	cancelLabel?: string
	/** Variant of the confirm button, e.g. 'error' for destructive actions */
	confirmVariant?: ButtonVariant
}

interface DialogRequest {
	options: DialogOptions
	resolve: (value: string | null) => void
	answered: boolean
}

const dialogCurrent = shallowRef<DialogRequest | null>(null)
const dialogQueue: DialogRequest[] = []

/**
 * Show the next queued dialog unless one is already open
 */
function showNextDialog(): void {
	if (dialogCurrent.value) {
		return
	}
	dialogCurrent.value = dialogQueue.shift() ?? null
}

/**
 * Resolve the open dialog with the key of the clicked action
 *
 * @param key Key of the clicked action, undefined when the dialog was dismissed
 */
function answerDialog(key?: string): void {
	const current = dialogCurrent.value
	if (!current || current.answered) {
		return
	}
	current.answered = true
	current.resolve(key ?? current.options.dismissValue ?? null)
}

/**
 * Remove the open dialog once it finished closing and show the next one
 */
function closeDialog(): void {
	answerDialog()
	dialogCurrent.value = null
	void nextTick(showNextDialog)
}

/**
 * Show a dialog with a message and a row of buttons
 *
 * @param options Dialog content and actions
 * @return Key of the clicked action, or the dismiss value when closed otherwise
 */
function dialog<K extends string = string>(options: DialogOptions<K>): Promise<K | null> {
	return new Promise<K | null>((resolve) => {
		dialogQueue.push({
			options,
			resolve: resolve as (value: string | null) => void,
			answered: false,
		})
		showNextDialog()
	})
}

/**
 * Ask the user to confirm an action
 *
 * @param options Dialog content and button labels
 * @return Whether the user confirmed
 */
async function confirm(options: ConfirmOptions): Promise<boolean> {
	const answer = await dialog<'cancel' | 'confirm'>({
		name: options.name,
		message: options.message,
		dismissValue: 'cancel',
		actions: [
			{ key: 'cancel', label: options.cancelLabel ?? t('calendar', 'Cancel') },
			{ key: 'confirm', label: options.confirmLabel, variant: options.confirmVariant ?? 'primary' },
		],
	})
	return answer === 'confirm'
}

/**
 * Promise based dialogs, rendered by the single CalendarDialog in Calendar.vue
 */
export function useDialog() {
	return {
		dialog,
		confirm,
		// used by CalendarDialog
		dialogCurrent,
		answerDialog,
		closeDialog,
	}
}
