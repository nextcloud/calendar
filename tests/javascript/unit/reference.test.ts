/*!
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import type { NcCustomPickerRenderResult } from '@nextcloud/vue/functions/registerReference'

import { getCurrentUser } from '@nextcloud/auth'
import { destroyCustomPickerElement, isCustomPickerElementRegistered, renderCustomPickerElement, renderWidget } from '@nextcloud/vue/functions/registerReference'

const { pickerUnmounted } = vi.hoisted(() => ({ pickerUnmounted: vi.fn() }))

vi.mock('@nextcloud/auth', () => ({
	getCurrentUser: vi.fn(() => ({ uid: 'alice', displayName: 'Alice', isAdmin: false })),
	getRequestToken: () => 'token',
}))

vi.mock('@/views/CalendarReferencePicker.vue', () => ({
	default: {
		template: 'Picker',
		unmounted: pickerUnmounted,
	},
}))

vi.mock('@/views/Calendar.vue', () => ({
	default: {
		props: ['isWidget', 'isPublic', 'referenceToken', 'url'],
		template: '{{ url }}',
	},
}))

Object.assign(globalThis, { __webpack_nonce__: '', __webpack_public_path__: '' })
await import('@/reference.js')

/**
 * Renders a calendar widget
 *
 * @param richObject Its rich object
 * @param accessible Whether the viewer has access to the calendar
 */
async function render(richObject: Record<string, unknown>, accessible: boolean): Promise<HTMLElement> {
	const el = document.createElement('div')
	await renderWidget(el, {
		richObjectType: 'calendar_widget',
		richObject,
		accessible,
		interactive: true,
	} as unknown as Parameters<typeof renderWidget>[1])
	return el
}

describe('reference', () => {
	it('should show the calendar', async () => {
		const el = await render({ isPublic: false, url: '/remote.php/dav/calendars/alice/team/' }, true)

		expect(el.textContent).toBe('/remote.php/dav/calendars/alice/team/')
	})

	it('should tell that a calendar is not available', async () => {
		const el = await render({ isPublic: false }, false)

		expect(el.textContent).toContain('Calendar not available')
	})

	it('should show the calendar picker until it is destroyed', async () => {
		const el = document.createElement('div')

		const renderResult = await renderCustomPickerElement(el, { providerId: 'calendar', accessible: false } as unknown as Parameters<typeof renderCustomPickerElement>[1]) as unknown as NcCustomPickerRenderResult
		expect(el.textContent).toBe('Picker')

		destroyCustomPickerElement('calendar', el, renderResult)
		expect(pickerUnmounted).toHaveBeenCalledOnce()
		expect(el.textContent).toBe('')
	})

	it('should not offer the calendar picker to visitors', async () => {
		vi.mocked(getCurrentUser).mockReturnValue(null)
		vi.resetModules()
		window._registerCustomPickerElement = undefined
		window._vue_richtext_custom_picker_elements = undefined

		await import('@/reference.js')

		expect(isCustomPickerElementRegistered('calendar')).toBe(false)
	})
})
