<!--
  - SPDX-FileCopyrightText: 2021 Nextcloud GmbH and Nextcloud contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->

<script setup lang="ts">
import { showError, showSuccess } from '@nextcloud/dialogs'
import { t } from '@nextcloud/l10n'
import {
	NcActionButton as ActionButton,
	NcActions as Actions,
	NcButton,
} from '@nextcloud/vue'
import { computed, ref } from 'vue'
import CalendarQuestionIcon from 'vue-material-design-icons/CalendarQuestionOutline.vue'
import useCalendarObjectInstanceStore from '@/store/calendarObjectInstance.js'
import logger from '@/utils/logger.js'

type ParticipationResponse = 'ACCEPTED' | 'DECLINED' | 'TENTATIVE'

const props = withDefaults(defineProps<{
	/** The attendee object of the current user, see src/models/attendee.js */
	attendee: { participationStatus: string }
	narrow?: boolean
	growHorizontally?: boolean
}>(), {
	narrow: false,
	growHorizontally: false,
})

const emit = defineEmits<{
	close: []
}>()

const calendarObjectInstanceStore = useCalendarObjectInstanceStore()

const loading = ref(false)

const isAccepted = computed<boolean>(() => props.attendee.participationStatus === 'ACCEPTED')
const isDeclined = computed<boolean>(() => props.attendee.participationStatus === 'DECLINED')
const isTentative = computed<boolean>(() => props.attendee.participationStatus === 'TENTATIVE')

/**
 * Whether the response applies to a single occurrence or the entire series of a recurring event
 */
const responseScope = computed<'occurrence' | 'series' | null>(() => {
	const eventComponent = calendarObjectInstanceStore.calendarObjectInstance?.eventComponent
	if (!eventComponent?.isPartOfRecurrenceSet()) {
		return null
	}

	return eventComponent.isRecurrenceException() ? 'occurrence' : 'series'
})

const acceptLabel = computed<string>(() => {
	if (responseScope.value === 'occurrence') {
		return t('calendar', 'Accept this occurrence')
	}
	if (responseScope.value === 'series') {
		return t('calendar', 'Accept entire series')
	}
	return t('calendar', 'Accept')
})

const declineLabel = computed<string>(() => {
	if (responseScope.value === 'occurrence') {
		return t('calendar', 'Decline this occurrence')
	}
	if (responseScope.value === 'series') {
		return t('calendar', 'Decline entire series')
	}
	return t('calendar', 'Decline')
})

const tentativeLabel = computed<string>(() => {
	if (responseScope.value === 'occurrence') {
		return t('calendar', 'Tentative for this occurrence')
	}
	if (responseScope.value === 'series') {
		return t('calendar', 'Tentative for entire series')
	}
	return t('calendar', 'Tentative')
})

/**
 * Accept the invitation
 */
async function accept(): Promise<void> {
	try {
		await setParticipationStatus('ACCEPTED')
		showSuccess(t('calendar', 'The invitation has been accepted successfully.'))
		emit('close')
	} catch (error) {
		logger.error('Failed to accept the invitation', { error })
		showError(t('calendar', 'Failed to accept the invitation.'))
	}
}

/**
 * Decline the invitation
 */
async function decline(): Promise<void> {
	try {
		await setParticipationStatus('DECLINED')
		showSuccess(t('calendar', 'The invitation has been declined successfully.'))
		emit('close')
	} catch (error) {
		logger.error('Failed to decline the invitation', { error })
		showError(t('calendar', 'Failed to decline the invitation.'))
	}
}

/**
 * Mark the participation as tentative
 */
async function tentative(): Promise<void> {
	try {
		await setParticipationStatus('TENTATIVE')
		showSuccess(t('calendar', 'Your participation has been marked as tentative.'))
		emit('close')
	} catch (error) {
		logger.error('Failed to set the participation status to tentative', { error })
		showError(t('calendar', 'Failed to set the participation status to tentative.'))
	}
}

/**
 * Set the participation status and save the event
 *
 * @param participationStatus The new participation status
 */
async function setParticipationStatus(participationStatus: ParticipationResponse): Promise<void> {
	loading.value = true
	try {
		await calendarObjectInstanceStore.saveAttendeeParticipationResponse({
			attendee: props.attendee,
			participationStatus,
		})
	} catch (error) {
		logger.error('Failed to set participation status', { error, participationStatus })
		throw error
	} finally {
		loading.value = false
	}
}
</script>

<template>
	<div
		class="invitation-response-buttons"
		:class="{ 'invitation-response-buttons--grow': growHorizontally }">
		<NcButton
			v-if="!isAccepted"
			variant="primary"
			class="invitation-response-buttons__button"
			:disabled="loading"
			@click="accept">
			{{ acceptLabel }}
		</NcButton>
		<NcButton
			v-if="!isDeclined"
			variant="error"
			class="invitation-response-buttons__button"
			:disabled="loading"
			@click="decline">
			{{ declineLabel }}
		</NcButton>
		<template v-if="!isTentative">
			<NcButton
				v-if="!narrow"
				class="invitation-response-buttons__button"
				:disabled="loading"
				@click="tentative">
				{{ tentativeLabel }}
			</NcButton>
			<Actions v-else>
				<ActionButton
					:disabled="loading"
					@click="tentative">
					<template #icon>
						<CalendarQuestionIcon :size="20" />
					</template>
					{{ tentativeLabel }}
				</ActionButton>
			</Actions>
		</template>
	</div>
</template>

<style lang="scss" scoped>
.invitation-response-buttons {
	display: flex;
	justify-content: flex-end;
	gap: 5px;
	margin-bottom: 8px;

	&--grow {
		width: 100%;

		.invitation-response-buttons__button {
			flex: 1 auto;
		}
	}
}
</style>
