<!--
 - SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 - SPDX-License-Identifier: AGPL-3.0-or-later
 -->

<script setup lang="ts">
import type { ConferenceProvider, ConferenceRoom } from '@/services/conferenceService.ts'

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
import { onMounted, ref } from 'vue'
import IconAdd from 'vue-material-design-icons/Plus.vue'
import { listConferenceRooms } from '@/services/conferenceService.ts'
import logger from '@/utils/logger.js'

const props = defineProps<{
	provider: ConferenceProvider
}>()

const emit = defineEmits<{
	close: []
	create: []
	pick: [roomId: string]
}>()

const rooms = ref<ConferenceRoom[]>([])
const selectedRoom = ref<ConferenceRoom | null>(null)
const loading = ref(true)

/**
 * Load the meetings the user can link
 */
async function fetchRooms(): Promise<void> {
	try {
		rooms.value = await listConferenceRooms(props.provider.id)
	} catch (error) {
		logger.error('Could not load meetings', { error, providerId: props.provider.id })
		const hint = isAxiosError(error) ? error.response?.data?.error : undefined
		showError(hint || t('calendar', 'Could not load your meetings.'))
	} finally {
		loading.value = false
	}
}

onMounted(fetchRooms)
</script>

<template>
	<NcModal
		size="small"
		:name="props.provider.name"
		@close="emit('close')">
		<div class="add-conference-modal">
			<NcEmptyContent
				v-if="loading"
				:description="t('calendar', 'Loading your meetings…')">
				<template #icon>
					<NcLoadingIcon />
				</template>
			</NcEmptyContent>
			<NcEmptyContent
				v-else-if="rooms.length === 0"
				:description="t('calendar', 'You have no meetings yet')" />
			<NcFormGroup v-else :label="t('calendar', 'Use an existing meeting')">
				<div class="add-conference-modal__rooms">
					<NcListItem
						v-for="room in rooms"
						:key="room.id"
						:name="room.name || t('calendar', 'Untitled meeting')"
						:active="selectedRoom?.id === room.id"
						@click="selectedRoom = room" />
				</div>
				<NcButton
					variant="secondary"
					wide
					:disabled="!selectedRoom"
					@click="emit('pick', selectedRoom!.id)">
					{{ t('calendar', 'Use meeting') }}
				</NcButton>
			</NcFormGroup>
			<NcFormGroup
				class="add-conference-modal__create"
				:label="rooms.length > 0 ? t('calendar', 'Or create a new meeting') : t('calendar', 'Create a new meeting')">
				<NcFormBox>
					<NcFormBoxButton wide @click="emit('create')">
						<template #icon>
							<IconAdd :size="20" />
						</template>
						{{ t('calendar', 'Create meeting') }}
					</NcFormBoxButton>
				</NcFormBox>
			</NcFormGroup>
		</div>
	</NcModal>
</template>

<style lang="scss" scoped>
.add-conference-modal {
	margin: calc(var(--default-grid-baseline) * 6);

	&__rooms {
		max-height: 400px;
		overflow-y: auto;
		overflow-x: clip;
	}

	&__create {
		margin-top: calc(var(--default-grid-baseline) * 6);
	}
}
</style>
