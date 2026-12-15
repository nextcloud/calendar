<!--
  - SPDX-FileCopyrightText: 2019 Nextcloud GmbH and Nextcloud contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->

<script setup lang="ts">
import type { PropertyModel, PropertyOption } from '@/composables/usePropertyModel.ts'

import { getLocale } from '@nextcloud/l10n'
import { NcSelect } from '@nextcloud/vue'
import { computed, ref } from 'vue'
import PropertySelectMultipleColoredOption from '@/components/Editor/Properties/PropertySelectMultipleColoredOption.vue'
import PropertySelectMultipleColoredTag from '@/components/Editor/Properties/PropertySelectMultipleColoredTag.vue'
import { usePropertyModel } from '@/composables/usePropertyModel.ts'

const props = withDefaults(defineProps<{
	/** Information about the displayed property, see `src/models/rfcProps.js` */
	propModel: PropertyModel
	/** Whether the event is viewed read-only */
	isReadOnly: boolean
	/** The selected values */
	value: string[]
	/** Whether to show the icon left of the input */
	showIcon?: boolean
	coloredOptions?: boolean
}>(), {
	showIcon: true,
	coloredOptions: false,
})

const emit = defineEmits<{
	removeSingleValue: [value: string | number]
	addSingleValue: [value: string | number]
}>()

const { icon, info, placeholder, readableName } = usePropertyModel(props)

const selectionData = ref<PropertyOption[]>([])
/** Custom options removed from the selection, kept to still offer them */
const customLabelBuffer = ref<PropertyOption[]>([])

const display = computed(() => !(props.isReadOnly && selectionData.value.length === 0))

const options = computed<PropertyOption[]>(() => {
	const options = (props.propModel.options ?? []).slice()
	for (const category of selectionData.value) {
		if (options.find((option) => option.value === category.value)) {
			continue
		}

		// Add pseudo options for unknown values
		options.push({
			value: category.value,
			label: category.label,
		})
	}

	for (const category of props.value) {
		if (!options.find((option) => option.value === category) && category !== undefined) {
			options.splice(options.findIndex((options) => options.value === category), 1)
		}
	}

	for (const category of customLabelBuffer.value) {
		if (!options.find((option) => option.value === category.value)) {
			options.push(category)
		}
	}

	return options
		.sort((a, b) => {
			return a.label.localeCompare(
				b.label,
				getLocale().replace('_', '-'),
				{ sensitivity: 'base' },
			)
		})
})

for (const category of props.value) {
	// Create and select pseudo option if is not yet known
	const option = options.value.find((option) => option.value === category)
		?? { label: category, value: category }
	selectionData.value.push(option)
}

/**
 * Removes a value from the selection
 *
 * @param value The deselected option
 */
function unselectValue(value: PropertyOption | null): void {
	if (!value) {
		return
	}

	emit('removeSingleValue', value.value)

	selectionData.value.splice(selectionData.value.findIndex((option) => option.value === value.value), 1)

	if (!(props.propModel.options ?? []).find((option) => option.value === value.value)) {
		customLabelBuffer.value.push(value)
	}
}

/**
 * Adds a value to the selection
 *
 * @param value The selected or created option
 */
function tag(value: PropertyOption | null): void {
	if (!value) {
		return
	}

	// budget deselectFromDropdown since the vue-select implementation doesn't work
	if (selectionData.value.find((option) => option.value === value.value)) {
		selectionData.value.splice(selectionData.value.findIndex((option) => option.value === value.value), 1)
	}

	selectionData.value.push(value)
	emit('addSingleValue', value.value)
}
</script>

<template>
	<div v-if="display" class="property-select-multiple">
		<component
			:is="icon"
			:title="info"
			:size="20"
			:name="readableName"
			class="property-select-multiple__icon"
			:class="{ 'property-select-multiple__icon--hidden': !showIcon }" />

		<div
			class="property-select-multiple__input"
			:class="{ 'property-select-multiple__input--readonly': isReadOnly }">
			<NcSelect
				v-if="!isReadOnly"
				:modelValue="selectionData"
				:options="options"
				:searchable="true"
				:placeholder="placeholder"
				:name="readableName"
				:multiple="true"
				:taggable="true"
				:noWrap="false"
				:deselectFromDropdown="false"
				:createOption="(label: string) => ({ value: label, label })"
				:inputId="readableName + '-select-multiple-input'"
				:inputLabel="readableName"
				:ariaLabelListbox="readableName"
				label="label"
				@option:selecting="tag"
				@option:deselected="unselectValue">
				<template v-if="coloredOptions" #option="scope">
					<PropertySelectMultipleColoredOption :option="scope" />
				</template>
				<template v-if="coloredOptions" #selected-option-container="scope">
					<PropertySelectMultipleColoredOption :option="scope.option" :closeable="true" @deselect="unselectValue" />
				</template>
			</NcSelect>
			<!-- eslint-disable-next-line vue/singleline-html-element-content-newline -->
			<div v-else class="property-select-multiple-colored-tag-wrapper">
				<PropertySelectMultipleColoredTag
					v-for="singleValue in value"
					:key="singleValue"
					:option="singleValue" />
			</div>
		</div>
	</div>
</template>
