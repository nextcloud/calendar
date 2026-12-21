/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { showError, showSuccess } from '@nextcloud/dialogs'
import { copyAttendeeToClipboard } from '@/utils/clipboard.ts'

vi.mock('@nextcloud/dialogs')

describe('utils/clipboard', () => {
	it('copies name and email address of an attendee', async () => {
		const writeText = vi.fn().mockResolvedValue(undefined)
		Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })

		await copyAttendeeToClipboard('Alice', 'alice@example.com')

		expect(writeText).toHaveBeenCalledWith('Alice <alice@example.com>')
		expect(showSuccess).toHaveBeenCalledWith('Copied to clipboard')
	})

	it('reports when copying fails', async () => {
		Object.defineProperty(navigator, 'clipboard', { value: { writeText: vi.fn().mockRejectedValue(new Error('denied')) }, configurable: true })

		await copyAttendeeToClipboard('Alice', 'alice@example.com')

		expect(showError).toHaveBeenCalledWith('Failed to copy')
	})
})
