/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { NcButton, NcDateTimePickerNative } from '@nextcloud/vue'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import RoomAvailabilityModal from '@/components/Editor/FreeBusy/RoomAvailabilityModal.vue'
import { createFullCalendarStub, getAttendee } from './fixtures.ts'
import freeBusyBlockedForAllEventSource from '@/fullcalendar/eventSources/freeBusyBlockedForAllEventSource.js'
import freeBusyFakeBlockingEventSource from '@/fullcalendar/eventSources/freeBusyFakeBlockingEventSource.js'
import freeBusyResourceEventSource from '@/fullcalendar/eventSources/freeBusyResourceEventSource.js'
import useSettingsStore from '@/store/settings.js'

const fullCalendar = vi.hoisted(() => ({ stub: null as unknown as ReturnType<typeof createFullCalendarStub> }))

vi.mock('@fullcalendar/vue3', () => ({
	get default() {
		return fullCalendar.stub.component
	},
}))
vi.mock('@/fullcalendar/eventSources/freeBusyResourceEventSource.js', () => ({ default: vi.fn(() => ({ id: 'resource' })) }))
vi.mock('@/fullcalendar/eventSources/freeBusyFakeBlockingEventSource.js', () => ({ default: vi.fn(() => ({ id: 'fake-blocking' })) }))
vi.mock('@/fullcalendar/eventSources/freeBusyBlockedForAllEventSource.js', () => ({ default: vi.fn(() => ({ id: 'blocked-for-all' })) }))

describe('components/Editor/FreeBusy/RoomAvailabilityModal', () => {
	const organizer = getAttendee('me@example.com', 'Me')
	const startDate = new Date(2026, 10, 19, 13, 0)
	const endDate = new Date(2026, 10, 19, 13, 30)

	/**
	 * Mounts the modal with its content rendered inline
	 *
	 * @param props Props to override
	 */
	function mountModal(props = {}) {
		return mount(RoomAvailabilityModal, {
			props: {
				show: true,
				startDate,
				endDate,
				organizer,
				rooms: [
					{ displayname: 'Room B', emailAddress: 'room-b@example.com', calendarUserType: 'ROOM' },
					{ displayname: null, emailAddress: 'room-a@example.com', calendarUserType: 'ROOM' },
				],
				...props,
			},
			global: {
				stubs: {
					NcModal: { name: 'NcModal', template: '<div><slot /></div>', emits: ['update:show'] },
					NcPopover: { template: '<div><slot name="trigger" /><slot /></div>' },
				},
			},
		})
	}

	/**
	 * Options passed to FullCalendar
	 *
	 * @param wrapper The mounted modal
	 */
	function calendarOptions(wrapper: ReturnType<typeof mountModal>) {
		return wrapper.findComponent(fullCalendar.stub.component).props('options')
	}

	/**
	 * Click a navigation button
	 *
	 * @param wrapper The mounted modal
	 * @param index Position of the button: today, previous, next
	 */
	async function clickNavigation(wrapper: ReturnType<typeof mountModal>, index: number) {
		await wrapper.findAllComponents(NcButton)[index].trigger('click')
	}

	beforeEach(() => {
		fullCalendar.stub = createFullCalendarStub()
		setActivePinia(createPinia())
		useSettingsStore().timezone = 'Europe/Amsterdam'
		vi.mocked(freeBusyResourceEventSource).mockClear()
		vi.mocked(freeBusyFakeBlockingEventSource).mockClear()
		vi.mocked(freeBusyBlockedForAllEventSource).mockClear()
	})

	it('shows the rooms as resources, sorted by address', () => {
		const wrapper = mountModal()

		expect(calendarOptions(wrapper).resources).toEqual([
			{ id: 'mailto:room-a@example.com', title: 'room-a@example.com' },
			{ id: 'mailto:room-b@example.com', title: 'Room B' },
		])
	})

	it('shows the day of the event in the timezone of the user', () => {
		const options = calendarOptions(mountModal())

		expect(options.initialView).toBe('resourceTimelineDay')
		expect(options.initialDate).toBe(startDate)
		expect(options.timeZone).toBe('Europe/Amsterdam')
	})

	it('loads the free/busy of the rooms around the event', () => {
		const wrapper = mountModal()
		const resources = calendarOptions(wrapper).resources

		expect(calendarOptions(wrapper).eventSources).toEqual([{ id: 'resource' }, { id: 'fake-blocking' }, { id: 'blocked-for-all' }])
		const [id, organizerProperty, roomProperties] = vi.mocked(freeBusyResourceEventSource).mock.calls[0]
		expect(organizerProperty).toBe(organizer.attendeeProperty)
		expect(roomProperties.map((property: { email: string }) => property.email)).toEqual(['mailto:room-b@example.com', 'mailto:room-a@example.com'])
		expect(freeBusyFakeBlockingEventSource).toHaveBeenCalledWith(id, resources, startDate, endDate)
		expect(freeBusyBlockedForAllEventSource).toHaveBeenCalledWith(organizer.attendeeProperty, roomProperties, resources)
	})

	it('navigates and scrolls to an hour before the current time', async () => {
		fullCalendar.stub.api.getDate.mockReturnValue(new Date(2026, 10, 20, 9, 0))
		const wrapper = mountModal()

		await clickNavigation(wrapper, 2)
		expect(fullCalendar.stub.api.next).toHaveBeenCalled()
		expect(fullCalendar.stub.api.scrollToTime).toHaveBeenLastCalledWith('08:00')
		expect(wrapper.findComponent(NcDateTimePickerNative).props('modelValue')).toEqual(new Date(2026, 10, 20, 9, 0))

		await clickNavigation(wrapper, 1)
		expect(fullCalendar.stub.api.prev).toHaveBeenCalled()

		await clickNavigation(wrapper, 0)
		expect(fullCalendar.stub.api.today).toHaveBeenCalled()
	})

	it('scrolls to ten o\'clock on a date at midnight', async () => {
		fullCalendar.stub.api.getDate.mockReturnValue(new Date(2026, 10, 20))
		const wrapper = mountModal()

		await clickNavigation(wrapper, 0)

		expect(fullCalendar.stub.api.scrollToTime).toHaveBeenCalledWith('10:00:00')
	})

	it('goes to the picked date', async () => {
		const wrapper = mountModal()
		const picker = wrapper.findComponent(NcDateTimePickerNative)

		picker.vm.$emit('update:modelValue', null)
		await flushPromises()
		expect(fullCalendar.stub.api.gotoDate).not.toHaveBeenCalled()
		expect(fullCalendar.stub.api.scrollToTime).not.toHaveBeenCalled()

		picker.vm.$emit('update:modelValue', new Date(2026, 11, 1))
		await flushPromises()
		expect(fullCalendar.stub.api.gotoDate).toHaveBeenCalledWith(new Date(2026, 11, 1))
	})

	it('shows a legend of the free/busy colors', () => {
		const labels = mountModal().findAll('.freebusy-caption-item').map((item) => item.text())

		expect(labels).toEqual(['Free', 'Busy (tentative)', 'Busy', 'Out of office', 'Unknown'])
	})

	it('emits when it is closed', () => {
		const wrapper = mountModal()

		wrapper.findComponent({ name: 'NcModal' }).vm.$emit('update:show', false)

		expect(wrapper.emitted('update:show')).toEqual([[false]])
	})
})
