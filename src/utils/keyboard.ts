/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

/**
 * Check if a keydown event is an Escape press in a text field that should close an editor.
 * Escape in an expanded dropdown only closes the dropdown.
 *
 * @param event The keydown event
 */
export function isEscapeInTextField(event: KeyboardEvent): boolean {
	const target = event.target
	if (event.key !== 'Escape') {
		return false
	}
	if (!(target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement)) {
		return false
	}

	return target.getAttribute('aria-expanded') !== 'true'
}
