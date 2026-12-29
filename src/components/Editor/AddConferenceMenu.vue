<!--
 - SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 - SPDX-License-Identifier: AGPL-3.0-or-later
 -->

<script setup lang="ts">
import type { Conference, ConferenceProvider } from '@/services/conferenceService.ts'

import { isAxiosError } from '@nextcloud/axios'
import { showError, showSuccess } from '@nextcloud/dialogs'
import { loadState } from '@nextcloud/initial-state'
import { t } from '@nextcloud/l10n'
import { NcActionButton, NcActions, NcButton, NcLoadingIcon } from '@nextcloud/vue'
import { computed, ref } from 'vue'
import IconVideo from 'vue-material-design-icons/VideoOutline.vue'
import AddConferenceModal from '@/components/Editor/AddConferenceModal.vue'
import { createConference, linkExistingMeeting } from '@/services/conferenceService.ts'
import { containsRoomUrl } from '@/services/talkService.ts'
import useCalendarObjectInstanceStore from '@/store/calendarObjectInstance.js'
import { applyConferenceLink, hasConferenceLink } from '@/utils/conference.ts'
import logger from '@/utils/logger.js'
import { isAtLeastVersion } from '@/utils/nextcloudVersion'

interface Entry {
	id: string
	label: string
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
const modalProvider = ref<ConferenceProvider | null>(null)

const entries = computed<Entry[]>(() => [
	...(props.talkEnabled ? [{ id: 'talk', label: t('calendar', 'Talk conversation'), provider: null }] : []),
	...providers.map((provider) => ({ id: provider.id, label: provider.name, provider })),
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
		? t('calendar', 'Add online meeting')
		: t('calendar', 'Add Talk conversation')
}

/**
 * @param entry The selected entry
 */
function select(entry: Entry): void {
	if (entry.provider?.hasExistingMeetings || (entry.provider?.presets.length ?? 0) > 1) {
		modalProvider.value = entry.provider
	} else if (entry.provider) {
		addConference(entry.provider, entry.provider.presets[0]?.id ?? null)
	} else {
		emit('openTalk')
	}
}

/**
 * Create a conference at the provider and add its link to the event
 *
 * @param provider The conference provider
 * @param preset The preset id, null for the provider's default
 */
function addConference(provider: ConferenceProvider, preset: string | null): Promise<void> {
	const calendarObjectInstance = calendarObjectInstanceStore.calendarObjectInstance
	const eventComponent = calendarObjectInstance.eventComponent
	return applyConference(provider, () => createConference(
		provider.id,
		calendarObjectInstance.title || t('calendar', 'Meeting'),
		eventComponent?.startDate?.unixTime ?? null,
		eventComponent?.endDate?.unixTime ?? null,
		preset,
	))
}

/**
 * Add the link of an existing meeting to the event
 *
 * @param provider The conference provider
 * @param meetingId The meeting id
 */
function pickMeeting(provider: ConferenceProvider, meetingId: string): Promise<void> {
	return applyConference(provider, () => linkExistingMeeting(provider.id, meetingId))
}

/**
 * Add the conference's link to the event
 *
 * @param provider The conference provider
 * @param load Creates or loads the conference
 */
async function applyConference(provider: ConferenceProvider, load: () => Promise<Conference>): Promise<void> {
	modalProvider.value = null
	creating.value = true
	try {
		const conference = await load()
		const update = applyConferenceLink(calendarObjectInstanceStore.calendarObjectInstance, conference.links[0]!)
		if ('location' in update) {
			emit('updateLocation', update.location)
		} else {
			emit('updateDescription', update.description)
		}
		showSuccess(t('calendar', 'Added online meeting on {provider}', { provider: provider.name }))
	} catch (error) {
		logger.error('Could not add conference', { error, providerId: provider.id })
		const hint = isAxiosError(error) ? error.response?.data?.error : undefined
		showError(hint || t('calendar', 'Could not add online meeting.'))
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
			:class="{ 'add-conference-menu__trigger--wide': !props.compact }"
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
			:wide="!props.compact"
			:class="{ 'add-conference-menu__trigger--wide': !props.compact }"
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
				{{ entry.label }}
			</NcActionButton>
		</NcActions>
		<AddConferenceModal
			v-if="modalProvider"
			:provider="modalProvider"
			@close="modalProvider = null"
			@create="addConference(modalProvider!, $event)"
			@pick="pickMeeting(modalProvider!, $event)" />
	</div>
</template>

<style lang="scss" scoped>
// Same minimum width as NcSelect, so the right edge lines up with the selects below
.add-conference-menu__trigger--wide {
	min-width: 260px;
}
</style>
