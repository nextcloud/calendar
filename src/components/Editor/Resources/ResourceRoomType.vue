<!--
  - SPDX-FileCopyrightText: 2021 Nextcloud GmbH and Nextcloud contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->

<script setup lang="ts">
import { t } from '@nextcloud/l10n'
import { NcSelect } from '@nextcloud/vue'
import { computed } from 'vue'
import { getAllRoomTypes } from '@/models/resourceProps'

interface RoomTypeOption {
	value: string
	label: string
}

const props = defineProps<{
	modelValue: string
}>()

const emit = defineEmits<{
	'update:modelValue': [value: string]
}>()

const placeholder = t('calendar', 'Room type')

const options = computed<RoomTypeOption[]>(() => [
	{ value: '', label: t('calendar', 'Any') },
	...getAllRoomTypes(),
])

const selectedOption = computed<RoomTypeOption | undefined>({
	get() {
		// Selecting 'Any' resets the input
		if (props.modelValue === '') {
			return undefined
		}

		return options.value.find((option) => option.value === props.modelValue)
	},

	set(option) {
		emit('update:modelValue', option?.value ?? '')
	},
})
</script>

<template>
	<div class="resource-room-type">
		<div class="resource-room-type__input">
			<NcSelect
				v-model="selectedOption"
				:options="options"
				:placeholder="placeholder"
				:clearable="false"
				:ariaLabelCombobox="t('calendar', 'Room type')"
				inputId="resource-room-type"
				label="label">
				<template #option="option">
					<div>{{ option.label !== null ? option.label : "" }}</div>
				</template>
			</NcSelect>
		</div>
	</div>
</template>

<style scoped>
:deep(#value) {
  width: 0;
}
</style>
