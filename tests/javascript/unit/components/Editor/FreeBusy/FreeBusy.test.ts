/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { NcActionButton, NcButton, NcListItemIcon, NcSelect } from '@nextcloud/vue'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { ref } from 'vue'
import FreeBusy from '@/components/Editor/FreeBusy/FreeBusy.vue'
import InviteesListSearch from '@/components/Editor/Invitees/InviteesListSearch.vue'
import { createFullCalendarStub, getAttendee } from './fixtures.ts'
import { adjustAttendeeTime, getAttendeeDetails } from '@/services/attendeeDetails'
import { getBusySlots, getFirstFreeSlot } from '@/services/freeBusySlotService.js'
import useCalendarsStore from '@/store/calendars.js'
import usePrincipalsStore from '@/store/principals.js'
import useSettingsStore from '@/store/settings.js'

import 'moment/locale/en-gb'
import 'moment/locale/nl'

const fullCalendar = vi.hoisted(() => ({ stub: null as unknown as ReturnType<typeof createFullCalendarStub> }))
const isMobile = ref(false)

vi.mock('@nextcloud/vue/composables/useIsMobile', () => ({ useIsMobile: () => isMobile }))

vi.mock('@fullcalendar/vue3', () => ({
	get default() {
		return fullCalendar.stub.component
	},
}))
vi.mock('@/services/freeBusySlotService.js', () => ({
	getBusySlots: vi.fn(),
	getFirstFreeSlot: vi.fn(),
}))
vi.mock('@/services/attendeeDetails', () => ({
	getAttendeeDetails: vi.fn(),
	adjustAttendeeTime: vi.fn(),
}))
vi.mock('@/fullcalendar/eventSources/freeBusyEventSource.js', () => ({
	default: (id: string, loadBusySlots: (start: Date, end: Date) => Promise<unknown>) => ({ loadBusySlots }),
}))

describe('components/Editor/FreeBusy/FreeBusy', () => {
	const organizer = getAttendee('me@example.com', 'Me', 'CHAIR')
	let settingsStore: ReturnType<typeof useSettingsStore>

	/**
	 * Mounts the dialog with its modal rendered inline
	 *
	 * @param props Props to override
	 */
	function mountFreeBusy(props = {}) {
		return mount(FreeBusy, {
			props: {
				organizer,
				attendees: [getAttendee('alice@example.com', 'Alice')],
				startDate: new Date(2026, 10, 19, 13, 0),
				endDate: new Date(2026, 10, 19, 13, 30),
				...props,
			},
			global: {
				stubs: {
					NcModal: { name: 'NcModal', template: '<div><slot /></div>', emits: ['close'] },
					InviteesListSearch: true,
					NcActions: { template: '<div><slot /></div>' },
				},
			},
		})
	}

	/**
	 * Options passed to FullCalendar
	 *
	 * @param wrapper The mounted dialog
	 */
	function calendarOptions(wrapper: ReturnType<typeof mountFreeBusy>) {
		return wrapper.findComponent(fullCalendar.stub.component).props('options')
	}

	/**
	 * Date and time of the selected slot, as shown in the footer
	 *
	 * @param wrapper The mounted dialog
	 */
	function footer(wrapper: ReturnType<typeof mountFreeBusy>): string {
		return wrapper.findAll('.modal__content__footer__content p').map((paragraph) => paragraph.text()).join(' ')
	}

	beforeEach(() => {
		fullCalendar.stub = createFullCalendarStub()
		isMobile.value = false
		setActivePinia(createPinia())
		settingsStore = useSettingsStore()
		settingsStore.timezone = 'Europe/Amsterdam'
		settingsStore.momentLocale = 'en-gb'
		useCalendarsStore().calendars = [{ url: '/remote.php/dav/calendars/me/personal/', color: '#ff0000' }]

		vi.mocked(getBusySlots).mockReset().mockResolvedValue({ events: [] })
		vi.mocked(getFirstFreeSlot).mockReset().mockReturnValue([])
		vi.mocked(getAttendeeDetails).mockReset().mockResolvedValue({ timezone: 'Asia/Tokyo' })
		vi.mocked(adjustAttendeeTime).mockReset().mockReturnValue('21:00')
	})

	it('formats the time range with a 24-hour clock for a 24-hour locale', () => {
		expect(footer(mountFreeBusy())).toContain('13:00 - 13:30 Europe-Amsterdam')
	})

	it('formats the time range with a 12-hour clock for a 12-hour locale', () => {
		settingsStore.momentLocale = 'en'

		expect(footer(mountFreeBusy())).toContain('1:00 PM - 1:30 PM')
	})

	it('formats the date in the order of the locale', () => {
		expect(footer(mountFreeBusy())).toContain('Thursday, 19 November 2026')

		settingsStore.momentLocale = 'en'
		expect(footer(mountFreeBusy())).toContain('Thursday, November 19, 2026')

		settingsStore.momentLocale = 'nl'
		expect(footer(mountFreeBusy())).toContain('donderdag, 19 november 2026')
	})

	it('formats both dates of a multi-day range in the order of the locale', () => {
		const wrapper = mountFreeBusy({ endDate: new Date(2026, 10, 20, 9, 0) })

		expect(footer(wrapper)).toContain('Thursday, 19 November 2026 - Friday, 20 November 2026')
	})

	it('suggests free slots formatted in the locale', async () => {
		vi.mocked(getFirstFreeSlot).mockReturnValue([{ start: new Date(2026, 10, 20, 15, 0), end: new Date(2026, 10, 20, 15, 30) }])

		const wrapper = mountFreeBusy()
		await flushPromises()

		expect(getFirstFreeSlot).toHaveBeenCalledWith(new Date(2026, 10, 19, 13, 0), new Date(2026, 10, 19, 13, 30), [])
		expect(wrapper.findComponent(NcSelect).props('options')[0].displayStart).toBe('20 Nov 2026 15:00')
	})

	it('loads the busy slots for the calendar and the suggestions in one request', async () => {
		const wrapper = mountFreeBusy()
		await calendarOptions(wrapper).eventSources[0].loadBusySlots(new Date(2026, 10, 16), new Date(2026, 10, 23))
		await flushPromises()

		expect(getBusySlots).toHaveBeenCalledTimes(1)
		expect(getBusySlots).toHaveBeenCalledWith(
			organizer.attendeeProperty,
			[
				{ email: 'mailto:alice@example.com', commonName: 'Alice', userType: 'INDIVIDUAL' },
				expect.objectContaining({ email: 'mailto:me@example.com', commonName: 'Me' }),
			],
			new Date(2026, 10, 16),
			new Date(2026, 11, 1),
			'Europe/Amsterdam',
			false,
		)
	})

	it('suggests only slots within eight days of the selected slot', async () => {
		vi.mocked(getBusySlots).mockResolvedValue({
			events: [
				{ start: new Date(2026, 10, 20, 9, 0), end: new Date(2026, 10, 20, 10, 0) },
				{ start: new Date(2026, 10, 28, 9, 0), end: new Date(2026, 10, 28, 10, 0) },
			],
		})

		mountFreeBusy()
		await flushPromises()

		expect(getFirstFreeSlot).toHaveBeenCalledWith(expect.anything(), expect.anything(), [
			{ start: new Date(2026, 10, 20, 9, 0), end: new Date(2026, 10, 20, 10, 0) },
		])
	})

	it('loads the busy slots again after a failed request', async () => {
		vi.mocked(getBusySlots).mockResolvedValueOnce({ error: new Error('Network error') })
		const wrapper = mountFreeBusy()
		await flushPromises()

		await calendarOptions(wrapper).eventSources[0].loadBusySlots(new Date(2026, 10, 16), new Date(2026, 10, 23))

		expect(getBusySlots).toHaveBeenCalledTimes(2)
	})

	it('refreshes the suggestions without a request when another slot of the week is selected', async () => {
		const wrapper = mountFreeBusy()
		await flushPromises()
		vi.mocked(getBusySlots).mockClear()

		calendarOptions(wrapper).select({ start: new Date(2026, 10, 20, 9, 0), end: new Date(2026, 10, 20, 10, 0), allDay: false })
		await flushPromises()

		expect(getBusySlots).not.toHaveBeenCalled()
		expect(getFirstFreeSlot).toHaveBeenLastCalledWith(new Date(2026, 10, 20, 9, 0), new Date(2026, 10, 20, 10, 0), [])
	})

	it('suggests nothing for a slot spanning multiple days', async () => {
		mountFreeBusy({ endDate: new Date(2026, 10, 20, 9, 0) })
		await flushPromises()

		expect(getBusySlots).not.toHaveBeenCalled()
	})

	it('hides the suggestions when finding a time is disabled', () => {
		expect(mountFreeBusy({ disableFindTime: true }).findComponent(NcSelect).exists()).toBe(false)
	})

	it('marks the selected slot in the calendar', () => {
		mountFreeBusy()

		expect(fullCalendar.stub.api.addEvent).toHaveBeenCalledWith(expect.objectContaining({
			id: 'selected-event-slot',
			start: new Date(2026, 10, 19, 13, 0),
			end: new Date(2026, 10, 19, 13, 30),
			editable: true,
			allDay: false,
		}))
	})

	it('extends an all-day slot to the next day', () => {
		mountFreeBusy({ allDay: true, startDate: new Date(2026, 10, 19), endDate: new Date(2026, 10, 19) })

		expect(fullCalendar.stub.api.addEvent).toHaveBeenCalledWith(expect.objectContaining({
			start: new Date(2026, 10, 19),
			end: new Date(2026, 10, 20),
			allDay: true,
		}))
	})

	it('loads the free/busy of the organizer and all attendees in one event source', () => {
		const wrapper = mountFreeBusy()

		expect(calendarOptions(wrapper).eventSources).toHaveLength(1)
		expect(calendarOptions(wrapper).timeZone).toBe('Europe/Amsterdam')
	})

	it('shows a day instead of a week for many attendees', async () => {
		const attendees = ['a', 'b', 'c', 'd', 'e'].map((name) => getAttendee(`${name}@example.com`, name))

		mountFreeBusy({ attendees })
		await flushPromises()

		expect(fullCalendar.stub.api.changeView).toHaveBeenCalledWith('timeGridDay')
	})

	it('shows a day instead of a week on mobile', async () => {
		isMobile.value = true

		const wrapper = mountFreeBusy()
		await flushPromises()

		expect(fullCalendar.stub.api.changeView).toHaveBeenCalledWith('timeGridDay')
		expect(wrapper.find('.modal__content__body__sidebar').exists()).toBe(false)
	})

	it('switches between week and day', async () => {
		const wrapper = mountFreeBusy()
		await flushPromises()
		const dayButton = wrapper.findAllComponents(NcButton).find((button) => button.text() === 'Day')!

		await dayButton.trigger('click')

		expect(fullCalendar.stub.api.changeView).toHaveBeenLastCalledWith('timeGridDay')
		expect(dayButton.props('disabled')).toBe(true)
	})

	it('selects the time range dragged over', async () => {
		const wrapper = mountFreeBusy()
		const start = new Date(2026, 10, 20, 9, 0)
		const end = new Date(2026, 10, 20, 10, 0)

		calendarOptions(wrapper).select({ start, end, allDay: false })
		await flushPromises()

		expect(fullCalendar.stub.selectedSlot.setDates).toHaveBeenCalledWith(start, end, { allDay: false })
		expect(footer(wrapper)).toContain('Friday, 20 November 2026 09:00 - 10:00')
	})

	it('follows the selected slot when it is moved', async () => {
		const wrapper = mountFreeBusy()

		calendarOptions(wrapper).eventChange({ event: { id: 'selected-event-slot', start: new Date(2026, 10, 20, 9, 0), end: new Date(2026, 10, 20, 10, 0), allDay: false } })
		calendarOptions(wrapper).eventChange({ event: { id: 'other', start: new Date(2026, 10, 21, 9, 0), end: new Date(2026, 10, 21, 10, 0), allDay: false } })
		await flushPromises()

		expect(footer(wrapper)).toContain('Friday, 20 November 2026 09:00 - 10:00')
	})

	it('moves the selected slot to another day, keeping its time', async () => {
		const wrapper = mountFreeBusy()
		await flushPromises()
		fullCalendar.stub.api.getDate.mockReturnValue(new Date(2026, 10, 26))
		fullCalendar.stub.api.view = { activeStart: new Date(2026, 10, 23), activeEnd: new Date(2026, 10, 30) }
		const nextButton = wrapper.findAll('.modal__content__actions__title__date button')[2]

		await nextButton.trigger('click')
		await flushPromises()

		expect(fullCalendar.stub.api.next).toHaveBeenCalled()
		expect(fullCalendar.stub.selectedSlot.setStart).toHaveBeenCalledWith(new Date(2026, 10, 26, 13, 0))
		expect(fullCalendar.stub.selectedSlot.setEnd).toHaveBeenCalledWith(new Date(2026, 10, 26, 13, 30))
		expect(footer(wrapper)).toContain('Thursday, 26 November 2026 13:00 - 13:30')
		expect(getBusySlots).toHaveBeenLastCalledWith(expect.anything(), expect.anything(), new Date(2026, 10, 23), new Date(2026, 11, 8), expect.anything(), false)
		expect(getFirstFreeSlot).toHaveBeenLastCalledWith(new Date(2026, 10, 26, 13, 0), new Date(2026, 10, 26, 13, 30), [])
	})

	it('keeps an all-day slot a whole day long when navigating', async () => {
		const wrapper = mountFreeBusy({ allDay: true, startDate: new Date(2026, 10, 19), endDate: new Date(2026, 10, 19) })
		await flushPromises()
		fullCalendar.stub.api.getDate.mockReturnValue(new Date(2026, 10, 26))

		await wrapper.findAll('.modal__content__actions__title__date button')[2].trigger('click')

		expect(fullCalendar.stub.selectedSlot.setStart).toHaveBeenCalledWith(new Date(2026, 10, 26))
		expect(fullCalendar.stub.selectedSlot.setEnd).toHaveBeenCalledWith(new Date(2026, 10, 27))
	})

	it('ignores the slot change caused by navigating', async () => {
		const wrapper = mountFreeBusy()
		fullCalendar.stub.api.getDate.mockReturnValue(new Date(2026, 10, 26))
		await wrapper.findAll('.modal__content__actions__title__date button')[0].trigger('click')

		calendarOptions(wrapper).eventChange({ event: { id: 'selected-event-slot', start: new Date(2026, 10, 19, 13, 0), end: new Date(2026, 10, 19, 13, 30), allDay: false } })
		await flushPromises()

		expect(fullCalendar.stub.api.today).toHaveBeenCalled()
		expect(footer(wrapper)).toContain('Thursday, 26 November 2026')
	})

	it('moves to the suggested slot', async () => {
		vi.useFakeTimers()
		const slot = { start: new Date(2026, 10, 20, 15, 0), end: new Date(2026, 10, 20, 15, 30) }
		vi.mocked(getFirstFreeSlot).mockReturnValue([slot])
		const wrapper = mountFreeBusy()
		await flushPromises()

		wrapper.findComponent(NcSelect).vm.$emit('update:modelValue', slot)
		await flushPromises()

		expect(fullCalendar.stub.api.gotoDate).toHaveBeenCalledWith(slot.start)
		expect(fullCalendar.stub.selectedSlot.setDates).toHaveBeenCalledWith(slot.start, slot.end, { allDay: false })
		expect(footer(wrapper)).toContain('Friday, 20 November 2026 15:00 - 15:30')
		wrapper.unmount()
		vi.useRealTimers()
	})

	it('emits the selected slot when done', async () => {
		const wrapper = mountFreeBusy()

		await wrapper.findAllComponents(NcButton).find((button) => button.text() === 'Done')!.trigger('click')

		expect(wrapper.emitted('updateDates')).toEqual([[{ start: new Date(2026, 10, 19, 13, 0), end: new Date(2026, 10, 19, 13, 30), allDay: false }]])
	})

	it('emits an all-day slot that was picked for a timed event', async () => {
		const wrapper = mountFreeBusy()
		const start = new Date(2026, 10, 20)
		const end = new Date(2026, 10, 21)

		calendarOptions(wrapper).select({ start, end, allDay: true })
		await wrapper.findAllComponents(NcButton).find((button) => button.text() === 'Done')!.trigger('click')

		// The selected slot has to become all-day as well, otherwise its change event resets the state
		expect(fullCalendar.stub.selectedSlot.setDates).toHaveBeenCalledWith(start, end, { allDay: true })
		expect(wrapper.emitted('updateDates')).toEqual([[{ start, end, allDay: true }]])
	})

	it('emits a timed slot that was picked for an all-day event', async () => {
		const wrapper = mountFreeBusy({ allDay: true, startDate: new Date(2026, 10, 19), endDate: new Date(2026, 10, 19) })
		const start = new Date(2026, 10, 20, 10, 0)
		const end = new Date(2026, 10, 20, 11, 0)

		calendarOptions(wrapper).select({ start, end, allDay: false })
		await wrapper.findAllComponents(NcButton).find((button) => button.text() === 'Done')!.trigger('click')

		expect(wrapper.emitted('updateDates')).toEqual([[{ start, end, allDay: false }]])
	})

	it('follows the selected slot when it is moved into the all-day row', async () => {
		const wrapper = mountFreeBusy()
		const start = new Date(2026, 10, 20)
		const end = new Date(2026, 10, 21)

		calendarOptions(wrapper).eventChange({ event: { id: 'selected-event-slot', start, end, allDay: true } })
		await wrapper.findAllComponents(NcButton).find((button) => button.text() === 'Done')!.trigger('click')

		expect(wrapper.emitted('updateDates')).toEqual([[{ start, end, allDay: true }]])
	})

	it('emits a timed slot when a suggestion is picked for an all-day event', async () => {
		vi.useFakeTimers()
		const slot = { start: new Date(2026, 10, 20, 15, 0), end: new Date(2026, 10, 20, 15, 30) }
		vi.mocked(getFirstFreeSlot).mockReturnValue([slot])
		const wrapper = mountFreeBusy()
		await flushPromises()
		calendarOptions(wrapper).select({ start: new Date(2026, 10, 20), end: new Date(2026, 10, 21), allDay: true })

		wrapper.findComponent(NcSelect).vm.$emit('update:modelValue', slot)
		await wrapper.findAllComponents(NcButton).find((button) => button.text() === 'Done')!.trigger('click')

		expect(wrapper.emitted('updateDates')).toEqual([[{ start: slot.start, end: slot.end, allDay: false }]])
		wrapper.unmount()
		vi.useRealTimers()
	})

	it('keeps a multi-day all-day slot its full length', () => {
		const endDate = new Date(2026, 10, 21)

		mountFreeBusy({ allDay: true, startDate: new Date(2026, 10, 19), endDate })

		expect(fullCalendar.stub.api.addEvent).toHaveBeenCalledWith(expect.objectContaining({
			start: new Date(2026, 10, 19),
			end: new Date(2026, 10, 22),
			allDay: true,
		}))
		// The end date of the event is not changed in place
		expect(endDate).toEqual(new Date(2026, 10, 21))
	})

	it('suggests nothing for an all-day slot that ends on the same day of the next month', async () => {
		mountFreeBusy({ allDay: true, startDate: new Date(2027, 0, 1), endDate: new Date(2027, 0, 31) })
		await flushPromises()

		expect(getFirstFreeSlot).not.toHaveBeenCalled()
	})

	it('suggests nothing for a timed slot that ends on the same day of the next month', async () => {
		mountFreeBusy({ startDate: new Date(2027, 0, 1, 10, 0), endDate: new Date(2027, 1, 1, 11, 0) })
		await flushPromises()

		expect(getFirstFreeSlot).not.toHaveBeenCalled()
	})

	it('adds and removes attendees', async () => {
		const wrapper = mountFreeBusy()
		await flushPromises()

		wrapper.findComponent(InviteesListSearch).vm.$emit('addAttendee', { email: 'bob@example.com' })
		wrapper.findAllComponents(NcListItemIcon)[1].findComponent(NcActionButton).vm.$emit('click')
		await flushPromises()

		expect(wrapper.emitted('addAttendee')).toEqual([[{ email: 'bob@example.com' }]])
		expect(wrapper.emitted('removeAttendee')).toEqual([[getAttendee('alice@example.com', 'Alice')]])
	})

	it('refreshes the suggestions with the new attendees', async () => {
		const attendees = [getAttendee('alice@example.com', 'Alice')]
		const wrapper = mountFreeBusy({ attendees })
		await flushPromises()
		vi.mocked(getBusySlots).mockClear()

		attendees.push(getAttendee('bob@example.com', 'Bob'))
		await wrapper.setProps({ attendees: [...attendees] })
		await flushPromises()

		expect(getBusySlots).toHaveBeenCalledTimes(1)
		expect(vi.mocked(getBusySlots).mock.calls[0][1]).toEqual([
			attendees[0].attendeeProperty,
			attendees[1].attendeeProperty,
			expect.objectContaining({ email: 'mailto:me@example.com' }),
		])
	})

	it('shows the local time of the attendees', async () => {
		const wrapper = mountFreeBusy()
		await flushPromises()

		expect(getAttendeeDetails).toHaveBeenCalledWith('mailto:alice@example.com')
		expect(adjustAttendeeTime).toHaveBeenCalledWith(new Date(2026, 10, 19, 13, 0), 'Asia/Tokyo')
		expect(wrapper.findAllComponents(NcListItemIcon)[1].props('subname')).toBe('21:00 local time')

		await wrapper.setProps({ attendees: [getAttendee('bob@example.com', 'Bob')] })
		await flushPromises()
		expect(getAttendeeDetails).toHaveBeenLastCalledWith('mailto:bob@example.com')
	})

	it('colors the events by kind', () => {
		const wrapper = mountFreeBusy()
		const { eventDidMount } = calendarOptions(wrapper)
		const mountEvent = (id: string, className = '') => {
			const el = document.createElement('div')
			if (className) {
				el.classList.add(className)
			}
			eventDidMount({ el, event: { id, title: 'Alice' } })
			return el
		}

		expect(mountEvent('selected-event-slot').style.border).toBe('2px solid rgb(255, 0, 0)')
		expect(mountEvent('busy', 'free-busy-organizer').style.background).toContain('repeating-linear-gradient')
		expect(mountEvent('busy', 'free-busy-busy-unavailable--organizer').style.background).toBe('')
		expect(mountEvent('busy').style.background).not.toBe('')
	})

	it('emits close', () => {
		const wrapper = mountFreeBusy()

		wrapper.findComponent({ name: 'NcModal' }).vm.$emit('close')

		expect(wrapper.emitted('close')).toHaveLength(1)
	})

	describe('transparent calendars hint', () => {
		const calendar = (displayName: string, overrides = {}) => ({
			displayName,
			supportsEvents: true,
			isSharedWithMe: false,
			transparency: 'transparent',
			...overrides,
		})

		/**
		 * Text of the hint, empty if it is not rendered
		 *
		 * @param calendars Calendars of the current user
		 * @param props Props to override
		 */
		function hint(calendars: object[], props = {}): string {
			const principalsStore = usePrincipalsStore()
			principalsStore.principalsById = { me: { emailAddress: 'me@example.com' } }
			principalsStore.currentUserPrincipal = 'me'
			useCalendarsStore().calendars = calendars

			const paragraph = mountFreeBusy(props).find('.modal__content__hint')
			return paragraph.exists() ? paragraph.text() : ''
		}

		it('names the current user\'s transparent calendars', () => {
			expect(hint([calendar('Personal'), calendar('Work', { transparency: 'opaque' })]))
				.toBe('Your events from Personal are not shown because this calendar is set to never show you as busy.')
			expect(hint([calendar('Personal'), calendar('Private')]))
				.toBe('Your events from Personal, Private are not shown because these calendars are set to never show you as busy.')
		})

		it('ignores calendars shared with the user and calendars without events', () => {
			expect(hint([calendar('Shared', { isSharedWithMe: true }), calendar('Tasks', { supportsEvents: false })])).toBe('')
		})

		it('is empty when someone else is the organizer', () => {
			expect(hint([calendar('Personal')], { organizer: getAttendee('bob@example.com', 'Bob', 'CHAIR') })).toBe('')
		})
	})
})
