/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import type { EventEditor, EventEditorExtension, EventEditorExtensionContext } from '@nextcloud/calendar-integration'

import { registerEventEditorExtension } from '@nextcloud/calendar-integration'
import { AttendeeProperty } from '@nextcloud/calendar-js'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import InviteesListItem from '@/components/Editor/Invitees/InviteesListItem.vue'
import { mapAttendeePropertyToAttendeeObject } from '@/models/attendee.js'
import useCalendarObjectInstanceStore from '@/store/calendarObjectInstance.js'
import useEventEditorExtensionInstancesStore from '@/store/eventEditorExtensionInstances'

vi.mock('@/services/attendeeDetails.js', () => ({
	getAttendeeDetails: vi.fn().mockResolvedValue({}),
}))

// The menu renders its actions only when opened, so it is replaced by one rendering them right away.
const ActionsStub = defineComponent({
	setup(_, { slots }) {
		return () => h('ul', slots.default?.())
	},
})

const ActionCheckboxStub = defineComponent({
	props: { modelValue: Boolean },
	emits: ['update:modelValue'],
	setup(props, { slots }) {
		return () => h('li', { class: 'action-checkbox', 'data-checked': String(props.modelValue) }, slots.default?.())
	},
})

let registrations: ReturnType<typeof registerEventEditorExtension>[]

/**
 * Register an extension adding attendee actions and set it up in an open editor.
 *
 * @param actions - Options of the actions to add
 */
function setUpExtension(actions: Partial<Parameters<EventEditor['addAttendeeAction']>[0]>[]) {
	const extension = {
		app: 'test',
		name: 'test',
		setup: ({ editor }: EventEditorExtensionContext) => {
			for (const action of actions) {
				editor.addAttendeeAction({ type: 'checkbox', label: 'Checkbox', onChange: () => {}, ...action })
			}
		},
	}
	registrations.push(registerEventEditorExtension(extension as EventEditorExtension))
	useEventEditorExtensionInstancesStore().setEventEditorState({
		calendarObject: { id: 'object', uid: 'uid', calendarId: 'calendar' },
		eventComponent: { updatePropertyWithValue: vi.fn(), getFirstPropertyFirstValue: vi.fn(() => null) },
		changeEditorProperty: vi.fn(),
		access: 'full',
		view: 'full',
	})
}

/**
 * Mount the item of an attendee.
 *
 * @param props - Props to override
 */
function mountItem(props: Record<string, unknown> = {}) {
	return mount(InviteesListItem, {
		props: {
			attendee: mapAttendeePropertyToAttendeeObject(AttendeeProperty.fromNameAndEMail('Jane', 'jane@example.com')),
			organizerDisplayName: 'Organizer',
			isReadOnly: false,
			isViewedByOrganizer: true,
			...props,
		},
		global: {
			stubs: {
				Actions: ActionsStub,
				ActionCheckbox: ActionCheckboxStub,
				ActionRadio: true,
				ActionButton: true,
				AvatarParticipationStatus: true,
				AttendeeDisplay: true,
			},
			mocks: {
				$t: (app: string, text: string) => text,
				$n: (app: string, singular: string) => singular,
			},
		},
	})
}

/**
 * Get the labels of the checkboxes in the menu of the attendee.
 *
 * @param wrapper - The mounted item
 */
function checkboxLabels(wrapper: ReturnType<typeof mountItem>) {
	return wrapper.findAll('.action-checkbox').map((checkbox) => checkbox.text())
}

describe('components/Editor/Invitees/InviteesListItem', () => {
	beforeEach(() => {
		registrations = []
		setActivePinia(createPinia())
		// All-day, so that the attendee does not look up its timezone.
		useCalendarObjectInstanceStore().calendarObjectInstance = { isAllDay: true }
	})

	afterEach(() => {
		for (const registration of registrations) {
			registration.unregister()
		}
	})

	describe('checkboxes of event editor extensions', () => {
		it('shows them after "Request reply", sorted by their order', () => {
			setUpExtension([
				{ label: 'Late', order: 1 },
				{ label: 'Default' },
				{ label: 'Early', order: -1 },
			])

			const wrapper = mountItem()
			const labels = checkboxLabels(wrapper)

			expect(labels).toEqual(['Request reply', 'Early', 'Default', 'Late'])
		})

		it('shows only those whose filter returns `true` for the attendee', () => {
			const filter = vi.fn(({ uri }: { uri: string }) => uri.endsWith('@example.com'))
			setUpExtension([
				{ label: 'Shown', filter },
				{ label: 'Hidden', filter: () => false },
			])

			const wrapper = mountItem()
			const labels = checkboxLabels(wrapper)

			expect(labels).toEqual(['Request reply', 'Shown'])
			expect(filter).toHaveBeenCalledWith({ uri: 'mailto:jane@example.com' })
		})

		it('shows their default value', () => {
			setUpExtension([
				{ label: 'Checked', defaultValue: true },
				{ label: 'Unchecked' },
			])

			const wrapper = mountItem()
			const [, checked, unchecked] = wrapper.findAll('.action-checkbox')

			expect(checked.attributes('data-checked')).toBe('true')
			expect(unchecked.attributes('data-checked')).toBe('false')
		})

		it('shows the changed value and calls the change callback', async () => {
			const onChange = vi.fn()
			setUpExtension([{ label: 'Checkbox', onChange }])

			const wrapper = mountItem()
			const checkbox = wrapper.findAllComponents(ActionCheckboxStub)[1]
			await checkbox.vm.$emit('update:modelValue', true)

			const attendee = { uri: 'mailto:jane@example.com' }
			expect(onChange).toHaveBeenCalledExactlyOnceWith({ attendee, value: true })
			expect(checkbox.attributes('data-checked')).toBe('true')
		})

		it('does not show them for a group with members', () => {
			setUpExtension([{ label: 'Checkbox' }])
			const memberProperty = AttendeeProperty.fromNameAndEMail('John', 'john@example.com')
			const member = mapAttendeePropertyToAttendeeObject(memberProperty)

			const wrapper = mountItem({ members: [member] })
			const labels = checkboxLabels(wrapper)

			// Only the checkbox of the member, which is listed with its own item.
			expect(labels).toEqual(['Request reply', 'Checkbox'])
		})

		it('does not show them if the event is read-only', () => {
			setUpExtension([{ label: 'Checkbox' }])

			const wrapper = mountItem({ isReadOnly: true })
			const labels = checkboxLabels(wrapper)

			expect(labels).toEqual([])
		})
	})
})
