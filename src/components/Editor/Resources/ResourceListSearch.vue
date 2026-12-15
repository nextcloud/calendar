<!--
  - SPDX-FileCopyrightText: 2021 Nextcloud GmbH and Nextcloud contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->

<script setup lang="ts">
import type { DavPrincipalSearchResult, ResourceOption } from '@/types/editor/resources.ts'

import { n, t } from '@nextcloud/l10n'
import {
	NcActionCheckbox as ActionCheckbox,
	NcActions as Actions,
	NcAvatar as Avatar,
	NcSelect,
} from '@nextcloud/vue'
import debounce from 'debounce'
import { computed, ref, watch } from 'vue'
import ResourceRoomType from '@/components/Editor/Resources/ResourceRoomType.vue'
import ResourceSeatingCapacity from '@/components/Editor/Resources/ResourceSeatingCapacity.vue'
import { advancedPrincipalPropertySearch } from '@/services/caldavService.js'
import { checkResourceAvailability } from '@/services/freeBusyService.js'
import useCalendarObjectInstanceStore from '@/store/calendarObjectInstance.js'
import usePrincipalsStore from '@/store/principals.js'
import logger from '@/utils/logger.js'

const props = defineProps<{
	alreadyInvitedEmails: string[]
}>()

const emit = defineEmits<{
	addResource: [resource: ResourceOption]
}>()

const principalsStore = usePrincipalsStore()
const calendarObjectInstanceStore = useCalendarObjectInstanceStore()

const isLoading = ref(false)
const inputGiven = ref(false)
const matches = ref<ResourceOption[]>([])
const capacity = ref(NaN)
const roomType = ref('')
// Show busy resources too (annotated per result) instead of hiding them,
// so the search doesn't hide the exact conflict information this feature
// is meant to surface.
const isAvailable = ref(false)
const isAccessible = ref(false)
const hasProjector = ref(false)
const hasWhiteboard = ref(false)
const selectedResource = ref<ResourceOption | null>(null)

const placeholder = t('calendar', 'Search for resources or rooms')

const features = computed<string[]>(() => {
	const features: string[] = []
	if (isAccessible.value) {
		features.push('WHEELCHAIR-ACCESSIBLE')
	}
	if (hasProjector.value) {
		features.push('PROJECTOR')
	}
	if (hasWhiteboard.value) {
		features.push('WHITEBOARD')
	}
	return features
})

watch(selectedResource, (selectedValue) => {
	if (!selectedValue) {
		return
	}

	emit('addResource', selectedValue)
	selectedResource.value = null
})

const findResources = debounce(async (query: string) => {
	if (!calendarObjectInstanceStore.calendarObjectInstance) {
		// Do not continue if event editor was closed in the meantime.
		return
	}
	isLoading.value = true
	let results: ResourceOption[] = []

	if (query.length > 0) {
		results = await findResourcesFromDAV(query)
		isLoading.value = false
		inputGiven.value = true
	} else {
		inputGiven.value = false
		isLoading.value = false
	}

	matches.value = results
}, 500)

/**
 * Search rooms and resources matching the name and the filters
 *
 * @param input Name to search for
 * @return Matching rooms and resources that are not invited yet
 */
async function findResourcesFromDAV(input: string): Promise<ResourceOption[]> {
	let results: DavPrincipalSearchResult[]
	try {
		results = await advancedPrincipalPropertySearch({
			displayName: input,
			capacity: capacity.value,
			features: features.value,
			roomType: roomType.value,
		})
	} catch (error) {
		logger.debug('Could not find resources', { error })
		return []
	}

	const calendarObjectInstance = calendarObjectInstanceStore.calendarObjectInstance
	if (!calendarObjectInstance) {
		// Do not continue if event editor was closed in the meantime.
		return []
	}

	let options: ResourceOption[] = []
	for (const principal of results) {
		if (!principal.email) {
			continue
		}

		if (props.alreadyInvitedEmails.includes(principal.email)) {
			continue
		}

		// Only include resources and rooms
		if (!['RESOURCE', 'ROOM'].includes(principal.calendarUserType)) {
			continue
		}

		const subLineData: string[] = []
		if (principal.roomSeatingCapacity) {
			subLineData.push(n('calendar', '{seatingCapacity} seat', '{seatingCapacity} seats', principal.roomSeatingCapacity, {
				seatingCapacity: principal.roomSeatingCapacity,
			}))
		}
		if (principal.roomAddress) {
			subLineData.push(principal.roomAddress)
		}

		options.push({
			commonName: principal.displayname,
			email: principal.email,
			calendarUserType: principal.calendarUserType,
			displayName: principal.displayname ?? principal.email,
			subLine: subLineData.join(' - '),
			isAvailable: true,
			roomAddress: principal.roomAddress,
		})
	}

	await checkResourceAvailability(
		options,
		principalsStore.getCurrentUserPrincipalEmail,
		calendarObjectInstance.eventComponent.startDate,
		calendarObjectInstance.eventComponent.endDate,
	)

	if (isAvailable.value) {
		options = options.filter((option) => option.isAvailable)
	}

	return options
}

/**
 * Format availability of a search result
 *
 * @param available The availability state
 * @return Human readable and localized availability
 */
function formatAvailability(available: boolean): string {
	if (available) {
		// TRANSLATORS room or resource is available due to not being booked yet
		return t('calendar', 'available')
	}

	// TRANSLATORS room or resource is unavailable due to it being already booked
	return t('calendar', 'unavailable')
}
</script>

<template>
	<div class="resource-search">
		<NcSelect
			v-model="selectedResource"
			class="resource-search__multiselect"
			:options="matches"
			:searchable="true"
			:max-height="600"
			:placeholder="placeholder"
			:ariaLabelCombobox="t('calendar', 'Search for resources')"
			:class="{ showContent: inputGiven, 'icon-loading': isLoading }"
			inputId="resource-search-email"
			label="displayName"
			:clearable="false"
			@search="findResources">
			<template #option="option">
				<div class="resource-search-list-item">
					<Avatar
						:disableTooltip="true"
						:displayName="option.displayName" />
					<div class="resource-search-list-item__label resource-search-list-item__label--single-email">
						<div class="resource-search-list-item__name">
							{{ option.displayName }}
							<span
								v-if="!isAvailable"
								class="resource-search-list-item__label__availability">
								({{ formatAvailability(option.isAvailable) }})
							</span>
						</div>
						<div :name="option.subLine" class="resource-search-list-item__secondary">
							{{ option.subLine }}
						</div>
					</div>
				</div>
			</template>
		</NcSelect>

		<template>
			<div class="resource-search__capacity">
				<ResourceSeatingCapacity v-model="capacity" />
				<Actions class="resource-search__capacity__actions">
					<ActionCheckbox v-model="isAvailable">
						<!-- Translators room or resource is not yet booked -->
						{{ t('calendar', 'Available') }}
					</ActionCheckbox>
					<ActionCheckbox v-model="hasProjector">
						{{ t('calendar', 'Projector') }}
					</ActionCheckbox>
					<ActionCheckbox v-model="hasWhiteboard">
						{{ t('calendar', 'Whiteboard') }}
					</ActionCheckbox>
					<ActionCheckbox v-model="isAccessible">
						{{ t('calendar', 'Wheelchair accessible') }}
					</ActionCheckbox>
				</Actions>
			</div>
			<ResourceRoomType v-model="roomType" />
		</template>
	</div>
</template>
