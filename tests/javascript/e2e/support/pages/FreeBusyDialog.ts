/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import type { Locator, Page } from '@playwright/test'

/**
 * Encapsulate interactions with the free-busy dialog.
 */
export class FreeBusyDialog {
	locator: Locator

	constructor(private readonly page: Page) {
		this.locator = page.getByRole('dialog', { name: 'Availability of attendees, resources and rooms' })
	}

	async removeUser(name: string) {
		await this.locator.locator('.option').filter({ hasText: name }).getByRole('button', { name: 'Delete' }).click()
	}

	async selectLastSuggestion() {
		await this.locator.getByRole('combobox', { name: 'Available time slots' }).click()
		await this.page.getByRole('option').last().click()
	}

	async done() {
		await this.locator.getByRole('button', { name: 'Done' }).click()
	}
}
