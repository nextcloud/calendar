/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import type { EventEditorExtension } from '@nextcloud/calendar-integration'
import type { AttendeeInfo, EditorAttendee, ExtensionAttendeeCheckbox } from '@/services/eventEditorExtensions/attendeeActions'

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { reactive } from 'vue'
import {
	changeAttendeeCheckboxValue,
	getAttendeeCheckboxValue,
	isAttendeeActionShown,
	toAttendeeInfo,
} from '@/services/eventEditorExtensions/attendeeActions'
import logger from '@/utils/logger.js'

vi.mock('@/utils/logger.js', () => ({
	default: { error: vi.fn(), warn: vi.fn(), info: vi.fn(), debug: vi.fn() },
}))

/**
 * Create an attendee as kept by the editor.
 *
 * @param overrides - Properties to override
 */
function createAttendee(overrides: Partial<EditorAttendee> = {}): EditorAttendee {
	return {
		uri: 'mailto:jane@example.com',
		...overrides,
	}
}

/**
 * Create a checkbox of an extension.
 *
 * @param overrides - Properties to override
 */
function createCheckbox(overrides: Partial<ExtensionAttendeeCheckbox> = {}): ExtensionAttendeeCheckbox {
	return {
		id: 0,
		type: 'checkbox',
		extension: { app: 'test', name: 'test', setup: () => {} } as EventEditorExtension,
		label: 'Checkbox',
		order: 0,
		defaultValue: false,
		filter: null,
		onChange: vi.fn(),
		values: reactive(new Map()),
		...overrides,
	}
}

const jane: AttendeeInfo = toAttendeeInfo(createAttendee())

describe('services/eventEditorExtensions/attendeeActions', () => {
	beforeEach(() => {
		vi.clearAllMocks()
	})

	describe('toAttendeeInfo', () => {
		it('maps the attendee', () => {
			const attendee = createAttendee()

			const info = toAttendeeInfo(attendee)

			expect(info).toEqual({ uri: 'mailto:jane@example.com' })
		})

		it('maps a missing address', () => {
			const attendee = createAttendee({ uri: null })

			const info = toAttendeeInfo(attendee)

			expect(info).toEqual({ uri: '' })
		})
	})

	describe('isAttendeeActionShown', () => {
		it('shows an action without filter', () => {
			const checkbox = createCheckbox()

			const isShown = isAttendeeActionShown(checkbox, jane)

			expect(isShown).toBe(true)
		})

		it.each([true, false])('shows the action if the filter returns %s', (result) => {
			const filter = vi.fn(() => result)
			const checkbox = createCheckbox({ filter })

			const isShown = isAttendeeActionShown(checkbox, jane)

			expect(isShown).toBe(result)
			expect(filter).toHaveBeenCalledExactlyOnceWith(jane)
		})

		it('does not show the action if the filter returns a truthy value that is not `true`', () => {
			const filter = (() => 'yes') as unknown as () => boolean
			const checkbox = createCheckbox({ filter })

			const isShown = isAttendeeActionShown(checkbox, jane)

			expect(isShown).toBe(false)
		})

		it('does not show the action and logs an error if the filter throws', () => {
			const filter = () => {
				throw new Error('filter failed')
			}
			const checkbox = createCheckbox({ filter })

			const isShown = isAttendeeActionShown(checkbox, jane)

			expect(isShown).toBe(false)
			expect(logger.error).toHaveBeenCalled()
		})

		it('passes a copy of the attendee to the filter', () => {
			const attendee = toAttendeeInfo(createAttendee())
			const filter = (info: AttendeeInfo) => {
				info.uri = 'mailto:changed@example.com'
				return true
			}
			const checkbox = createCheckbox({ filter })

			isAttendeeActionShown(checkbox, attendee)

			expect(attendee.uri).toBe('mailto:jane@example.com')
		})
	})

	describe('checkbox values', () => {
		it.each([true, false])('uses the default value %s before the user changes it', (defaultValue) => {
			const checkbox = createCheckbox({ defaultValue })

			const value = getAttendeeCheckboxValue(checkbox, jane)

			expect(value).toBe(defaultValue)
		})

		it('keeps the changed value per attendee and calls the change callback', () => {
			const checkbox = createCheckbox({ defaultValue: false })
			const john = toAttendeeInfo(createAttendee({ uri: 'mailto:john@example.com' }))

			changeAttendeeCheckboxValue(checkbox, jane, true)
			const janeValue = getAttendeeCheckboxValue(checkbox, jane)
			const johnValue = getAttendeeCheckboxValue(checkbox, john)

			expect(janeValue).toBe(true)
			expect(johnValue).toBe(false)
			expect(checkbox.onChange).toHaveBeenCalledExactlyOnceWith({ attendee: jane, value: true })
		})

		it('keeps the changed value and logs an error if the change callback throws', () => {
			const onChange = () => {
				throw new Error('onChange failed')
			}
			const checkbox = createCheckbox({ onChange })

			const change = () => changeAttendeeCheckboxValue(checkbox, jane, true)

			expect(change).not.toThrow()
			const value = getAttendeeCheckboxValue(checkbox, jane)
			expect(value).toBe(true)
			expect(logger.error).toHaveBeenCalled()
		})
	})
})
