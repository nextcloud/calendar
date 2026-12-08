<!--
  - SPDX-FileCopyrightText: 2019 Nextcloud GmbH and Nextcloud contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->

<script setup lang="ts">
import type { WeekDay } from '@/types/editor/repeat.ts'

import { getDayNamesMin, t } from '@nextcloud/l10n'
import { NcButton } from '@nextcloud/vue'
import { computed } from 'vue'

const props = defineProps<{
	byDay: WeekDay[]
}>()

const emit = defineEmits<{
	addByDay: [day: WeekDay]
	removeByDay: [day: WeekDay]
}>()

/** Monday first, mapped to the index used by `getDayNamesMin()` (Sunday = 0) */
const WEEK_DAYS: [WeekDay, number][] = [['MO', 1], ['TU', 2], ['WE', 3], ['TH', 4], ['FR', 5], ['SA', 6], ['SU', 0]]

const options = computed(() => {
	const dayNamesMin = getDayNamesMin()

	return WEEK_DAYS.map(([value, index]) => ({
		label: dayNamesMin[index],
		value,
		selected: props.byDay.includes(value),
	}))
})

/**
 * Adds or removes a day, keeping at least one day selected
 *
 * @param day The day to toggle
 */
function toggleByDay(day: WeekDay): void {
	if (!props.byDay.includes(day)) {
		emit('addByDay', day)
	} else if (props.byDay.length > 1) {
		emit('removeByDay', day)
	}
}
</script>

<template>
	<div class="repeat-option-set repeat-option-set--weekly">
		<span class="repeat-option-set-section__title">
			{{ t('calendar', 'on') }}
		</span>
		<div class="repeat-option-set-section__grid">
			<NcButton
				v-for="option in options"
				:key="option.value"
				class="repeat-option-set-section-grid-item"
				:variant="option.selected ? 'primary' : 'secondary'"
				@click="toggleByDay(option.value)">
				{{ option.label }}
			</NcButton>
		</div>
	</div>
</template>
