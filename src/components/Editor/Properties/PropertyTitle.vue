<!--
  - SPDX-FileCopyrightText: 2019 Nextcloud GmbH and Nextcloud contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->

<script setup lang="ts">
import { getLanguage, isRTL, t } from '@nextcloud/l10n'
import { NcTextField } from '@nextcloud/vue'
import vFocus from '@/directives/focus.js'

withDefaults(defineProps<{
	isReadOnly: boolean
	isCancelled?: boolean
	value?: string
}>(), {
	isCancelled: false,
	value: '',
})

const emit = defineEmits<{
	'update:value': [value: string]
}>()

const isTextRTL = isRTL(getLanguage())
</script>

<template>
	<div class="property-title" :class="{ 'property-title--readonly': isReadOnly }">
		<div
			class="property-title__input"
			:class="{ 'property-title__input--readonly': isReadOnly }">
			<NcTextField
				v-if="!isReadOnly"
				v-focus
				:placeholder="t('calendar', 'Title')"
				:label="t('calendar', 'Title')"
				:labelOutside="true"
				:modelValue="value"
				@update:modelValue="emit('update:value', $event)" />
			<!-- eslint-disable-next-line vue/singleline-html-element-content-newline -->
			<div v-else :class="{ 'property-title__input__rtl': isTextRTL, 'property-title__input--cancelled': isCancelled }">{{ value }}</div>
		</div>
	</div>
</template>

<style scoped lang="scss">
.property-title__input--readonly {
	white-space: pre-wrap;
	overflow-wrap: break-word;
}

.property-title__input--cancelled {
	text-decoration-line: line-through;
	opacity: 0.7;
}
</style>
