<!--
 - SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 - SPDX-License-Identifier: AGPL-3.0-or-later
 -->

<script setup lang="ts">
import type { ConferenceProvider } from '@/services/conferenceService.ts'

import { isAxiosError } from '@nextcloud/axios'
import { showError, showSuccess } from '@nextcloud/dialogs'
import { loadState } from '@nextcloud/initial-state'
import { t } from '@nextcloud/l10n'
import { NcActionButton, NcActions, NcButton, NcLoadingIcon } from '@nextcloud/vue'
import { computed, ref } from 'vue'
import IconVideo from 'vue-material-design-icons/VideoOutline.vue'
import { createConference } from '@/services/conferenceService.ts'
import { containsRoomUrl } from '@/services/talkService.ts'
import useCalendarObjectInstanceStore from '@/store/calendarObjectInstance.js'
import { applyConferenceLink, hasConferenceLink } from '@/utils/conference.ts'
import logger from '@/utils/logger.js'
import { isAtLeastVersion } from '@/utils/nextcloudVersion'

interface Entry {
	id: string
	label: string
	iconUrl: string
	provider: ConferenceProvider | null
}

const props = withDefaults(defineProps<{
	/** Offer a Talk conversation as first entry */
	talkEnabled?: boolean
	/** Show an icon-only button */
	compact?: boolean
}>(), {
	talkEnabled: false,
	compact: false,
})

const emit = defineEmits<{
	openTalk: []
	updateDescription: [description: string]
	updateLocation: [location: string]
}>()

const calendarObjectInstanceStore = useCalendarObjectInstanceStore()

const providers: ConferenceProvider[] = isAtLeastVersion(36) ? loadState('calendar', 'conference_providers', []) : []
const creating = ref(false)

const entries = computed<Entry[]>(() => [
	...(props.talkEnabled ? [{ id: 'talk', label: t('calendar', 'Talk conversation'), iconUrl: '', provider: null }] : []),
	...providers.map((provider) => ({ id: provider.id, label: provider.name, iconUrl: provider.iconUrl, provider })),
])

const disabled = computed<boolean>(() => {
	const calendarObjectInstance = calendarObjectInstanceStore.calendarObjectInstance
	return creating.value
		|| containsRoomUrl(calendarObjectInstance?.location)
		|| containsRoomUrl(calendarObjectInstance?.description)
		|| hasConferenceLink(calendarObjectInstance)
})

/**
 * Label of the single button shown when there is only one entry
 *
 * @param entry The only entry
 */
function singleLabel(entry: Entry): string {
	return entry.provider
		? t('calendar', 'Add {provider} meeting', { provider: entry.label })
		: t('calendar', 'Add Talk conversation')
}

/**
 * @param entry The selected entry
 */
function select(entry: Entry): void {
	if (entry.provider) {
		addConference(entry.provider)
	} else {
		emit('openTalk')
	}
}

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
</script>

<template>
	<div v-if="entries.length > 0" :class="{ 'property-add-talk': !props.compact }">
		<IconVideo v-if="!props.compact" :size="20" class="property-text__icon property-add-talk__icon" />
		<NcButton
			v-if="entries.length === 1"
			:variant="props.compact ? 'secondary' : undefined"
			:disabled="disabled"
			:ariaLabel="singleLabel(entries[0]!)"
			:title="props.compact ? singleLabel(entries[0]!) : undefined"
			:wide="!props.compact"
			@click="select(entries[0]!)">
			<template v-if="props.compact" #icon>
				<NcLoadingIcon v-if="creating" :size="20" />
				<IconVideo v-else :size="20" />
			</template>
			<template v-if="!props.compact">
				{{ singleLabel(entries[0]!) }}
			</template>
		</NcButton>
		<NcActions
			v-else
			:disabled="disabled"
			:menuName="props.compact ? undefined : t('calendar', 'Add online meeting')"
			:ariaLabel="t('calendar', 'Add online meeting')"
			:variant="props.compact ? 'secondary' : undefined"
			forceMenu>
			<template #icon>
				<NcLoadingIcon v-if="creating" :size="20" />
				<IconVideo v-else :size="20" />
			</template>
			<NcActionButton
				v-for="entry in entries"
				:key="entry.id"
				closeAfterClick
				@click="select(entry)">
				<template #icon>
					<img
						v-if="entry.iconUrl"
						:src="entry.iconUrl"
						alt=""
						class="add-conference-menu__icon">
					<IconVideo v-else :size="20" />
				</template>
				{{ entry.label }}
			</NcActionButton>
		</NcActions>
	</div>
</template>

<style lang="scss" scoped>
.add-conference-menu__icon {
	width: 20px;
	height: 20px;
	filter: var(--background-invert-if-dark);
}
</style>
