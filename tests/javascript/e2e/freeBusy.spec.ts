/**
 * SPDX-FileCopyrightText: 2025 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { expect } from '@playwright/test'
import { test } from './support/fixtures.ts'

test('removing last attendee closes dialog', async ({ page, calendarPage, provisioning }) => {
	await provisioning.createUser({ displayName: 'UserA', email: 'userA@example.com' })
	const simpleEditor = await calendarPage.createNewEvent()
	await simpleEditor.addAttendee('UserA')
	const detailedEditor = await simpleEditor.openDetailedEditor()
	const freeBusyDialog = await detailedEditor.openFreeBusyDialog()

	await freeBusyDialog.removeUser('UserA')

	await expect(freeBusyDialog.locator).toBeHidden()
	const warning = page.getByText('Please add at least one attendee to use the "Find a time" feature.')
	await expect(warning).toBeVisible()
})

test('applies picked slot in simple editor', async ({ calendarPage, provisioning }) => {
	await provisioning.createUser({ displayName: 'UserA', email: 'userA@example.com' })
	const simpleEditor = await calendarPage.createNewEvent()
	await simpleEditor.addAttendee('UserA')
	const startTime = simpleEditor.locator.getByRole('textbox', { name: 'Start time' })
	const initialStartTime = await startTime.inputValue()
	const freeBusyDialog = await simpleEditor.openFreeBusyDialog()

	await freeBusyDialog.selectLastSuggestion()
	const pickedTime = await freeBusyDialog.locator.locator('.modal__content__footer__content p').last().textContent()
	await freeBusyDialog.done()

	await expect(freeBusyDialog.locator).toBeHidden()
	await expect(simpleEditor.locator).toBeVisible()
	const pickedStartTime = pickedTime!.split(' - ')[0].trim()
	expect(pickedStartTime).not.toBe(initialStartTime)
	await expect(startTime).toHaveValue(pickedStartTime)
})
