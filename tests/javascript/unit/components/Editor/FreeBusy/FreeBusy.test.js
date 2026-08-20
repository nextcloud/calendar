/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
import FreeBusy from '@/components/Editor/FreeBusy/FreeBusy.vue'
import { getBusySlots, getFirstFreeSlot } from '@/services/freeBusySlotService.js'

import 'moment/locale/en-gb'
import 'moment/locale/nl'

vi.mock('@/services/freeBusySlotService.js', () => ({
	getBusySlots: vi.fn(),
	getFirstFreeSlot: vi.fn(),
}))

describe('components/Editor/FreeBusy/FreeBusy', () => {
	const currentStart = new Date(2026, 10, 19, 13, 0)
	const currentEnd = new Date(2026, 10, 19, 13, 30)

	it('formats the time range with a 24-hour clock for a 24-hour locale', () => {
		const range = FreeBusy.computed.formattedCurrentTime.call({ currentStart, currentEnd, locale: 'en-gb' })

		expect(range.trim()).toBe('13:00 - 13:30')
	})

	it('formats the time range with a 12-hour clock for a 12-hour locale', () => {
		const range = FreeBusy.computed.formattedCurrentTime.call({ currentStart, currentEnd, locale: 'en' })

		expect(range.trim()).toBe('1:00 PM - 1:30 PM')
	})

	it('formats the date in the order of the locale', () => {
		const format = (locale) => FreeBusy.computed.formattedCurrentStart.call({ currentStart, currentEnd, locale })

		expect(format('en')).toBe('Thursday, November 19, 2026')
		expect(format('en-gb')).toBe('Thursday, 19 November 2026')
		expect(format('nl')).toBe('donderdag, 19 november 2026')
	})

	it('formats both dates of a multi-day range in the order of the locale', () => {
		const range = FreeBusy.computed.formattedCurrentStart.call({ currentStart, currentEnd: new Date(2026, 10, 20, 9, 0), locale: 'en-gb' })

		expect(range).toBe('Thursday, 19 November 2026 - Friday, 20 November 2026')
	})

	it('formats the suggested free slots in the locale', async () => {
		getBusySlots.mockResolvedValue({ events: [] })
		getFirstFreeSlot.mockReturnValue([{ start: new Date(2026, 10, 20, 15, 0), end: new Date(2026, 10, 20, 15, 30) }])
		const context = {
			currentStart,
			currentEnd,
			organizer: { attendeeProperty: {} },
			attendees: [],
			timezoneId: 'Europe/Amsterdam',
			locale: 'en-gb',
			freeSlots: [],
		}

		await FreeBusy.methods.findFreeSlots.call(context)

		expect(context.freeSlots[0].displayStart).toBe('20 Nov 2026 15:00')
	})

	/**
	 * Builds a context for the slot methods with a stub of the slot event
	 *
	 * @param {boolean} allDay Whether the event is all-day before the selection
	 * @return {object} The context, the slot event and the emitted events
	 */
	function contextForSlot(allDay) {
		const slotEvent = {
			id: 'selected-event-slot',
			start: null,
			end: null,
			allDay,
			setDates(start, end, options = {}) {
				this.start = start
				this.end = end
				if (options.allDay !== undefined) {
					this.allDay = options.allDay
				}
			},
		}
		const emitted = []
		const context = {
			currentStart: null,
			currentEnd: null,
			currentIsAllDay: allDay,
			navigatingWithButtons: false,
			$refs: {
				freeBusyFullCalendar: {
					getApi: () => ({ getEventById: () => slotEvent }),
				},
			},
			$emit: (name, payload) => emitted.push([name, payload]),
		}

		return { context, slotEvent, emitted }
	}

	it('keeps the all-day state when an all-day slot is picked', () => {
		const { context, slotEvent, emitted } = contextForSlot(false)
		const start = new Date(2026, 11, 9, 0, 0)
		const end = new Date(2026, 11, 10, 0, 0)

		FreeBusy.methods.handleSelect.call(context, { start, end, allDay: true })

		// The slot event has to follow the selection, otherwise the change
		// handler below reads a stale all-day state
		expect(slotEvent.allDay).toBe(true)

		FreeBusy.methods.handleChange.call(context, { event: slotEvent })
		expect(context.currentIsAllDay).toBe(true)

		FreeBusy.methods.save.call(context)
		expect(emitted).toEqual([['updateDates', { start, end, allDay: true }]])
	})

	it('keeps the timed state when a timed slot is picked', () => {
		const { context, slotEvent, emitted } = contextForSlot(true)
		const start = new Date(2026, 11, 9, 10, 0)
		const end = new Date(2026, 11, 9, 11, 0)

		FreeBusy.methods.handleSelect.call(context, { start, end, allDay: false })

		expect(slotEvent.allDay).toBe(false)

		FreeBusy.methods.handleChange.call(context, { event: slotEvent })
		expect(context.currentIsAllDay).toBe(false)

		FreeBusy.methods.save.call(context)
		expect(emitted).toEqual([['updateDates', { start, end, allDay: false }]])
	})

	it('ignores changes while navigating with the date buttons', () => {
		const { context, slotEvent } = contextForSlot(true)
		context.navigatingWithButtons = true
		slotEvent.allDay = false

		FreeBusy.methods.handleChange.call(context, { event: slotEvent })

		expect(context.currentIsAllDay).toBe(true)
		expect(context.navigatingWithButtons).toBe(false)
	})

	it('switches to a timed event when a suggested slot is picked', () => {
		const slot = { start: new Date(2026, 11, 9, 15, 0), end: new Date(2026, 11, 9, 15, 30) }
		const slotEvent = {
			id: 'selected-event-slot',
			allDay: true,
			setDates(start, end, options = {}) {
				this.start = start
				this.end = end
				if (options.allDay !== undefined) {
					this.allDay = options.allDay
				}
			},
		}
		const context = {
			currentStart: null,
			currentEnd: null,
			currentIsAllDay: true,
			selectedSlot: null,
			loading() {},
			$refs: {
				freeBusyFullCalendar: {
					getApi: () => ({
						gotoDate() {},
						getDate: () => slot.start,
						getEventById: () => slotEvent,
					}),
				},
			},
		}

		FreeBusy.methods.setSlotSuggestion.call(context, slot)

		expect(context.currentIsAllDay).toBe(false)
		expect(slotEvent.allDay).toBe(false)
		expect(context.currentStart).toBe(slot.start)
		expect(context.currentEnd).toBe(slot.end)
	})

	it('shows an all-day event with the exclusive end date of FullCalendar', () => {
		const originalT = globalThis.t
		globalThis.t = (app, text) => text
		const added = []
		// A three day all-day event, the end date of the event is inclusive
		const startDate = new Date(2026, 11, 9, 0, 0)
		const endDate = new Date(2026, 11, 11, 0, 0)
		const context = {
			allDay: true,
			attendees: [],
			isMobile: false,
			startDate,
			endDate,
			currentStart: startDate,
			currentEnd: endDate,
			view: null,
			personalCalendarColor: '#0082c9',
			$refs: {
				freeBusyFullCalendar: {
					getApi: () => ({
						addEvent: (event) => added.push(event),
						updateSize() {},
					}),
				},
			},
			findFreeSlots() {},
			updateAttendeeDetails() {},
			$nextTick: (callback) => callback(),
		}

		try {
			FreeBusy.mounted.call(context)
		} finally {
			globalThis.t = originalT
		}

		expect(context.currentEnd).toEqual(new Date(2026, 11, 12, 0, 0))
		expect(added[0].allDay).toBe(true)
		expect(added[0].end).toEqual(new Date(2026, 11, 12, 0, 0))
		// The end date of the event must not be changed in place
		expect(endDate).toEqual(new Date(2026, 11, 11, 0, 0))
	})
})
