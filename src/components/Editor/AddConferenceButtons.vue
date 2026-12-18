<!--
 - SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 - SPDX-License-Identifier: AGPL-3.0-or-later
 -->

<script setup lang="ts">
import type { ConferenceProvider } from '@/services/conferenceService.ts'

import { isAxiosError } from '@nextcloud/axios'
import { showError, showSuccess } from '@nextcloud/dialogs'
import { t } from '@nextcloud/l10n'
import { NcButton, NcLoadingIcon } from '@nextcloud/vue'
import { computed, onMounted, ref } from 'vue'
import IconVideo from 'vue-material-design-icons/VideoOutline.vue'
import { createConference, listConferenceProviders } from '@/services/conferenceService.ts'
import { containsRoomUrl } from '@/services/talkService.ts'
import useCalendarObjectInstanceStore from '@/store/calendarObjectInstance.js'
import { applyConferenceLink, hasConferenceLink } from '@/utils/conference.ts'
import logger from '@/utils/logger.js'

const props = withDefaults(defineProps<{
	/** Show icon-only buttons */
	compact?: boolean
}>(), {
	compact: false,
})

const emit = defineEmits<{
	updateDescription: [description: string]
	updateLocation: [location: string]
}>()

const calendarObjectInstanceStore = useCalendarObjectInstanceStore()

const providers = ref<ConferenceProvider[]>([])
const creating = ref(false)

const disabled = computed<boolean>(() => {
	const calendarObjectInstance = calendarObjectInstanceStore.calendarObjectInstance
	return creating.value
		|| containsRoomUrl(calendarObjectInstance?.location)
		|| containsRoomUrl(calendarObjectInstance?.description)
		|| hasConferenceLink(calendarObjectInstance)
})

/**
 * Create a conference at the provider and add its link to the event
 *
 * @param provider The conference provider
 */
async function addConference(provider: ConferenceProvider): Promise<void> {
	const calendarObjectInstance = calendarObjectInstanceStore.calendarObjectInstance
	const eventComponent = calendarObjectInstance.eventComponent
	creating.value = true
	try {
		const conference = await createConference(
			provider.id,
			calendarObjectInstance.title || t('calendar', 'Meeting'),
			eventComponent?.startDate?.unixTime ?? null,
			eventComponent?.endDate?.unixTime ?? null,
		)
		const update = applyConferenceLink(calendarObjectInstance, conference.links[0]!)
		if ('location' in update) {
			emit('updateLocation', update.location)
			showSuccess(t('calendar', 'Added {provider} meeting link to location.', { provider: provider.name }))
		} else {
			emit('updateDescription', update.description)
			showSuccess(t('calendar', 'Added {provider} meeting link to description.', { provider: provider.name }))
		}
	} catch (error) {
		logger.error('Could not create conference', { error, providerId: provider.id })
		const hint = isAxiosError(error) ? error.response?.data?.error : undefined
		showError(hint || t('calendar', 'Could not create {provider} meeting.', { provider: provider.name }))
	} finally {
		creating.value = false
	}
}

onMounted(async () => {
	try {
		providers.value = await listConferenceProviders()
	} catch (error) {
		logger.error('Could not list conference providers', { error })
	}
})
</script>

<template>
	<template v-if="props.compact">
		<NcButton
			v-for="provider in providers"
			:key="provider.id"
			variant="secondary"
			:disabled="disabled"
			:ariaLabel="t('calendar', 'Add {provider} meeting', { provider: provider.name })"
			:title="t('calendar', 'Add {provider} meeting', { provider: provider.name })"
			@click="addConference(provider)">
			<template #icon>
				<NcLoadingIcon v-if="creating" :size="20" />
				<IconVideo v-else :size="20" />
			</template>
		</NcButton>
	</template>
	<div v-else-if="providers.length > 0" class="property-add-talk">
		<IconVideo :size="20" class="property-text__icon property-add-talk__icon" />
		<NcButton
			v-for="provider in providers"
			:key="provider.id"
			:disabled="disabled"
			wide
			@click="addConference(provider)">
			{{ t('calendar', 'Add {provider} meeting', { provider: provider.name }) }}
		</NcButton>
	</div>
</template>
