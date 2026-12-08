<!--
  - SPDX-FileCopyrightText: 2019 Nextcloud GmbH and Nextcloud contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->

<script setup lang="ts">
import type { Alarm } from '@/types/editor/alarm.ts'

import { t } from '@nextcloud/l10n'
import { computed } from 'vue'
import PropertySelect from '@/components/Editor/Properties/PropertySelect.vue'
import { getDefaultAlarms } from '@/defaults/defaultAlarmProvider.js'
import alarmFormat from '@/filters/alarmFormat.js'
import useSettingsStore from '@/store/settings.js'
import {
	getAmountAndUnitForTimedEvents,
	getAmountHoursMinutesAndUnitForAllDayEvents,
} from '@/utils/alarms.js'

const props = defineProps<{
	isAllDay: boolean
	showIcon: boolean
}>()

const emit = defineEmits<{
	addAlarm: [totalSeconds: number]
}>()

const settingsStore = useSettingsStore()

const options = computed(() => getDefaultAlarms(props.isAllDay).map((defaultAlarm: number) => ({
	value: defaultAlarm,
	label: alarmFormat(getAlarmObjectFromTriggerTime(defaultAlarm), props.isAllDay, settingsStore.getResolvedTimezone, settingsStore.momentLocale),
})))

const propModel = computed(() => ({
	options: options.value,
	icon: 'Bell',
	placeholder: t('calendar', 'Add reminder'),
	readableName: t('calendar', 'Add reminder'),
}))

/**
 * Builds a relative alarm object for a trigger time, used to format the option label
 *
 * @param time Total amount of seconds for the trigger
 */
function getAlarmObjectFromTriggerTime(time: number): Omit<Alarm, 'alarmComponent' | 'type'> {
	const timedData = getAmountAndUnitForTimedEvents(time)
	const allDayData = getAmountHoursMinutesAndUnitForAllDayEvents(time)

	return {
		isRelative: true,
		absoluteDate: null,
		absoluteTimezoneId: null,
		relativeIsBefore: time < 0,
		relativeIsRelatedToStart: true,
		relativeUnitTimed: timedData.unit,
		relativeAmountTimed: timedData.amount,
		relativeUnitAllDay: allDayData.unit,
		relativeAmountAllDay: allDayData.amount,
		relativeHoursAllDay: allDayData.hours,
		relativeMinutesAllDay: allDayData.minutes,
		relativeTrigger: time,
	}
}
</script>

<template>
	<PropertySelect
		:propModel="propModel"
		:isReadOnly="false"
		:value="null"
		:showIcon="showIcon"
		class="property-alarm-new"
		@update:value="emit('addAlarm', $event)" />
</template>
