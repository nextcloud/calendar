<!--
  - SPDX-FileCopyrightText: 2021 Nextcloud GmbH and Nextcloud contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->

<script setup lang="ts">
import type { CalendarInterface } from '@/types/calendar.ts'
import type { DavPrincipalSearchResult, ResourceAttendee, ResourceAvailability, ResourceOption } from '@/types/editor/resources.ts'

import { loadState } from '@nextcloud/initial-state'
import { t } from '@nextcloud/l10n'
import { NcButton } from '@nextcloud/vue'
import debounce from 'debounce'
import { computed, onMounted, ref, watch } from 'vue'
import DoorOpenIcon from 'vue-material-design-icons/DoorOpen.vue'
import ResourceListItem from '@/components/Editor/Resources/ResourceListItem.vue'
import ResourceListSearch from '@/components/Editor/Resources/ResourceListSearch.vue'
import RoomSelectionModal from '@/components/Editor/Resources/RoomSelectionModal.vue'
import { advancedPrincipalPropertySearch } from '@/services/caldavService.js'
import { checkResourceAvailability } from '@/services/freeBusyService.js'
import useCalendarObjectInstanceStore from '@/store/calendarObjectInstance.js'
import usePrincipalsStore from '@/store/principals.js'
import { organizerDisplayName as getOrganizerDisplayName, isOrganizerOrDelegate, isPendingResourceBooking, removeMailtoPrefix } from '@/utils/attendee.js'
import logger from '@/utils/logger.js'

const props = withDefaults(defineProps<{
	isReadOnly: boolean
	calendar?: CalendarInterface | null
}>(), {
	calendar: null,
})

const principalsStore = usePrincipalsStore()
const calendarObjectInstanceStore = useCalendarObjectInstanceStore()

const suggestedRooms = ref<ResourceOption[]>([])
const showRoomAvailabilityModal = ref(false)
// email -> predicted booking outcome
const resourceAvailabilities = ref<Record<string, ResourceAvailability>>({})
let availabilityRequestToken = 0
let suggestionsRequestToken = 0

// The editor can be opened on pages without the calendar initial state
const resourceBookingEnabled = loadState('calendar', 'resource_booking_enabled', false)

const calendarObjectInstance = computed(() => calendarObjectInstanceStore.calendarObjectInstance)

const resources = computed<ResourceAttendee[]>(() => {
	return calendarObjectInstance.value.attendees.filter((attendee: ResourceAttendee) => {
		return ['ROOM', 'RESOURCE'].includes(attendee.attendeeProperty.userType)
	})
})

const roomPrincipals = computed(() => principalsStore.getRoomPrincipals)

const attendees = computed<ResourceAttendee[]>(() => {
	return calendarObjectInstance.value.attendees.filter((attendee: ResourceAttendee) => {
		return !['RESOURCE', 'ROOM'].includes(attendee.attendeeProperty.userType)
	})
})

const alreadyInvitedEmails = computed<string[]>(() => {
	return resources.value.map((attendee) => removeMailtoPrefix(attendee.uri))
})

const organizerDisplayName = computed<string>(() => getOrganizerDisplayName(calendarObjectInstance.value.organizer))

const hasUserEmailAddress = computed<boolean>(() => !!principalsStore.getCurrentUserPrincipal?.emailAddress)

const isViewedByOrganizer = computed<boolean>(() => {
	if (!calendarObjectInstance.value.organizer) {
		return true
	}

	const delegatorEmail = props.calendar?.isDelegated
		? principalsStore.getPrincipalByUrl(props.calendar.delegatorUrl)?.emailAddress
		: null
	return isOrganizerOrDelegate(
		principalsStore.getCurrentUserPrincipalEmail,
		calendarObjectInstance.value.organizer.uri,
		props.calendar,
		delegatorEmail,
	)
})

/**
 * Resources whose booking outcome is still unknown. Resources that
 * already accepted or declined have an authoritative answer from the
 * server. An accepted resource must not be probed again because its
 * own reservation would show up as busy (VFREEBUSY carries no UIDs).
 */
const pendingResources = computed<ResourceAttendee[]>(() => {
	return resources.value.filter((resource) => {
		const scheduleStatus = resource.attendeeProperty?.getParameterFirstValue('SCHEDULE-STATUS') ?? ''
		return isPendingResourceBooking(resource.participationStatus, scheduleStatus)
	})
})

/**
 * Cheap watch source for the event time. The store replaces the
 * startDate/endDate objects on every change.
 */
const eventTimeRange = computed<string>(() => {
	return `${calendarObjectInstance.value.startDate?.getTime()}/${calendarObjectInstance.value.endDate?.getTime()}`
})

/**
 * Add a room or resource to the event
 *
 * @param resource The search result or suggested room to add
 */
function addResource(resource: ResourceOption): void {
	calendarObjectInstanceStore.addAttendee({
		commonName: resource.commonName,
		uri: resource.email,
		calendarUserType: resource.calendarUserType,
		participationStatus: 'NEEDS-ACTION',
		role: 'REQ-PARTICIPANT',
		rsvp: true,
		language: resource.language,
		timezoneId: resource.timezoneId,
		organizer: principalsStore.getCurrentUserPrincipal,
	})
	updateLocation(resource.roomAddress)
}

/**
 * Remove a room or resource from the event
 *
 * @param resource The resource attendee to remove
 */
function removeResource(resource: ResourceAttendee): void {
	calendarObjectInstanceStore.removeAttendee({
		attendee: resource,
	})
}

/**
 * Get the predicted availability of a resource
 *
 * @param resource The resource attendee
 * @return The predicted availability or null if unknown
 */
function availabilityFor(resource: ResourceAttendee): ResourceAvailability | null {
	return resourceAvailabilities.value[removeMailtoPrefix(resource.uri)] ?? null
}

/**
 * Predict the booking outcome of all pending resources with a
 * free busy request. The result is only a prediction because the
 * authoritative check happens on the server when the event is saved.
 * Recurring events are only probed for the edited occurrence.
 */
async function checkPendingResourceAvailability(): Promise<void> {
	if (!calendarObjectInstance.value) {
		// Do not continue if event editor was closed in the meantime.
		return
	}
	if (props.isReadOnly || !isViewedByOrganizer.value || !resourceBookingEnabled) {
		return
	}

	// Invalidate results of any request still in flight
	const token = ++availabilityRequestToken

	const options = pendingResources.value.map((resource) => ({
		email: removeMailtoPrefix(resource.uri),
		isAvailable: true,
	}))
	if (options.length === 0) {
		resourceAvailabilities.value = {}
		return
	}

	// Kept so a failed request can restore the last known result
	// instead of dropping it in favour of an unknown state.
	const previousAvailabilities = resourceAvailabilities.value
	const checking: Record<string, ResourceAvailability> = {}
	for (const { email } of options) {
		checking[email] = 'checking'
	}
	resourceAvailabilities.value = checking

	try {
		await checkResourceAvailability(
			options,
			principalsStore.getCurrentUserPrincipalEmail,
			calendarObjectInstance.value.eventComponent.startDate,
			calendarObjectInstance.value.eventComponent.endDate,
		)

		if (token !== availabilityRequestToken) {
			return
		}

		const results: Record<string, ResourceAvailability> = {}
		for (const { email, isAvailable } of options) {
			results[email] = isAvailable ? 'available' : 'unavailable'
		}
		resourceAvailabilities.value = results
	} catch (error) {
		if (token !== availabilityRequestToken) {
			return
		}

		logger.warn('Could not check resource availability', { error })
		resourceAvailabilities.value = previousAvailabilities
	}
}

// Created per component instance, so that concurrent editors don't share a pending call
const checkAvailabilityDebounced = debounce(checkPendingResourceAvailability, 700)

/**
 * Suggest up to three available rooms that seat all attendees,
 * as long as no room or resource is booked yet
 */
async function loadRoomSuggestions(): Promise<void> {
	if (!calendarObjectInstance.value) {
		// Do not continue if event editor was closed in the meantime.
		return
	}
	if (!resourceBookingEnabled) {
		return
	}

	if (resources.value.length > 0) {
		suggestedRooms.value = []
		return
	}

	// Invalidate results of any request still in flight
	const token = ++suggestionsRequestToken

	try {
		logger.info('fetching suggestions for ' + attendees.value.length + ' attendees')
		const principals: DavPrincipalSearchResult[] = await advancedPrincipalPropertySearch({
			capacity: attendees.value.length,
		})
		const results: ResourceOption[] = []
		for (const principal of principals) {
			results.push({
				commonName: principal.displayname,
				email: principal.email as string,
				calendarUserType: principal.calendarUserType,
				displayName: principal.displayname ?? principal.email as string,
				isAvailable: true,
				roomAddress: principal.roomAddress,
				uri: principal.email as string,
			})
		}

		if (!calendarObjectInstance.value) {
			// Do not continue if event editor was closed in the meantime.
			return
		}
		await checkResourceAvailability(
			results,
			principalsStore.getCurrentUserPrincipalEmail,
			calendarObjectInstance.value.eventComponent.startDate,
			calendarObjectInstance.value.eventComponent.endDate,
		)
		logger.debug('availability of room suggestions fetched', { results })

		if (token !== suggestionsRequestToken) {
			return
		}

		// Take the first three available options
		suggestedRooms.value = results.filter((room) => room.isAvailable).slice(0, 3)
	} catch (error) {
		if (token !== suggestionsRequestToken) {
			return
		}

		logger.error('Could not find resources', { error })
		suggestedRooms.value = []
	}
}

/**
 * Apply the location of the first resource to the event.
 * Has no effect if the location is already set or there are multiple resource.
 *
 * @param location The location to apply
 */
function updateLocation(location: string | null | undefined): void {
	if (calendarObjectInstance.value.location || calendarObjectInstance.value.eventComponent.location) {
		return
	}

	if (resources.value.length !== 1) {
		return
	}

	calendarObjectInstanceStore.changeLocation({
		location,
	})
}

watch(resources, () => {
	if (isViewedByOrganizer.value) {
		loadRoomSuggestions()
		checkAvailabilityDebounced()
	}
})

watch(eventTimeRange, () => {
	loadRoomSuggestions()
	checkAvailabilityDebounced()
})

onMounted(async () => {
	if (isViewedByOrganizer.value) {
		checkAvailabilityDebounced()
		await loadRoomSuggestions()
	}
})
</script>

<template>
	<div v-if="resources.length > 0 || suggestedRooms.length > 0 || resourceBookingEnabled" class="resource-list">
		<div class="resource-list__header">
			<span class="resource-list__header__title">
				<DoorOpenIcon :size="20" />
				<span class="resource-list__header__title__text">{{ t('calendar', 'Resources') }}</span>
			</span>

			<NcButton
				v-if="!isReadOnly && hasUserEmailAddress && resourceBookingEnabled && roomPrincipals.length > 0"
				class="resource-list__header__button"
				@click="showRoomAvailabilityModal = true">
				{{ t('calendar', 'Show rooms') }}
			</NcButton>
		</div>

		<RoomSelectionModal
			v-if="showRoomAvailabilityModal"
			:calendarObjectInstance="calendarObjectInstance"
			:roomPrincipals="roomPrincipals"
			@close="showRoomAvailabilityModal = false" />

		<ResourceListSearch
			v-if="!isReadOnly && hasUserEmailAddress && resourceBookingEnabled"
			:alreadyInvitedEmails="alreadyInvitedEmails"
			@addResource="addResource" />

		<ResourceListItem
			v-for="resource in resources"
			:key="resource.uri ?? undefined"
			:resource="resource"
			:organizerDisplayName="organizerDisplayName"
			:isViewedByOrganizer="isViewedByOrganizer"
			:availability="availabilityFor(resource)"
			@removeResource="removeResource" />

		<ResourceListItem
			v-for="room in suggestedRooms"
			:key="room.email + '-suggested'"
			:resource="room"
			:organizerDisplayName="organizerDisplayName"
			:isSuggestion="true"
			:isViewedByOrganizer="isViewedByOrganizer"
			@addSuggestion="addResource" />
	</div>
</template>
