import { getCurrentUser, getRequestToken } from '@nextcloud/auth'
import { translate, translatePlural } from '@nextcloud/l10n'
import { linkTo } from '@nextcloud/router'
/**
 * SPDX-FileCopyrightText: 2024 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
import { NcCustomPickerRenderResult, registerCustomPickerElement, registerWidget } from '@nextcloud/vue/functions/registerReference'

import '@/styles/calendar.scss'

__webpack_nonce__ = btoa(getRequestToken())
__webpack_public_path__ = linkTo('calendar', 'js/') // eslint-disable-line

registerWidget('calendar_widget', async (el, { richObject, accessible = true }) => {
	const [{ createApp }, { createPinia }, { default: component }] = await Promise.all([
		import('vue'),
		import('pinia'),
		accessible ? import('@/views/Calendar.vue') : import('@/components/EmptyCalendar.vue'),
	])

	const app = createApp(component, accessible
		? {
				isWidget: true,
				isPublic: richObject.isPublic,
				referenceToken: richObject.token,
				url: richObject.url,
			}
		: { isWidget: true })

	app.use(createPinia())
	app.config.globalProperties.$t = translate
	app.config.globalProperties.$n = translatePlural

	app.mixin({
		methods: {
			t: translate,
			n: translatePlural,
		},
	})

	const vueElement = app.mount(el)
	return new NcCustomPickerRenderResult(vueElement.$el, vueElement)
}, (el, renderResult) => {
	renderResult.object.$destroy()
}, true)

registerWidget('calendar_event', async (el, { richObject }) => {
	const { createApp } = await import('vue')
	const { default: EventReferenceWidget } = await import('@/views/EventReferenceWidget.vue')

	const app = createApp(EventReferenceWidget, {
		richObject,
	})
	app.mount(el)
	return new NcCustomPickerRenderResult(el, app)
}, (el, renderResult) => {
	renderResult.object.unmount()
})

// Visitors of public pages have no calendars to pick
if (getCurrentUser()) {
	registerCustomPickerElement('calendar', async (el) => {
		const [{ createApp }, { createPinia }, { default: CalendarReferencePicker }] = await Promise.all([
			import('vue'),
			import('pinia'),
			import('@/views/CalendarReferencePicker.vue'),
		])

		const app = createApp(CalendarReferencePicker)
		app.use(createPinia())
		app.mount(el)
		return new NcCustomPickerRenderResult(el, app)
	}, (el, renderResult) => {
		renderResult.object.unmount()
	}, 'normal')
}
