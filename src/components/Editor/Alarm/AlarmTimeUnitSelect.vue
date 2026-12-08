<!--
  - SPDX-FileCopyrightText: 2019 Nextcloud GmbH and Nextcloud contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->

<script setup lang="ts">
import type { AlarmUnit } from '@/types/editor/alarm.ts'

import { t } from '@nextcloud/l10n'
import { NcSelect } from '@nextcloud/vue'
import { computed } from 'vue'

interface UnitOption {
	label: string
	unit: AlarmUnit
}

const props = defineProps<{
	unit: AlarmUnit
	isAllDay: boolean
	disabled: boolean
}>()

const emit = defineEmits<{
	change: [unit: AlarmUnit]
}>()

/**
 * Seconds are only offered when the alarm already uses them.
 * All-day events only get days and weeks, unless the alarm already uses minutes or hours.
 */
const options = computed<UnitOption[]>(() => {
	const options: UnitOption[] = []

	if (props.unit === 'seconds') {
		options.push({
			label: t('calendar', 'seconds'),
			unit: 'seconds',
		})
	}

	if (!props.isAllDay || ['minutes', 'hours'].includes(props.unit)) {
		options.push({
			label: t('calendar', 'minutes'),
			unit: 'minutes',
		})
		options.push({
			label: t('calendar', 'hours'),
			unit: 'hours',
		})
	}

	options.push({
		label: t('calendar', 'days'),
		unit: 'days',
	})
	options.push({
		label: t('calendar', 'weeks'),
		unit: 'weeks',
	})

	return options
})

const selected = computed<UnitOption | undefined>({
	get() {
		return options.value.find((o) => o.unit === props.unit)
	},
	set(value) {
		if (!value) {
			return
		}

		emit('change', value.unit)
	},
})
</script>

<template>
	<NcSelect
		v-model="selected"
		:allowEmpty="false"
		:options="options"
		:disabled="disabled"
		:clearable="false"
		:ariaLabelCombobox="t('calendar', 'Time unit')"
		inputId="alarm-time-unit"
		label="label" />
</template>
