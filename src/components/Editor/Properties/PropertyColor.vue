<!--
  - SPDX-FileCopyrightText: 2020 Nextcloud GmbH and Nextcloud contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->

<script setup lang="ts">
import type { PropertyModel } from '@/composables/usePropertyModel.ts'

import { t } from '@nextcloud/l10n'
import { NcButton, NcColorPicker } from '@nextcloud/vue'
import { computed, ref } from 'vue'
import Undo from 'vue-material-design-icons/Undo.vue'
import { usePropertyModel } from '@/composables/usePropertyModel.ts'

const props = withDefaults(defineProps<{
	/** Information about the displayed property, see `src/models/rfcProps.js` */
	propModel: PropertyModel
	/** Whether the event is viewed read-only */
	isReadOnly: boolean
	/** The custom color of the event as HEX, null if it uses the calendar color */
	value: string | null
	/** Whether to show the icon left of the input */
	showIcon?: boolean
	/** The color of the calendar this event is in */
	calendarColor?: string | null
}>(), {
	showIcon: true,
	calendarColor: null,
})

const emit = defineEmits<{
	'update:value': [color: string | null]
}>()

const { icon, readableName } = usePropertyModel(props)

const selectorOpen = ref(false)

const selectedColor = computed(() => props.value || props.calendarColor)
</script>

<template>
	<div class="property-color" :class="{ 'property-color--readonly': isReadOnly }">
		<component
			:is="icon"
			:size="20"
			:name="readableName"
			class="property-color__icon"
			:class="{ 'property-color__icon--hidden': !showIcon }"
			decorative />

		<div
			v-if="isReadOnly"
			class="property-color__input property-color__input--readonly">
			<!-- eslint-disable-next-line vue/singleline-html-element-content-newline -->
			<div
				class="property-color__color-preview"
				:style="{ 'background-color': selectedColor }" />
		</div>
		<div
			v-else
			class="property-color__input">
			<NcColorPicker
				v-model:open="selectorOpen"
				:modelValue="selectedColor"
				:advancedFields="true"
				@submit="emit('update:value', $event)">
				<NcButton
					class="property-color__color-preview"
					:ariaLabel="t('calendar', 'Open color picker')"
					:style="{ 'background-color': selectedColor }" />
			</NcColorPicker>
			<NcButton
				v-if="!isReadOnly && !!value"
				variant="tertiary"
				:ariaLabel="t('calendar', 'Remove color')"
				@click="emit('update:value', null)">
				<template #icon>
					<Undo :size="20" decorative />
				</template>
			</NcButton>
		</div>
	</div>
</template>
