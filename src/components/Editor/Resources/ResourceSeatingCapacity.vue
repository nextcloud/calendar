<!--
  - SPDX-FileCopyrightText: 2021 Nextcloud GmbH and Nextcloud contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->

<script setup lang="ts">
import { t } from '@nextcloud/l10n'
import NcTextField from '@nextcloud/vue/components/NcTextField'

defineProps<{
	modelValue: number
}>()

const emit = defineEmits<{
	'update:modelValue': [value: number]
}>()

const placeholder = t('calendar', 'Minimum seating capacity')

/**
 * Emit the entered capacity, or NaN when the input is not a number
 *
 * @param value Raw input value
 */
function changeValue(value: string | number): void {
	const parsedValue = parseInt(String(value), 10)
	emit('update:modelValue', Number.isNaN(parsedValue) ? NaN : parsedValue)
}
</script>

<template>
	<div class="resource-capacity">
		<NcTextField
			:label="placeholder"
			type="number"
			min="0"
			:placeholder="placeholder"
			:modelValue="modelValue"
			@update:modelValue="changeValue" />
	</div>
</template>

<style lang="scss" scoped>
.resource-capacity {
	width: 300px;
	padding-bottom: 2px;
}
</style>
