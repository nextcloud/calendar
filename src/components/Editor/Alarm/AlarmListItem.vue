<!--
  - SPDX-FileCopyrightText: 2019 Nextcloud GmbH and Nextcloud contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->

<script setup lang="ts">
import type { Alarm, AlarmUnit } from '@/types/editor/alarm.ts'

import { t } from '@nextcloud/l10n'
import {
	NcActionButton as ActionButton,
	NcActionRadio as ActionRadio,
	NcActions as Actions,
	NcActionSeparator as ActionSeparator,
	NcTextField,
} from '@nextcloud/vue'
import { computed, ref, useId } from 'vue'
import Check from 'vue-material-design-icons/CheckOutline.vue'
import Pencil from 'vue-material-design-icons/PencilOutline.vue'
import Delete from 'vue-material-design-icons/TrashCanOutline.vue'
import AlarmTimeUnitSelect from '@/components/Editor/Alarm/AlarmTimeUnitSelect.vue'
import DatePicker from '@/components/Shared/DatePicker.vue'
import TimePicker from '@/components/Shared/TimePicker.vue'
import formatAlarm from '@/filters/alarmFormat.js'
import useCalendarObjectInstanceStore from '@/store/calendarObjectInstance.js'
import useSettingsStore from '@/store/settings.js'

const props = defineProps<{
	alarm: Alarm
	isReadOnly: boolean
}>()

const emit = defineEmits<{
	removeAlarm: [alarm: Alarm]
}>()

const MINIMUM_AMOUNT = 0
const MAXIMUM_AMOUNT = 3600

const calendarObjectInstanceStore = useCalendarObjectInstanceStore()
const settingsStore = useSettingsStore()

const isEditing = ref(false)
const showMenu = ref(false)

const id = useId()
const alarmTypeName = id + '-radio-type-name'
const alarmTriggerName = id + '-radio-trigger-name'

const isAllDay = computed<boolean>(() => calendarObjectInstanceStore.calendarObjectInstance.isAllDay)

const isRecurring = computed(() => calendarObjectInstanceStore.calendarObjectInstance.recurrenceRule.frequency !== 'NONE')

const isRelativeAlarm = computed(() => props.alarm.relativeTrigger !== null)

const isAbsoluteAlarm = computed(() => !isRelativeAlarm.value)

const canEdit = computed(() => {
	// You can always edit an alarm if it's absolute
	if (!isRelativeAlarm.value) {
		return true
	}

	// We don't allow editing when the alarm is
	// related to the event's end
	if (!props.alarm.relativeIsRelatedToStart) {
		return false
	}

	// We don't allow editing when this event is timed
	// and the trigger time is positive
	if (!isAllDay.value && props.alarm.relativeTrigger! > 0) {
		return false
	}

	// We don't allow editing when this event is all-day
	// and the trigger time is bigger than one day
	if (isAllDay.value && props.alarm.relativeTrigger! > 86400) {
		return false
	}

	return true
})

/**
 * Changing the alarm type is allowed if the alarm type does
 * not match the forceEventAlarmType (yet).
 *
 * If no alarm type is forced (forceEventAlarmType === false),
 * this will return true as well.
 */
const canChangeAlarmType = computed(() => props.alarm.type !== settingsStore.forceEventAlarmType)

const alarmType = computed(() => props.alarm.type || 'DISPLAY')

const alarmRelationType = computed(() => isRelativeAlarm.value ? 'RELATIVE' : 'ABSOLUTE')

const isAlarmTypeDisplay = computed(() => props.alarm.type === 'DISPLAY')

const isAlarmTypeEmail = computed(() => props.alarm.type === 'EMAIL')

const isAlarmTypeAudio = computed(() => props.alarm.type === 'AUDIO')

const isAlarmTypeOther = computed(() => !['AUDIO', 'DISPLAY', 'EMAIL'].includes(props.alarm.type as string))

const relativeAllDayDate = computed(() => {
	const date = new Date()
	date.setHours(props.alarm.relativeHoursAllDay as number)
	date.setMinutes(props.alarm.relativeMinutesAllDay as number)

	return date
})

const isDefault = computed(() => !!props.alarm.alarmComponent?.getFirstPropertyFirstValue('X-NC-DEFAULT-ALARM'))

const formattedAlarm = computed<string>(() => formatAlarm(props.alarm, isAllDay.value, settingsStore.getResolvedTimezone, settingsStore.momentLocale))

/**
 * Enables or disables the editing mode, hiding the menu when editing starts
 */
function toggleEditAlarm(): void {
	isEditing.value = !isEditing.value

	if (isEditing.value) {
		showMenu.value = false
	}
}

/**
 * Changes the type of the reminder
 *
 * @param type The new type of the notification
 */
function changeType(type: string): void {
	calendarObjectInstanceStore.changeAlarmType({
		alarm: props.alarm,
		type,
	})

	showMenu.value = false
}

/**
 * Switches from absolute to relative alarm
 */
function switchToRelativeAlarm(): void {
	if (isRelativeAlarm.value) {
		return
	}

	calendarObjectInstanceStore.changeAlarmFromAbsoluteToRelative({
		alarm: props.alarm,
	})

	showMenu.value = false
}

/**
 * Switches from relative to absolute alarm
 */
function switchToAbsoluteAlarm(): void {
	if (isAbsoluteAlarm.value) {
		return
	}

	calendarObjectInstanceStore.changeAlarmFromRelativeToAbsolute({
		alarm: props.alarm,
	})

	showMenu.value = false
}

/**
 * Asks the parent to remove this alarm
 */
function removeAlarm(): void {
	emit('removeAlarm', props.alarm)

	showMenu.value = false
}

/**
 * Parses an amount input value, returning null when it is out of bounds
 *
 * @param value The input value
 */
function parseAmount(value: string | number): number | null {
	const amount = parseInt(String(value), 10)

	if (amount >= MINIMUM_AMOUNT && amount <= MAXIMUM_AMOUNT) {
		return amount
	}

	return null
}

/**
 * Changes the relative amount entered in timed mode
 *
 * @param value The input value
 */
function changeRelativeAmountTimed(value: string | number): void {
	const amount = parseAmount(value)
	if (amount === null) {
		return
	}

	calendarObjectInstanceStore.changeAlarmAmountTimed({
		alarm: props.alarm,
		amount,
	})
}

/**
 * Changes the relative unit entered in timed mode
 *
 * @param unit The new unit
 */
function changeRelativeUnitTimed(unit: AlarmUnit): void {
	calendarObjectInstanceStore.changeAlarmUnitTimed({
		alarm: props.alarm,
		unit,
	})
}

/**
 * Changes the relative amount entered in all-day mode
 *
 * @param value The input value
 */
function changeRelativeAmountAllDay(value: string | number): void {
	const amount = parseAmount(value)
	if (amount === null) {
		return
	}

	calendarObjectInstanceStore.changeAlarmAmountAllDay({
		alarm: props.alarm,
		amount,
	})
}

/**
 * Changes the relative unit entered in all-day mode
 *
 * @param unit The new unit
 */
function changeRelativeUnitAllDay(unit: AlarmUnit): void {
	calendarObjectInstanceStore.changeAlarmUnitAllDay({
		alarm: props.alarm,
		unit,
	})
}

/**
 * Changes the time entered in all-day mode
 *
 * @param date The new date object containing hours and minutes
 */
function changeRelativeHourMinuteAllDay(date: Date): void {
	calendarObjectInstanceStore.changeAlarmHoursMinutesAllDay({
		alarm: props.alarm,
		hours: date.getHours(),
		minutes: date.getMinutes(),
	})
}

/**
 * Changes the date of the absolute alarm
 *
 * @param date The new date of the alarm
 */
function changeAbsoluteDate(date: Date): void {
	calendarObjectInstanceStore.changeAlarmAbsoluteDate({
		alarm: props.alarm,
		date,
	})
}

/**
 * Changes the time zone of the absolute alarm
 *
 * @param timezoneId The new time zone id of the alarm
 */
function changeAbsoluteTimezoneId(timezoneId: string): void {
	calendarObjectInstanceStore.changeAlarmAbsoluteTimezoneId({
		alarm: props.alarm,
		timezoneId,
	})
}
</script>

<template>
	<!-- Yes, technically an alarm is a component, not a property, but for the matter of CSS names it really doesn't matter -->
	<div class="property-alarm-item" :title="isDefault ? t('calendar', 'Default reminder of calendar') : ''">
		<div v-if="!isEditing" class="property-alarm-item__front">
			<div class="property-alarm-item__label" :class="{ 'property-alarm-item__label--default': isDefault }">
				{{ formattedAlarm }}
			</div>
		</div>
		<div
			v-if="isEditing && isRelativeAlarm && !isAllDay"
			class="property-alarm-item__edit property-alarm-item__edit--timed">
			<NcTextField
				type="number"
				:label="t('calendar', 'Amount')"
				:labelOutside="true"
				:modelValue="String(alarm.relativeAmountTimed)"
				@update:modelValue="changeRelativeAmountTimed" />
			<AlarmTimeUnitSelect
				:isAllDay="isAllDay"
				:unit="alarm.relativeUnitTimed!"
				:disabled="false"
				@change="changeRelativeUnitTimed" />
		</div>
		<div
			v-if="isEditing && isRelativeAlarm && isAllDay"
			class="property-alarm-item__edit property-alarm-item__edit--all-day">
			<div class="property-alarm-item__edit--all-day__distance">
				<NcTextField
					type="number"
					:label="t('calendar', 'Amount')"
					:labelOutside="false"
					:modelValue="String(alarm.relativeAmountAllDay)"
					@update:modelValue="changeRelativeAmountAllDay" />
				<AlarmTimeUnitSelect
					:isAllDay="isAllDay"
					:unit="alarm.relativeUnitAllDay!"
					:disabled="false"
					class="time-unit-select"
					@change="changeRelativeUnitAllDay" />
			</div>
			<div class="property-alarm-item__edit--all-day__time">
				<span class="property-alarm-item__edit--all-day__time__before-at-label">
					{{ t('calendar', 'before at') }}
				</span>
				<TimePicker
					:date="relativeAllDayDate"
					@change="changeRelativeHourMinuteAllDay" />
			</div>
		</div>
		<div
			v-if="isEditing && isAbsoluteAlarm"
			class="property-alarm-item__edit property-alarm-item__edit--absolute">
			<DatePicker
				:date="alarm.absoluteDate"
				:timezoneId="alarm.absoluteTimezoneId"
				:isAllDay="false"
				:ariaLabel="t('calendar', 'Alarm date and time')"
				@change="changeAbsoluteDate"
				@changeTimezone="changeAbsoluteTimezoneId" />
		</div>
		<div
			v-if="!isReadOnly"
			class="property-alarm-item__options">
			<Actions
				:open="showMenu"
				@update:open="(open) => showMenu = open">
				<ActionRadio
					v-if="canChangeAlarmType || (!isAlarmTypeDisplay && settingsStore.forceEventAlarmType === 'DISPLAY')"
					:name="alarmTypeName"
					value="DISPLAY"
					:modelValue="alarmType"
					@update:modelValue="changeType('DISPLAY')">
					{{ t('calendar', 'Notification') }}
				</ActionRadio>
				<ActionRadio
					v-if="canChangeAlarmType || (!isAlarmTypeEmail && settingsStore.forceEventAlarmType === 'EMAIL')"
					:name="alarmTypeName"
					value="EMAIL"
					:modelValue="alarmType"
					@update:modelValue="changeType('EMAIL')">
					{{ t('calendar', 'Email') }}
				</ActionRadio>
				<ActionRadio
					v-if="canChangeAlarmType && isAlarmTypeAudio"
					:name="alarmTypeName"
					value="AUDIO"
					:modelValue="alarmType"
					@update:modelValue="changeType('AUDIO')">
					{{ t('calendar', 'Audio notification') }}
				</ActionRadio>
				<ActionRadio
					v-if="canChangeAlarmType && isAlarmTypeOther"
					:name="alarmTypeName"
					:value="isAlarmTypeOther ?? alarmType"
					:modelValue="alarmType"
					@update:modelValue="changeType(alarmType)">
					{{ t('calendar', 'Other notification') }}
				</ActionRadio>

				<ActionSeparator v-if="canChangeAlarmType && !isRecurring" />

				<ActionRadio
					v-if="!isRecurring"
					:name="alarmTriggerName"
					value="RELATIVE"
					:modelValue="alarmRelationType"
					@update:modelValue="switchToRelativeAlarm">
					{{ t('calendar', 'Relative to event') }}
				</ActionRadio>
				<ActionRadio
					v-if="!isRecurring"
					:name="alarmTriggerName"
					value="ABSOLUTE"
					:modelValue="alarmRelationType"
					@update:modelValue="switchToAbsoluteAlarm">
					{{ t('calendar', 'On date') }}
				</ActionRadio>

				<ActionSeparator />

				<ActionButton
					v-if="canEdit && !isEditing"
					@click.stop="toggleEditAlarm">
					<template #icon>
						<Pencil :size="20" decorative />
					</template>
					{{ t('calendar', 'Edit time') }}
				</ActionButton>
				<ActionButton
					v-if="canEdit && isEditing"
					@click="toggleEditAlarm">
					<template #icon>
						<Check :size="20" decorative />
					</template>
					{{ t('calendar', 'Save time') }}
				</ActionButton>

				<ActionButton @click="removeAlarm">
					<template #icon>
						<Delete :size="20" decorative />
					</template>
					{{ t('calendar', 'Remove reminder') }}
				</ActionButton>
			</Actions>
		</div>
	</div>
</template>
