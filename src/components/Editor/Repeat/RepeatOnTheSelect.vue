<!--
  - SPDX-FileCopyrightText: 2019 Nextcloud GmbH and Nextcloud contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->

<script setup lang="ts">
import type { WeekDay } from '@/types/editor/repeat.ts'

import { getDayNames, t } from '@nextcloud/l10n'
import { NcSelect } from '@nextcloud/vue'
import { computed } from 'vue'

interface ByDayOption {
	label: string
	value: WeekDay[]
}

const props = defineProps<{
	byDay: WeekDay[]
	disabled: boolean
}>()

const emit = defineEmits<{
	change: [byDay: WeekDay[]]
}>()

const options = computed<ByDayOption[]>(() => {
	const dayNames = getDayNames()

	return [{
		label: dayNames[1],
		value: ['MO'],
	}, {
		label: dayNames[2],
		value: ['TU'],
	}, {
		label: dayNames[3],
		value: ['WE'],
	}, {
		label: dayNames[4],
		value: ['TH'],
	}, {
		label: dayNames[5],
		value: ['FR'],
	}, {
		label: dayNames[6],
		value: ['SA'],
	}, {
		label: dayNames[0],
		value: ['SU'],
	}, {
		label: t('calendar', 'day'),
		value: ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'],
	}, {
		label: t('calendar', 'weekday'),
		value: ['MO', 'TU', 'WE', 'TH', 'FR'],
	}, {
		label: t('calendar', 'weekend day'),
		value: ['SU', 'SA'],
	}]
})

const selected = computed<ByDayOption | undefined>({
	get() {
		const byDay = props.byDay.slice().sort().join(',')
		return options.value.find((option) => option.value.slice().sort().join(',') === byDay)
	},
	set(value) {
		if (!value) {
			return
		}

		emit('change', value.value)
	},
})
</script>

<template>
	<NcSelect
		v-model="selected"
		:allowEmpty="false"
		:options="options"
		:disabled="disabled"
		:placeholder="t('calendar', 'Monday')"
		:clearable="false"
		:ariaLabelCombobox="t('calendar', 'Day of week')"
		inputId="repeat-on-the"
		label="label" />
</template>
