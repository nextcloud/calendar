<!--
  - SPDX-FileCopyrightText: 2019 Nextcloud GmbH and Nextcloud contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->

<script setup lang="ts">
import type { WeekDay } from '@/types/editor/repeat.ts'

import { getMonthNamesShort, t } from '@nextcloud/l10n'
import {
	NcButton,
	NcCheckboxRadioSwitch,
} from '@nextcloud/vue'
import { computed, useId } from 'vue'
import RepeatFirstLastSelect from '@/components/Editor/Repeat/RepeatFirstLastSelect.vue'
import RepeatOnTheSelect from '@/components/Editor/Repeat/RepeatOnTheSelect.vue'
import logger from '@/utils/logger.js'

const props = withDefaults(defineProps<{
	byDay: WeekDay[]
	byMonth: number[]
	byMonthDay: number[]
	bySetPosition?: number | null
}>(), {
	bySetPosition: null,
})

const emit = defineEmits<{
	addByMonth: [byMonth: number]
	removeByMonth: [byMonth: number]
	addByMonthDay: [byMonthDay: number]
	removeByMonthDay: [byMonthDay: number]
	changeToByMonthDay: []
	changeToBySetPosition: []
	changeByDay: [byDay: WeekDay[]]
	changeBySetPosition: [bySetPosition: number]
}>()

const radioInputId = useId() + '-radio-select'

const byMonthOptions = computed(() => {
	const monthNamesShort = getMonthNamesShort()
	logger.debug('byMonthOptions', { byMonth: props.byMonth })
	return monthNamesShort.map((monthName, index) => ({
		label: monthName,
		value: index + 1,
		selected: props.byMonth.includes(index + 1),
	}))
})

const byMonthDayOptions = computed(() => {
	const options = []
	for (let i = 1; i <= 31; i++) {
		options.push({
			label: i,
			value: i,
			selected: props.byMonthDay.includes(i),
		})
	}
	return options
})

const byMonthDayEnabled = computed(() => props.byMonthDay.length > 0)

/**
 * Adds or removes a month, keeping at least one month selected
 *
 * @param byMonth The month to toggle
 */
function toggleByMonth(byMonth: number): void {
	if (!props.byMonth.includes(byMonth)) {
		emit('addByMonth', byMonth)
	} else if (props.byMonth.length > 1) {
		emit('removeByMonth', byMonth)
	}
}

/**
 * Adds or removes a month-day, keeping at least one month-day selected
 *
 * @param byMonthDay The month-day to toggle
 */
function toggleByMonthDay(byMonthDay: number): void {
	if (!props.byMonthDay.includes(byMonthDay)) {
		emit('addByMonthDay', byMonthDay)
	} else if (props.byMonthDay.length > 1) {
		emit('removeByMonthDay', byMonthDay)
	}
}

/**
 * Switches to the selection of month-days
 */
function enableByMonthDay(): void {
	if (byMonthDayEnabled.value) {
		return
	}

	emit('changeToByMonthDay')
}

/**
 * Switches to the selection of a relative position within the month
 */
function enableBySetPosition(): void {
	if (!byMonthDayEnabled.value) {
		return
	}

	emit('changeToBySetPosition')
}
</script>

<template>
	<div class="repeat-option-set repeat-option-set--yearly">
		<div class="repeat-option-set-section">
			<div class="repeat-option-set-section__grid">
				<NcButton
					v-for="option in byMonthOptions"
					:key="option.value"
					class="repeat-option-set-section-grid-item"
					:variant="option.selected ? 'primary' : 'secondary'"
					@click="toggleByMonth(option.value)">
					{{ option.label }}
				</NcButton>
			</div>
		</div>
		<div class="repeat-option-set-section">
			<NcCheckboxRadioSwitch
				class="repeat-option-set-section__title"
				type="radio"
				:name="radioInputId"
				:modelValue="byMonthDayEnabled"
				@update:modelValue="enableByMonthDay">
				{{ t('calendar', 'On specific day') }}
			</NcCheckboxRadioSwitch>
			<div class="repeat-option-set-section__grid">
				<NcButton
					v-for="option in byMonthDayOptions"
					:key="option.value"
					class="repeat-option-set-section-grid-item"
					:variant="option.selected ? 'primary' : 'secondary'"
					:disabled="!byMonthDayEnabled"
					@click="toggleByMonthDay(option.value)">
					{{ option.label }}
				</NcButton>
			</div>
		</div>
		<div class="repeat-option-set-section repeat-option-set-section--on-the-select">
			<NcCheckboxRadioSwitch
				class="repeat-option-set-section__title"
				type="radio"
				:name="radioInputId"
				:modelValue="!byMonthDayEnabled"
				@update:modelValue="enableBySetPosition">
				{{ t('calendar', 'On the') }}
			</NcCheckboxRadioSwitch>
			<RepeatFirstLastSelect
				:bySetPosition="bySetPosition"
				:disabled="byMonthDayEnabled"
				@change="emit('changeBySetPosition', $event)" />
			<RepeatOnTheSelect
				:byDay="byDay"
				:disabled="byMonthDayEnabled"
				@change="emit('changeByDay', $event)" />
		</div>
	</div>
</template>
