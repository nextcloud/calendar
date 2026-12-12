<!--
  - SPDX-FileCopyrightText: 2019 Nextcloud GmbH and Nextcloud contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->

<script setup lang="ts">
import type { PropertyOption } from '@/composables/usePropertyModel.ts'

import { computed } from 'vue'
import logger from '@/utils/logger.js'
import { uidToColor } from '@/utils/uidToColor.js'

const props = withDefaults(defineProps<{
	option: string | PropertyOption
	closeable?: boolean
}>(), {
	closeable: false,
})

const emit = defineEmits<{
	deselect: [option: string | PropertyOption]
}>()

const label = computed<string>(() => {
	logger.debug('Option render', { option: props.option })
	if (typeof props.option === 'string') {
		return props.option
	}

	return props.option.label
})

const color = computed(() => {
	const color = uidToColor(label.value)
	return `rgb(${color.r},${color.g},${color.b})`
})
</script>

<template>
	<span class="property-select-multiple-colored-tag">
		<div class="property-select-multiple-colored-tag__color-indicator" :style="{ 'background-color': color }" />
		<span class="property-select-multiple-colored-tag__label">{{ label }}</span>
		<div v-if="closeable" class="icon icon-close" @click="emit('deselect', option)" />
	</span>
</template>
