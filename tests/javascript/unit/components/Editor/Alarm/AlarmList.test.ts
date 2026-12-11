/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { shallowMount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import AlarmList from '@/components/Editor/Alarm/AlarmList.vue'
import AlarmListItem from '@/components/Editor/Alarm/AlarmListItem.vue'
import AlarmListNew from '@/components/Editor/Alarm/AlarmListNew.vue'
import useCalendarObjectInstanceStore from '@/store/calendarObjectInstance.js'
import useSettingsStore from '@/store/settings.js'

/**
 * @param id Identifier of the alarm
 * @param isDefault Whether it is a default alarm of the calendar
 */
function getAlarm(id: string, isDefault = false) {
	return {
		id,
		alarmComponent: {
			getFirstPropertyFirstValue: (name: string) => (name === 'X-NC-DEFAULT-ALARM' && isDefault ? 'TRUE' : null),
		},
	}
}

describe('components/Editor/Alarm/AlarmList', () => {
	let store: ReturnType<typeof useCalendarObjectInstanceStore>

	beforeEach(() => {
		setActivePinia(createPinia())
		store = useCalendarObjectInstanceStore()
		store.calendarObjectInstance = {
			isAllDay: false,
			alarms: [getAlarm('a'), getAlarm('b', true), getAlarm('c')],
		}
	})

	it('lists default alarms of the calendar first', () => {
		const wrapper = shallowMount(AlarmList, { props: { isReadOnly: false } })

		expect(wrapper.findAllComponents(AlarmListItem).map((item) => item.props('alarm').id)).toEqual(['b', 'a', 'c'])
	})

	it('hides the new-alarm select for read-only events', () => {
		const wrapper = shallowMount(AlarmList, { props: { isReadOnly: true } })

		expect(wrapper.findComponent(AlarmListNew).exists()).toBe(false)
	})

	it.each([
		[false, 'DISPLAY'],
		['EMAIL', 'EMAIL'],
	])('adds an alarm of the forced type (forceEventAlarmType: %s)', (forceEventAlarmType, type) => {
		useSettingsStore().forceEventAlarmType = forceEventAlarmType
		const addAlarm = vi.spyOn(store, 'addAlarmToCalendarObjectInstance').mockImplementation(() => {})
		const wrapper = shallowMount(AlarmList, { props: { isReadOnly: false } })

		wrapper.findComponent(AlarmListNew).vm.$emit('addAlarm', -900)

		expect(addAlarm).toHaveBeenCalledWith({ type, totalSeconds: -900 })
	})

	it('removes an alarm', () => {
		const removeAlarm = vi.spyOn(store, 'removeAlarmFromCalendarObjectInstance').mockImplementation(() => {})
		const wrapper = shallowMount(AlarmList, { props: { isReadOnly: false } })
		const alarm = store.calendarObjectInstance.alarms[0]

		wrapper.findAllComponents(AlarmListItem)[1].vm.$emit('removeAlarm', alarm)

		expect(removeAlarm).toHaveBeenCalledWith({ alarm })
	})
})
