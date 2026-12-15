<!--
  - SPDX-FileCopyrightText: 2019 Nextcloud GmbH and Nextcloud contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->

<script setup lang="ts">
import type { PropertyOption } from '@/composables/usePropertyModel.ts'

import { computed } from 'vue'
import { generateTextColorForRGB } from '@/utils/color.js'
import { uidToColor } from '@/utils/uidToColor.js'

const props = defineProps<{
	option: string | PropertyOption
}>()

const label = computed<string>(() => typeof props.option === 'string' ? props.option : props.option.label)

const colorObject = computed(() => uidToColor(label.value))

const borderColor = computed(() => `rgb(${colorObject.value.r},${colorObject.value.g},${colorObject.value.b})`)

const color = computed(() => `rgba(${colorObject.value.r},${colorObject.value.g},${colorObject.value.b},0.7)`)

const textColor = computed(() => generateTextColorForRGB({
	red: colorObject.value.r,
	green: colorObject.value.g,
	blue: colorObject.value.b,
}))
</script>

<template>
	<span
		class="multiselect__tag"
		:style="{ 'background-color': color, 'border-color': borderColor, color: textColor }">
		<span>{{ label }}</span>
	</span>
</template>
