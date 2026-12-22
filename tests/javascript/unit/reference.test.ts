/*!
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { renderWidget } from '@nextcloud/vue/functions/registerReference'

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
})
