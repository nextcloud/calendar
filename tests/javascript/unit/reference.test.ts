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

vi.mock('@/views/EventReferenceWidget.vue', () => ({
	default: {
		props: ['richObject'],
		template: '{{ richObject.url }}',
	},
}))

Object.assign(globalThis, { __webpack_nonce__: '', __webpack_public_path__: '' })
await import('@/reference.js')

/**
 * Renders a widget
 *
 * @param richObjectType The type of the widget
 * @param richObject Its rich object
 * @param options How the page shows it
 * @param options.accessible Whether the viewer has access to it
 */
async function render(richObjectType: string, richObject: Record<string, unknown>, { accessible = true } = {}): Promise<HTMLElement> {
	const el = document.createElement('div')
	await renderWidget(el, {
		richObjectType,
		richObject,
		accessible,
		interactive: true,
	} as unknown as Parameters<typeof renderWidget>[1])
	return el
}

describe('reference', () => {
	it.each(['calendar_widget', 'calendar_event'])('should only unmount the app of the %s widget that is destroyed', async (richObjectType) => {
		const kept = await render(richObjectType, { isPublic: false, url: '/kept' })
		const destroyed = await render(richObjectType, { isPublic: false, url: '/destroyed' })

		destroyWidget(richObjectType, destroyed)

		expect(destroyed.textContent).toBe('')
		expect(kept.textContent).toBe('/kept')
	})

	it('should tell that a calendar is not available', async () => {
		const el = await render('calendar_widget', { isPublic: false }, { accessible: false })
		expect(el.textContent).toContain('Calendar not available')

		destroyWidget('calendar_widget', el)

		expect(el.textContent).toBe('')
	})
})
