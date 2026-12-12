/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import type { Page } from '@playwright/test'
import type { Default } from './InviteesListSearch.story'

import { expect, test } from '@playwright/test'

const STORY = 'components/Editor/Invitees/InviteesListSearch/Default'
const WARNING = 'List subscribers cannot accept invites.'

interface AutocompletionResult {
	name: string
	emails: string[]
}

/**
 * Answer the attendee autocompletion endpoint with the given contacts.
 *
 * @param page The test page
 * @param results Contacts to return
 */
async function mockContacts(page: Page, results: AutocompletionResult[]) {
	await page.route('**/v1/autocompletion/attendee', (route) => route.fulfill({
		json: results.map((result) => ({
			...result,
			lang: null,
			tzid: null,
			photo: null,
			source: 'contacts',
			type: 'individual',
		})),
	}))
}

/**
 * Type a query into the attendee search.
 *
 * @param page The test page
 * @param query Text to type
 */
async function search(page: Page, query: string) {
	await page.getByRole('combobox').click()
	await page.keyboard.type(query)
}

const contacts: AutocompletionResult[] = [
	{ name: 'Jane Doe', emails: ['jane@example.com'] },
	{ name: 'Calendar developers', emails: ['calendar-devel@lists.example.org'] },
	{ name: '', emails: ['announce@example.org'] },
]

test('warns about a typed mailing list address', async ({ mount, page }) => {
	await mockContacts(page, [])
	await mount<typeof Default>(STORY)

	await search(page, 'dev-list@example.org')

	const options = page.getByRole('option')
	await expect(options).toHaveCount(1)
	await expect(options).toContainText(WARNING)
	await expect(page.getByRole('listbox')).toHaveScreenshot()
})

test('warns only about contacts that look like mailing lists', async ({ mount, page }) => {
	await mockContacts(page, contacts)
	await mount<typeof Default>(STORY)

	await search(page, 'example')

	const options = page.getByRole('option')
	await expect(options).toHaveCount(3)
	await expect(options.filter({ hasText: 'Jane Doe' })).not.toContainText(WARNING)
	await expect(options.filter({ hasText: 'Calendar developers' })).toContainText(WARNING)
	await expect(options.filter({ hasText: 'announce@example.org' })).toContainText(WARNING)
	await expect(page.getByRole('listbox')).toHaveScreenshot()
})

test('keeps the mailing list warning readable in a narrow editor', async ({ mount, page }) => {
	await mockContacts(page, contacts)
	await mount<typeof Default>(STORY, { width: 300 })

	await search(page, 'example')

	await expect(page.getByRole('option')).toHaveCount(3)
	await expect(page.getByRole('listbox')).toHaveScreenshot()
})

test.describe('in dark mode', () => {
	test.use({ colorScheme: 'dark' })

	test('keeps the mailing list warning readable', async ({ mount, page }) => {
		await mockContacts(page, contacts)
		await mount<typeof Default>(STORY)

		await search(page, 'example')

		await expect(page.getByRole('option')).toHaveCount(3)
		await expect(page.getByRole('listbox')).toHaveScreenshot()
	})
})
