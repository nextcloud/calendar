/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { showError, showSuccess } from '@nextcloud/dialogs'
import { copyAttendeeToClipboard } from '@/utils/attendeeClipboard.js'

vi.mock('@nextcloud/dialogs')

describe('utils/attendeeClipboard test suite', () => {
	it('should copy an attendee as name and email to the clipboard', async () => {
		const writeText = vi.fn().mockResolvedValue()
		vi.stubGlobal('navigator', { clipboard: { writeText } })

		await copyAttendeeToClipboard('Alice', 'alice@example.com')

		expect(writeText).toHaveBeenCalledWith('Alice <alice@example.com>')
		expect(showSuccess).toHaveBeenCalled()
		vi.unstubAllGlobals()
	})

	it('should show an error if copying to the clipboard fails', async () => {
		vi.stubGlobal('navigator', { clipboard: { writeText: vi.fn().mockRejectedValue(new Error()) } })

		await copyAttendeeToClipboard('Alice', 'alice@example.com')

		expect(showError).toHaveBeenCalled()
		vi.unstubAllGlobals()
	})
})
