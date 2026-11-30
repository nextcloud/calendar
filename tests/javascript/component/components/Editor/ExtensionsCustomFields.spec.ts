/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import type { Default } from './ExtensionsCustomFields.story'

import { expect, test } from '@playwright/test'

const SIMPLE_EDITOR = 'Simple event editor'
const FULL_EDITOR = 'Detailed event editor'

// Only the full view has a side column.
const MAIN_PLACEMENTS = ['main-start', 'main-end']
const SIDE_PLACEMENTS = ['side-start', 'side-end']
const SIMPLE_EDITOR_PLACEMENTS = { editorName: SIMPLE_EDITOR, shownPlacements: MAIN_PLACEMENTS, hiddenPlacements: SIDE_PLACEMENTS }
const FULL_EDITOR_PLACEMENTS = { editorName: FULL_EDITOR, shownPlacements: [...MAIN_PLACEMENTS, ...SIDE_PLACEMENTS], hiddenPlacements: [] }

const cases = [
	{ view: 'simple', isReadOnly: false, ...SIMPLE_EDITOR_PLACEMENTS },
	{ view: 'simple', isReadOnly: true, ...SIMPLE_EDITOR_PLACEMENTS },
	// The preview only shows events, so it is always read-only.
	{ view: 'preview', isReadOnly: true, ...SIMPLE_EDITOR_PLACEMENTS },
	{ view: 'full', isReadOnly: false, ...FULL_EDITOR_PLACEMENTS },
	{ view: 'full', isReadOnly: true, ...FULL_EDITOR_PLACEMENTS },
] as const

for (const { view, isReadOnly, editorName, shownPlacements, hiddenPlacements } of cases) {
	test(`renders in the ${view} view ${isReadOnly ? 'read-only' : 'editable'}`, async ({ mount, page }) => {
		await mount<typeof Default>('components/Editor/ExtensionsCustomFields/Default', {
			view,
			isReadOnly,
		})

		// The editors render outside the story: the popover is appended to the body and the full editor is a modal.
		const editor = page.getByRole('dialog', { name: editorName })
		for (const placement of shownPlacements) {
			await expect(editor.getByText(`Field placed at ${placement}`)).toBeVisible()
		}
		for (const placement of hiddenPlacements) {
			await expect(editor.getByText(`Field placed at ${placement}`)).toHaveCount(0)
		}
		await expect(editor).toHaveScreenshot()
	})
}
