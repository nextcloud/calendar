<!--
 - SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 - SPDX-License-Identifier: AGPL-3.0-or-later
 -->

<script setup lang="ts">
import type { ConferenceProvider, ExistingMeeting } from '@/services/conferenceService.ts'

import { isAxiosError } from '@nextcloud/axios'
import { showError } from '@nextcloud/dialogs'
import { t } from '@nextcloud/l10n'
import {
	NcButton,
	NcEmptyContent,
	NcFormBox,
	NcFormBoxButton,
	NcFormGroup,
	NcListItem,
	NcLoadingIcon,
	NcModal,
} from '@nextcloud/vue'
import { computed, onMounted, ref } from 'vue'
import IconAdd from 'vue-material-design-icons/Plus.vue'
import { listExistingMeetings } from '@/services/conferenceService.ts'
import logger from '@/utils/logger.js'

const props = defineProps<{
	provider: ConferenceProvider
}>()

const emit = defineEmits<{
	close: []
	create: [preset: string | null]
	pick: [meetingId: string]
}>()

const meetings = ref<ExistingMeeting[]>([])
const selectedMeeting = ref<ExistingMeeting | null>(null)
const loading = ref(props.provider.hasExistingMeetings)

const createChoices = computed(() => props.provider.presets.length > 1
	? props.provider.presets
	: [{ id: props.provider.presets[0]?.id ?? null, name: t('calendar', 'Create meeting'), description: '' }])

/**
 * Load the meetings the user can link
 */
async function fetchMeetings(): Promise<void> {
	try {
		meetings.value = await listExistingMeetings(props.provider.id)
	} catch (error) {
		logger.error('Could not load meetings', { error, providerId: props.provider.id })
		const hint = isAxiosError(error) ? error.response?.data?.error : undefined
		showError(hint || t('calendar', 'Could not load your meetings.'))
	} finally {
		loading.value = false
	}
}

onMounted(() => props.provider.hasExistingMeetings && fetchMeetings())
</script>

<template>
	<NcModal
		size="small"
		:name="props.provider.name"
		@close="emit('close')">
		<div class="add-conference-modal">
			<template v-if="props.provider.hasExistingMeetings">
				<NcEmptyContent
					v-if="loading"
					:description="t('calendar', 'Loading your meetings…')">
					<template #icon>
						<NcLoadingIcon />
					</template>
				</NcEmptyContent>
				<NcEmptyContent
					v-else-if="meetings.length === 0"
					:description="t('calendar', 'You have no meetings yet')" />
				<NcFormGroup v-else :label="t('calendar', 'Use an existing meeting')">
					<div class="add-conference-modal__meetings">
						<NcListItem
							v-for="meeting in meetings"
							:key="meeting.id"
							:name="meeting.name || t('calendar', 'Untitled meeting')"
							:active="selectedMeeting?.id === meeting.id"
							@click="selectedMeeting = meeting" />
					</div>
					<NcButton
						variant="secondary"
						wide
						:disabled="!selectedMeeting"
						@click="emit('pick', selectedMeeting!.id)">
						{{ t('calendar', 'Use meeting') }}
					</NcButton>
				</NcFormGroup>
			</template>
			<NcFormGroup
				:class="{ 'add-conference-modal__create': props.provider.hasExistingMeetings }"
				:label="meetings.length > 0 ? t('calendar', 'Or create a new meeting') : t('calendar', 'Create a new meeting')">
				<NcFormBox>
					<NcFormBoxButton
						v-for="choice in createChoices"
						:key="choice.id ?? ''"
						:label="choice.name"
						:description="choice.description || undefined"
						wide
						@click="emit('create', choice.id)">
						<template #icon>
							<IconAdd :size="20" />
						</template>
					</NcFormBoxButton>
				</NcFormBox>
			</NcFormGroup>
		</div>
	</NcModal>
</template>

<style lang="scss" scoped>
.add-conference-modal {
	margin: calc(var(--default-grid-baseline) * 6);

	&__meetings {
		max-height: 400px;
		overflow-y: auto;
		overflow-x: clip;
	}

	&__create {
		margin-top: calc(var(--default-grid-baseline) * 6);
	}
}
</style>
