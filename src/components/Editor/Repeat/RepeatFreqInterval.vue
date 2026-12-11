<!--
  - SPDX-FileCopyrightText: 2019 Nextcloud GmbH and Nextcloud contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->

<script setup lang="ts">
import type { RecurrenceFrequency } from '@/types/editor/repeat.ts'

import { t } from '@nextcloud/l10n'
import { computed } from 'vue'
import NcTextField from '@nextcloud/vue/components/NcTextField'
import RepeatFreqSelect from '@/components/Editor/Repeat/RepeatFreqSelect.vue'

const props = defineProps<{
	frequency: string
	interval: number
}>()

const emit = defineEmits<{
	changeInterval: [interval: number]
	changeFrequency: [frequency: RecurrenceFrequency]
}>()

const MINIMUM_INTERVAL = 1
const MAXIMUM_INTERVAL = 366

const isIntervalDisabled = computed(() => props.frequency === 'NONE')

const repeatEveryLabel = computed(() => {
	if (isIntervalDisabled.value) {
		return t('calendar', 'Repeat')
	}

	return t('calendar', 'Repeat every')
})

const localInterval = computed<number | string>({
	get() {
		return props.interval
	},
	set(value) {
		const selectedValue = parseInt(String(value), 10)

		if (selectedValue >= MINIMUM_INTERVAL && selectedValue <= MAXIMUM_INTERVAL) {
			emit('changeInterval', selectedValue)
		}
	},
})
</script>

<template>
	<div class="repeat-option-set repeat-option-set--interval-freq">
		<NcTextField
			v-if="!isIntervalDisabled"
			v-model="localInterval"
			:label="repeatEveryLabel"
			type="number"
			class="repeat-option-set__interval"
			:min="MINIMUM_INTERVAL"
			:max="MAXIMUM_INTERVAL" />
		<RepeatFreqSelect
			class="repeat-option-set__frequency"
			:freq="frequency"
			:count="interval"
			@change="emit('changeFrequency', $event)" />
	</div>
</template>

<style lang="scss" scoped>
.repeat-option-set {
	&--interval-freq {
		display: flex;
		flex-direction: row;
		gap: var(--default-grid-baseline);
	}

	&__interval {
		flex: 1 1 0px;
	}

	&__frequency {
		min-width: initial;
		flex: 1 1 0px;
	}
}
</style>
