<!--
  - SPDX-FileCopyrightText: 2019 Nextcloud GmbH and Nextcloud contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->

<script setup lang="ts">
import { DateTimeValue } from '@nextcloud/calendar-js'
import { t } from '@nextcloud/l10n'
import moment from '@nextcloud/moment'
import { NcButton, NcTimezonePicker } from '@nextcloud/vue'
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import CalendarIcon from 'vue-material-design-icons/CalendarOutline.vue'
import IconTimezone from 'vue-material-design-icons/Web.vue'
import DatePicker from '@/components/Shared/DatePicker.vue'
import getTimezoneManager from '@/services/timezoneDataProviderService.js'
import useSettingsStore from '@/store/settings.js'
import { getDateFromDateTimeValue } from '@/utils/date'

const props = withDefaults(defineProps<{
	/** Whether or not the editor is viewed in read-only */
	isReadOnly: boolean
	startDate: Date
	startTimezone: string
	endDate: Date
	endTimezone: string
	isAllDay: boolean
	/**
	 * Whether or not the user can toggle the all-day property.
	 * This is set to false, whenever this event is part of a recurrence-set
	 */
	canModifyAllDay: boolean
	/** The current timezone of the user, used to highlight events in a different timezone */
	userTimezone: string
	wrap?: boolean
}>(), {
	wrap: true,
})

const emit = defineEmits<{
	updateStartDate: [date: Date]
	updateStartTime: [date: Date]
	updateStartTimezone: [timezone: string]
	updateEndTimezone: [timezone: string]
	updateEndDate: [date: Date]
	updateEndTime: [date: Date]
}>()

const MOBILE_MAX_WIDTH = 840

const settingsStore = useSettingsStore()

const showTimezoneSelect = ref(false)
const windowWidth = ref(window.innerWidth)

/** Accessible name of the button that reveals the time zone pickers */
const timezoneButtonLabel = computed(() => t('calendar', 'Change time zone (current: {timezone})', { timezone: props.startTimezone }))

const formattedStart = computed(() => formatDate(props.startDate))

const formattedEnd = computed(() => formatDate(props.endDate))

const highlightTimezones = computed(() => props.startTimezone !== props.userTimezone || props.endTimezone !== props.userTimezone)

/** Whether the event is an all-day event that starts and ends on the same date */
const isAllDayOneDayEvent = computed(() => props.isAllDay
	&& props.startDate.getDate() === props.endDate.getDate()
	&& props.startDate.getMonth() === props.endDate.getMonth()
	&& props.startDate.getFullYear() === props.endDate.getFullYear())

const isMobile = computed(() => windowWidth.value <= MOBILE_MAX_WIDTH)

const subtitleStart = computed(() => getSubtitle(props.startDate, props.startTimezone))

const subtitleEnd = computed(() => getSubtitle(props.endDate, props.endTimezone))

onMounted(() => {
	if (props.startTimezone !== props.endTimezone) {
		showTimezoneSelect.value = true
	}

	window.addEventListener('resize', updateWindowWidth)
})

onBeforeUnmount(() => {
	window.removeEventListener('resize', updateWindowWidth)
})

/**
 * Formats a date for the read-only view, without time for all-day events
 *
 * @param date The date to format
 */
function formatDate(date: Date): string {
	return moment(date).locale(settingsStore.momentLocale).format(props.isAllDay ? 'll' : 'lll')
}

/**
 * The time in the user's timezone, if it differs from the time in the event's timezone
 *
 * @param date The date of the event
 * @param timezone The timezone of the date
 */
function getSubtitle(date: Date, timezone: string): string | null {
	if (props.isAllDay) {
		return null
	}

	const localDate = getDateInUserTimezone(date, timezone)
	if (localDate.getTime() === date.getTime()) {
		return null
	}

	return moment(localDate).locale(settingsStore.momentLocale).format('LT')
}

/**
 * Updates the timezone of the start date, also applying it to the end date
 *
 * @param value The new start timezone, null if it did not change
 */
function changeStartTimezone(value: string | null): void {
	if (!value) {
		return
	}

	emit('updateStartTimezone', value)
	emit('updateEndTimezone', value)
}

/**
 * Updates the timezone of the end date
 *
 * @param value The new end timezone, null if it did not change
 */
function changeEndTimezone(value: string | null): void {
	if (!value) {
		return
	}

	emit('updateEndTimezone', value)
}

/**
 * Converts a date from the given timezone into the user's timezone
 *
 * @param date The date to convert
 * @param timezone The timezone of the date
 */
function getDateInUserTimezone(date: Date, timezone: string): Date {
	const tzManager = getTimezoneManager()
	const dateTimezone = tzManager.getTimezoneForId(timezone)
	const userTimezone = tzManager.getTimezoneForId(props.userTimezone)

	const dateTimeValue = DateTimeValue.fromJSDate(date)
	dateTimeValue.replaceTimezone(dateTimezone)
	return getDateFromDateTimeValue(dateTimeValue.getInTimezone(userTimezone))
}

/**
 * Keeps track of the window width to detect mobile layouts
 */
function updateWindowWidth(): void {
	windowWidth.value = window.innerWidth
}
</script>

<template>
	<div
		class="property-title-time-picker"
		:class="{ 'property-title-time-picker--readonly': isReadOnly, 'property-title-time-picker__wrap': wrap }">
		<CalendarIcon
			v-if="isReadOnly"
			class="property-title-time-picker__icon"
			:size="20" />

		<div
			v-if="!isReadOnly"
			class="property-title-time-picker__time-pickers">
			<div
				:class="{ 'property-title-time-picker__time-pickers--all-day': isAllDay }"
				class="property-title-time-picker__time-pickers__inner">
				<div class="property-title-time-picker__time-pickers-from">
					<!-- TRANSLATORS Start of an event -->
					<div class="datepicker-label">
						{{ t('calendar', 'From') }}
					</div>
					<div class="property-title-time-picker__time-pickers-from-inner">
						<div class="property-title-time-picker__time-pickers-from-inner__selectors">
							<DatePicker
								:date="startDate"
								:ariaLabel="t('calendar', 'Start date')"
								@change="emit('updateStartDate', $event)" />
							<DatePicker
								v-if="!isAllDay"
								:date="startDate"
								type="time"
								:ariaLabel="t('calendar', 'Start time')"
								@change="emit('updateStartTime', $event)" />
						</div>
						<div v-if="showTimezoneSelect && !isAllDay" class="property-title-time-picker__time-pickers-from-inner__timezone">
							<NcTimezonePicker
								v-if="showTimezoneSelect && !isAllDay"
								:modelValue="startTimezone"
								@update:modelValue="changeStartTimezone" />
							<NcButton
								v-if="!showTimezoneSelect && !isAllDay && !isMobile"
								variant="tertiary"
								:aria-label="timezoneButtonLabel"
								@click="showTimezoneSelect = !showTimezoneSelect">
								<template #icon>
									<IconTimezone :size="20" />
								</template>
								{{ startTimezone }}
							</NcButton>
						</div>
					</div>
				</div>

				<div class="property-title-time-picker__time-pickers-to">
					<!-- TRANSLATORS End of an event -->
					<div class="datepicker-label">
						{{ t('calendar', 'To') }}
					</div>
					<div class="property-title-time-picker__time-pickers-to-inner">
						<div class="property-title-time-picker__time-pickers-from-inner__selectors">
							<DatePicker
								:date="endDate"
								:ariaLabel="t('calendar', 'End date')"
								@change="emit('updateEndDate', $event)" />
							<DatePicker
								v-if="!isAllDay"
								:date="endDate"
								type="time"
								:ariaLabel="t('calendar', 'End time')"
								@change="emit('updateEndTime', $event)" />
						</div>
						<div v-if="showTimezoneSelect && !isAllDay" class="property-title-time-picker__time-pickers-to-inner__timezone">
							<NcTimezonePicker v-if="showTimezoneSelect && !isAllDay" :modelValue="endTimezone" @update:modelValue="changeEndTimezone" />
						</div>
					</div>
				</div>
				<NcButton
					v-if="!showTimezoneSelect && (!isAllDay || isMobile)"
					variant="tertiary"
					:aria-label="timezoneButtonLabel"
					@click="showTimezoneSelect = !showTimezoneSelect">
					<template #icon>
						<IconTimezone :size="20" />
					</template>
					{{ startTimezone }}
				</NcButton>
			</div>
		</div>
		<div
			v-if="isReadOnly"
			class="property-title-time-picker__time-pickers property-title-time-picker__time-pickers--readonly">
			<div class="property-title-time-picker-read-only-wrapper property-title-time-picker-read-only-wrapper--start-date">
				<div class="property-title-time-picker-read-only-wrapper__main-info">
					<div class="property-title-time-picker-read-only-wrapper__label">
						{{ formattedStart }}
					</div>
					<IconTimezone
						v-if="!isAllDay"
						:title="startTimezone"
						:class="{ 'highlighted-timezone-icon': highlightTimezones }"
						:size="20" />
					<div v-if="highlightTimezones && startTimezone !== 'floating'" class="property-title-time-picker-read-only-wrapper__timezone" :title="startTimezone">
						{{ startTimezone }}
					</div>
				</div>
				<div v-if="subtitleStart" class="property-title-time-picker-read-only-wrapper__subtitle">
					{{ subtitleStart }} {{ t('calendar', 'Your Time') }}
				</div>
			</div>
			<template v-if="!isAllDayOneDayEvent">
				<div class="property-title-time-picker-read-only-wrapper property-title-time-picker-read-only-wrapper--end-date">
					<div class="property-title-time-picker-read-only-wrapper__main-info">
						<div class="property-title-time-picker-read-only-wrapper__label">
							{{ formattedEnd }}
						</div>
						<IconTimezone
							v-if="!isAllDay"
							:title="endTimezone"
							:class="{ 'highlighted-timezone-icon': highlightTimezones }"
							:size="20" />
						<div v-if="highlightTimezones && endTimezone !== 'floating'" class="property-title-time-picker-read-only-wrapper__timezone" :title="endTimezone">
							{{ endTimezone }}
						</div>
					</div>
					<div v-if="subtitleEnd" class="property-title-time-picker-read-only-wrapper__subtitle">
						{{ subtitleEnd }} {{ t('calendar', 'Your Time') }}
					</div>
				</div>
			</template>
		</div>
	</div>
</template>

<style lang="scss" scoped>
/* Needed because the timezone picker has old styling */
:deep(.vs__dropdown-toggle), :deep(.v-select) {
	height: var(--default-clickable-area);
	overflow-y: clip !important;
	flex-grow: 2;
	flex-shrink: 1;
	width: 180px;
	margin: 0;
	min-width: unset;
}

:deep(.v-select.select) {
	min-width: 180px !important;
}

.property-title-time-picker__time-pickers {
	flex-direction: column;
	align-items: stretch !important;
	flex-wrap: nowrap !important;
}

.property-title-time-picker__time-pickers__inner {
	display: flex;
	gap: var(--default-grid-baseline);
	flex-direction: column;
	flex-grow: 1;

	button {
		margin-inline-start: calc(var(--default-grid-baseline) * 9);
	}
}

.property-title-time-picker__time-pickers-from, .property-title-time-picker__time-pickers-to {
	display: flex;
	flex-wrap: nowrap;
	justify-content: flex-start;
	width: 100%;
	align-items: center;

	&-inner {
		display: flex;
		gap: var(--default-grid-baseline);
		align-content: stretch;
		align-items: stretch;
		justify-content: stretch;
		width: 100%;
	}

	&-inner__selectors {
		flex-basis: calc(var(--total-width) * 2 / 3 - var(--column-gap) / 2 - (20px + var(--default-grid-baseline) * 4));
		display: flex;
		justify-content: stretch;
		gap: var(--default-grid-baseline);
	}

	:deep(input) {
		flex-grow: 1;
	}

	:deep(input[type="time"]) {
		min-width: calc(var(--clickable-area-large) * 2.2);
	}

	:deep(input[type="date"]) {
		min-width: calc(var(--clickable-area-large) * 3);
	}

	.native-datetime-picker {
		display: inline-block;
		flex-grow: 1;
	}

	.datepicker-label {
		flex: 0 0 calc(var(--default-grid-baseline) * 10);
		width: calc(var(--default-grid-baseline) * 10);
		max-width: calc(var(--default-grid-baseline) * 10);
		display: flex;
		justify-content: flex-start;
		text-align: start;
		padding-inline-end: calc(var(--default-grid-baseline) * 2);
		white-space: nowrap;
		overflow: visible;
	}

	.property-title-time-picker__time-pickers-from-inner__timezone span {
		width: unset;
	}
}

:deep(button.vs__open-indicator-button) {
	padding: 0 !important;
}

.property-title-time-picker__wrap {
	.property-title-time-picker__time-pickers-from, .property-title-time-picker__time-pickers-to {
		flex-shrink: 0;

		&-inner {
			flex-wrap: wrap;
			justify-content: space-between;
		}
	}

	:deep(.vs__dropdown-toggle), :deep(.v-select) {
		width: unset;
		display: flex;
		flex-basis: 200px;
	}
}

.property-title-time-picker__time-pickers-from-inner__timezone, .property-title-time-picker__time-pickers-to-inner__timezone {
	width: calc(var(--total-width) * 1 / 3 - var(--column-gap) / 2);
}

.app-full .property-title-time-picker__time-pickers-from-inner__timezone, .app-full .property-title-time-picker__time-pickers-to-inner__timezone {
	.button-vue {
		margin-inline-start: calc(var(--default-grid-baseline) * -2);
	}
}

@media (max-width: 1000px) {
	.property-title-time-picker__time-pickers-from, .property-title-time-picker__time-pickers-to {
		flex-wrap: wrap;
	}

	.datepicker-label {
		flex: 0 0 auto !important;
		width: auto !important;
		max-width: 100% !important;
		padding-inline-end: var(--default-grid-baseline) !important;
		justify-content: flex-start !important;
		text-align: start !important;
	}

	.app-full {
		.property-title-time-picker__time-pickers-from,
		.property-title-time-picker__time-pickers-to,
		.property-title-time-picker__time-pickers__inner button {
			padding-inline-start: calc(20px + var(--default-grid-baseline) * 4);
		}

		.property-title-time-picker__time-pickers-from,
		.property-title-time-picker__time-pickers-to {
			width: unset !important;
		}
	}

}

.edit-simple {
	.property-title-time-picker__time-pickers {
		flex-grow: 0 !important;
		flex-shrink: 1;
		margin-inline-start: calc(var(--default-grid-baseline) * 1);
	}

	.property-title-time-picker__time-pickers-from-inner__selectors, .property-title-time-picker__time-pickers-to-inner__selectors {
		width: 100% !important;
	}

	.property-title-time-picker__time-pickers-from-inner__timezone, .property-title-time-picker__time-pickers-to-inner__timezone {
		width: unset !important;
	}

	.property-title-time-picker--readonly {
		flex-direction: row !important;
		gap: calc(var(--default-grid-baseline) * 4);
		justify-content: flex-start !important;

		.property-title-time-picker__icon {
			align-self: start;
			padding-top: calc(var(--default-grid-baseline) / 2);
		}

		.property-title-time-picker__time-pickers {
			margin-inline-start: calc(var(--default-grid-baseline) * 0.5)
		}
	}

	.property-title-time-picker-read-only-wrapper {
		display: flex;
		flex-direction: column;
		gap: calc(var(--default-grid-baseline) * 2);
		max-width: calc(var(--sidebar-max-width) - var(--default-clickable-area) - var(--default-grid-baseline));

		&__label, &__subtitle {
			min-width: calc(var(--navigation-width) * 0.5);
		}
	}

	.property-title-time-picker {
		&__icon {
			margin: 0 !important;
		}
	}

	.property-title-time-picker-read-only-wrapper__timezone {
		text-overflow: ellipsis;
		overflow: hidden;
		flex-shrink: 1;
	}
}

.property-title-time-picker-read-only-wrapper__main-info {
	display: flex;
	gap: calc(var(--default-grid-baseline) * 2);
}

.property-title-time-picker-read-only-wrapper__subtitle {
    opacity: 0.8;
}

.app-full {
	.property-title-time-picker--readonly {
		margin-inline-start: calc(var(--default-grid-baseline) * 9);
	}
}

</style>
