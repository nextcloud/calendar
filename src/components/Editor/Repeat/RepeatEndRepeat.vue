<!--
  - SPDX-FileCopyrightText: 2019 Nextcloud GmbH and Nextcloud contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->

<script setup lang="ts">
import { t } from '@nextcloud/l10n'
import { NcSelect, NcTextField } from '@nextcloud/vue'
import { computed } from 'vue'
import DatePicker from '@/components/Shared/DatePicker.vue'
import useCalendarObjectInstanceStore from '@/store/calendarObjectInstance.js'

type EndType = 'never' | 'until' | 'count'

interface EndTypeOption {
	label: string
	value: EndType
}

const props = withDefaults(defineProps<{
	count?: number | null
	until?: Date | null
}>(), {
	count: null,
	until: null,
})

const emit = defineEmits<{
	changeToUntil: []
	changeToCount: []
	setInfinite: []
	setUntil: [until: Date]
	setCount: [count: number]
}>()

const MINIMUM_COUNT = 1
const MAXIMUM_COUNT = 3500

const calendarObjectInstanceStore = useCalendarObjectInstanceStore()

/** The earliest date the user can select in the until date-picker */
const minimumDate = computed<Date>(() => calendarObjectInstanceStore.calendarObjectInstance.startDate)

const isUntil = computed(() => props.count === null && props.until !== null)

const isCount = computed(() => props.count !== null && props.until === null)

const options = computed<EndTypeOption[]>(() => [{
	label: t('calendar', 'never'),
	value: 'never',
}, {
	label: t('calendar', 'on date'),
	value: 'until',
}, {
	label: t('calendar', 'after'),
	value: 'count',
}])

const selectedOption = computed<EndTypeOption | undefined>({
	get() {
		let endType: EndType = 'never'
		if (props.count !== null) {
			endType = 'count'
		} else if (props.until !== null) {
			endType = 'until'
		}

		return options.value.find((option) => option.value === endType)
	},
	set(value) {
		if (!value) {
			return
		}

		switch (value.value) {
			case 'until':
				emit('changeToUntil')
				break

			case 'count':
				emit('changeToCount')
				break

			case 'never':
			default:
				emit('setInfinite')
		}
	},
})

/**
 * Changes the number of occurrences in this recurrence-set
 *
 * @param value The input value
 */
function changeCount(value: string | number): void {
	const selectedValue = parseInt(String(value), 10)

	if (selectedValue >= MINIMUM_COUNT && selectedValue <= MAXIMUM_COUNT) {
		emit('setCount', selectedValue)
	}
}
</script>

<template>
	<div class="repeat-option-set repeat-option-set--end">
		<label for="repeat-end-type-select" class="repeat-option-end__label">{{ t('calendar', 'End repeat') }}</label>
		<NcSelect
			v-model="selectedOption"
			class="repeat-option-end__end-type-select"
			:options="options"
			:searchable="false"
			:inputOutside="true"
			:clearable="false"
			inputId="repeat-end-type-select"
			label="label" />
		<DatePicker
			v-if="isUntil"
			class="repeat-option-end__until"
			:min="minimumDate"
			:date="until"
			type="date"
			:ariaLabel="t('calendar', 'End repeat date')"
			:appendToBody="true"
			@change="emit('setUntil', $event)" />
		<NcTextField
			v-if="isCount"
			class="repeat-option-end__count"
			type="number"
			:label="t('calendar', 'Occurrences')"
			:modelValue="String(count)"
			@update:modelValue="changeCount" />
	</div>
</template>
