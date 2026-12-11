<!--
  - SPDX-FileCopyrightText: 2019 Nextcloud GmbH and Nextcloud contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->

<script setup lang="ts">
import type { RecurrenceFrequency, RecurrenceRule, WeekDay } from '@/types/editor/repeat.ts'

import { t } from '@nextcloud/l10n'
import { NcActionButton as ActionButton, NcActions as Actions, NcButton, NcModal } from '@nextcloud/vue'
import { computed, ref } from 'vue'
import Check from 'vue-material-design-icons/Check.vue'
import Pencil from 'vue-material-design-icons/PencilOutline.vue'
import RepeatIcon from 'vue-material-design-icons/Repeat.vue'
import RepeatEndRepeat from '@/components/Editor/Repeat/RepeatEndRepeat.vue'
import RepeatExceptionWarning from '@/components/Editor/Repeat/RepeatExceptionWarning.vue'
import RepeatFreqInterval from '@/components/Editor/Repeat/RepeatFreqInterval.vue'
import RepeatFreqMonthlyOptions from '@/components/Editor/Repeat/RepeatFreqMonthlyOptions.vue'
import RepeatFreqWeeklyOptions from '@/components/Editor/Repeat/RepeatFreqWeeklyOptions.vue'
import RepeatFreqYearlyOptions from '@/components/Editor/Repeat/RepeatFreqYearlyOptions.vue'
import RepeatSummary from '@/components/Editor/Repeat/RepeatSummary.vue'
import RepeatUnsupportedWarning from '@/components/Editor/Repeat/RepeatUnsupportedWarning.vue'
import useCalendarObjectInstanceStore from '@/store/calendarObjectInstance.js'

const props = defineProps<{
	/** Whether or not the event is read-only */
	isReadOnly: boolean
	/**
	 * Whether or not the user is editing the base instance.
	 * Recurrence-rule changes on a non-base instance require a future update.
	 */
	isEditingBaseInstance: boolean
	/**
	 * Whether or not the user is editing a recurrence-exception.
	 * If yes, you can't modify the recurrence-rule
	 */
	isEditingExceptionInstance: boolean
}>()

const emit = defineEmits<{
	requireFutureUpdate: []
}>()

const calendarObjectInstanceStore = useCalendarObjectInstanceStore()

const showOptions = ref(false)

const recurrenceRule = computed<RecurrenceRule>(() => calendarObjectInstanceStore.calendarObjectInstance.recurrenceRule)

const isRepeating = computed(() => recurrenceRule.value.frequency !== 'NONE')
const isFreqWeekly = computed(() => recurrenceRule.value.frequency === 'WEEKLY')
const isFreqMonthly = computed(() => recurrenceRule.value.frequency === 'MONTHLY')
const isFreqYearly = computed(() => recurrenceRule.value.frequency === 'YEARLY')

const toggleIcon = computed(() => showOptions.value ? Check : Pencil)

const toggleTitle = computed(() => showOptions.value ? t('calendar', 'Save') : t('calendar', 'Edit'))

/**
 * Changes the interval of recurrence
 *
 * @param interval Any positive integer
 */
function changeInterval(interval: number): void {
	calendarObjectInstanceStore.changeRecurrenceInterval({ recurrenceRule: recurrenceRule.value, interval })
	modified()
}

/**
 * Changes the frequency of recurrence
 *
 * @param frequency The new frequency
 */
function changeFrequency(frequency: RecurrenceFrequency): void {
	calendarObjectInstanceStore.changeRecurrenceFrequency({ recurrenceRule: recurrenceRule.value, frequency })
	modified()
}

/**
 * Adds a day to the ByDay part of the recurrence-rule
 *
 * @param byDay Day to add
 */
function addByDay(byDay: WeekDay): void {
	calendarObjectInstanceStore.addByDayToRecurrenceRule({ recurrenceRule: recurrenceRule.value, byDay })
	modified()
}

/**
 * Removes a day from the ByDay part of the recurrence-rule
 *
 * @param byDay Day to remove
 */
function removeByDay(byDay: WeekDay): void {
	calendarObjectInstanceStore.removeByDayFromRecurrenceRule({ recurrenceRule: recurrenceRule.value, byDay })
	modified()
}

/**
 * Adds a month-day to the ByMonthDay part of the recurrence-rule
 *
 * @param byMonthDay Month-day to add
 */
function addByMonthDay(byMonthDay: number): void {
	calendarObjectInstanceStore.addByMonthDayToRecurrenceRule({ recurrenceRule: recurrenceRule.value, byMonthDay })
	modified()
}

/**
 * Removes a month-day from the ByMonthDay part of the recurrence-rule
 *
 * @param byMonthDay Month-day to remove
 */
function removeByMonthDay(byMonthDay: number): void {
	calendarObjectInstanceStore.removeByMonthDayFromRecurrenceRule({ recurrenceRule: recurrenceRule.value, byMonthDay })
	modified()
}

/**
 * Adds a month to the ByMonth part of the recurrence-rule
 *
 * @param byMonth Month to add
 */
function addByMonth(byMonth: number): void {
	calendarObjectInstanceStore.addByMonthToRecurrenceRule({ recurrenceRule: recurrenceRule.value, byMonth })
	modified()
}

/**
 * Removes a month from the ByMonth part of the recurrence-rule
 *
 * @param byMonth Month to remove
 */
function removeByMonth(byMonth: number): void {
	calendarObjectInstanceStore.removeByMonthFromRecurrenceRule({ recurrenceRule: recurrenceRule.value, byMonth })
	modified()
}

/**
 * Overrides the entire byDay-list of the recurrence-rule
 *
 * @param byDay The new by-day-list to use
 */
function setByDay(byDay: WeekDay[]): void {
	calendarObjectInstanceStore.changeRecurrenceByDay({ recurrenceRule: recurrenceRule.value, byDay })
	modified()
}

/**
 * Overrides the set-position of the recurrence-rule.
 * RFC5545 technically allows a list of set-positions, we only allow one value at most
 *
 * @param bySetPosition The new By-set-position part to set
 */
function setBySetPosition(bySetPosition: number): void {
	calendarObjectInstanceStore.changeRecurrenceBySetPosition({ recurrenceRule: recurrenceRule.value, bySetPosition })
	modified()
}

/**
 * Changes the monthly recurrence-editor from the selection of monthdays
 * to the selection of a relative position within the month
 */
function changeToBySetPositionMonthly(): void {
	calendarObjectInstanceStore.changeMonthlyRecurrenceFromByDayToBySetPosition({ recurrenceRule: recurrenceRule.value })
	modified()
}

/**
 * Changes the monthly recurrence-editor from the relative position within the month
 * to the selection of monthdays
 */
function changeToByDayMonthly(): void {
	calendarObjectInstanceStore.changeMonthlyRecurrenceFromBySetPositionToByDay({ recurrenceRule: recurrenceRule.value })
	modified()
}

/**
 * Changes the yearly recurrence-editor from the selection of monthdays
 * to the selection of a relative position within the month
 */
function changeToBySetPositionYearly(): void {
	calendarObjectInstanceStore.changeYearlyRecurrenceFromByDayToBySetPosition({ recurrenceRule: recurrenceRule.value })
	modified()
}

/**
 * Changes the yearly recurrence-editor from the relative position within a month
 * to the selection of monthdays
 */
function changeToByDayYearly(): void {
	calendarObjectInstanceStore.changeYearlyRecurrenceFromBySetPositionToByDay({ recurrenceRule: recurrenceRule.value })
	modified()
}

/**
 * Sets the recurrence-set to infinite recurrences
 */
function setInfinite(): void {
	calendarObjectInstanceStore.changeRecurrenceToInfinite({ recurrenceRule: recurrenceRule.value })
	modified()
}

/**
 * Limits the recurrence-set by an end date
 */
function changeToUntil(): void {
	calendarObjectInstanceStore.enableRecurrenceLimitByUntil({ recurrenceRule: recurrenceRule.value })
	modified()
}

/**
 * Sets the recurrence-set to end on a specific date.
 * Unlike DTEND, which is the exclusive end,
 * UNTIL is defined as the inclusive end of the recurrence-set
 *
 * @param until Date to set as new end of recurrence-set
 */
function setUntil(until: Date): void {
	calendarObjectInstanceStore.changeRecurrenceUntil({ recurrenceRule: recurrenceRule.value, until })
	modified()
}

/**
 * Limits the recurrence-set by a number of occurrences
 */
function changeToCount(): void {
	calendarObjectInstanceStore.enableRecurrenceLimitByCount({ recurrenceRule: recurrenceRule.value })
	modified()
}

/**
 * Sets the recurrence-set to end after a number of occurrences
 *
 * @param count New number of recurrences to set
 */
function setCount(count: number): void {
	calendarObjectInstanceStore.changeRecurrenceCount({ recurrenceRule: recurrenceRule.value, count })
	modified()
}

/**
 * Updates state that depends on the recurrence-rule after any change to it
 */
function modified(): void {
	if (recurrenceRule.value.isUnsupported) {
		calendarObjectInstanceStore.markRecurrenceRuleAsSupported({ recurrenceRule: recurrenceRule.value })
	}

	if (!props.isEditingBaseInstance) {
		emit('requireFutureUpdate')
	}

	const calendarObjectInstance = calendarObjectInstanceStore.calendarObjectInstance
	calendarObjectInstance.canModifyAllDay = calendarObjectInstance.eventComponent.canModifyAllDay()
}

/**
 * Toggle visibility of the options
 */
function toggleOptions(): void {
	showOptions.value = !showOptions.value
}
</script>

<template>
	<div class="property-repeat" :class="{ 'property-repeat--readonly': isReadOnly, 'does-not-repeat': recurrenceRule.frequency === 'NONE' }">
		<div class="property-repeat__summary">
			<RepeatIcon
				class="property-repeat__summary__icon"
				:name="t('calendar', 'Repeat')"
				:size="20" />
			<RepeatSummary
				class="property-repeat__summary__content"
				:recurrenceRule="recurrenceRule" />
			<Actions v-if="!isReadOnly">
				<ActionButton @click="toggleOptions">
					<template #icon>
						<component
							:is="toggleIcon"
							:size="20"
							decorative />
					</template>
					{{ toggleTitle }}
				</ActionButton>
			</Actions>
		</div>

		<NcModal
			v-if="showOptions"
			size="small"
			:name="t('calendar', 'Repeat event')"
			@close="showOptions = false">
			<div class="property-repeat__options">
				<h2>{{ t('calendar', 'Repeat event') }}</h2>
				<RepeatFreqInterval
					v-if="!isEditingExceptionInstance && !isReadOnly"
					:frequency="recurrenceRule.frequency"
					:interval="recurrenceRule.interval"
					@changeInterval="changeInterval"
					@changeFrequency="changeFrequency" />
				<RepeatFreqWeeklyOptions
					v-if="isFreqWeekly && !isEditingExceptionInstance && !isReadOnly"
					:byDay="recurrenceRule.byDay"
					@addByDay="addByDay"
					@removeByDay="removeByDay" />
				<RepeatFreqMonthlyOptions
					v-if="isFreqMonthly && !isEditingExceptionInstance && !isReadOnly"
					:byDay="recurrenceRule.byDay"
					:byMonthDay="recurrenceRule.byMonthDay"
					:bySetPosition="recurrenceRule.bySetPosition"
					@addByMonthDay="addByMonthDay"
					@removeByMonthDay="removeByMonthDay"
					@changeByDay="setByDay"
					@changeBySetPosition="setBySetPosition"
					@changeToBySetPosition="changeToBySetPositionMonthly"
					@changeToByMonthDay="changeToByDayMonthly" />
				<RepeatFreqYearlyOptions
					v-if="isFreqYearly && !isEditingExceptionInstance && !isReadOnly"
					:byDay="recurrenceRule.byDay"
					:byMonth="recurrenceRule.byMonth"
					:byMonthDay="recurrenceRule.byMonthDay"
					:bySetPosition="recurrenceRule.bySetPosition"
					@addByMonth="addByMonth"
					@removeByMonth="removeByMonth"
					@addByMonthDay="addByMonthDay"
					@removeByMonthDay="removeByMonthDay"
					@changeByDay="setByDay"
					@changeBySetPosition="setBySetPosition"
					@changeToBySetPosition="changeToBySetPositionYearly"
					@changeToByMonthDay="changeToByDayYearly" />
				<RepeatEndRepeat
					v-if="isRepeating && !isEditingExceptionInstance && !isReadOnly"
					:until="recurrenceRule.until"
					:count="recurrenceRule.count"
					@setInfinite="setInfinite"
					@setUntil="setUntil"
					@setCount="setCount"
					@changeToCount="changeToCount"
					@changeToUntil="changeToUntil" />
				<RepeatUnsupportedWarning v-if="recurrenceRule.isUnsupported && !isEditingExceptionInstance" />
				<RepeatExceptionWarning v-if="isEditingExceptionInstance" />
			</div>
			<div
				v-if="!isEditingExceptionInstance && !isReadOnly"
				class="property-repeat__options__footer">
				<NcButton variant="primary" @click="showOptions = false">
					{{ t('calendar', 'Set repetition') }}
				</NcButton>
			</div>
		</NcModal>
	</div>
</template>

<style lang="scss" scoped>
.property-repeat__options {
	padding: calc(var(--default-grid-baseline) * 4);
	display: flex;
	flex-direction: column;
	gap: calc(var(--default-grid-baseline) * 2);
}

.property-repeat__options__footer {
	padding: 0 calc(var(--default-grid-baseline) * 4) calc(var(--default-grid-baseline) * 4);
	display: flex;
	justify-content: flex-end;
}
</style>
