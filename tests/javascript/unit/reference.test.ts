/*!
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { destroyWidget, renderWidget } from '@nextcloud/vue/functions/registerReference'

vi.mock('@/views/Calendar.vue', () => ({
	default: {
		props: ['isWidget', 'isPublic', 'referenceToken', 'url'],
		template: '{{ url }}',
	},
}))

Object.assign(globalThis, { __webpack_nonce__: '', __webpack_public_path__: '' })
await import('@/reference.js')

/**
 * Renders a widget that shows the given address
 *
 * @param richObjectType The type of the widget
 * @param url The address in its rich object
 */
async function render(richObjectType: string, url: string): Promise<HTMLElement> {
	const el = document.createElement('div')
	await renderWidget(el, {
		richObjectType,
		richObject: { isPublic: false, url },
		accessible: true,
		interactive: true,
	} as unknown as Parameters<typeof renderWidget>[1])
	// @nextcloud/vue 9.14 doesn't return the promise of the render callback
	await vi.waitFor(() => expect(el.textContent).toBe(url))
	return el
}

describe('reference', () => {
	it.each(['calendar_widget'])('should only unmount the app of the %s widget that is destroyed', async (richObjectType) => {
		const kept = await render(richObjectType, '/kept')
		const destroyed = await render(richObjectType, '/destroyed')

		destroyWidget(richObjectType, destroyed)

		expect(destroyed.textContent).toBe('')
		expect(kept.textContent).toBe('/kept')
	})
})
