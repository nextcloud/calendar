<!--
  - SPDX-FileCopyrightText: 2019 Nextcloud GmbH and Nextcloud contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->

<script setup lang="ts">
import type { RecurrenceFrequency } from '@/types/editor/repeat.ts'

import { n, t } from '@nextcloud/l10n'
import { NcSelect } from '@nextcloud/vue'
import { computed } from 'vue'

interface FrequencyOption {
	label: string
	freq: RecurrenceFrequency
}

const props = defineProps<{
	freq: string
	count: number
}>()

const emit = defineEmits<{
	change: [freq: RecurrenceFrequency]
}>()

const options = computed<FrequencyOption[]>(() => [{
	label: t('calendar', 'never'),
	freq: 'NONE',
}, {
	label: n('calendar', 'day', 'days', props.count),
	freq: 'DAILY',
}, {
	label: n('calendar', 'week', 'weeks', props.count),
	freq: 'WEEKLY',
}, {
	label: n('calendar', 'month', 'months', props.count),
	freq: 'MONTHLY',
}, {
	label: n('calendar', 'year', 'years', props.count),
	freq: 'YEARLY',
}])

const selected = computed<FrequencyOption | undefined>({
	get() {
		return options.value.find((o) => o.freq === props.freq)
	},
	set(value) {
		if (!value) {
			return
		}

		emit('change', value.freq)
	},
})
</script>

<template>
	<NcSelect
		v-model="selected"
		:allowEmpty="false"
		:options="options"
		:clearable="false"
		:ariaLabelCombobox="t('calendar', 'Repeat frequency')"
		inputId="freq"
		label="label" />
</template>
