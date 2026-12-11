<!--
  - SPDX-FileCopyrightText: 2019 Nextcloud GmbH and Nextcloud contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->

<script setup lang="ts">
import { t } from '@nextcloud/l10n'
import { NcSelect } from '@nextcloud/vue'
import { computed } from 'vue'
import { getTranslatedOrdinalNumber } from '@/filters/recurrenceRuleFormat.js'

interface SetPositionOption {
	label: string
	value: number
}

const props = withDefaults(defineProps<{
	bySetPosition?: number | null
	disabled: boolean
}>(), {
	bySetPosition: null,
})

const emit = defineEmits<{
	change: [bySetPosition: number]
}>()

const options = computed<SetPositionOption[]>(() => [1, 2, 3, 4, 5, -2, -1].map((ordinal) => ({
	label: getTranslatedOrdinalNumber(ordinal),
	value: ordinal,
})))

const selected = computed<SetPositionOption | undefined>({
	get() {
		return options.value.find((option) => option.value === props.bySetPosition)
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
		:placeholder="t('calendar', 'first')"
		:clearable="false"
		:ariaLabelCombobox="t('calendar', 'Week occurrence')"
		inputId="repeat-first-last"
		label="label" />
</template>
