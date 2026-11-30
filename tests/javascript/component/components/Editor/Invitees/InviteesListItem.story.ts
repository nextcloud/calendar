/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import type { App } from 'vue'

import { registerEventEditorExtension } from '@nextcloud/calendar-integration'
import { AttendeeProperty } from '@nextcloud/calendar-js'
import { translate, translatePlural } from '@nextcloud/l10n'
import { createPinia } from 'pinia'
import { createApp, defineComponent, h, onBeforeUnmount, onMounted, ref } from 'vue'
import InviteesListItem from '@/components/Editor/Invitees/InviteesListItem.vue'
import { mapAttendeePropertyToAttendeeObject } from '@/models/attendee.js'
import useCalendarObjectInstanceStore from '@/store/calendarObjectInstance.js'
import useEventEditorExtensionInstancesStore from '@/store/eventEditorExtensionInstances'

/**
 * An attendee in the editor, with checkboxes of an event editor extension in its menu,
 * one checked by default and one not.
 * The story renders its own app, as the attendee needs the stores of the editor.
 */
export const WithExtensionCheckboxes = defineComponent({
	setup() {
		const container = ref<HTMLElement | null>(null)
		let app: App | undefined
		let registration: ReturnType<typeof registerEventEditorExtension> | undefined

		onMounted(() => {
			registration = registerEventEditorExtension({
				app: 'calendar_component_tests',
				name: 'attendee-checkboxes',
				setup({ editor }) {
					editor.addAttendeeAction({
						type: 'checkbox',
						label: 'Send agenda',
						defaultValue: true,
						onChange: () => {},
					})
					editor.addAttendeeAction({
						type: 'checkbox',
						label: 'Add as co-host',
						onChange: () => {},
					})
				},
			})

			app = createApp({
				render: () => h(InviteesListItem, {
					attendee: mapAttendeePropertyToAttendeeObject(AttendeeProperty.fromNameAndEMail('Jane Doe', 'jane@example.com')),
					organizerDisplayName: 'Organizer',
					isReadOnly: false,
					isViewedByOrganizer: true,
				}),
			})
			app.config.globalProperties.$t = translate
			app.config.globalProperties.$n = translatePlural
			app.config.globalProperties.t = translate
			app.config.globalProperties.n = translatePlural
			const pinia = createPinia()
			app.use(pinia)

			// All-day, so that the attendee does not look up its timezone on the server.
			useCalendarObjectInstanceStore(pinia).calendarObjectInstance = { isAllDay: true }
			useEventEditorExtensionInstancesStore(pinia).setEventEditorState({
				calendarObject: { id: 'object', uid: 'uid', calendarId: 'calendar' },
				eventComponent: { updatePropertyWithValue: () => {}, getFirstPropertyFirstValue: () => null },
				changeEditorProperty: () => {},
				access: 'full',
				view: 'full',
			})

			app.mount(container.value!)
		})

		onBeforeUnmount(() => {
			app?.unmount()
			registration?.unregister()
		})

		return () => h('div', { ref: container, style: { width: '400px' } })
	},
})
