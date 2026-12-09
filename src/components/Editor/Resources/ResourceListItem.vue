<!--
  - SPDX-FileCopyrightText: 2021 Nextcloud GmbH and Nextcloud contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->

<script setup lang="ts">
import type { DavPrincipalSearchResult, ResourceAttendee, ResourceAvailability, ResourceOption } from '@/types/editor/resources.ts'

import { n, t } from '@nextcloud/l10n'
import {
	NcActionButton as ActionButton,
	NcActionCaption as ActionCaption,
	NcActions as Actions,
	NcActionSeparator as ActionSeparator,
} from '@nextcloud/vue'
import { computed, onMounted, ref, watch } from 'vue'
import CalendarSearch from 'vue-material-design-icons/CalendarSearch.vue'
import Plus from 'vue-material-design-icons/Plus.vue'
import Delete from 'vue-material-design-icons/TrashCanOutline.vue'
import AvatarParticipationStatus from '@/components/Editor/AvatarParticipationStatus.vue'
import RoomAvailabilityModal from '@/components/Editor/FreeBusy/RoomAvailabilityModal.vue'
import { mapPrincipalObjectToAttendeeObject } from '@/models/attendee.js'
import { formatRoomType } from '@/models/resourceProps'
import { principalPropertySearchByDisplaynameOrEmail } from '@/services/caldavService.js'
import useCalendarObjectInstanceStore from '@/store/calendarObjectInstance.js'
import usePrincipalsStore from '@/store/principals.js'
import { removeMailtoPrefix } from '@/utils/attendee.js'
import logger from '@/utils/logger.js'

const props = withDefaults(defineProps<{
	/** A resource attendee of the event, or a suggested room */
	resource: ResourceAttendee | ResourceOption
	organizerDisplayName: string
	isSuggestion?: boolean
	isViewedByOrganizer?: boolean
	availability?: ResourceAvailability | null
}>(), {
	isSuggestion: false,
	isViewedByOrganizer: false,
	availability: null,
})

const emit = defineEmits<{
	addSuggestion: [resource: ResourceAttendee | ResourceOption]
	removeResource: [resource: ResourceAttendee | ResourceOption]
}>()

const principalsStore = usePrincipalsStore()
const calendarObjectInstanceStore = useCalendarObjectInstanceStore()

const principal = ref<DavPrincipalSearchResult | null>(null)
const showAvailabilityModal = ref(false)

/**
 * The room principal in the shape expected by the availability modal.
 * The principal property search returns raw cdav principals where the
 * email address is stored in email rather than emailAddress.
 */
const roomPrincipal = computed(() => {
	if (!principal.value) {
		return null
	}

	return {
		displayname: principal.value.displayname,
		emailAddress: principal.value.email,
		calendarUserType: principal.value.calendarUserType,
	}
})

const currentUserPrincipalAsAttendee = computed(() => {
	return mapPrincipalObjectToAttendeeObject(principalsStore.getCurrentUserPrincipal, true)
})

const commonName = computed(() => {
	if (props.resource.commonName) {
		return props.resource.commonName
	}

	if (props.resource.uri) {
		return removeMailtoPrefix(props.resource.uri)
	}

	return props.resource.uri
})

const isAccessible = computed(() => hasFeature('WHEELCHAIR-ACCESSIBLE'))
const hasProjector = computed(() => hasFeature('PROJECTOR'))
const hasWhiteboard = computed(() => hasFeature('WHITEBOARD'))

const seatingCapacity = computed<string | null>(() => {
	const seatingCapacity = principal.value?.roomSeatingCapacity
	if (!seatingCapacity) {
		return null
	}

	return n('calendar', '{seatingCapacity} seat', '{seatingCapacity} seats', seatingCapacity, {
		seatingCapacity,
	})
})

const roomType = computed(() => {
	const roomType = principal.value?.roomType
	if (!roomType) {
		return roomType
	}

	return formatRoomType(roomType) ?? roomType
})

const participationStatus = computed<string>(() => {
	if (props.isSuggestion || !('participationStatus' in props.resource)) {
		return ''
	}

	return props.resource.participationStatus
})

const scheduleStatus = computed<string>(() => {
	if (!('attendeeProperty' in props.resource)) {
		return ''
	}

	return props.resource.attendeeProperty.getParameterFirstValue('SCHEDULE-STATUS') ?? ''
})

/**
 * Check if this resource has a feature
 *
 * @param feature The name of the feature
 * @return True if this resource has the given feature
 */
function hasFeature(feature: string): boolean {
	const features = principal.value?.roomFeatures?.split(',') ?? []
	return features.includes(feature)
}

/**
 * Try to fetch the principal belonging to this resource
 */
async function fetchPrincipal(): Promise<void> {
	const uri = removeMailtoPrefix(props.resource.uri)
	const results: DavPrincipalSearchResult[] = await principalPropertySearchByDisplaynameOrEmail(uri)
	const principals = results.filter((result) => removeMailtoPrefix(result.email) === uri)
	if (principals.length === 0) {
		logger.debug('No principal for resource found', {
			uri: props.resource.uri,
		})
		principal.value = null
		return
	} else if (principals.length > 1) {
		logger.debug('More than one principal for resource found', {
			uri: props.resource.uri,
			principals,
		})
	}

	principal.value = principals[0]
}

watch(() => props.resource, fetchPrincipal)

onMounted(fetchPrincipal)
</script>

<template>
	<div class="resource-list-item">
		<AvatarParticipationStatus
			:attendeeIsOrganizer="false"
			:isViewedByOrganizer="isViewedByOrganizer"
			:isResource="true"
			:isSuggestion="isSuggestion"
			:participationStatus="participationStatus"
			:scheduleStatus="scheduleStatus"
			:availability="availability"
			:organizerDisplayName="organizerDisplayName"
			:commonName="commonName" />
		<div class="resource-list-item__displayname">
			{{ commonName }}
		</div>
		<div class="resource-list-item__actions">
			<Actions v-if="isViewedByOrganizer && isSuggestion">
				<ActionButton @click="emit('addSuggestion', resource)">
					<template #icon>
						<Plus :size="20" decorative />
					</template>
					{{ t('calendar', 'Add resource') }}
				</ActionButton>
			</Actions>
			<Actions v-else-if="isViewedByOrganizer">
				<ActionCaption
					v-if="seatingCapacity"
					:name="seatingCapacity" />
				<ActionCaption
					v-if="roomType"
					:name="roomType" />
				<ActionCaption
					v-if="hasProjector"
					:name="t('calendar', 'Has a projector')" />
				<ActionCaption
					v-if="hasWhiteboard"
					:name="t('calendar', 'Has a whiteboard')" />
				<ActionCaption
					v-if="isAccessible"
					:name="t('calendar', 'Wheelchair accessible')" />
				<ActionSeparator v-if="seatingCapacity || roomType || hasProjector || hasWhiteboard || isAccessible" />
				<ActionButton
					v-if="principal"
					:closeAfterClick="true"
					@click="showAvailabilityModal = true">
					<template #icon>
						<CalendarSearch :size="20" decorative />
					</template>
					{{ t('calendar', 'Check availability') }}
				</ActionButton>
				<ActionButton @click="emit('removeResource', resource)">
					<template #icon>
						<Delete :size="20" decorative />
					</template>
					{{ t('calendar', 'Remove resource') }}
				</ActionButton>
			</Actions>
		</div>
		<RoomAvailabilityModal
			v-if="showAvailabilityModal"
			:show="showAvailabilityModal"
			:startDate="calendarObjectInstanceStore.calendarObjectInstance.startDate"
			:endDate="calendarObjectInstanceStore.calendarObjectInstance.endDate"
			:rooms="[roomPrincipal]"
			:organizer="currentUserPrincipalAsAttendee"
			@update:show="showAvailabilityModal = $event" />
	</div>
</template>

<style lang="scss" scoped>
.resource-list-item__displayname {
	margin-bottom: 17px;
	text-overflow: ellipsis;
	overflow: hidden;
	white-space: nowrap;
}

.avatar-participation-status {
	margin-top: 5px;
}
</style>
