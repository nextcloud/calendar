/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import type { Alarm } from '@/types/editor/alarm.ts'

import { NcActionButton, NcTextField } from '@nextcloud/vue'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import AlarmListItem from '@/components/Editor/Alarm/AlarmListItem.vue'
import useCalendarObjectInstanceStore from '@/store/calendarObjectInstance.js'

/**
 * @param props Alarm properties to override
 */
function getAlarm(props: Partial<Alarm> = {}): Alarm {
	return {
		alarmComponent: { getFirstPropertyFirstValue: vi.fn().mockReturnValue(null) },
		type: 'DISPLAY',
		isRelative: true,
		absoluteDate: null,
		absoluteTimezoneId: null,
		relativeIsBefore: true,
		relativeIsRelatedToStart: true,
		relativeUnitTimed: 'minutes',
		relativeAmountTimed: 15,
		relativeUnitAllDay: 'days',
		relativeAmountAllDay: 1,
		relativeHoursAllDay: 9,
		relativeMinutesAllDay: 0,
		relativeTrigger: -900,
		...props,
	}
}

/**
 * Mounts the item with its actions rendered inline instead of in a popover menu
 *
 * @param alarm The alarm to show
 */
function mountItem(alarm: Alarm) {
	return mount(AlarmListItem, {
		props: { alarm, isReadOnly: false },
		global: {
			stubs: {
				NcActions: { template: '<div><slot /></div>' },
			},
		},
	})
}

/**
 * @param wrapper The mounted item
 */
function actionLabels(wrapper: ReturnType<typeof mountItem>) {
	return wrapper.findAllComponents(NcActionButton).map((button) => button.text())
}

describe('components/Editor/Alarm/AlarmListItem', () => {
	let store: ReturnType<typeof useCalendarObjectInstanceStore>

	beforeEach(() => {
		setActivePinia(createPinia())
		store = useCalendarObjectInstanceStore()
		store.calendarObjectInstance = {
			isAllDay: false,
			recurrenceRule: { frequency: 'NONE' },
		}
	})

	it.each([
		['a relative alarm before the start', {}, false, true],
		['an absolute alarm', { relativeTrigger: null, absoluteDate: new Date(), absoluteTimezoneId: 'Europe/Berlin' }, false, true],
		['an alarm related to the end', { relativeIsRelatedToStart: false }, false, false],
		['a timed alarm after the start', { relativeTrigger: 900 }, false, false],
		['an all-day alarm up to one day after the start', { relativeTrigger: 86400 }, true, true],
		['an all-day alarm more than one day after the start', { relativeTrigger: 86401 }, true, false],
	])('allows editing the time of %s: %s', async (_, alarmProps, isAllDay, canEdit) => {
		store.calendarObjectInstance.isAllDay = isAllDay
		const wrapper = mountItem(getAlarm(alarmProps))

		expect(actionLabels(wrapper).includes('Edit time')).toBe(canEdit)
	})

	it('emits removeAlarm with the alarm', async () => {
		const alarm = getAlarm()
		const wrapper = mountItem(alarm)

		await wrapper.findAllComponents(NcActionButton).find((button) => button.text() === 'Remove reminder')!.find('button').trigger('click')

		expect(wrapper.emitted('removeAlarm')).toEqual([[alarm]])
	})

	it.each([
		['0', 0],
		['3600', 3600],
		['-1', undefined],
		['3601', undefined],
	])('changes the timed amount to %s only within 0 to 3600', async (value, expected) => {
		const changeAlarmAmountTimed = vi.spyOn(store, 'changeAlarmAmountTimed').mockImplementation(() => {})
		const alarm = getAlarm()
		const wrapper = mountItem(alarm)
		await wrapper.findAllComponents(NcActionButton).find((button) => button.text() === 'Edit time')!.find('button').trigger('click')

		wrapper.findComponent(NcTextField).vm.$emit('update:modelValue', value)

		expect(changeAlarmAmountTimed.mock.calls).toEqual(expected === undefined ? [] : [[{ alarm, amount: expected }]])
	})

	it('marks default alarms of the calendar', () => {
		const alarm = getAlarm({ alarmComponent: { getFirstPropertyFirstValue: vi.fn().mockReturnValue('TRUE') } })
		const wrapper = mount(AlarmListItem, { props: { alarm, isReadOnly: true } })

		expect(wrapper.get('.property-alarm-item').attributes('title')).toBe('Default reminder of calendar')
		expect(wrapper.find('.property-alarm-item__label--default').exists()).toBe(true)
	})
})
