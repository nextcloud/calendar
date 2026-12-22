/*!
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import type { Page } from '@playwright/test'
import type { EditSimpleDialog } from '../support/pages/EditSimpleDialog.ts'

import { expect } from '@playwright/test'
import { test } from '../support/fixtures.ts'

// The tests register their extensions on the page with `window.registerEventEditorExtension`.

test.use({ eventEditorExtensionApi: true })

declare global {
	interface Window {
		/** Number of setups of the extensions registered by `registerCountingExtension`, by their name */
		setups: Record<string, number>
	}
}

/**
 * Register an extension counting its setups in `window.setups`, and adding a field showing its name.
 * Register it after the page is loaded.
 *
 * @param page The page to register the extension on
 * @param name The name of the extension
 */
async function registerCountingExtension(page: Page, name: string) {
	await page.evaluate((name) => {
		window.setups ??= {}
		window.setups[name] = 0
		window.registerEventEditorExtension({
			app: 'e2e',
			name,
			setup({ editor }) {
				window.setups[name]++
				const field = document.createElement('div')
				field.textContent = `Extension ${name}`
				editor.addCustomField({ element: field })
			},
		})
	}, name)
}

/**
 * Expect an extension registered by `registerCountingExtension` to have been set up a number of times.
 *
 * @param page The page the extension is registered on
 * @param name The name of the extension
 * @param count The number of setups
 */
async function expectSetups(page: Page, name: string, count: number) {
	expect(await page.evaluate((name) => window.setups[name], name)).toBe(count)
}

/**
 * Expect the editor to show an event, once loaded, with the field of an extension registered by `registerCountingExtension`.
 *
 * @param editor The editor
 * @param title The title of the event
 * @param name The name of the extension
 */
async function expectEventWithExtension(editor: EditSimpleDialog, title: string, name: string) {
	await expect(editor.locator.getByText(title)).toBeVisible()
	await expect(editor.locator.getByText(`Extension ${name}`)).toBeVisible()
}

test.describe('set up and dispose extensions in references', () => {
	test('sets up the extensions only for the opened event when the widget is opened again for another event', async ({ page, api, user, referencePage }) => {
		const calendar = await api(user).createCalendar()
		await calendar.createEvent('First event')
		await calendar.createEvent('Second event')
		const token = await calendar.publish()
		await referencePage.gotoPublicCalendar(token)
		await registerCountingExtension(page, 'counting')

		const firstEditor = await referencePage.openEventInPopover('First event')
		await expectEventWithExtension(firstEditor, 'First event', 'counting')
		await firstEditor.locator.getByRole('button', { name: 'Close' }).click()
		await expect(firstEditor.locator).toBeHidden()
		const secondEditor = await referencePage.openEventInPopover('Second event')

		await expectEventWithExtension(secondEditor, 'Second event', 'counting')
		await expectSetups(page, 'counting', 2)
	})

	test('disposes the extensions when the reference is removed while the widget is open', async ({ page, api, user, referencePage }) => {
		const calendar = await api(user).createCalendar()
		await calendar.createEvent('Referenced event')
		const token = await calendar.publish()
		await referencePage.gotoPublicCalendar(token)
		await registerCountingExtension(page, 'before')
		const editor = await referencePage.openEventInPopover('Referenced event')
		await expectEventWithExtension(editor, 'Referenced event', 'before')

		await referencePage.removeReference()

		await expect(editor.locator).toBeHidden()
		// An extension registered later would be set up if the editor still counted as open.
		await registerCountingExtension(page, 'after')
		await expectSetups(page, 'after', 0)
	})
})
