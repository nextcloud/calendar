<!--
 - SPDX-FileCopyrightText: 2024 Nextcloud GmbH and Nextcloud contributors
 - SPDX-License-Identifier: AGPL-3.0-or-later
 -->

<script setup lang="ts">
import type { TalkRoom } from '@/types/talk.ts'

import { showError, showSuccess } from '@nextcloud/dialogs'
import { loadState } from '@nextcloud/initial-state'
import { t } from '@nextcloud/l10n'
import { generateOcsUrl } from '@nextcloud/router'
import {
	NcAvatar,
	NcButton,
	NcEmptyContent,
	NcFormBox,
	NcFormBoxButton,
	NcFormGroup,
	NcListItem,
	NcLoadingIcon,
	NcModal,
} from '@nextcloud/vue'
import md5 from 'md5'
import { computed, onMounted, ref } from 'vue'
import IconAdd from 'vue-material-design-icons/Plus.vue'
import { addParticipantAsModerator, createRoom, generateRoomUrl, listRooms } from '@/services/talkService'
import useCalendarObjectInstanceStore from '@/store/calendarObjectInstance.js'
import logger from '@/utils/logger.js'

const props = withDefaults(defineProps<{
	/** User id of the delegator when the event is created on behalf of someone else */
	delegatorUserId?: string | null
}>(), {
	delegatorUserId: null,
})

const emit = defineEmits<{
	close: [event?: unknown]
	updateDescription: [description: string]
	updateLocation: [location: string]
}>()

// Ref https://github.com/nextcloud/spreed/blob/main/docs/constants.md
const CONVERSATION_TYPE_GROUP = 2
const CONVERSATION_TYPE_PUBLIC = 3
const CONVERSATION_OBJECT_TYPE_VIDEO_VERIFICATION = 'share:password'
const CONVERSATION_OBJECT_TYPE_EVENT = 'event'
const PARTICIPANT_TYPE_OWNER = 1
const PARTICIPANT_TYPE_MODERATOR = 2

const canCreateConversations = loadState<{ spreed?: { config?: { conversations?: { 'can-create'?: boolean } } } }>('core', 'capabilities')?.spreed?.config?.conversations?.['can-create'] ?? false

const calendarObjectInstanceStore = useCalendarObjectInstanceStore()

const talkConversations = ref<TalkRoom[]>([])
const creatingTalkRoom = ref(false)
const selectedRoom = ref<TalkRoom | null>(null)
const loading = ref(true)

/**
 * Talk conversations sorted by most recent activity
 */
const sortedTalkConversations = computed<TalkRoom[]>(() => {
	return talkConversations.value.toSorted((a, b) => b.lastActivity - a.lastActivity)
})

/**
 * Get the URL of the avatar of a conversation
 *
 * @param conversation The conversation
 */
function avatarUrl(conversation: TalkRoom): string {
	return generateOcsUrl('apps/spreed/api/v1/room/{token}/avatar', {
		token: conversation.token,
	})
}

/**
 * Whether the user may link a conversation to an event: group or public
 * conversations they moderate, that are not tied to another object
 *
 * @param conversation The conversation
 */
function isSelectableConversation(conversation: TalkRoom): boolean {
	if (conversation.participantType !== PARTICIPANT_TYPE_OWNER && conversation.participantType !== PARTICIPANT_TYPE_MODERATOR) {
		return false
	}

	if (conversation.objectType === CONVERSATION_OBJECT_TYPE_EVENT) {
		return false
	}

	return conversation.type === CONVERSATION_TYPE_GROUP
		|| (conversation.type === CONVERSATION_TYPE_PUBLIC && conversation.objectType !== CONVERSATION_OBJECT_TYPE_VIDEO_VERIFICATION)
}

/**
 * Load the conversations the user can link
 */
async function fetchTalkConversations(): Promise<void> {
	try {
		const rooms = await listRooms()
		talkConversations.value = rooms.filter(isSelectableConversation)
	} catch (error) {
		logger.error('Error fetching Talk conversations:', { error })
		showError(t('calendar', 'Error fetching Talk conversations.'))
	} finally {
		loading.value = false
	}
}

/**
 * Add the conversation as the event's conference, and add its link to the
 * location if it is empty or append it to the description otherwise.
 *
 * @param url The conversation URL
 */
function applyConversationLink(url: string): void {
	const calendarObjectInstance = calendarObjectInstanceStore.calendarObjectInstance
	const eventComponent = calendarObjectInstance?.eventComponent
	if (eventComponent?.addConference) {
		// Replace an earlier conversation rather than stacking a second one
		for (const conference of [...eventComponent.getConferenceList()]) {
			eventComponent.deleteProperty(conference)
		}

		eventComponent.addConference(url, t('calendar', 'Nextcloud Talk'), ['AUDIO', 'VIDEO', 'CHAT'])
	}

	if ((calendarObjectInstance.location ?? '').trim() === '') {
		emit('updateLocation', url)
		showSuccess(t('calendar', 'Successfully added Talk conversation link to location.'))
		return
	}

	const NEW_LINE = '\r\n'
	const description = calendarObjectInstance.description
		? calendarObjectInstance.description + NEW_LINE + NEW_LINE + url
		: url

	emit('updateDescription', description)
	showSuccess(t('calendar', 'Successfully added Talk conversation link to description.'))
}

/**
 * Link an existing conversation to the event
 *
 * @param conversation The conversation
 */
function selectConversation(conversation: TalkRoom): void {
	try {
		const url = generateRoomUrl(conversation)

		if (!url) {
			showError(t('calendar', 'Conversation does not have a valid URL.'))
			return
		}

		applyConversationLink(url)
	} catch (error) {
		logger.error('Error applying conversation to event:', { error })
		showError(t('calendar', 'Failed to apply Talk room.'))
	} finally {
		emit('close')
	}
}

/**
 * Create a new conversation for the event and link it
 *
 * @param type Whether anyone with the link or only participants can join
 */
async function createTalkRoom(type: 'public' | 'private'): Promise<void> {
	const calendarObjectInstance = calendarObjectInstanceStore.calendarObjectInstance
	try {
		creatingTalkRoom.value = true

		const room = await createRoom({
			roomType: type === 'private' ? CONVERSATION_TYPE_GROUP : CONVERSATION_TYPE_PUBLIC,
			roomName: calendarObjectInstance.title || t('calendar', 'Talk conversation for event'),
			objectType: 'event',
			objectId: md5(String(Date.now())),
			description: calendarObjectInstance.description || '',
		})

		if (!room || !room.token) {
			throw new Error('No token returned from createRoom')
		}

		if (props.delegatorUserId) {
			try {
				await addParticipantAsModerator(room.token, props.delegatorUserId)
			} catch (error) {
				logger.error('Failed to add delegator as moderator:', { error })
			}
		}

		const url = generateRoomUrl(room)
		if (!url) {
			throw new Error('Failed to generate URL from token')
		}

		applyConversationLink(url)
		emit('close')
	} catch (error) {
		logger.error('Error creating Talk room:', { error })
		showError(t('calendar', 'Error creating Talk conversation'))
	} finally {
		creatingTalkRoom.value = false
	}
}

onMounted(fetchTalkConversations)
</script>

<template>
	<NcModal
		size="small"
		class="modal add-talk-modal"
		:name="t('calendar', 'Select a Talk Room')"
		@close="emit('close', $event)">
		<div class="modal-content">
			<NcEmptyContent
				v-if="loading"
				class="modal__content__loading"
				:description="t('calendar', 'Fetching Talk rooms…')">
				<template #icon>
					<NcLoadingIcon decorative />
				</template>
			</NcEmptyContent>
			<NcEmptyContent
				v-else-if="talkConversations.length === 0"
				:description="t('calendar', 'No Talk room available')" />
			<NcFormGroup v-else :label="t('calendar', 'Select existing conversation')">
				<div class="talk-room__wrapper">
					<NcListItem
						v-for="conversation in sortedTalkConversations"
						:key="conversation.id"
						:class="{ selected: selectedRoom && selectedRoom.id === conversation.id }"
						:name="conversation.displayName"
						class="talk-room-list__item"
						@click="selectedRoom = conversation">
						<template #icon>
							<NcAvatar
								:url="avatarUrl(conversation)"
								:size="28"
								:disableTooltip="true" />
						</template>
					</NcListItem>
				</div>
				<NcButton
					variant="secondary"
					class="talk_select-room"
					wide
					:disabled="!selectedRoom"
					@click="selectConversation(selectedRoom!)">
					{{ t('calendar', 'Select conversation') }}
				</NcButton>
			</NcFormGroup>
			<div class="spacer" />
			<NcFormGroup :label="t('calendar', 'Or create a new conversation')">
				<NcFormBox>
					<NcFormBoxButton
						v-if="canCreateConversations"
						class="talk_new-room"
						:disabled="creatingTalkRoom"
						wide
						@click="createTalkRoom('public')">
						<template #icon>
							<IconAdd :size="20" />
						</template>
						{{ t('calendar', 'Create public conversation') }}
					</NcFormBoxButton>
					<NcFormBoxButton
						v-if="canCreateConversations"
						class="talk_new-room"
						:disabled="creatingTalkRoom"
						wide
						@click="createTalkRoom('private')">
						<template #icon>
							<IconAdd :size="20" />
						</template>
						{{ t('calendar', 'Create private conversation') }}
					</NcFormBoxButton>
				</NcFormBox>
			</NcFormGroup>
		</div>
	</NcModal>
</template>

<style lang="scss" scoped>
.modal-content {
	margin: calc(var(--default-grid-baseline) * 6);
}

.spacer {
	margin-top: calc(var(--default-grid-baseline) * 6);
}

.talk-room__wrapper {
	max-height: 400px;
	overflow-y: auto;
	overflow-x: clip;
}
</style>
