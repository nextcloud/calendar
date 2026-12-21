/*!
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { showError, showSuccess } from '@nextcloud/dialogs'
import { t } from '@nextcloud/l10n'
import logger from '@/utils/logger.js'

/**
 * Copies an attendee as "Name <email>" to the clipboard
 *
 * @param displayName Name of the attendee
 * @param email Email address of the attendee
 */
export async function copyAttendeeToClipboard(displayName: string, email: string): Promise<void> {
	try {
		await navigator.clipboard.writeText(`${displayName} <${email}>`)
		showSuccess(t('calendar', 'Copied to clipboard'))
	} catch (error) {
		logger.error('Failed to copy attendee to clipboard', { error })
		showError(t('calendar', 'Failed to copy'))
	}
}
