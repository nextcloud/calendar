<!--
  - SPDX-FileCopyrightText: 2019 Nextcloud GmbH and Nextcloud contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->

<script setup lang="ts">
import type { Alarm } from '@/types/editor/alarm.ts'

import { computed } from 'vue'
import AlarmListItem from '@/components/Editor/Alarm/AlarmListItem.vue'
import AlarmListNew from '@/components/Editor/Alarm/AlarmListNew.vue'
import useCalendarObjectInstanceStore from '@/store/calendarObjectInstance.js'
import useSettingsStore from '@/store/settings.js'

defineProps<{
	isReadOnly: boolean
}>()

const calendarObjectInstanceStore = useCalendarObjectInstanceStore()
const settingsStore = useSettingsStore()

/** The alarms of the event, default alarms of the calendar first */
const alarms = computed<Alarm[]>(() => {
	return calendarObjectInstanceStore.calendarObjectInstance.alarms.slice().sort((a: Alarm, b: Alarm) => {
		const aIsDefault = a.alarmComponent?.getFirstPropertyFirstValue('X-NC-DEFAULT-ALARM') ? 1 : 0
		const bIsDefault = b.alarmComponent?.getFirstPropertyFirstValue('X-NC-DEFAULT-ALARM') ? 1 : 0
		return bIsDefault - aIsDefault
	})
})

/**
 * Adds another of the default alarms to the event
 *
 * @param totalSeconds Amount of seconds for the alarm
 */
function addAlarm(totalSeconds: number): void {
	calendarObjectInstanceStore.addAlarmToCalendarObjectInstance({
		type: settingsStore.forceEventAlarmType || 'DISPLAY',
		totalSeconds,
	})
}

/**
 * Removes an alarm from this event
 *
 * @param alarm The alarm object
 */
function removeAlarm(alarm: Alarm): void {
	calendarObjectInstanceStore.removeAlarmFromCalendarObjectInstance({
		alarm,
	})
}
</script>

<template>
	<div class="property-alarm-list">
		<!-- TODO: probably not use index here for the key -->
		<AlarmListNew
			v-if="!isReadOnly"
			:isAllDay="calendarObjectInstanceStore.calendarObjectInstance.isAllDay"
			:showIcon="alarms.length === 0"
			@addAlarm="addAlarm" />
		<AlarmListItem
			v-for="(alarm, index) in alarms"
			:key="index"
			:alarm="alarm"
			:isReadOnly="isReadOnly"
			@removeAlarm="removeAlarm" />
	</div>
</template>
