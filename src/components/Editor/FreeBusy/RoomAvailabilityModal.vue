<!--
  - SPDX-FileCopyrightText: 2024 Nextcloud GmbH and Nextcloud contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup lang="ts">
import type { CalendarApi } from '@fullcalendar/core'
import type { FreeBusyAttendee, FreeBusyRoom } from '@/types/editor/freeBusy.ts'

import resourceTimelinePlugin from '@fullcalendar/resource-timeline'
import FullCalendar from '@fullcalendar/vue3'
import { t } from '@nextcloud/l10n'
import { NcButton, NcDateTimePickerNative, NcModal, NcPopover } from '@nextcloud/vue'
import { computed, ref, useId, useTemplateRef } from 'vue'
import ChevronLeftIcon from 'vue-material-design-icons/ChevronLeft.vue'
import ChevronRightIcon from 'vue-material-design-icons/ChevronRight.vue'
import HelpCircleIcon from 'vue-material-design-icons/HelpCircleOutline.vue'
import freeBusyBlockedForAllEventSource from '@/fullcalendar/eventSources/freeBusyBlockedForAllEventSource.js'
import freeBusyFakeBlockingEventSource from '@/fullcalendar/eventSources/freeBusyFakeBlockingEventSource.js'
import freeBusyResourceEventSource from '@/fullcalendar/eventSources/freeBusyResourceEventSource.js'
import { getDateFormattingConfig } from '@/fullcalendar/localization/dateFormattingConfig.js'
import { getFullCalendarLocale } from '@/fullcalendar/localization/localeProvider.js'
import momentPlugin from '@/fullcalendar/localization/momentPlugin.js'
import VTimezoneNamedTimezone from '@/fullcalendar/timezones/vtimezoneNamedTimezoneImpl.js'
import { mapPrincipalObjectToAttendeeObject } from '@/models/attendee.js'
import useSettingsStore from '@/store/settings.js'
import { getColorForFBType } from '@/utils/freebusy.js'
import { randomId } from '@/utils/randomId.js'

const props = defineProps<{
	show: boolean
	startDate: Date
	endDate: Date
	organizer: FreeBusyAttendee
	rooms: FreeBusyRoom[]
}>()

const emit = defineEmits<{
	'update:show': [show: boolean]
}>()

const settingsStore = useSettingsStore()

const uniqueComponentId = useId()
const datePickerInputId = randomId()
const lang = getFullCalendarLocale().locale
const freeBusyFullCalendar = useTemplateRef<InstanceType<typeof FullCalendar>>('freeBusyFullCalendar')

const currentDate = ref<Date>(props.startDate)
const currentStart = props.startDate
const currentEnd = props.endDate

const timezoneId = computed<string>(() => settingsStore.getResolvedTimezone)

const attendees = computed<FreeBusyAttendee[]>(() => props.rooms.map((room) => mapPrincipalObjectToAttendeeObject(room)))

const resources = computed<{ id: string, title: string }[]>(() => {
	const resources = []
	for (const attendee of attendees.value) {
		resources.push({
			id: attendee.attendeeProperty.email,
			title: attendee.commonName || attendee.uri.slice(7),
		})
	}
	// Sort the resources by ID, just like fullcalendar does. This ensures that
	// the fake blocking event can know the first and last resource reliably
	// ref https://fullcalendar.io/docs/resourceOrder
	resources.sort((a, b) => Number(a.id > b.id) - Number(a.id < b.id))

	return resources
})

const eventSources = computed(() => {
	const attendeeProperties = attendees.value.map((attendee) => attendee.attendeeProperty)
	return [
		freeBusyResourceEventSource(
			uniqueComponentId,
			props.organizer.attendeeProperty,
			attendeeProperties,
		),
		freeBusyFakeBlockingEventSource(
			uniqueComponentId,
			resources.value,
			currentStart,
			currentEnd,
		),
		freeBusyBlockedForAllEventSource(
			props.organizer.attendeeProperty,
			attendeeProperties,
			resources.value,
		),
	]
})

const scrollTime = computed<string>(() => {
	if (currentDate.value.getHours() === 0) {
		return '10:00:00'
	}

	const options: Intl.DateTimeFormatOptions = { hour: '2-digit', minute: '2-digit', hour12: false }
	return new Date(currentDate.value.getTime() - 60 * 60 * 1000).toLocaleTimeString(lang, options)
})

/**
 * List of possible Free-Busy values.
 * This is used as legend.
 */
const colorCaption = computed<{ color: string, label: string }[]>(() => [{
	// TRANSLATORS: free as in available
	label: t('calendar', 'Free'),
	color: getColorForFBType('FREE'),
}, {
	label: t('calendar', 'Busy (tentative)'),
	color: getColorForFBType('BUSY-TENTATIVE'),
}, {
	label: t('calendar', 'Busy'),
	color: getColorForFBType('BUSY'),
}, {
	label: t('calendar', 'Out of office'),
	color: getColorForFBType('BUSY-UNAVAILABLE'),
}, {
	label: t('calendar', 'Unknown'),
	color: getColorForFBType('UNKNOWN'),
}])

const options = computed(() => {
	return {
		// Initialization:
		initialView: 'resourceTimelineDay',
		initialDate: currentStart,
		schedulerLicenseKey: 'GPL-My-Project-Is-Open-Source',
		// Data
		eventSources: eventSources.value,
		resources: resources.value,
		// Plugins
		plugins: [
			resourceTimelinePlugin,
			momentPlugin,
			VTimezoneNamedTimezone,
		],
		// Localization:
		...getDateFormattingConfig(),
		...getFullCalendarLocale(),
		// Rendering
		height: 'auto',
		headerToolbar: false,
		resourceAreaColumns: [
			{
				field: 'title',
				headerContent: 'Room',
			},
		],

		// Timezones:
		timeZone: timezoneId.value,
		// Formatting of the title
		// will produce something like "Tuesday, September 18, 2018"
		// ref https://fullcalendar.io/docs/date-formatting
		titleFormat: {
			month: 'long',
			year: 'numeric',
			day: 'numeric',
			weekday: 'long',
		},
	}
})

/**
 * Navigate the calendar
 *
 * @param action The navigation action
 * @param date The date picked in the date picker
 */
function handleActions(action: 'today' | 'left' | 'right' | 'picker', date: Date | null = null): void {
	const calendar: CalendarApi = freeBusyFullCalendar.value!.getApi()
	switch (action) {
		case 'today':
			calendar.today()
			break
		case 'left':
			calendar.prev()
			break
		case 'right':
			calendar.next()
			break
		case 'picker':
			// `date` is `null` when the "clear" button of the native date input was used.
			if (date === null) {
				return
			}
			calendar.gotoDate(date)
			break
	}
	currentDate.value = calendar.getDate()
	calendar.scrollToTime(scrollTime.value)
}
</script>

<template>
	<NcModal
		size="large"
		:show="show"
		:name="t('calendar', 'Check room availability')"
		@update:show="emit('update:show', $event)">
		<div class="modal__content">
			<div class="modal__content__header">
				<h2>{{ t('calendar', 'Find a time') }}</h2>
			</div>
			<div class="modal__content__actions">
				<div class="modal__content__actions__date">
					<NcButton
						variant="secondary"
						@click="handleActions('today')">
						{{ t('calendar', 'Today') }}
					</NcButton>
					<NcButton
						variant="secondary"
						@click="handleActions('left')">
						<template #icon>
							<ChevronLeftIcon :size="20" />
						</template>
					</NcButton>
					<NcButton
						variant="secondary"
						@click="handleActions('right')">
						<template #icon>
							<ChevronRightIcon :size="20" />
						</template>
					</NcButton>

					<NcDateTimePickerNative
						:id="datePickerInputId"
						:hideLabel="true"
						:modelValue="currentDate"
						@update:modelValue="(date) => handleActions('picker', date)" />
					<NcPopover :noFocusTrap="true">
						<template #trigger>
							<NcButton variant="tertiary-no-background">
								<template #icon>
									<HelpCircleIcon :size="20" />
								</template>
							</NcButton>
						</template>
						<template #default>
							<div class="freebusy-caption">
								<div class="freebusy-caption__calendar-user-types" />
								<div class="freebusy-caption__colors">
									<div v-for="color in colorCaption" :key="color.color" class="freebusy-caption-item">
										<div class="freebusy-caption-item__color" :style="{ 'background-color': color.color }" />
										<div class="fregetebusy-caption-item__label">
											{{ color.label }}
										</div>
									</div>
								</div>
							</div>
						</template>
					</NcPopover>
				</div>
			</div>
			<FullCalendar
				ref="freeBusyFullCalendar"
				:options="options" />
		</div>
	</NcModal>
</template>

<style scoped lang="scss">
.modal__content {
	padding: 15px;
	//when the calendar is open, it's cut at the bottom, adding a margin fixes it
	margin-bottom: 95px;
	&__actions{
		display: flex;
		justify-content: space-between;
		align-items: center;
		margin-bottom: 20px;
		&__date{
			display: flex;
			justify-content: space-between;
			align-items: center;
			& > *{
				margin-inline-start: 5px;
			}
		}
	}
	&__header{
		margin-bottom: 20px;
	}
}

:deep(.vs__search ) {
	text-overflow: ellipsis;
}

:deep(.mx-input) {
	height: 38px !important;
}
</style>

<style lang="scss">
.blocking-event-free-busy {
	// Show the blocking event above any other blocks, especially the *blocked for all* one
	z-index: 3 !important;
}

.free-busy-block {
	opacity: 0.7 !important;
}
</style>
