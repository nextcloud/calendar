<!--
  - SPDX-FileCopyrightText: 2019 Nextcloud GmbH and Nextcloud contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->

<script setup lang="ts">
import type { Component } from 'vue'

import { t } from '@nextcloud/l10n'
import { NcAvatar as Avatar } from '@nextcloud/vue'
import { computed } from 'vue'
import AccountMultiple from 'vue-material-design-icons/AccountMultipleOutline.vue'
import IconDelegated from 'vue-material-design-icons/ArrowRightDropCircleOutline.vue'
import IconAccepted from 'vue-material-design-icons/CheckCircleOutline.vue'
import IconDeclined from 'vue-material-design-icons/CloseCircleOutline.vue'
import IconTentative from 'vue-material-design-icons/HelpCircleOutline.vue'
import IconNoResponse from 'vue-material-design-icons/MinusCircleOutline.vue'
import { adjustAttendeeTime } from '@/services/attendeeDetails'
import useCalendarObjectInstanceStore from '@/store/calendarObjectInstance.js'

interface ParticipationStatusDisplay {
	icon: Component
	fillColor?: string
	text: string
}

const props = withDefaults(defineProps<{
	participationStatus: string
	scheduleStatus?: string
	commonName: string
	isViewedByOrganizer: boolean
	isResource: boolean
	isGroup?: boolean
	isSuggestion?: boolean
	/** Predicted booking outcome of a resource */
	availability?: 'checking' | 'available' | 'unavailable' | null
	attendeeIsOrganizer: boolean
	organizerDisplayName: string
	timezone?: string | null
}>(), {
	scheduleStatus: undefined,
	isGroup: false,
	isSuggestion: false,
	availability: null,
	timezone: null,
})

const calendarObjectInstanceStore = useCalendarObjectInstanceStore()

const status = computed<ParticipationStatusDisplay>(() => {
	const acceptedIcon = {
		icon: IconAccepted,
		fillColor: 'var(--color-success-text)',
	}
	const declinedIcon = {
		icon: IconDeclined,
		fillColor: 'var(--color-error-text)',
	}
	const tentativeIcon = {
		icon: IconTentative,
		fillColor: 'var(--color-element-warning)',
	}
	const delegatedIcon = {
		icon: IconDelegated,
		fillColor: 'var(--color-text-maxcontrast)',
	}
	const noResponseIcon = {
		icon: IconNoResponse,
		fillColor: 'var(--color-text-maxcontrast)',
	}

	if (props.isSuggestion) {
		return {
			...acceptedIcon,
			text: t('calendar', 'Suggested'),
		}
	}

	// Try to use the participation status first
	switch (props.participationStatus) {
		case 'ACCEPTED':
			if (props.isResource) {
				return {
					...acceptedIcon,
					text: t('calendar', 'Available'),
				}
			}

			if (props.attendeeIsOrganizer) {
				return {
					...acceptedIcon,
					text: t('calendar', 'Invitation accepted'),
				}
			}

			return {
				...acceptedIcon,
				text: t('calendar', 'Accepted {organizerName}\'s invitation', {
					organizerName: props.organizerDisplayName,
				}),
			}
		case 'TENTATIVE':
			return {
				...tentativeIcon,
				text: t('calendar', 'Participation marked as tentative'),
			}
		case 'DELEGATED':
			return {
				...delegatedIcon,
				text: t('calendar', 'Invitation is delegated'),
			}
		case 'DECLINED':
			if (props.isResource) {
				return {
					...declinedIcon,
					text: t('calendar', 'Not available'),
				}
			}

			if (props.isViewedByOrganizer) {
				return {
					...declinedIcon,
					text: t('calendar', 'Invitation declined'),
				}
			}

			return {
				...declinedIcon,
				text: t('calendar', 'Declined {organizerName}\'s invitation', {
					organizerName: props.organizerDisplayName,
				}),
			}
	}

	// Schedule status is only present on the original event of the organizer
	// TODO: Is this a bug or compliant with RFCs?
	if (props.isViewedByOrganizer) {
		// No status or status 1.0 indicate that the invitation is pending
		if (!props.scheduleStatus || props.scheduleStatus === '1.0') {
			if (props.isResource) {
				switch (props.availability) {
					case 'available':
						return {
							...acceptedIcon,
							text: t('calendar', 'Still available'),
						}
					case 'unavailable':
						return {
							...declinedIcon,
							text: t('calendar', 'Already booked'),
						}
					case 'checking':
						return {
							icon: IconNoResponse,
							text: t('calendar', 'Checking availability'),
						}
				}

				return {
					...noResponseIcon,
					text: t('calendar', 'Will be booked after saving, if available'),
				}
			}

			return {
				...noResponseIcon,
				text: t('calendar', 'Invitation will be sent'),
			}
		}

		// Status 3.7, 3.8, 5.1, 5.2 and 5.3 indicate delivery failures.
		// Could be due to insufficient permissions or some temporary failure.
		if (props.scheduleStatus[0] === '3' || props.scheduleStatus[0] === '5') {
			if (props.isResource) {
				return {
					...noResponseIcon,
					text: t('calendar', 'Failed to check availability'),
				}
			}

			return {
				...noResponseIcon,
				text: t('calendar', 'Failed to deliver invitation'),
			}
		}

		return {
			...noResponseIcon,
			text: t('calendar', 'Awaiting response'),
		}
	}

	if (props.isResource) {
		return {
			...noResponseIcon,
			text: t('calendar', 'Checking availability'),
		}
	}

	return {
		...noResponseIcon,
		text: t('calendar', 'Has not responded to {organizerName}\'s invitation yet', {
			organizerName: props.organizerDisplayName,
		}),
	}
})

const adjustedTime = computed(() => adjustAttendeeTime(calendarObjectInstanceStore.calendarObjectInstance.startDate, props.timezone))

/**
 * Full status as native tooltip since the text may be ellipsised
 */
const statusTitle = computed<string>(() => {
	const text = status.value.text.trim()
	if (adjustedTime.value) {
		return `${adjustedTime.value} local time, ${text}`
	}

	return text
})
</script>

<template>
	<div class="avatar-participation-status">
		<Avatar v-if="isGroup">
			<template #icon>
				<AccountMultiple :size="28" />
			</template>
		</Avatar>
		<Avatar
			v-else
			:disableTooltip="true"
			:user="commonName"
			:displayName="commonName"
			:isNoUser="true" />
		<template v-if="!isGroup">
			<component
				:is="status.icon"
				class="avatar-participation-status__indicator"
				:fillColor="status.fillColor"
				:size="20" />
			<div class="avatar-participation-status__text" :title="statusTitle">
				<span v-if="adjustedTime" class="avatar-participation-status__text__time">{{ adjustedTime }} local time, </span>{{ status.text.trim() }}
			</div>
		</template>
	</div>
</template>

<style lang="scss" scoped>
.avatar-participation-status {
	position: relative;
	height: 38px;
	width: 38px;

	&__indicator {
		position: absolute;
		bottom: 2px !important;
		inset-inline-start: 38px;
		inset-inline-end: 0;
		background-size: 10px;
		height: 15px;
		width: 15px;
		border-radius: 50%;
		opacity: .8;
		justify-self: unset !important;
	}

	&__text {
		color: var(--color-text-maxcontrast);
		inset-inline-start: 58px;
		bottom: 21px;
		white-space: nowrap;
		position: relative;
		text-overflow: ellipsis;
		overflow: hidden;
		max-width: 420px;
		min-width: 420px;
	}
}
</style>
