/*!
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import type { EventEditor } from '@nextcloud/calendar-integration'
import type { App, PropType } from 'vue'

import { registerEventEditorExtension } from '@nextcloud/calendar-integration'
import { translate, translatePlural } from '@nextcloud/l10n'
import { createPinia } from 'pinia'
import { createApp, defineComponent, h, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import EditFull from '@/views/EditFull.vue'
import EditSimple from '@/views/EditSimple.vue'
import { getDefaultCalendarObject } from '@/models/calendar.js'
import { EXTENSION_FIELD_PLACEMENTS } from '@/services/eventEditorExtensions/instance'
import useCalendarObjectInstanceStore from '@/store/calendarObjectInstance.js'
import useCalendarObjectsStore from '@/store/calendarObjects.js'
import useCalendarsStore from '@/store/calendars.js'
import useSettingsStore from '@/store/settings.js'

import '@/styles/editor.scss'

registerEventEditorExtension({
	app: 'calendar_component_tests',
	name: 'field',
	setup({ editor }) {
		for (const placement of EXTENSION_FIELD_PLACEMENTS) {
			// The border shows in screenshots how the editor lays out the field.
			const field = document.createElement('div')
			field.textContent = `Field placed at ${placement}`
			field.style.border = '1px solid blue'

			editor.addCustomField({ element: field, placement })
		}
	},
})

const CALENDAR_ID = 'calendar'
const OBJECT_ID = 'object'
const START = Date.UTC(2026, 0, 15, 10) / 1000
const END = START + 60 * 60

/**
 * Set up an app with the stores and the router the editors need,
 * like `main.js` and `Calendar.vue` do for the calendar app.
 *
 * @param isReadOnly Whether the calendar of the event is read-only
 */
async function createEditorApp(isReadOnly: boolean): Promise<App> {
	const app = createApp({ render: () => h(RouterView) })
	app.config.globalProperties.$t = translate
	app.config.globalProperties.$n = translatePlural
	app.config.globalProperties.t = translate
	app.config.globalProperties.n = translatePlural

	const pinia = createPinia()
	app.use(pinia)

	const settingsStore = useSettingsStore(pinia)
	settingsStore.timezone = 'UTC'
	settingsStore.initializeCalendarJsConfig()

	const calendarsStore = useCalendarsStore(pinia)
	calendarsStore.addCalendarMutation({
		calendar: getDefaultCalendarObject({
			id: CALENDAR_ID,
			displayName: 'Calendar',
			canCreateObject: true,
			canModifyObject: true,
			canDeleteObject: true,
		}),
	})
	calendarsStore.initialCalendarsLoaded = true

	if (isReadOnly) {
		// New events are only created in writable calendars,
		// so withdraw the permissions once the editor has loaded its event.
		const calendarObjectInstanceStore = useCalendarObjectInstanceStore(pinia)
		watch(() => calendarObjectInstanceStore.calendarObject, () => {
			Object.assign(calendarsStore.getCalendarById(CALENDAR_ID), {
				canCreateObject: false,
				canModifyObject: false,
				canDeleteObject: false,
			})
		}, { once: true, flush: 'sync' })
	}

	// An event as if it was loaded from the server.
	const calendarObjectsStore = useCalendarObjectsStore(pinia)
	const calendarObject = await calendarObjectsStore.createNewEvent({
		start: START,
		end: END,
		timezoneId: 'UTC',
		isAllDay: false,
		calendarId: CALENDAR_ID,
	})
	const eventComponent = calendarObject.calendarComponent.getFirstComponent('VEVENT')
	eventComponent.title = 'Event'
	eventComponent.location = 'Meeting room'
	eventComponent.undirtify()
	calendarObject.id = OBJECT_ID
	calendarObject.dav = { url: `/remote.php/dav/calendars/user/calendar/${OBJECT_ID}.ics` }
	calendarObject.existsOnServer = true
	calendarObjectsStore.appendCalendarObjectMutation({ calendarObject })

	const router = createRouter({
		history: createMemoryHistory(),
		routes: [
			{ path: '/', component: { render: () => null } },
			{ path: '/new/popover/:allDay/:dtstart/:dtend', name: 'NewPopoverView', component: EditSimple },
			{ path: '/edit/popover/:object/:recurrenceId', name: 'EditPopoverView', component: EditSimple },
			{ path: '/edit/full/:object/:recurrenceId', name: 'EditFullView', component: EditFull },
		],
	})
	app.use(router)

	return app
}

/**
 * Get the route to open the editor at.
 *
 * @param view How the editor is shown
 */
function getEditorRoute(view: EventEditor['view']): string {
	const existingEvent = `${OBJECT_ID}/${START}`
	switch (view) {
		case 'preview':
			return `/edit/popover/${existingEvent}`
		case 'simple':
			// Existing events open in the preview, and the simple view only shows them after clicking "Edit",
			// which a read-only calendar does not offer. A new event shows the simple view right away,
			// and becomes read-only once its calendar is.
			return `/new/popover/0/${START}/${END}`
		case 'full':
			return `/edit/full/${existingEvent}`
	}
}

/**
 * The editor with the field of an event editor extension.
 * Both editors render outside the story, the popover is appended to the body and the full editor is a modal.
 */
export const Default = defineComponent({
	props: {
		view: {
			type: String as PropType<EventEditor['view']>,
			required: true,
		},
		isReadOnly: {
			type: Boolean,
			default: false,
		},
	},

	setup(props) {
		const container = ref<HTMLElement | null>(null)
		let app: App | undefined

		onMounted(async () => {
			app = await createEditorApp(props.isReadOnly)
			const router = app.config.globalProperties.$router
			await router.push(getEditorRoute(props.view))
			app.mount(container.value!)
		})

		onBeforeUnmount(() => {
			app?.unmount()
		})

		return () => h('div', { ref: container })
	},
})
