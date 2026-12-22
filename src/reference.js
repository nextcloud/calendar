import { getRequestToken } from '@nextcloud/auth'
import { translate, translatePlural } from '@nextcloud/l10n'
import { linkTo } from '@nextcloud/router'
/**
 * SPDX-FileCopyrightText: 2024 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
import { NcCustomPickerRenderResult, registerWidget } from '@nextcloud/vue/functions/registerReference'

import '@/styles/calendar.scss'

__webpack_nonce__ = btoa(getRequestToken())
__webpack_public_path__ = linkTo('calendar', 'js/') // eslint-disable-line

// The apps rendered into the elements of the widgets, as their destroy callbacks only get the element.
const apps = new WeakMap()

/**
 * Unmount the app rendered into the element of a destroyed widget.
 *
 * @param {HTMLElement} el The element of the widget
 */
function unmountApp(el) {
	apps.get(el)?.unmount()
	apps.delete(el)
}

registerWidget('calendar_widget', async (el, { richObject }) => {
	const { createApp } = await import('vue')
	const { default: Calendar } = await import('@/views/Calendar.vue')
	const { createPinia } = await import('pinia')

	const pinia = createPinia()

	const app = createApp(Calendar, {
		isWidget: true,
		isPublic: richObject.isPublic,
		referenceToken: richObject?.token,
		url: richObject.url,
	})

	app.use(pinia)
	app.config.globalProperties.$t = translate
	app.config.globalProperties.$n = translatePlural

	app.mixin({
		methods: {
			t: translate,
			n: translatePlural,
		},
	})

	const vueElement = app.mount(el)
	apps.set(el, app)
	return new NcCustomPickerRenderResult(vueElement.$el, vueElement)
}, unmountApp, true)

registerWidget('calendar_event', async (el, { richObject }) => {
	const { createApp } = await import('vue')
	const { default: EventReferenceWidget } = await import('@/views/EventReferenceWidget.vue')

	const app = createApp(EventReferenceWidget, {
		richObject,
	})
	app.mount(el)
	apps.set(el, app)
	return new NcCustomPickerRenderResult(el, app)
}, unmountApp)
