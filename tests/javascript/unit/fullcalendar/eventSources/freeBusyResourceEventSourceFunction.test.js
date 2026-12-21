/*!
 * SPDX-FileCopyrightText: 2019 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { translate } from '@nextcloud/l10n'
import { createPinia, setActivePinia } from 'pinia'
import { eventSourceFunction } from '@/fullcalendar/eventSources/eventSourceFunction.js'
import freeBusyResourceEventSourceFunction from '@/fullcalendar/eventSources/freeBusyResourceEventSourceFunction.js'
import useSettingsStore from '@/store/settings.js'
import { getAllObjectsInTimeRange } from '@/utils/calendarObject.js'
import {
	getHexForColorName,
	isLight,
} from '@/utils/color.js'
vi.mock('@nextcloud/l10n')
vi.mock('@/utils/color.js')
vi.mock('@/utils/calendarObject.js')

describe('fullcalendar/freeBusyResourceEventSourceFunction test suite', () => {
	beforeEach(() => {
		translate.mockClear()
		getHexForColorName.mockClear()
		getAllObjectsInTimeRange.mockClear()
		setActivePinia(createPinia())
	})

	it('should provide fc-events', () => {
		translate
			.mockImplementation((app, str) => str)
		getHexForColorName
			.mockImplementation(() => '#ff0000')
		isLight
			.mockImplementation(() => false)

		const event11Start = new Date(2020, 1, 1, 10, 0, 0, 0)
		const event11End = new Date(2020, 1, 1, 15, 0, 0, 0)
		const event12Start = new Date(2020, 1, 2, 10, 0, 0, 0)
		const event12End = new Date(2020, 1, 2, 15, 0, 0, 0)
		const event13Start = new Date(2020, 1, 3, 10, 0, 0, 0)
		const event13End = new Date(2020, 1, 3, 15, 0, 0, 0)
		const event21Start = new Date(2020, 5, 5, 0, 0, 0, 0)
		const event21End = new Date(2020, 5, 6, 0, 0, 0, 0)
		const event31Start = new Date(2020, 6, 10, 10, 0, 0, 0)
		const event31End = new Date(2020, 6, 10, 10, 0, 0, 0)

		const eventComponentSet1 = [{
			name: 'VEVENT',
			id: '1-1',
			// To title on purpose
			isAllDay: vi.fn().mockReturnValue(false),
			getReferenceRecurrenceId: vi.fn().mockReturnValue({ unixTime: 123 }),
			canModifyAllDay: vi.fn().mockReturnValue(false),
			startDate: {
				getInTimezone: vi.fn().mockReturnValue({
					jsDate: event11Start,
				}),
			},
			endDate: {
				getInTimezone: vi.fn().mockReturnValue({
					jsDate: event11End,
				}),
			},
			hasComponent: vi.fn().mockReturnValue(false),
			getFirstPropertyFirstValue: vi.fn().mockReturnValue(null),
			getPropertyIterator: vi.fn().mockReturnValue([]),
		}, {
			name: 'VEVENT',
			id: '1-2',
			status: 'CANCELLED',
			isAllDay: vi.fn().mockReturnValue(false),
			getReferenceRecurrenceId: vi.fn().mockReturnValue({ unixTime: 456 }),
			canModifyAllDay: vi.fn().mockReturnValue(false),
			startDate: {
				getInTimezone: vi.fn().mockReturnValue({
					jsDate: event12Start,
				}),
			},
			endDate: {
				getInTimezone: vi.fn().mockReturnValue({
					jsDate: event12End,
				}),
			},
			hasComponent: vi.fn().mockReturnValue(false),
			title: 'Untitled\nmultiline\nevent',
			getFirstPropertyFirstValue: vi.fn().mockReturnValue(null),
			getPropertyIterator: vi.fn().mockReturnValue([]),
		}, {
			name: 'VEVENT',
			id: '1-3',
			status: 'TENTATIVE',
			isAllDay: vi.fn().mockReturnValue(false),
			getReferenceRecurrenceId: vi.fn().mockReturnValue({ unixTime: 789 }),
			canModifyAllDay: vi.fn().mockReturnValue(false),
			startDate: {
				getInTimezone: vi.fn().mockReturnValue({
					jsDate: event13Start,
				}),
			},
			endDate: {
				getInTimezone: vi.fn().mockReturnValue({
					jsDate: event13End,
				}),
			},
			hasComponent: vi.fn().mockReturnValue(true),
			getFirstPropertyFirstValue: vi.fn().mockReturnValue(null),
			getPropertyIterator: vi.fn().mockReturnValue([]),
		}]
		const eventComponentSet2 = [{
			name: 'VEVENT',
			id: '2-1',
			status: 'CONFIRMED',
			isAllDay: vi.fn().mockReturnValue(true),
			getReferenceRecurrenceId: vi.fn().mockReturnValue({ unixTime: 101 }),
			canModifyAllDay: vi.fn().mockReturnValue(true),
			startDate: {
				getInTimezone: vi.fn().mockReturnValue({
					jsDate: event21Start,
				}),
			},
			endDate: {
				getInTimezone: vi.fn().mockReturnValue({
					jsDate: event21End,
				}),
			},
			hasComponent: vi.fn().mockReturnValue(false),
			getFirstPropertyFirstValue: vi.fn().mockReturnValue(null),
			getPropertyIterator: vi.fn().mockReturnValue([]),
		}]
		const eventComponentSet4 = [{
			name: 'VEVENT',
			id: '3-1',
			status: 'CONFIRMED',
			isAllDay: vi.fn().mockReturnValue(false),
			getReferenceRecurrenceId: vi.fn().mockReturnValue({ unixTime: 303 }),
			canModifyAllDay: vi.fn().mockReturnValue(true),
			startDate: {
				getInTimezone: vi.fn().mockReturnValue({
					jsDate: event31Start,
				}),
			},
			endDate: {
				getInTimezone: vi.fn().mockReturnValue({
					jsDate: event31End,
				}),
			},
			hasComponent: vi.fn().mockReturnValue(false),
			color: 'red',
			getFirstPropertyFirstValue: vi.fn().mockReturnValue(null),
			getPropertyIterator: vi.fn().mockReturnValue([]),
		}]

		getAllObjectsInTimeRange
			.mockReturnValueOnce(eventComponentSet1)
			.mockReturnValueOnce(eventComponentSet2)
			.mockImplementationOnce(() => {
				throw new Error('Error while getting all objects in time-range')
			})
			.mockReturnValueOnce(eventComponentSet4)

		const calendarObjects = [{
			calendarObject: true,
			dav: {
				url: 'url1',
			},
			id: '1',
		}, {
			calendarObject: true,
			dav: {
				url: 'url2',
			},
			id: '2',
		}, {
			calendarObject: true,
			dav: {
				url: 'url3',
			},
			id: '3',
		}, {
			calendarObject: true,
			dav: {
				url: 'url4',
			},
			id: '4',
		}]
		const start = new Date(Date.UTC(2019, 0, 1, 0, 0, 0, 0))
		const end = new Date(Date.UTC(2020, 0, 31, 59, 59, 59, 999))
		const timezone = { calendarJsTimezone: true, tzid: 'America/New_York' }
		const result = eventSourceFunction(calendarObjects, {
			order: 1337,
			displayName: 'Calendar displayname',
			id: 'Calendar id 456',
		}, start, end, timezone)

		expect(result).toEqual([
			{
				id: '1###1-1',
				title: 'Untitled event',
				allDay: false,
				start: event11Start,
				end: event11End,
				classNames: [],
				extendedProps: {
					objectId: '1',
					vobjectId: '1-1',
					recurrenceId: 123,
					canModifyAllDay: false,
					calendarId: 'Calendar id 456',
					calendarName: 'Calendar displayname',
					calendarOrder: 1337,
					davUrl: 'url1',
					objectType: 'VEVENT',
					percent: null,
					description: undefined,
					location: undefined,
					attendeeCount: 0,
				},
			},
			{
				id: '1###1-2',
				title: 'Untitled multiline event',
				allDay: false,
				start: event12Start,
				end: event12End,
				classNames: ['fc-event-nc-cancelled'],
				extendedProps: {
					objectId: '1',
					recurrenceId: 456,
					vobjectId: '1-2',
					canModifyAllDay: false,
					calendarId: 'Calendar id 456',
					calendarName: 'Calendar displayname',
					calendarOrder: 1337,
					davUrl: 'url1',
					objectType: 'VEVENT',
					percent: null,
					description: undefined,
					location: undefined,
					attendeeCount: 0,
				},
			},
			{
				id: '1###1-3',
				title: 'Untitled event',
				allDay: false,
				start: event13Start,
				end: event13End,
				classNames: ['fc-event-nc-tentative', 'fc-event-nc-alarms'],
				extendedProps: {
					objectId: '1',
					recurrenceId: 789,
					vobjectId: '1-3',
					canModifyAllDay: false,
					calendarId: 'Calendar id 456',
					calendarName: 'Calendar displayname',
					calendarOrder: 1337,
					davUrl: 'url1',
					objectType: 'VEVENT',
					percent: null,
					description: undefined,
					location: undefined,
					attendeeCount: 0,
				},
			},
			{
				id: '2###2-1',
				title: 'Untitled event',
				allDay: true,
				start: event21Start,
				end: event21End,
				classNames: [],
				extendedProps: {
					objectId: '2',
					recurrenceId: 101,
					vobjectId: '2-1',
					canModifyAllDay: true,
					calendarId: 'Calendar id 456',
					calendarName: 'Calendar displayname',
					calendarOrder: 1337,
					davUrl: 'url2',
					objectType: 'VEVENT',
					percent: null,
					description: undefined,
					location: undefined,
					attendeeCount: 0,
				},
			},
			{
				id: '4###3-1',
				title: 'Untitled event',
				allDay: false,
				start: event31Start,
				end: event31End,
				classNames: [],
				extendedProps: {
					objectId: '4',
					recurrenceId: 303,
					vobjectId: '3-1',
					canModifyAllDay: true,
					calendarId: 'Calendar id 456',
					calendarName: 'Calendar displayname',
					calendarOrder: 1337,
					davUrl: 'url4',
					objectType: 'VEVENT',
					percent: null,
					description: undefined,
					location: undefined,
					attendeeCount: 0,
				},
				backgroundColor: '#ff0000',
				borderColor: '#ff0000',
			},
		])

		expect(eventComponentSet1[0].startDate.getInTimezone).toHaveBeenCalledTimes(1)
		expect(eventComponentSet1[0].startDate.getInTimezone).toHaveBeenNthCalledWith(1, timezone)
		expect(eventComponentSet1[0].endDate.getInTimezone).toHaveBeenCalledTimes(1)
		expect(eventComponentSet1[0].endDate.getInTimezone).toHaveBeenNthCalledWith(1, timezone)

		expect(eventComponentSet1[1].startDate.getInTimezone).toHaveBeenCalledTimes(1)
		expect(eventComponentSet1[1].startDate.getInTimezone).toHaveBeenNthCalledWith(1, timezone)
		expect(eventComponentSet1[1].endDate.getInTimezone).toHaveBeenCalledTimes(1)
		expect(eventComponentSet1[1].endDate.getInTimezone).toHaveBeenNthCalledWith(1, timezone)

		expect(eventComponentSet1[2].startDate.getInTimezone).toHaveBeenCalledTimes(1)
		expect(eventComponentSet1[2].startDate.getInTimezone).toHaveBeenNthCalledWith(1, timezone)
		expect(eventComponentSet1[2].endDate.getInTimezone).toHaveBeenCalledTimes(1)
		expect(eventComponentSet1[2].endDate.getInTimezone).toHaveBeenNthCalledWith(1, timezone)

		expect(eventComponentSet2[0].startDate.getInTimezone).toHaveBeenCalledTimes(1)
		expect(eventComponentSet2[0].startDate.getInTimezone).toHaveBeenNthCalledWith(1, timezone)
		expect(eventComponentSet2[0].endDate.getInTimezone).toHaveBeenCalledTimes(1)
		expect(eventComponentSet2[0].endDate.getInTimezone).toHaveBeenNthCalledWith(1, timezone)

		expect(eventComponentSet4[0].startDate.getInTimezone).toHaveBeenCalledTimes(1)
		expect(eventComponentSet4[0].startDate.getInTimezone).toHaveBeenNthCalledWith(1, timezone)
		expect(eventComponentSet4[0].endDate.getInTimezone).toHaveBeenCalledTimes(1)
		expect(eventComponentSet4[0].endDate.getInTimezone).toHaveBeenNthCalledWith(1, timezone)

		expect(translate).toHaveBeenCalledTimes(4)
		expect(translate).toHaveBeenNthCalledWith(1, 'calendar', 'Untitled event')
		expect(translate).toHaveBeenNthCalledWith(2, 'calendar', 'Untitled event')
		expect(translate).toHaveBeenNthCalledWith(3, 'calendar', 'Untitled event')
		expect(translate).toHaveBeenNthCalledWith(4, 'calendar', 'Untitled event')

		expect(getAllObjectsInTimeRange).toHaveBeenCalledTimes(4)
		expect(getAllObjectsInTimeRange).toHaveBeenNthCalledWith(1, calendarObjects[0], start, end)
		expect(getAllObjectsInTimeRange).toHaveBeenNthCalledWith(2, calendarObjects[1], start, end)
		expect(getAllObjectsInTimeRange).toHaveBeenNthCalledWith(3, calendarObjects[2], start, end)
		expect(getAllObjectsInTimeRange).toHaveBeenNthCalledWith(4, calendarObjects[3], start, end)

		expect(getHexForColorName).toHaveBeenCalledTimes(1)
		expect(getHexForColorName).toHaveBeenNthCalledWith(1, 'red')

		// Make sure the following dates have not been touched
		expect(event11Start.getFullYear()).toEqual(2020)
		expect(event11Start.getMonth()).toEqual(1)
		expect(event11Start.getDate()).toEqual(1)
		expect(event11Start.getHours()).toEqual(10)
		expect(event11Start.getMinutes()).toEqual(0)
		expect(event11Start.getSeconds()).toEqual(0)

		expect(event11End.getFullYear()).toEqual(2020)
		expect(event11End.getMonth()).toEqual(1)
		expect(event11End.getDate()).toEqual(1)
		expect(event11End.getHours()).toEqual(15)
		expect(event11End.getMinutes()).toEqual(0)
		expect(event11End.getSeconds()).toEqual(0)

		expect(event12Start.getFullYear()).toEqual(2020)
		expect(event12Start.getMonth()).toEqual(1)
		expect(event12Start.getDate()).toEqual(2)
		expect(event12Start.getHours()).toEqual(10)
		expect(event12Start.getMinutes()).toEqual(0)
		expect(event12Start.getSeconds()).toEqual(0)

		expect(event12End.getFullYear()).toEqual(2020)
		expect(event12End.getMonth()).toEqual(1)
		expect(event12End.getDate()).toEqual(2)
		expect(event12End.getHours()).toEqual(15)
		expect(event12End.getMinutes()).toEqual(0)
		expect(event12End.getSeconds()).toEqual(0)

		expect(event13Start.getFullYear()).toEqual(2020)
		expect(event13Start.getMonth()).toEqual(1)
		expect(event13Start.getDate()).toEqual(3)
		expect(event13Start.getHours()).toEqual(10)
		expect(event13Start.getMinutes()).toEqual(0)
		expect(event13Start.getSeconds()).toEqual(0)

		expect(event13End.getFullYear()).toEqual(2020)
		expect(event13End.getMonth()).toEqual(1)
		expect(event13End.getDate()).toEqual(3)
		expect(event13End.getHours()).toEqual(15)
		expect(event13End.getMinutes()).toEqual(0)
		expect(event13End.getSeconds()).toEqual(0)

		expect(event21Start.getFullYear()).toEqual(2020)
		expect(event21Start.getMonth()).toEqual(5)
		expect(event21Start.getDate()).toEqual(5)
		expect(event21Start.getHours()).toEqual(0)
		expect(event21Start.getMinutes()).toEqual(0)
		expect(event21Start.getSeconds()).toEqual(0)

		expect(event21End.getFullYear()).toEqual(2020)
		expect(event21End.getMonth()).toEqual(5)
		expect(event21End.getDate()).toEqual(6)
		expect(event21End.getHours()).toEqual(0)
		expect(event21End.getMinutes()).toEqual(0)
		expect(event21End.getSeconds()).toEqual(0)

		// Make sure the DTEND of the following has been modified by 1 second
		expect(event31Start.getFullYear()).toEqual(2020)
		expect(event31Start.getMonth()).toEqual(6)
		expect(event31Start.getDate()).toEqual(10)
		expect(event31Start.getHours()).toEqual(10)
		expect(event31Start.getMinutes()).toEqual(0)
		expect(event31Start.getSeconds()).toEqual(0)

		expect(event31End.getFullYear()).toEqual(2020)
		expect(event31End.getMonth()).toEqual(6)
		expect(event31End.getDate()).toEqual(10)
		expect(event31End.getHours()).toEqual(10)
		expect(event31End.getMinutes()).toEqual(0)
		expect(event31End.getSeconds()).toEqual(1)
	})

	it('should provide fc-events for tasks', () => {
		translate
			.mockImplementation((app, str) => str)
		getHexForColorName
			.mockImplementation(() => '#ff0000')
		isLight
			.mockImplementation(() => false)

		const event1Start = new Date(2020, 1, 1, 10, 0, 0, 0)
		const event1End = new Date(2020, 1, 1, 15, 0, 0, 0)
		const event2Start = new Date(2020, 1, 2, 10, 0, 0, 0)
		const event2End = new Date(2020, 1, 2, 15, 0, 0, 0)
		const event3Start = new Date(2020, 1, 3, 10, 0, 0, 0)
		const event3End = new Date(2020, 1, 3, 15, 0, 0, 0)
		const event4Start = new Date(2020, 5, 5, 0, 0, 0, 0)
		const event4End = new Date(2020, 5, 6, 0, 0, 0, 0)
		const event5Start = new Date(2020, 6, 10, 10, 0, 0, 0)
		const event5End = new Date(2020, 6, 10, 10, 0, 0, 0)
		const event6Start = new Date(2020, 7, 1, 9, 0, 0, 0)

		const eventComponentSet = [{
			name: 'VTODO',
			id: '1',
			// To title on purpose
			isAllDay: vi.fn().mockReturnValue(false),
			getReferenceRecurrenceId: vi.fn().mockReturnValue({ unixTime: 123 }),
			canModifyAllDay: vi.fn().mockReturnValue(false),
			startDate: {
				getInTimezone: vi.fn().mockReturnValue({
					jsDate: event1Start,
				}),
			},
			endDate: {
				getInTimezone: vi.fn().mockReturnValue({
					jsDate: event1End,
				}),
			},
			hasComponent: vi.fn().mockReturnValue(false),
			percent: null,
			getFirstPropertyFirstValue: vi.fn().mockReturnValue(null),
			getPropertyIterator: vi.fn().mockReturnValue([]),
		}, {
			name: 'VTODO',
			id: '2',
			// To title on purpose
			isAllDay: vi.fn().mockReturnValue(false),
			getReferenceRecurrenceId: vi.fn().mockReturnValue({ unixTime: 123 }),
			canModifyAllDay: vi.fn().mockReturnValue(false),
			startDate: {
				getInTimezone: vi.fn().mockReturnValue({
					jsDate: event2Start,
				}),
			},
			endDate: {
				getInTimezone: vi.fn().mockReturnValue({
					jsDate: event2End,
				}),
			},
			hasComponent: vi.fn().mockReturnValue(false),
			percent: null,
			getFirstPropertyFirstValue: vi.fn().mockReturnValue(null),
			getPropertyIterator: vi.fn().mockReturnValue([]),
		}, {
			name: 'VTODO',
			id: '3',
			// To title on purpose
			isAllDay: vi.fn().mockReturnValue(false),
			getReferenceRecurrenceId: vi.fn().mockReturnValue({ unixTime: 123 }),
			canModifyAllDay: vi.fn().mockReturnValue(false),
			startDate: {
				getInTimezone: vi.fn().mockReturnValue({
					jsDate: event3Start,
				}),
			},
			endDate: {
				getInTimezone: vi.fn().mockReturnValue({
					jsDate: event3End,
				}),
			},
			hasComponent: vi.fn().mockReturnValue(false),
			percent: 99,
			getFirstPropertyFirstValue: vi.fn().mockReturnValue(null),
			getPropertyIterator: vi.fn().mockReturnValue([]),
		}, {
			name: 'VTODO',
			id: '4',
			// To title on purpose
			isAllDay: vi.fn().mockReturnValue(false),
			getReferenceRecurrenceId: vi.fn().mockReturnValue({ unixTime: 123 }),
			canModifyAllDay: vi.fn().mockReturnValue(false),
			startDate: {
				getInTimezone: vi.fn().mockReturnValue({
					jsDate: event4Start,
				}),
			},
			endDate: {
				getInTimezone: vi.fn().mockReturnValue({
					jsDate: event4End,
				}),
			},
			hasComponent: vi.fn().mockReturnValue(false),
			title: 'This task has a title',
			percent: null,
			getFirstPropertyFirstValue: vi.fn().mockReturnValue(null),
			getPropertyIterator: vi.fn().mockReturnValue([]),
		}, {
			name: 'VTODO',
			id: '5',
			// To title on purpose
			isAllDay: vi.fn().mockReturnValue(false),
			getReferenceRecurrenceId: vi.fn().mockReturnValue({ unixTime: 123 }),
			canModifyAllDay: vi.fn().mockReturnValue(false),
			startDate: {
				getInTimezone: vi.fn().mockReturnValue({
					jsDate: event5Start,
				}),
			},
			endDate: {
				getInTimezone: vi.fn().mockReturnValue({
					jsDate: event5End,
				}),
			},
			hasComponent: vi.fn().mockReturnValue(false),
			title: 'This task has a title and percent',
			percent: 99,
			getFirstPropertyFirstValue: vi.fn().mockReturnValue(null),
			getPropertyIterator: vi.fn().mockReturnValue([]),
		}, {
			name: 'VTODO',
			id: '6',
			// To title on purpose
			isAllDay: vi.fn().mockReturnValue(false),
			getReferenceRecurrenceId: vi.fn().mockReturnValue({ unixTime: 123 }),
			canModifyAllDay: vi.fn().mockReturnValue(false),
			hasComponent: vi.fn().mockReturnValue(false),
			title: 'Task without Due',
			startDate: null,
			endDate: null,
			percent: null,
			getFirstPropertyFirstValue: vi.fn().mockReturnValue(null),
			getPropertyIterator: vi.fn().mockReturnValue([]),
		}, {
			name: 'VTODO',
			id: '7',
			isAllDay: vi.fn().mockReturnValue(false),
			getReferenceRecurrenceId: vi.fn().mockReturnValue({ unixTime: 123 }),
			canModifyAllDay: vi.fn().mockReturnValue(false),
			startDate: {
				getInTimezone: vi.fn().mockReturnValue({
					jsDate: event6Start,
				}),
			},
			endDate: null,
			hasComponent: vi.fn().mockReturnValue(false),
			title: 'Task without Due but with a start date',
			percent: null,
			getFirstPropertyFirstValue: vi.fn().mockReturnValue(null),
			getPropertyIterator: vi.fn().mockReturnValue([]),
		}]

		getAllObjectsInTimeRange
			.mockReturnValueOnce(eventComponentSet)

		const calendarObjects = [{
			calendarObject: true,
			dav: {
				url: 'url1',
			},
			id: '1',
		}]
		const start = new Date(Date.UTC(2019, 0, 1, 0, 0, 0, 0))
		const end = new Date(Date.UTC(2020, 0, 31, 59, 59, 59, 999))
		const timezone = { calendarJsTimezone: true, tzid: 'America/New_York' }
		const result = eventSourceFunction(calendarObjects, {
			order: 1337,
			displayName: 'Calendar displayname',
			id: 'Calendar id 456',
		}, start, end, timezone)

		expect(result).toEqual([{
			allDay: false,
			classNames: [
				'fc-event-nc-task',
			],
			end: event1End,
			extendedProps: {
				calendarId: 'Calendar id 456',
				calendarName: 'Calendar displayname',
				calendarOrder: 1337,
				canModifyAllDay: false,
				davUrl: 'url1',
				objectId: '1',
				vobjectId: '1',
				objectType: 'VTODO',
				percent: null,
				recurrenceId: 123,
				description: undefined,
				location: undefined,
				attendeeCount: 0,
			},
			id: '1###1',
			start: event1Start,
			title: 'Untitled task',
		}, {
			allDay: false,
			classNames: [
				'fc-event-nc-task',
			],
			end: event2End,
			extendedProps: {
				calendarId: 'Calendar id 456',
				calendarName: 'Calendar displayname',
				calendarOrder: 1337,
				canModifyAllDay: false,
				davUrl: 'url1',
				objectId: '1',
				vobjectId: '2',
				objectType: 'VTODO',
				percent: null,
				recurrenceId: 123,
				description: undefined,
				location: undefined,
				attendeeCount: 0,
			},
			id: '1###2',
			start: event2Start,
			title: 'Untitled task',
		}, {
			allDay: false,
			classNames: [
				'fc-event-nc-task',
			],
			end: event3End,
			extendedProps: {
				calendarId: 'Calendar id 456',
				calendarName: 'Calendar displayname',
				calendarOrder: 1337,
				canModifyAllDay: false,
				davUrl: 'url1',
				objectId: '1',
				vobjectId: '3',
				objectType: 'VTODO',
				percent: 99,
				recurrenceId: 123,
				description: undefined,
				location: undefined,
				attendeeCount: 0,
			},
			id: '1###3',
			start: event3Start,
			title: 'Untitled task (99%)',
		}, {
			allDay: false,
			classNames: [
				'fc-event-nc-task',
			],
			end: event4End,
			extendedProps: {
				calendarId: 'Calendar id 456',
				calendarName: 'Calendar displayname',
				calendarOrder: 1337,
				canModifyAllDay: false,
				davUrl: 'url1',
				objectId: '1',
				vobjectId: '4',
				objectType: 'VTODO',
				percent: null,
				recurrenceId: 123,
				description: undefined,
				location: undefined,
				attendeeCount: 0,
			},
			id: '1###4',
			start: event4Start,
			title: 'This task has a title',
		}, {
			allDay: false,
			classNames: [
				'fc-event-nc-task',
			],
			end: event5End,
			extendedProps: {
				calendarId: 'Calendar id 456',
				calendarName: 'Calendar displayname',
				calendarOrder: 1337,
				canModifyAllDay: false,
				davUrl: 'url1',
				objectId: '1',
				vobjectId: '5',
				objectType: 'VTODO',
				percent: 99,
				recurrenceId: 123,
				description: undefined,
				location: undefined,
				attendeeCount: 0,
			},
			id: '1###5',
			start: event5Start,
			title: 'This task has a title and percent (99%)',
		}, {
			allDay: false,
			classNames: [
				'fc-event-nc-task',
			],
			end: new Date(event6Start.getTime() + 30 * 60 * 1000),
			extendedProps: {
				calendarId: 'Calendar id 456',
				calendarName: 'Calendar displayname',
				calendarOrder: 1337,
				canModifyAllDay: false,
				davUrl: 'url1',
				objectId: '1',
				vobjectId: '7',
				objectType: 'VTODO',
				percent: null,
				recurrenceId: 123,
				description: undefined,
				location: undefined,
				attendeeCount: 0,
			},
			id: '1###7',
			start: event6Start,
			title: 'Task without Due but with a start date',
		}])

		expect(eventComponentSet[6].startDate.getInTimezone).toHaveBeenCalledTimes(1)
		expect(eventComponentSet[6].startDate.getInTimezone).toHaveBeenNthCalledWith(1, timezone)

		expect(eventComponentSet[0].startDate.getInTimezone).toHaveBeenCalledTimes(1)
		expect(eventComponentSet[0].startDate.getInTimezone).toHaveBeenNthCalledWith(1, timezone)
		expect(eventComponentSet[0].endDate.getInTimezone).toHaveBeenCalledTimes(1)
		expect(eventComponentSet[0].endDate.getInTimezone).toHaveBeenNthCalledWith(1, timezone)
		expect(eventComponentSet[1].startDate.getInTimezone).toHaveBeenCalledTimes(1)
		expect(eventComponentSet[1].startDate.getInTimezone).toHaveBeenNthCalledWith(1, timezone)
		expect(eventComponentSet[1].endDate.getInTimezone).toHaveBeenCalledTimes(1)
		expect(eventComponentSet[1].endDate.getInTimezone).toHaveBeenNthCalledWith(1, timezone)
		expect(eventComponentSet[2].startDate.getInTimezone).toHaveBeenCalledTimes(1)
		expect(eventComponentSet[2].startDate.getInTimezone).toHaveBeenNthCalledWith(1, timezone)
		expect(eventComponentSet[2].endDate.getInTimezone).toHaveBeenCalledTimes(1)
		expect(eventComponentSet[2].endDate.getInTimezone).toHaveBeenNthCalledWith(1, timezone)
		expect(eventComponentSet[3].startDate.getInTimezone).toHaveBeenCalledTimes(1)
		expect(eventComponentSet[3].startDate.getInTimezone).toHaveBeenNthCalledWith(1, timezone)
		expect(eventComponentSet[3].endDate.getInTimezone).toHaveBeenCalledTimes(1)
		expect(eventComponentSet[3].endDate.getInTimezone).toHaveBeenNthCalledWith(1, timezone)
		expect(eventComponentSet[4].startDate.getInTimezone).toHaveBeenCalledTimes(1)
		expect(eventComponentSet[4].startDate.getInTimezone).toHaveBeenNthCalledWith(1, timezone)
		expect(eventComponentSet[4].endDate.getInTimezone).toHaveBeenCalledTimes(1)
		expect(eventComponentSet[4].endDate.getInTimezone).toHaveBeenNthCalledWith(1, timezone)

		expect(translate).toHaveBeenCalledTimes(3)
		expect(translate).toHaveBeenNthCalledWith(1, 'calendar', 'Untitled task')
		expect(translate).toHaveBeenNthCalledWith(2, 'calendar', 'Untitled task')
		expect(translate).toHaveBeenNthCalledWith(3, 'calendar', 'Untitled task')

		expect(getAllObjectsInTimeRange).toHaveBeenCalledTimes(1)
		expect(getAllObjectsInTimeRange).toHaveBeenNthCalledWith(1, calendarObjects[0], start, end)

		expect(getHexForColorName).toHaveBeenCalledTimes(0)
	})

	it('should hide completed tasks when disabled', () => {
		const settingsStore = useSettingsStore()
		settingsStore.showCompletedTasks = false
		getAllObjectsInTimeRange.mockReturnValueOnce([{
			name: 'VTODO',
			percent: 100,
		}, {
			name: 'VTODO',
			status: 'COMPLETED',
		}])

		const result = eventSourceFunction([{}], { id: 'tasks' }, new Date(), new Date(), {})

		expect(result).toEqual([])
	})

	it('should filter events by search query matching title, location, description, attendee, and organizer', () => {
		translate.mockImplementation((app, str) => str)
		isLight.mockImplementation(() => false)

		const start = new Date(Date.UTC(2019, 0, 1, 0, 0, 0, 0))
		const end = new Date(Date.UTC(2020, 0, 31, 59, 59, 59, 999))
		const timezone = { calendarJsTimezone: true, tzid: 'UTC' }

		const makeEvent = (id, overrides) => ({
			name: 'VEVENT',
			id,
			isAllDay: vi.fn().mockReturnValue(false),
			getReferenceRecurrenceId: vi.fn().mockReturnValue({ unixTime: 1 }),
			canModifyAllDay: vi.fn().mockReturnValue(false),
			startDate: { getInTimezone: vi.fn().mockReturnValue({ jsDate: new Date(2020, 1, 1, 10, 0, 0) }) },
			endDate: { getInTimezone: vi.fn().mockReturnValue({ jsDate: new Date(2020, 1, 1, 11, 0, 0) }) },
			hasComponent: vi.fn().mockReturnValue(false),
			getFirstPropertyFirstValue: vi.fn().mockReturnValue(null),
			getFirstProperty: vi.fn().mockReturnValue(null),
			getPropertyIterator: vi.fn().mockReturnValue([]),
			...overrides,
		})

		const eventMatchTitle = makeEvent('title', { title: 'Team meeting' })
		const eventMatchLocation = makeEvent('location', { title: 'Other', location: 'Main office' })
		const eventMatchDescription = makeEvent('description', { title: 'Other', description: 'project review' })
		const eventMatchAttendee = makeEvent('attendee', {
			title: 'Other',
			getPropertyIterator: vi.fn().mockReturnValue([
				{ commonName: 'John Doe', email: 'mailto:john@example.com' },
			]),
		})
		const eventMatchOrganizer = makeEvent('organizer', {
			title: 'Other',
			getFirstProperty: vi.fn().mockReturnValue({ commonName: 'Jane Smith', email: 'mailto:jane@example.com' }),
		})
		const eventNoMatch = makeEvent('nomatch', { title: 'Lunch break', location: 'Canteen' })

		const calendarObjects = [{ id: 'cal1', dav: { url: 'url1' } }]
		const calendar = { order: 1, displayName: 'Test', id: 'cal1', color: '#ff0000' }

		const settingsStore = useSettingsStore()
		settingsStore.searchQuery = 'meeting'
		getAllObjectsInTimeRange.mockReturnValueOnce([eventMatchTitle, eventNoMatch])
		let result = eventSourceFunction(calendarObjects, calendar, start, end, timezone)
		expect(result).toHaveLength(1)
		expect(result[0].id).toEqual('cal1###title')

		settingsStore.searchQuery = 'office'
		getAllObjectsInTimeRange.mockReturnValueOnce([eventMatchLocation, eventNoMatch])
		result = eventSourceFunction(calendarObjects, calendar, start, end, timezone)
		expect(result).toHaveLength(1)
		expect(result[0].id).toEqual('cal1###location')

		settingsStore.searchQuery = 'project'
		getAllObjectsInTimeRange.mockReturnValueOnce([eventMatchDescription, eventNoMatch])
		result = eventSourceFunction(calendarObjects, calendar, start, end, timezone)
		expect(result).toHaveLength(1)
		expect(result[0].id).toEqual('cal1###description')

		settingsStore.searchQuery = 'john'
		getAllObjectsInTimeRange.mockReturnValueOnce([eventMatchAttendee, eventNoMatch])
		result = eventSourceFunction(calendarObjects, calendar, start, end, timezone)
		expect(result).toHaveLength(1)
		expect(result[0].id).toEqual('cal1###attendee')

		settingsStore.searchQuery = 'jane'
		getAllObjectsInTimeRange.mockReturnValueOnce([eventMatchOrganizer, eventNoMatch])
		result = eventSourceFunction(calendarObjects, calendar, start, end, timezone)
		expect(result).toHaveLength(1)
		expect(result[0].id).toEqual('cal1###organizer')
	})

	it('should treat multiple search words as OR and return all events when query is empty', () => {
		translate.mockImplementation((app, str) => str)
		isLight.mockImplementation(() => false)

		const start = new Date(Date.UTC(2019, 0, 1, 0, 0, 0, 0))
		const end = new Date(Date.UTC(2020, 0, 31, 59, 59, 59, 999))
		const timezone = { calendarJsTimezone: true, tzid: 'UTC' }

		const makeEvent = (id, title) => ({
			name: 'VEVENT',
			id,
			title,
			isAllDay: vi.fn().mockReturnValue(false),
			getReferenceRecurrenceId: vi.fn().mockReturnValue({ unixTime: 1 }),
			canModifyAllDay: vi.fn().mockReturnValue(false),
			startDate: { getInTimezone: vi.fn().mockReturnValue({ jsDate: new Date(2020, 1, 1, 10, 0, 0) }) },
			endDate: { getInTimezone: vi.fn().mockReturnValue({ jsDate: new Date(2020, 1, 1, 11, 0, 0) }) },
			hasComponent: vi.fn().mockReturnValue(false),
			getFirstPropertyFirstValue: vi.fn().mockReturnValue(null),
			getFirstProperty: vi.fn().mockReturnValue(null),
			getPropertyIterator: vi.fn().mockReturnValue([]),
		})

		const eventA = makeEvent('a', 'Team meeting')
		const eventB = makeEvent('b', 'Lunch break')
		const eventC = makeEvent('c', 'Doctor appointment')

		const calendarObjects = [{ id: 'cal1', dav: { url: 'url1' } }]
		const calendar = { order: 1, displayName: 'Test', id: 'cal1', color: '#ff0000' }

		const settingsStore = useSettingsStore()

		// Multiple words: OR logic — 'meeting' matches A, 'lunch' matches B, C excluded
		settingsStore.searchQuery = 'meeting lunch'
		getAllObjectsInTimeRange.mockReturnValueOnce([eventA, eventB, eventC])
		let result = eventSourceFunction(calendarObjects, calendar, start, end, timezone)
		expect(result).toHaveLength(2)
		expect(result.map((e) => e.id)).toEqual(['cal1###a', 'cal1###b'])

		// Empty query: all events returned
		settingsStore.searchQuery = ''
		getAllObjectsInTimeRange.mockReturnValueOnce([eventA, eventB, eventC])
		result = eventSourceFunction(calendarObjects, calendar, start, end, timezone)
		expect(result).toHaveLength(3)
	})

	describe('event title', () => {
		const start = { getInTimezone: () => ({ jsDate: new Date(2020, 1, 1, 10, 0, 0, 0) }) }
		const end = { getInTimezone: () => ({ jsDate: new Date(2020, 1, 1, 11, 0, 0, 0) }) }

		it('should not render "undefined" as title when no attendee name is given', () => {
			// Bulk callers omit attendeeName because the name is already shown in
			// the resource lane header. Before this was defaulted, `title` became
			// the literal string "undefined" in every rendered busy block.
			const result = freeBusyResourceEventSourceFunction(
				'mailto:room@example.com',
				null,
				false,
				start,
				end,
				'UTC',
			)

			expect(result).toHaveLength(1)
			expect(result[0].title).toBe('')
		})

		it('should still use the attendee name when one is given', () => {
			const result = freeBusyResourceEventSourceFunction(
				'mailto:room@example.com',
				null,
				false,
				start,
				end,
				'UTC',
				'Meeting room A',
			)

			expect(result).toHaveLength(1)
			expect(result[0].title).toBe('Meeting room A')
		})
	})
})
