/*!
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import type { Default } from './ExtensionsCustomFields.story'

import { expect, test } from '@playwright/test'

// The column of each editor that has the custom fields between its own fields.
const SIMPLE_EDITOR = { name: 'Simple event editor', column: '.event-popover__content' }
const FULL_EDITOR = { name: 'Detailed event editor', column: '.app-full-body__left' }

const cases = [
	{ view: 'simple', isReadOnly: false, editor: SIMPLE_EDITOR },
	{ view: 'simple', isReadOnly: true, editor: SIMPLE_EDITOR },
	// The preview only shows events, so it is always read-only.
	{ view: 'preview', isReadOnly: true, editor: SIMPLE_EDITOR },
	{ view: 'full', isReadOnly: false, editor: FULL_EDITOR },
	{ view: 'full', isReadOnly: true, editor: FULL_EDITOR },
] as const

for (const { view, isReadOnly, editor } of cases) {
	test(`renders in the ${view} view ${isReadOnly ? 'read-only' : 'editable'}`, async ({ mount, page }) => {
		await mount<typeof Default>('components/Editor/ExtensionsCustomFields/Default', {
			view,
			isReadOnly,
		})

		// The editors render outside the story: the popover is appended to the body and the full editor is a modal.
		const column = page.getByRole('dialog', { name: editor.name }).locator(editor.column)
		await expect(column.getByText('Field of the event editor extension')).toBeVisible()
		// Only the column, as the screenshots are about how the field aligns with the other fields.
		await expect(column).toHaveScreenshot()
	})
}
