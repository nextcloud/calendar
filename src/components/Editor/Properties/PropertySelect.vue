<!--
  - SPDX-FileCopyrightText: 2019 Nextcloud GmbH and Nextcloud contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->

<script setup lang="ts">
import type { PropertyModel, PropertyOption } from '@/composables/usePropertyModel.ts'

import { NcSelect } from '@nextcloud/vue'
import { computed } from 'vue'
import { usePropertyModel } from '@/composables/usePropertyModel.ts'

const props = withDefaults(defineProps<{
	/** Information about the displayed property, see `src/models/rfcProps.js` */
	propModel: PropertyModel
	/** Whether the event is viewed read-only */
	isReadOnly: boolean
	/** The value of the property */
	value: string | number | null
	/** Whether to show the icon left of the input */
	showIcon?: boolean
}>(), {
	showIcon: true,
})

const emit = defineEmits<{
	'update:value': [value: string | number]
}>()

const { icon, info, placeholder, readableName } = usePropertyModel(props)

const options = computed<PropertyOption[]>(() => props.propModel.options ?? [])

const selectedValue = computed<PropertyOption | undefined>({
	get() {
		const value = props.value || props.propModel.defaultValue
		return options.value.find((option) => option.value === value)
	},
	set(selectedOption) {
		if (!selectedOption) {
			return
		}

		emit('update:value', selectedOption.value)
	},
})
</script>

<template>
	<div class="property-select">
		<component
			:is="icon"
			:title="info"
			:size="20"
			:name="readableName"
			class="property-select__icon"
			:class="{ 'property-select__icon--hidden': !showIcon }" />

		<div
			class="property-select__input">
			<!-- Ignore default margin, because we use flex gap for spacing. -->
			<NcSelect
				v-if="!isReadOnly"
				v-model="selectedValue"
				:style="{ marginBlock: 0 }"
				:options="options"
				:searchable="false"
				:name="readableName"
				:placeholder="placeholder"
				:clearable="false"
				:inputId="readableName + '-select-input'"
				:inputLabel="readableName"
				:ariaLabelListbox="readableName"
				label="label" />
			<span v-else>{{ selectedValue?.label }}</span>
		</div>
	</div>
</template>

<style lang="scss" scoped>
.property-select__input {
	// Makes input always use full width.
	flex: auto;

	display: flex;
	// Makes content take full width.
	flex-direction: column;
	// Centers content if it is smaller than the minimal width.
	// Relevant if readonly text is shown instead of a select.
	justify-content: center;
}
</style>
