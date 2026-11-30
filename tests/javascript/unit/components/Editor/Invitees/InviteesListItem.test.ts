/*!
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import type { EventEditor } from '@nextcloud/calendar-integration'

import { registerEventEditorExtension } from '@nextcloud/calendar-integration'
import { NcActionButton, NcActionCheckbox, NcActionLink, NcActionRadio } from '@nextcloud/vue'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import AvatarParticipationStatus from '@/components/Editor/AvatarParticipationStatus.vue'
import InviteesListItem from '@/components/Editor/Invitees/InviteesListItem.vue'
import { getAttendee } from './fixtures.ts'
import { getAttendeeDetails } from '@/services/attendeeDetails.js'
import useCalendarObjectInstanceStore from '@/store/calendarObjectInstance.js'
import useEventEditorExtensionInstancesStore from '@/store/eventEditorExtensionInstances'
import { copyAttendeeToClipboard } from '@/utils/clipboard.ts'

vi.mock('@/services/attendeeDetails.js', () => ({
	getAttendeeDetails: vi.fn(),
}))

vi.mock('@/utils/clipboard.ts', () => ({
	copyAttendeeToClipboard: vi.fn(),
}))

/**
 * @param wrapper The mounted item
 * @param text Label of the action
 */
function actionButton(wrapper: ReturnType<typeof mount>, text: string) {
	return wrapper.findAllComponents(NcActionButton).find((button) => button.text() === text)!
}

describe('components/Editor/Invitees/InviteesListItem', () => {
	let store: ReturnType<typeof useCalendarObjectInstanceStore>

	/**
	 * Mounts the item with its actions rendered inline instead of in a popover menu
	 *
	 * @param props Props to override
	 */
	function mountItem(props = {}) {
		return mount(InviteesListItem, {
			props: {
				attendee: getAttendee('alice@example.com', { commonName: 'Alice' }),
				organizerDisplayName: 'Me',
				isReadOnly: false,
				isViewedByOrganizer: true,
				...props,
			},
			global: {
				stubs: {
					AvatarParticipationStatus: true,
					NcActions: { template: '<div><slot /></div>' },
				},
			},
		})
	}

	beforeEach(() => {
		setActivePinia(createPinia())
		store = useCalendarObjectInstanceStore()
		store.calendarObjectInstance = { isAllDay: false }
		vi.mocked(getAttendeeDetails).mockReset().mockResolvedValue({ timezone: 'Asia/Tokyo' })
	})

	it('shows the timezone of the attendee for timed events', async () => {
		const wrapper = mountItem()
		await flushPromises()

		expect(getAttendeeDetails).toHaveBeenCalledWith('mailto:alice@example.com')
		expect(wrapper.findComponent(AvatarParticipationStatus).props('timezone')).toBe('Asia/Tokyo')
	})

	it('follows switching the event between all-day and timed', async () => {
		store.calendarObjectInstance.isAllDay = true
		const wrapper = mountItem()
		await flushPromises()
		expect(getAttendeeDetails).not.toHaveBeenCalled()

		store.calendarObjectInstance.isAllDay = false
		await flushPromises()
		expect(wrapper.findComponent(AvatarParticipationStatus).props('timezone')).toBe('Asia/Tokyo')

		store.calendarObjectInstance.isAllDay = true
		await flushPromises()
		expect(wrapper.findComponent(AvatarParticipationStatus).props('timezone')).toBeNull()
	})

	it('changes the role of the attendee', () => {
		const changeAttendeesRole = vi.spyOn(store, 'changeAttendeesRole').mockImplementation(() => {})
		const wrapper = mountItem()

		wrapper.findAllComponents(NcActionRadio)[2].vm.$emit('update:modelValue', 'OPT-PARTICIPANT')

		expect(changeAttendeesRole).toHaveBeenCalledWith({ attendee: wrapper.props('attendee'), role: 'OPT-PARTICIPANT' })
	})

	it('emits removeAttendee for the attendee and for its members', () => {
		const member = getAttendee('bob@example.com')
		const wrapper = mountItem({ members: [member] })
		const memberItem = wrapper.findAllComponents(InviteesListItem).find((item) => item.props('attendee') === member)!

		actionButton(wrapper, 'Remove attendee').vm.$emit('click')
		actionButton(memberItem, 'Remove attendee').vm.$emit('click')

		expect(wrapper.emitted<[{ uri: string }]>('removeAttendee')!.map(([attendee]) => attendee.uri)).toEqual(['mailto:alice@example.com', 'mailto:bob@example.com'])
	})

	it('offers to email and copy the attendee', () => {
		const wrapper = mountItem()

		actionButton(wrapper, 'Copy name and email address').vm.$emit('click')

		expect(wrapper.getComponent(NcActionLink).props('href')).toBe('mailto:alice@example.com')
		expect(copyAttendeeToClipboard).toHaveBeenCalledWith('Alice', 'alice@example.com')
	})

	it('offers only contact actions to attendees who are not the organizer', () => {
		const wrapper = mountItem({ isViewedByOrganizer: false })

		expect(wrapper.findAllComponents(NcActionButton).map((button) => button.text())).toEqual(['Copy name and email address'])
		expect(wrapper.findAllComponents(NcActionRadio)).toHaveLength(0)
	})

	it('names groups with their member count', () => {
		const wrapper = mountItem({
			attendee: getAttendee('team@example.com', { commonName: 'Team' }, 'GROUP'),
			members: [getAttendee('bob@example.com'), getAttendee('carol@example.com')],
		})

		expect(wrapper.get('.attendee-display__name').text().replace(/\s+/g, ' ')).toBe('Team (2 members)')
		expect(wrapper.findAllComponents(NcActionButton)[0].text()).toBe('Remove group')
	})

	describe('checkboxes of event editor extensions', () => {
		let registrations: ReturnType<typeof registerEventEditorExtension>[] = []

		/**
		 * Register an extension adding attendee actions and set it up in an open editor.
		 *
		 * @param actions Options of the actions to add
		 */
		function setUpExtension(actions: Partial<Parameters<EventEditor['addAttendeeAction']>[0]>[]) {
			registrations.push(registerEventEditorExtension({
				app: 'test',
				name: 'test',
				setup({ editor }) {
					for (const action of actions) {
						editor.addAttendeeAction({ type: 'checkbox', label: 'Checkbox', onChange: () => {}, ...action })
					}
				},
			}))
			useEventEditorExtensionInstancesStore().setEventEditorState({
				calendarObject: { id: 'object', uid: 'uid', calendarId: 'calendar' },
				eventComponent: { getPropertyIterator: () => [], updatePropertyWithValue: vi.fn(), getFirstPropertyFirstValue: () => null },
				changeEditorProperty: vi.fn(),
				access: 'full',
				view: 'full',
			})
		}

		/**
		 * @param wrapper The mounted item
		 */
		function checkboxLabels(wrapper: ReturnType<typeof mountItem>) {
			return wrapper.findAllComponents(NcActionCheckbox).map((checkbox) => checkbox.text())
		}

		afterEach(() => {
			for (const registration of registrations) {
				registration.unregister()
			}
			registrations = []
		})

		it('shows them after "Request reply", sorted by their order', () => {
			setUpExtension([
				{ label: 'Late', order: 1 },
				{ label: 'Default' },
				{ label: 'Early', order: -1 },
			])

			const wrapper = mountItem()

			expect(checkboxLabels(wrapper)).toEqual(['Request reply', 'Early', 'Default', 'Late'])
		})

		it('shows only those whose filter returns `true` for the attendee', () => {
			const filter = vi.fn(({ uri }: { uri: string }) => uri.endsWith('@example.com'))
			setUpExtension([
				{ label: 'Shown', filter },
				{ label: 'Hidden', filter: () => false },
			])

			const wrapper = mountItem()

			expect(checkboxLabels(wrapper)).toEqual(['Request reply', 'Shown'])
			expect(filter).toHaveBeenCalledWith({ uri: 'mailto:alice@example.com' })
		})

		it('shows their default value', () => {
			setUpExtension([
				{ label: 'Checked', defaultValue: true },
				{ label: 'Unchecked' },
			])

			const wrapper = mountItem()
			const [, checked, unchecked] = wrapper.findAllComponents(NcActionCheckbox)

			expect(checked.props('modelValue')).toBe(true)
			expect(unchecked.props('modelValue')).toBe(false)
		})

		it('shows the changed value and calls the change callback', async () => {
			const onChange = vi.fn()
			setUpExtension([{ label: 'Checkbox', onChange }])

			const wrapper = mountItem()
			const checkbox = wrapper.findAllComponents(NcActionCheckbox)[1]
			await checkbox.vm.$emit('update:modelValue', true)

			expect(onChange).toHaveBeenCalledExactlyOnceWith({ attendee: { uri: 'mailto:alice@example.com' }, value: true })
			expect(checkbox.props('modelValue')).toBe(true)
		})

		it('does not show them for a group with members', () => {
			setUpExtension([{ label: 'Checkbox' }])

			const wrapper = mountItem({ members: [getAttendee('bob@example.com')] })

			// Only the checkbox of the member, which is listed with its own item.
			expect(checkboxLabels(wrapper)).toEqual(['Request reply', 'Checkbox'])
		})

		it.each([
			{ description: 'the event is read-only', props: { isReadOnly: true } },
			{ description: 'the user is not the organizer', props: { isViewedByOrganizer: false } },
		])('does not show them if $description', ({ props }) => {
			setUpExtension([{ label: 'Checkbox' }])

			const wrapper = mountItem(props)

			expect(checkboxLabels(wrapper)).toEqual([])
		})
	})
})
