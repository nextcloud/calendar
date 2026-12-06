/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest'
import { isEscapeInTextField } from '@/utils/keyboard.ts'

/**
 * Dispatch a keydown event on an element and return it
 *
 * @param element The element to dispatch the event on
 * @param key The pressed key
 */
function keydownOn(element: HTMLElement, key = 'Escape'): KeyboardEvent {
	let dispatched: KeyboardEvent | null = null
	element.addEventListener('keydown', (event) => {
		dispatched = event
	})
	element.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))
	return dispatched!
}

describe('utils/keyboard test suite', () => {
	it('should detect Escape in inputs and textareas', () => {
		expect(isEscapeInTextField(keydownOn(document.createElement('input')))).toBe(true)
		expect(isEscapeInTextField(keydownOn(document.createElement('textarea')))).toBe(true)
	})

	it('should ignore other keys and elements', () => {
		expect(isEscapeInTextField(keydownOn(document.createElement('input'), 'Enter'))).toBe(false)
		expect(isEscapeInTextField(keydownOn(document.createElement('button')))).toBe(false)
	})

	it('should ignore Escape in an expanded dropdown', () => {
		const input = document.createElement('input')
		input.setAttribute('aria-expanded', 'true')
		expect(isEscapeInTextField(keydownOn(input))).toBe(false)

		input.setAttribute('aria-expanded', 'false')
		expect(isEscapeInTextField(keydownOn(input))).toBe(true)
	})
})
