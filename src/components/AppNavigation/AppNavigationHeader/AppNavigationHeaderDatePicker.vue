<!--
  - SPDX-FileCopyrightText: 2019 Nextcloud GmbH and Nextcloud contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->

<script setup lang="ts">
import { isRTL as isRTLFn, t } from '@nextcloud/l10n'
import { NcButton, NcDateTimePicker } from '@nextcloud/vue'
import { useHotKey } from '@nextcloud/vue/composables/useHotKey'
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import ChevronLeftIcon from 'vue-material-design-icons/ChevronLeft.vue'
import ChevronRightIcon from 'vue-material-design-icons/ChevronRight.vue'
import formatDateRange from '@/filters/dateRangeFormat.js'
import useSettingsStore from '@/store/settings.js'
import useWidgetStore from '@/store/widget.js'
import {
	getDateFromFirstdayParam,
	getYYYYMMDDFromDate,
	modifyDate,
} from '@/utils/date.js'

const props = defineProps<{
	isWidget?: boolean
}>()

const route = useRoute()
const router = useRouter()

const widgetStore = useWidgetStore()
const settingsStore = useSettingsStore()
const isRTL = computed(() => isRTLFn())

const selectedDate = computed<Date>(() => {
	if (props.isWidget) {
		return getDateFromFirstdayParam(widgetStore.widgetDate)
	}
	return getDateFromFirstdayParam(route.params?.firstDay ?? 'now')
})

const view = computed<string>(() => {
	if (props.isWidget) {
		return widgetStore.widgetView
	}
	return route.params.view
})

type NcDateTimePickerFormatProp = InstanceType<typeof NcDateTimePicker>['$props']['format']
const dateFormatFn = computed<NcDateTimePickerFormatProp>(() => {
	const momentLocaleValue = settingsStore.momentLocale
	const viewValue = view.value
	return function(date: Date) {
		return formatDateRange(date, viewValue, momentLocaleValue)
	}
})

const previousLabel = computed(() => {
	switch (view.value) {
		case 'timeGridDay':
			return t('calendar', 'Previous day')

		case 'timeGridWeek':
			return t('calendar', 'Previous week')

		case 'multiMonthYear':
			return t('calendar', 'Previous year')

		case 'dayGridMonth':
		default:
			return t('calendar', 'Previous month')
	}
})

const nextLabel = computed(() => {
	switch (view.value) {
		case 'timeGridDay':
			return t('calendar', 'Next day')

		case 'timeGridWeek':
			return t('calendar', 'Next week')

		case 'multiMonthYear':
			return t('calendar', 'Next year')

		case 'dayGridMonth':
		default:
			return t('calendar', 'Next month')
	}
})

/**
 * Move the selected date forward by one navigation step.
 */
function navigateTimeRangeForward(): void {
	navigateTimeRangeByFactor(1)
}

/**
 * Move the selected date backward by one navigation step.
 */
function navigateTimeRangeBackward(): void {
	navigateTimeRangeByFactor(-1)
}

/**
 * Move a date out of the weekend when weekends are hidden.
 *
 * @param date The date to start from
 * @param direction 1 to move forward or -1 to move backward
 */
function skipHiddenWeekend(date: Date, direction: number): Date {
	const isHidden = !settingsStore.showWeekends && [0, 6].includes(date.getDay())
	return isHidden ? skipHiddenWeekend(modifyDate(date, { day: direction }), direction) : date
}

/**
 * Shift the selected date by the current view's navigation unit. List views move by months.
 *
 * @param factor Number of units to move. Negative values move backward.
 */
function navigateTimeRangeByFactor(factor: number): void {
	let newDate: Date | undefined

	switch (route.params.view) {
		case 'timeGridDay': {
			// The grid shows the next visible day when the selected date is hidden
			const shownDate = skipHiddenWeekend(selectedDate.value, 1)
			newDate = skipHiddenWeekend(modifyDate(shownDate, { day: factor }), factor)
			break
		}

		case 'timeGridWeek':
			newDate = modifyDate(selectedDate.value, {
				week: factor,
			})
			break

		case 'multiMonthYear':
			newDate = modifyDate(selectedDate.value, {
				year: factor,
			})
			break

		case 'dayGridMonth':
		case 'listMonth':
		default: {
		// modifyDate is just adding one month, so we have to manually
		// set the date of month to 1. Otherwise if your date is set to
		// January 30th and you add one month, February 30th doesn't exist
		// and it automatically changes to March 1st. Same happens on March 31st.
			const firstDayOfCurrentMonth = new Date(selectedDate.value.getTime())
			firstDayOfCurrentMonth.setDate(1)
			newDate = modifyDate(firstDayOfCurrentMonth, {
				month: factor,
			})
			break
		}
	}

	// newDate is always set at this point
	// TODO: migrate modifyDate() to TypeScript to fix typing
	navigateToDate(newDate!)
}

/**
 * Update the selected date, preserving the query parameters when navigating by URL.
 *
 * @param date The date to select.
 */
async function navigateToDate(date: Date): Promise<void> {
	if (props.isWidget) {
		widgetStore.setWidgetDate({ widgetDate: getYYYYMMDDFromDate(date) })
	} else {
		// Don't push new route when day didn't change
		if (route.params.firstDay === getYYYYMMDDFromDate(date)) {
			return
		}

		const name = route.name!
		const params = {
			...route.params,
			firstDay: getYYYYMMDDFromDate(date),
		}

		await router.push({ name, params, query: route.query })
	}
}

useHotKey(['n', 'j'], () => navigateTimeRangeForward())
useHotKey(['p', 'k'], () => navigateTimeRangeBackward())
</script>

<template>
	<div class="datepicker-button-section">
		<NcButton
			v-if="!props.isWidget"
			:aria-label="isRTL ? nextLabel : previousLabel"
			:class="{ 'datepicker-button-section__right': isRTL, 'datepicker-button-section__left': !isRTL }"
			:name="isRTL ? nextLabel : previousLabel"
			@click="navigateTimeRangeBackward">
			<template #icon>
				<ChevronRightIcon v-if="isRTL" :size="22" />
				<ChevronLeftIcon v-else :size="22" />
			</template>
		</NcButton>
		<NcDateTimePicker
			class="datepicker-button-section__datepicker"
			:format="dateFormatFn"
			:modelValue="selectedDate"
			:type="view === 'multiMonthYear' ? 'year' : 'date'"
			@update:modelValue="navigateToDate" />
		<NcButton
			v-if="!props.isWidget"
			:aria-label="isRTL ? previousLabel : nextLabel"
			:class="{ 'datepicker-button-section__right': !isRTL, 'datepicker-button-section__left': isRTL }"
			:name="isRTL ? previousLabel : nextLabel"
			@click="navigateTimeRangeForward">
			<template #icon>
				<ChevronLeftIcon v-if="isRTL" :size="22" />
				<ChevronRightIcon v-else :size="22" />
			</template>
		</NcButton>
	</div>
</template>

<style lang="scss" scoped>
.datepicker-button-section__datepicker {
	:deep(input) {
		border-radius: 0 !important;
		text-align: center;
		border: 1px solid var(--color-primary-element-light-hover) !important;
		font-weight: var(--font-weight-element);
		background-color: var(--color-primary-element-light) !important;
		margin: 0 !important;

		padding: 0 !important;
		width: calc(var(--default-grid-baseline) * 54) !important;

		&:hover {
			background-color: var(--color-primary-element-light-hover) !important;
			box-shadow: none;
		}
	}

	:deep(.dp__input_not_clearable) {
		padding: 0 !important;
	}

	:deep(.dp__input_icon) {
		display: none;
	}
}
</style>
