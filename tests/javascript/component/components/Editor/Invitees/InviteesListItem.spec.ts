/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import type { WithExtensionCheckboxes } from './InviteesListItem.story'

import { expect, test } from '@playwright/test'

// Only the visuals: which checkboxes are shown, in which order and with which value is covered by the unit tests.
test('renders the checkboxes of extensions in the menu of the attendee', async ({ mount, page }) => {
	await mount<typeof WithExtensionCheckboxes>('components/Editor/Invitees/InviteesListItem/WithExtensionCheckboxes')

	await page.getByRole('button', { name: 'Actions' }).click()

	// The menu is rendered outside the story, in a popover appended to the body.
	await expect(page.getByRole('menu')).toHaveScreenshot()
})
