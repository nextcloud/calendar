<!--
  - SPDX-FileCopyrightText: 2019 Nextcloud GmbH and Nextcloud contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->

<script setup lang="ts">
import type { CalendarApi, DateSelectArg, EventApi, EventChangeArg, EventMountArg } from '@fullcalendar/core'
import type { FreeBusyAttendee, FreeSlot } from '@/types/editor/freeBusy.ts'

import interactionPlugin from '@fullcalendar/interaction'
import timeGridPlugin from '@fullcalendar/timegrid'
import FullCalendar from '@fullcalendar/vue3'
import { AttendeeProperty } from '@nextcloud/calendar-js'
import { isRTL as getIsRTL, n, t } from '@nextcloud/l10n'
import moment from '@nextcloud/moment'
import { NcActionButton, NcActions, NcButton, NcDateTimePickerNative, NcListItemIcon, NcModal, NcPopover, NcSelect, NcUserBubble } from '@nextcloud/vue'
import { useIsMobile } from '@nextcloud/vue/composables/useIsMobile'
import { computed, nextTick, onMounted, ref, useId, useTemplateRef, watch } from 'vue'
import CheckIcon from 'vue-material-design-icons/Check.vue'
import ChevronLeftIcon from 'vue-material-design-icons/ChevronLeft.vue'
import ChevronRightIcon from 'vue-material-design-icons/ChevronRight.vue'
import Close from 'vue-material-design-icons/Close.vue'
import HelpCircleIcon from 'vue-material-design-icons/HelpCircleOutline.vue'
import InviteesListSearch from '@/components/Editor/Invitees/InviteesListSearch.vue'
import dateFormat from '@/filters/dateFormat.js'
import formatDateRange from '@/filters/dateRangeFormat.js'
import freeBusyEventSource from '@/fullcalendar/eventSources/freeBusyEventSource.js'
import { getDateFormattingConfig } from '@/fullcalendar/localization/dateFormattingConfig.js'
import { getFullCalendarLocale } from '@/fullcalendar/localization/localeProvider.js'
import momentPlugin from '@/fullcalendar/localization/momentPlugin.js'
import VTimezoneNamedTimezone from '@/fullcalendar/timezones/vtimezoneNamedTimezoneImpl.js'
import { adjustAttendeeTime, getAttendeeDetails } from '@/services/attendeeDetails'
import { getBusySlots, getFirstFreeSlot } from '@/services/freeBusySlotService.js'
import useCalendarsStore from '@/store/calendars.js'
import usePrincipalsStore from '@/store/principals.js'
import useSettingsStore from '@/store/settings.js'
import { isOrganizerOrDelegate } from '@/utils/attendee.js'
import { uidToHexColor } from '@/utils/color.js'
import { toExclusiveAllDayEnd } from '@/utils/date.js'
import logger from '@/utils/logger.js'

type FreeBusyView = 'timeGridWeek' | 'timeGridDay'

type BusySlotsResult = { events?: { start: Date | string, end: Date | string }[], error?: unknown }

const props = withDefaults(defineProps<{
	/** The organizer object, see src/models/attendee.js */
	organizer: FreeBusyAttendee
	/** The attendee objects, see src/models/attendee.js */
	attendees: FreeBusyAttendee[]
	/** The start-date to query free-busy information from */
	startDate: Date
	/** The end-date to query free-busy information from */
	endDate: Date
	allDay?: boolean
	alreadyInvitedEmails?: string[]
	dialogName?: string | null
	disableFindTime?: boolean
}>(), {
	allDay: false,
	alreadyInvitedEmails: () => [],
	dialogName: null,
	disableFindTime: false,
})

const emit = defineEmits<{
	close: []
	updateDates: [dates: { start: Date, end: Date, allDay: boolean }]
	addAttendee: [attendee: object]
	removeAttendee: [attendee: FreeBusyAttendee]
}>()

/** Days after the start of the selected slot that are searched for free slots */
const FREE_SLOT_SEARCH_DAYS = 8

const settingsStore = useSettingsStore()
const calendarsStore = useCalendarsStore()
const principalsStore = usePrincipalsStore()

const isMobile = useIsMobile()
const uniqueComponentId = useId()
const isRTL = getIsRTL()
const freeBusyFullCalendar = useTemplateRef<InstanceType<typeof FullCalendar>>('freeBusyFullCalendar')

const loadingIndicator = ref(true)
const currentIsAllDay = ref(props.allDay)
const currentStart = ref<Date>(props.startDate)
const currentEnd = ref<Date>(props.endDate)
const freeSlots = ref<FreeSlot[]>([])
const selectedSlot = ref<FreeSlot | null>(null)
const view = ref<FreeBusyView>('timeGridWeek')
// Used to avoid a double update of start and end date
let navigatingWithButtons = false
const attendeeDetails = ref<Record<string, { localTime: string }>>({})
const busySlotsRequests = new Map<string, Promise<BusySlotsResult>>()

const placeholder = t('calendar', 'Suggested times')

const timezoneId = computed<string>(() => settingsStore.getResolvedTimezone)
const locale = computed<string>(() => settingsStore.momentLocale)
const personalCalendarColor = computed<string>(() => calendarsStore.getPersonalCalendarColor)

/**
 * Free/busy queries skip transparent calendars, so the current user's
 * events in them are missing from the organizer row.
 */
const transparentCalendarsHint = computed<string>(() => {
	if (!isOrganizerOrDelegate(principalsStore.getCurrentUserPrincipalEmail, props.organizer.uri, null, null)) {
		return ''
	}

	const names = calendarsStore.calendars
		.filter((calendar) => calendar.supportsEvents && !calendar.isSharedWithMe && calendar.transparency === 'transparent')
		.map((calendar) => calendar.displayName)
	if (names.length === 0) {
		return ''
	}

	return n(
		'calendar',
		'Your events from {calendars} are not shown because this calendar is set to never show you as busy.',
		'Your events from {calendars} are not shown because these calendars are set to never show you as busy.',
		names.length,
		{ calendars: names.join(', ') },
	)
})

const weekNumber = computed<string>(() => formatDateRange(currentStart.value, view.value, locale.value))

const formattedCurrentStart = computed<string>(() => {
	const start = moment(currentStart.value).locale(locale.value).format('dddd, LL')
	// Check if the event spans multiple days
	if (currentStart.value.getDate() !== currentEnd.value.getDate()) {
		return start + ' - ' + moment(currentEnd.value).locale(locale.value).format('dddd, LL')
	}
	return start
})

const formattedCurrentTime = computed<string>(() => {
	const startTime = moment(currentStart.value).locale(locale.value).format('LT')
	const endTime = currentEnd.value && moment(currentEnd.value).locale(locale.value).format('LT')

	return `${startTime} - ${endTime} `
})

const formattedTimeZone = computed<string>(() => timezoneId.value.replace('/', '-'))

const freeBusyAttendees = computed(() => {
	const organizer = new AttendeeProperty('ATTENDEE', props.organizer.attendeeProperty.email)
	organizer.commonName = props.organizer.attendeeProperty.commonName
	return [...props.attendees.map((attendee) => attendee.attendeeProperty), organizer]
})

const eventSources = computed(() => {
	const attendees = freeBusyAttendees.value
	return [freeBusyEventSource(uniqueComponentId, (start: Date, end: Date) => loadBusySlots(attendees, start, end))]
})

/**
 * Configuration options for FullCalendar
 * Please see https://fullcalendar.io/docs#toc for details
 */
const options = computed(() => {
	return {
		// Initialization:
		initialView: view.value,
		initialDate: currentStart.value,
		schedulerLicenseKey: 'GPL-My-Project-Is-Open-Source',
		// Data
		eventSources: eventSources.value,
		// Plugins
		plugins: [
			timeGridPlugin,
			momentPlugin,
			VTimezoneNamedTimezone,
			interactionPlugin,
		],
		// Interaction:
		editable: false,
		selectable: true,
		select: handleSelect,
		eventDidMount,
		eventChange: handleChange,
		// Localization:
		...getDateFormattingConfig(),
		...getFullCalendarLocale(),
		// Rendering
		height: 'parent',
		loading: setLoading,
		headerToolbar: false,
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
 * Load the busy slots of the attendees for a visible range of the calendar.
 * The range is extended so that searching free slots from any day in it
 * needs no further request, and requests for the same range are shared.
 *
 * @param attendees The attendees, the organizer included
 * @param viewStart Start of the visible range
 * @param viewEnd End of the visible range
 */
function loadBusySlots(attendees: typeof freeBusyAttendees.value, viewStart: Date, viewEnd: Date): Promise<BusySlotsResult> {
	const end = new Date(viewEnd)
	end.setDate(end.getDate() + FREE_SLOT_SEARCH_DAYS)
	const key = [viewStart.getTime(), end.getTime(), timezoneId.value, ...attendees.map((attendee) => attendee.email)].join('|')

	let request = busySlotsRequests.get(key)
	if (!request) {
		request = getBusySlots(props.organizer.attendeeProperty, attendees, viewStart, end, timezoneId.value, false) as Promise<BusySlotsResult>
		busySlotsRequests.set(key, request)
		request.then((result) => {
			if (result.error) {
				busySlotsRequests.delete(key)
			}
		}, () => busySlotsRequests.delete(key))
	}
	return request
}

/**
 * Get the API of the FullCalendar instance
 */
function getCalendarApi(): CalendarApi {
	return freeBusyFullCalendar.value!.getApi()
}

/**
 * Get the event that marks the selected time slot
 */
function getSelectedSlotEvent(): EventApi {
	return getCalendarApi().getEventById('selected-event-slot')!
}

/**
 * Switch between the week and the day view
 *
 * @param newView The view to show
 */
function updateView(newView: FreeBusyView): void {
	view.value = newView
}

/**
 * Select the time range the user dragged over
 *
 * @param arg The selection
 */
function handleSelect(arg: DateSelectArg): void {
	currentStart.value = arg.start
	currentEnd.value = arg.end
	currentIsAllDay.value = arg.allDay
	getSelectedSlotEvent().setDates(arg.start, arg.end, { allDay: arg.allDay })
}

/**
 * Follow the selected slot when it is moved or resized
 *
 * @param e The change
 */
function handleChange(e: EventChangeArg): void {
	if (navigatingWithButtons) {
		navigatingWithButtons = false
		return
	}
	// Selected slot is the only editable event
	if (e.event.id === 'selected-event-slot') {
		currentStart.value = e.event.start!
		currentEnd.value = e.event.end!
		currentIsAllDay.value = e.event.allDay
	}
}

/**
 * Color an event by its kind
 *
 * @param e The mounted event
 */
function eventDidMount(e: EventMountArg): void {
	const eventElement = e.el
	if (e.event.id === 'selected-event-slot') {
		eventElement.style.setProperty('border', `2px solid ${personalCalendarColor.value}`, 'important')
		return
	}
	if (eventElement.classList.contains('free-busy-busy-unavailable--organizer')) {
		return
	}
	if (eventElement.classList.contains('free-busy-organizer')) {
		eventElement.style.background = `repeating-linear-gradient(45deg, ${personalCalendarColor.value}, ${personalCalendarColor.value} 1px, transparent 1px, transparent 3.5px)`
		return
	}
	eventElement.style.background = uidToHexColor(e.event.title)
}

/**
 * Apply the selected slot to the event
 */
function save(): void {
	emit('updateDates', {
		start: currentStart.value,
		end: currentEnd.value,
		allDay: currentIsAllDay.value,
	})
}

/**
 * Invite an attendee
 *
 * @param attendee The search result to invite
 */
function addAttendee(attendee: object): void {
	emit('addAttendee', attendee)
}

/**
 * Remove an attendee
 *
 * @param attendee The attendee to remove
 */
function removeAttendee(attendee: FreeBusyAttendee): void {
	emit('removeAttendee', attendee)
}

/**
 * Show or hide the loading indicator
 *
 * @param isLoading Whether the calendar is loading
 */
function setLoading(isLoading: boolean): void {
	loadingIndicator.value = isLoading
}

/**
 * Navigate the calendar and move the selected slot along, keeping its time of day
 *
 * @param action The navigation action
 * @param date The date picked in the date picker
 */
function handleActions(action: 'today' | 'prev' | 'next' | 'picker', date: Date | null = null): void {
	navigatingWithButtons = true
	const calendar = getCalendarApi()
	switch (action) {
		case 'today':
			calendar.today()
			break
		case 'prev':
			calendar.prev()
			break
		case 'next':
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

	const newStart = calendar.getDate()
	const oldStart = new Date(currentStart.value)
	const oldEnd = new Date(currentEnd.value)

	// we want to preserve hh:mm as actions are only for changing the date
	oldStart.setDate(newStart.getDate())
	oldStart.setMonth(newStart.getMonth())
	oldStart.setFullYear(newStart.getFullYear())

	oldEnd.setDate(currentIsAllDay.value ? newStart.getDate() + 1 : newStart.getDate())
	oldEnd.setMonth(newStart.getMonth())
	oldEnd.setFullYear(newStart.getFullYear())

	currentStart.value = oldStart
	currentEnd.value = oldEnd

	getSelectedSlotEvent().setStart(currentStart.value)
	getSelectedSlotEvent().setEnd(currentEnd.value)
}

/**
 * Suggest free slots with the duration of the selected slot,
 * within the eight days following its start
 */
async function findFreeSlots(): Promise<void> {
	// Suggestions are only searched for timed slots within one day
	if (currentIsAllDay.value
		|| currentStart.value.toDateString() !== currentEnd.value.toDateString()) {
		return
	}

	// Needed to update with full calendar widget changes
	const startSearch = new Date(currentStart.value)
	const endSearch = new Date(currentEnd.value)

	try {
		// for now search slots only in the first week days
		const endSearchDate = new Date(startSearch)
		endSearchDate.setDate(startSearch.getDate() + FREE_SLOT_SEARCH_DAYS)
		const { activeStart, activeEnd } = getCalendarApi().view
		const eventResults = await loadBusySlots(freeBusyAttendees.value, activeStart, activeEnd)
		if (!eventResults.events) {
			logger.error('Error occurred while loading busy slots:', { error: eventResults.error })
			return
		}

		const slots: FreeSlot[] = getFirstFreeSlot(
			startSearch,
			endSearch,
			eventResults.events.filter((event) => new Date(event.start) < endSearchDate),
		)

		for (const slot of slots) {
			slot.displayStart = dateFormat(slot.start, false, locale.value)
		}

		freeSlots.value = slots
	} catch (error) {
		logger.error('Error occurred while finding free slots:', { error })
		throw error
	}
}

/**
 * Move the selected slot to a suggested slot
 *
 * @param slot The suggested slot
 */
function setSlotSuggestion(slot: FreeSlot): void {
	setLoading(true)
	selectedSlot.value = slot

	const calendar = getCalendarApi()
	calendar.gotoDate(slot.start)

	currentStart.value = slot.start
	currentEnd.value = slot.end
	// Suggested slots are always timed
	currentIsAllDay.value = false
	getSelectedSlotEvent().setDates(currentStart.value, currentEnd.value, { allDay: false })

	const checkCondition = () => {
		if (calendar.getDate() === slot.start) {
			setLoading(false)
			return
		}
		setTimeout(checkCondition, 100)
	}
	checkCondition()
}

/**
 * Load the local time of each attendee
 *
 * @param attendees The attendees to load the details of
 */
function updateAttendeeDetails(attendees: FreeBusyAttendee[]): void {
	for (const attendee of attendees) {
		getAttendeeDetails(attendee.uri).then((res) => {
			attendeeDetails.value[attendee.uri] = {
				localTime: adjustAttendeeTime(props.startDate, res?.timezone),
			}
		})
	}
}

watch(view, (newView) => {
	getCalendarApi().changeView(newView)
})

watch(() => props.attendees, (newAttendees) => {
	updateAttendeeDetails(newAttendees)
})

watch([currentStart, currentEnd], () => {
	findFreeSlots()
})

// The attendees array may be mutated in place, so compare who is invited
watch(() => props.attendees.map((attendee) => attendee.uri).join(), () => {
	findFreeSlots()
})

onMounted(() => {
	const calendar = getCalendarApi()
	view.value = props.attendees.length > 4 || isMobile.value ? 'timeGridDay' : 'timeGridWeek'
	if (props.allDay) {
		// The event's end date is inclusive, FullCalendar's one is exclusive
		currentEnd.value = toExclusiveAllDayEnd(props.endDate)
	}
	calendar.addEvent({
		id: 'selected-event-slot',
		title: t('calendar', 'Selected slot'),
		start: currentStart.value,
		end: currentEnd.value,
		textColor: 'var(--color-main-text)',
		backgroundColor: 'rgba(0, 0, 0, 0)',
		editable: true,
		overlap: true,
		allDay: props.allDay,
	})

	findFreeSlots()

	updateAttendeeDetails(props.attendees)

	nextTick(() => calendar.updateSize())
})
</script>

<template>
	<NcModal
		size="full"
		:name="dialogName || t('calendar', 'Availability of attendees, resources and rooms')"
		@close="emit('close')">
		<div class="modal">
			<div class="modal__content">
				<div v-if="loadingIndicator" class="loading-indicator">
					<div class="icon-loading" />
				</div>
				<div class="modal__content__header">
					<p v-if="isMobile && freeSlots && !disableFindTime">
						<NcSelect
							class="modal__content__header__available-slots"
							:options="freeSlots"
							:placeholder="placeholder"
							:clearable="false"
							:ariaLabelCombobox="t('calendar', 'Available time slots')"
							inputId="free-busy-slot-mobile"
							label="displayStart"
							:modelValue="selectedSlot"
							@update:modelValue="setSlotSuggestion">
							<template #selected-option="{}">
								{{ t('calendar', 'Suggestion accepted') }}
							</template>
						</NcSelect>
					</p>
					<div v-if="isMobile" class="modal__content__header__attendees">
						<InviteesListSearch
							v-if="isMobile"
							class="modal__content__header__attendees__search"
							:alreadyInvitedEmails="alreadyInvitedEmails"
							:organizer="organizer"
							@addAttendee="addAttendee" />
						<NcUserBubble :size="24" :displayName="organizer.commonName" />
						<NcUserBubble
							v-for="attendee in attendees"
							:key="attendee.uri"
							:size="24"
							class="modal__content__header__attendees__user-bubble"
							:displayName="attendee.commonName">
							<template #name>
								<a
									href="#"
									title="Remove user"
									class="icon-close"
									@click="removeAttendee(attendee)" />
							</template>
						</NcUserBubble>
					</div>
					<p v-if="isMobile && transparentCalendarsHint" class="modal__content__hint">
						{{ transparentCalendarsHint }}
					</p>
				</div>
				<div class="modal__content__actions" :class="{ 'modal__content__actions--mobile': isMobile }">
					<div v-if="isMobile" class="modal__content__actions__date date-navigation">
						<NcButton
							variant="secondary"
							:aria-label="t('calendar', 'Today')"
							@click="handleActions('today')">
							{{ t('calendar', 'Today') }}
						</NcButton>
						<NcButton
							variant="secondary"
							:aria-label="isRTL ? t('calendar', 'Previous date') : t('calendar', 'Next date')"
							@click="handleActions(isRTL ? 'next' : 'prev')">
							<template #icon>
								<ChevronRightIcon v-if="isRTL" :size="22" />
								<ChevronLeftIcon v-else :size="22" />
							</template>
						</NcButton>
						<NcDateTimePickerNative
							:hideLabel="true"
							:modelValue="currentStart"
							@update:modelValue="(date) => handleActions('picker', date)" />
						<NcButton
							variant="secondary"
							:aria-label="isRTL ? t('calendar', 'Next date') : t('calendar', 'Previous date')"
							@click="handleActions(isRTL ? 'prev' : 'next')">
							<template #icon>
								<ChevronLeftIcon v-if="isRTL" :size="22" />
								<ChevronRightIcon v-else :size="22" />
							</template>
						</NcButton>
						<NcPopover :noFocusTrap="true">
							<template #trigger>
								<NcButton
									variant="tertiary-no-background"
									:aria-label="t('calendar', 'Legend')">
									<template #icon>
										<HelpCircleIcon :size="20" />
									</template>
								</NcButton>
							</template>
							<template #default>
								<div class="freebusy-caption">
									<div class="freebusy-caption__calendar-user-types" />
									<div class="freebusy-caption__colors">
										<div class="freebusy-caption-item">
											<div class="freebusy-caption-item__color" />
											<div
												class="
											freebusy-caption-item__label">
												{{ t('calendar', 'Out of office') }}
											</div>
										</div>
									</div>
								</div>
							</template>
						</NcPopover>
					</div>
				</div>
				<div class="modal__content__title" :class="{ 'modal__content__title--mobile': isMobile }">
					<div v-if="!isMobile" class="modal__content__actions__title__date date-navigation">
						<NcButton
							variant="secondary"
							:aria-label="t('calendar', 'Today')"
							@click="handleActions('today')">
							{{ t('calendar', 'Today') }}
						</NcButton>
						<NcButton
							variant="secondary"
							:aria-label="isRTL ? t('calendar', 'Previous date') : t('calendar', 'Next date')"
							@click="handleActions(isRTL ? 'next' : 'prev')">
							<template #icon>
								<ChevronRightIcon v-if="isRTL" :size="22" />
								<ChevronLeftIcon v-else :size="22" />
							</template>
						</NcButton>
						<NcDateTimePickerNative
							:hideLabel="true"
							:modelValue="currentStart"
							@update:modelValue="(date) => handleActions('picker', date)" />
						<NcButton
							variant="secondary"
							:aria-label="isRTL ? t('calendar', 'Next date') : t('calendar', 'Previous date')"
							@click="handleActions(isRTL ? 'prev' : 'next')">
							<template #icon>
								<ChevronLeftIcon v-if="isRTL" :size="22" />
								<ChevronRightIcon v-else :size="22" />
							</template>
						</NcButton>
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
										<div class="freebusy-caption-item">
											<div class="freebusy-caption-item__color" />
											<div
												class="
											freebusy-caption-item__label">
												{{ t('calendar', 'Out of office') }}
											</div>
										</div>
									</div>
								</div>
							</template>
						</NcPopover>
					</div>
					<h2>{{ weekNumber }}</h2>
					<div class="modal__content__title__buttons">
						<NcButton
							:variant="view === 'timeGridWeek' ? 'secondary' : 'tertiary'"
							:disabled="view === 'timeGridWeek'"
							@click="updateView('timeGridWeek')">
							{{ t('calendar', 'Week') }}
						</NcButton>
						<NcButton
							:variant="view === 'timeGridDay' ? 'secondary' : 'tertiary'"
							:disabled="view === 'timeGridDay'"
							@click="updateView('timeGridDay')">
							{{ t('calendar', 'Day') }}
						</NcButton>
					</div>
				</div>
				<div class="modal__content__body">
					<div v-if="!isMobile" class="modal__content__body__sidebar">
						<p v-if="freeSlots && !disableFindTime">
							<NcSelect
								class="available-slots__multiselect"
								:options="freeSlots"
								:placeholder="placeholder"
								:clearable="false"
								:ariaLabelCombobox="t('calendar', 'Available time slots')"
								inputId="free-busy-slot-desktop"
								label="displayStart"
								:modelValue="selectedSlot"
								:loading="loadingIndicator"
								:disabled="loadingIndicator"
								@update:modelValue="setSlotSuggestion">
								<template #selected-option="{}">
									{{ t('calendar', 'Suggestion accepted') }}
								</template>
							</NcSelect>
						</p>
						<div class="modal__content__body__sidebar__attendees">
							{{ t('calendar', 'Attendees:') }}
							<InviteesListSearch
								class="modal__content__actions__select"
								:alreadyInvitedEmails="alreadyInvitedEmails"
								:organizer="organizer"
								@addAttendee="addAttendee" />
							<NcListItemIcon
								:name="organizer.commonName"
								class="modal__content__body__sidebar__attendees__item" />
							<NcListItemIcon
								v-for="attendee in attendees"
								:key="attendee.uri"
								:name="attendee.commonName"
								:subname="attendeeDetails[attendee.uri]?.localTime
									? attendeeDetails[attendee.uri]?.localTime + ' ' + t('calendar', 'local time')
									: ''"
								class="modal__content__body__sidebar__attendees__item">
								<NcActions>
									<NcActionButton @click="removeAttendee(attendee)">
										<template #icon>
											<Close :size="20" />
										</template>
										{{ t('calendar', 'Delete') }}
									</NcActionButton>
								</NcActions>
							</NcListItemIcon>
						</div>
						<p v-if="transparentCalendarsHint" class="modal__content__hint">
							{{ transparentCalendarsHint }}
						</p>
					</div>
					<div class="modal__content__body__calendar">
						<FullCalendar
							ref="freeBusyFullCalendar"
							:options="options" />
					</div>
				</div>
			</div>
			<div class="modal__content__footer">
				<div class="modal__content__footer__content">
					<div>
						<p class="modal__content__footer__content__date">
							{{ formattedCurrentStart }}
						</p>
						<p>{{ formattedCurrentTime }}<span class="modal__content__footer__content__timezone">{{ formattedTimeZone }}</span></p>
					</div>
					<NcButton
						variant="primary"
						@click="save">
						{{ t('calendar', 'Done') }}
						<template #icon>
							<CheckIcon :size="20" />
						</template>
					</NcButton>
				</div>
			</div>
		</div>
	</NcModal>
</template>

<style lang='scss' scoped>
.icon-close {
	display: block;
	height: 100%;
}

.freebusy-caption-item{
	&__color{
		background: repeating-linear-gradient(45deg, #dbdbdb, #dbdbdb 1px, transparent 1px, transparent 3.5px) !important;
	}
}

.modal{
	display: flex !important;
	justify-content: center;
	align-items: stretch;
	width: 100%;
	height: 100%;
	overflow: hidden;

	:deep(.free-busy-busy-unavailable--organizer){
		background: repeating-linear-gradient(45deg, #dbdbdb, #dbdbdb 1px, transparent 1px, transparent 3.5px) !important;
	}

	.date-navigation{
		display: flex;
		justify-content: space-between;
		align-items: center;
		& > *{
			margin-inline-start: var(--default-grid-baseline);
		}
	}

	&__content {
		max-width: 1200px;
		width: 100%;
		height: 100%;
		padding: 0 calc(var(--default-grid-baseline) * 4);
		display: flex;
		flex-direction: column;
		&__actions{
			display: flex;
			flex-direction: column;
			justify-content: space-between;
			align-items: center;
			margin-bottom: calc(var(--default-grid-baseline) * 4);
			&--mobile{
				align-items: flex-start;
			}
			;
			&__select{
				width: 260px;
			}
		}
		&__title{
			display: flex;
			justify-content: space-between;
			align-items: center;
			margin-bottom: calc(var(--default-grid-baseline) * 4);
			width: calc(100% - 260px);
			margin-inline-start: 260px;
			&--mobile{
				width: 100%;
				margin: 0;
			}
			h2{
				font-weight: 500;
				margin: 0;
			}
			&__buttons{
				display: flex;
				justify-content: flex-end;
				align-items: center;
			}
		}
		&__header{
			margin: calc(var(--default-grid-baseline) * 4) 0;
			h3{
				font-weight: 500;
			}
			&__available-slots{
				margin: var(--default-grid-baseline) 0;
				width: 100%;
				margin-top: calc(4 * var(--default-grid-baseline)) !important;
				margin-bottom: calc(2 * var(--default-grid-baseline)) !important;
			}
			&__attendees{
				&__search{
					width: 100%;
					margin-bottom: calc(2 * var(--default-grid-baseline)) !important;
				}
				&__user-bubble{
					margin-inline-end: var(--default-grid-baseline);
				}
			}
		}
		&__hint{
			color: var(--color-text-maxcontrast);
			margin-block: calc(2 * var(--default-grid-baseline));
		}
		&__body{
			display: flex;
			width: 100%;
			flex: 1 1 auto;
			overflow: hidden;
			position: relative;
			padding-bottom: 80px;
			&__sidebar{
				margin-top: var(--default-grid-baseline);
				width: 260px;
				flex-shrink: 0;
				margin-inline-end: calc(2 * var(--default-grid-baseline));
				&__attendees{
					display: flex;
					flex-direction: column;
				}
			}
			&__calendar{
				flex: 1 1 0%;
			}
		}
		&__footer{
			background-color: var(--color-main-background);
			padding: 10px 12px;
			height: 60px;
			z-index: 9998;
			width: calc(100% - 24px);
			inset-inline-end: 0;
			display: flex;
			justify-content: center;
			position: absolute;
			bottom: 0;
			box-shadow: 0 -4px 8px rgba(0, 0, 0, 0.05);
			&__content{
				display: flex;
				justify-content: space-between;
				align-items: flex-end;
				width: 1200px;
				&__date{
					margin-top: calc(var(--default-grid-baseline) * 4);
					font-weight: 600;
				}
				&__timezone{
						color: var(--color-text-lighter);
					}
			}
		}
	}
}

:deep(.vs__search ) {
	text-overflow: ellipsis;
}

:deep(.mx-input) {
	height: 38px !important;
}

:deep(.fc-event) {
	pointer-events: none;
	margin-inline-end: 0 !important;
	border-radius: 6px !important;
	border: 2px solid transparent !important;
}

:deep(.fc-event-time){
	display: none !important;
}

:deep(.fc) {
	height: 100% !important;
	width: 100%;
}

:deep(.fc-scroller) {
	overflow-y: auto !important;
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
