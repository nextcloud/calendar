<!--
  - SPDX-FileCopyrightText: 2021 Nextcloud GmbH and Nextcloud contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->

<template>
	<div
		class="invitation-response-buttons"
		:class="{ 'invitation-response-buttons--grow': growHorizontally }">
		<NcButton
			v-if="!isAccepted"
			variant="primary"
			class="invitation-response-buttons__button"
			:disabled="loading"
			@click="accept()">
			{{ acceptLabel }}
		</NcButton>
		<NcButton
			v-if="!isDeclined"
			variant="error"
			class="invitation-response-buttons__button"
			:disabled="loading"
			@click="decline()">
			{{ declineLabel }}
		</NcButton>
		<NcButton
			v-if="!isTentative && !showActionsMenu"
			class="invitation-response-buttons__button"
			:disabled="loading"
			@click="tentative()">
			{{ tentativeLabel }}
		</NcButton>
		<Actions v-if="showActionsMenu && (!isTentative || canRespondToSeries)">
			<ActionButton
				v-if="!isTentative"
				:disabled="loading"
				@click="tentative()">
				<template #icon>
					<CalendarQuestionIcon :size="20" />
				</template>
				{{ tentativeLabel }}
			</ActionButton>
			<template v-if="canRespondToSeries">
				<ActionButton
					:disabled="loading"
					@click="accept('series')">
					<template #icon>
						<CalendarCheckIcon :size="20" />
					</template>
					{{ t('calendar', 'Accept entire series') }}
				</ActionButton>
				<ActionButton
					:disabled="loading"
					@click="decline('series')">
					<template #icon>
						<CalendarRemoveIcon :size="20" />
					</template>
					{{ t('calendar', 'Decline entire series') }}
				</ActionButton>
				<ActionButton
					:disabled="loading"
					@click="tentative('series')">
					<template #icon>
						<CalendarQuestionIcon :size="20" />
					</template>
					{{ t('calendar', 'Tentative for entire series') }}
				</ActionButton>
			</template>
		</Actions>
	</div>
</template>

<script>
import { showError, showSuccess } from '@nextcloud/dialogs'
import {
	NcActionButton as ActionButton,
	NcActions as Actions,
	NcButton,
} from '@nextcloud/vue'
import { mapStores } from 'pinia'
import CalendarCheckIcon from 'vue-material-design-icons/CalendarCheckOutline.vue'
import CalendarQuestionIcon from 'vue-material-design-icons/CalendarQuestionOutline.vue'
import CalendarRemoveIcon from 'vue-material-design-icons/CalendarRemoveOutline.vue'
import useCalendarObjectInstanceStore from '@/store/calendarObjectInstance.js'
import logger from '@/utils/logger.js'

export default {
	name: 'InvitationResponseButtons',
	components: {
		Actions,
		ActionButton,
		NcButton,
		CalendarCheckIcon,
		CalendarQuestionIcon,
		CalendarRemoveIcon,
	},

	props: {
		attendee: {
			type: Object,
			required: true,
		},

		narrow: {
			type: Boolean,
			default: false,
		},

		growHorizontally: {
			type: Boolean,
			default: false,
		},
	},

	emits: ['close'],

	data() {
		return {
			loading: false,
		}
	},

	computed: {
		...mapStores(useCalendarObjectInstanceStore),
		isAccepted() {
			return this.attendee.participationStatus === 'ACCEPTED'
		},

		isDeclined() {
			return this.attendee.participationStatus === 'DECLINED'
		},

		isTentative() {
			return this.attendee.participationStatus === 'TENTATIVE'
		},

		/**
		 * Scope of the response buttons: null for a single event, otherwise
		 * 'occurrence' - the buttons answer only the occurrence being viewed.
		 *
		 * @return {string|null}
		 */
		responseScope() {
			const eventComponent = this.calendarObjectInstanceStore.calendarObjectInstance?.eventComponent
			if (!eventComponent?.isPartOfRecurrenceSet()) {
				return null
			}

			return 'occurrence'
		},

		/**
		 * Whether responding to the entire series is offered as well.
		 * An existing recurrence exception can only be answered on its own.
		 *
		 * @return {boolean}
		 */
		canRespondToSeries() {
			const eventComponent = this.calendarObjectInstanceStore.calendarObjectInstance?.eventComponent
			return !!eventComponent?.isPartOfRecurrenceSet() && !eventComponent.isRecurrenceException()
		},

		/**
		 * Less common responses go into a menu: always in narrow mode, and when
		 * the series responses need a menu anyway.
		 *
		 * @return {boolean}
		 */
		showActionsMenu() {
			return this.narrow || this.canRespondToSeries
		},

		acceptLabel() {
			if (this.responseScope === 'occurrence') {
				return this.t('calendar', 'Accept this occurrence')
			}
			return this.t('calendar', 'Accept')
		},

		declineLabel() {
			if (this.responseScope === 'occurrence') {
				return this.t('calendar', 'Decline this occurrence')
			}
			return this.t('calendar', 'Decline')
		},

		tentativeLabel() {
			if (this.responseScope === 'occurrence') {
				return this.t('calendar', 'Tentative for this occurrence')
			}
			return this.t('calendar', 'Tentative')
		},
	},

	methods: {
		async accept(scope = this.responseScope) {
			try {
				await this.setParticipationStatus('ACCEPTED', scope)
				showSuccess(this.t('calendar', 'The invitation has been accepted successfully.'))
				this.$emit('close')
			} catch (error) {
				logger.error('Failed to accept the invitation', { error })
				showError(this.t('calendar', 'Failed to accept the invitation.'))
			}
		},

		async decline(scope = this.responseScope) {
			try {
				await this.setParticipationStatus('DECLINED', scope)
				showSuccess(this.t('calendar', 'The invitation has been declined successfully.'))
				this.$emit('close')
			} catch (error) {
				logger.error('Failed to decline the invitation', { error })
				showError(this.t('calendar', 'Failed to decline the invitation.'))
			}
		},

		async tentative(scope = this.responseScope) {
			try {
				await this.setParticipationStatus('TENTATIVE', scope)
				showSuccess(this.t('calendar', 'Your participation has been marked as tentative.'))
				this.$emit('close')
			} catch (error) {
				logger.error('Failed to set the participation status to tentative', { error })
				showError(this.t('calendar', 'Failed to set the participation status to tentative.'))
			}
		},

		/**
		 * Set the participation status and save the event
		 *
		 * @param {string} participationStatus The new participation status
		 * @param {string|null} scope 'occurrence', 'series' or null for a single event
		 * @return {Promise<void>}
		 */
		async setParticipationStatus(participationStatus, scope) {
			this.loading = true
			try {
				await this.calendarObjectInstanceStore.saveAttendeeParticipationResponse({
					attendee: this.attendee,
					participationStatus,
					scope,
				})
			} catch (error) {
				logger.error('Failed to set participation status', { error, participationStatus })
				throw error
			} finally {
				this.loading = false
			}
		},
	},
}
</script>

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
