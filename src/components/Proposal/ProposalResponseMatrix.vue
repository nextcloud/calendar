<!--
  - SPDX-FileCopyrightText: 2025 Nextcloud GmbH and Nextcloud contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->

<template>
	<div class="proposal-matrix-wrapper" :class="{ 'proposal-matrix-wrapper--stacked': stacked }">
		<div v-if="proposal?.participants.length && proposal?.dates.length" class="proposal-matrix__details">
			<table class="proposal-matrix__table" role="table">
				<thead>
					<tr class="proposal-matrix__header">
						<th v-if="mode === 'organizer'" scope="col" class="proposal-matrix__table-header-organizer">
							&nbsp;
						</th>
						<th
							v-if="mode === 'participant'"
							scope="col"
							class="proposal-matrix__table-header-participant"
							colspan="2">
							{{ t('calendar', 'Select your meeting availability') }}
						</th>
						<template v-if="!stacked">
							<th
								v-for="participant in proposal.participants"
								:key="'head-' + participant.id"
								scope="col"
								class="proposal-matrix__table-participant-header">
								<div class="proposal-matrix__table-participant-header-avatar">
									<NcAvatar
										:user="participant.name || participant.address"
										:displayName="participant.name || participant.address"
										:disableTooltip="false"
										:isNoUser="true"
										:size="32" />
									<div class="proposal-matrix__table-participant-header-name">
										{{ participant.name || participant.address }}
									</div>
								</div>
							</th>
						</template>
						<th v-if="mode === 'organizer'" scope="col" class="proposal-matrix__table-action-header">
							&nbsp;
						</th>
					</tr>
				</thead>
				<tbody
					v-for="(group, groupIndex) in datesGrouped"
					:key="group.key || groupIndex">
					<tr class="proposal-matrix__table-row-label">
						<td class="proposal-matrix__table-day-label">
							{{ group.label }}
						</td>
					</tr>
					<tr v-for="date in group.dates" :key="date.id" class="proposal-matrix__table-row">
						<td class="proposal-matrix__table-day-time">
							{{ dateTimeSpan(date.date) }}
						</td>
						<td v-if="mode === 'participant'" class="proposal-matrix__table-actions-participant">
							<div class="voting-options-container">
								<NcCheckboxRadioSwitch
									type="radio"
									:buttonVariant="true"
									buttonVariantGrouped="horizontal"
									:name="'vote-' + date.id"
									:value="ProposalDateVote.Yes"
									:modelValue="dateVoteValue(date)"
									@update:modelValue="$emit('dateVote', { date: date, vote: ProposalDateVote.Yes })">
									<div class="vote-option">
										<VoteYesIcon />
										{{ t('calendar', 'Yes') }}
									</div>
								</NcCheckboxRadioSwitch>
								<NcCheckboxRadioSwitch
									type="radio"
									:buttonVariant="true"
									buttonVariantGrouped="horizontal"
									:name="'vote-' + date.id"
									:value="ProposalDateVote.No"
									:modelValue="dateVoteValue(date)"
									@update:modelValue="$emit('dateVote', { date: date, vote: ProposalDateVote.No })">
									<div class="vote-option">
										<VoteNoIcon />
										{{ t('calendar', 'No') }}
									</div>
								</NcCheckboxRadioSwitch>
								<NcCheckboxRadioSwitch
									type="radio"
									:buttonVariant="true"
									buttonVariantGrouped="horizontal"
									:name="'vote-' + date.id"
									:value="ProposalDateVote.Maybe"
									:modelValue="dateVoteValue(date)"
									@update:modelValue="$emit('dateVote', { date: date, vote: ProposalDateVote.Maybe })">
									<div class="vote-option">
										<VoteMaybeIcon />
										{{ t('calendar', 'Maybe') }}
									</div>
								</NcCheckboxRadioSwitch>
							</div>
							<ul v-if="stacked" class="proposal-matrix__others" :aria-label="t('calendar', 'Other participants')">
								<li
									v-for="participant in proposal.participants"
									:key="participant.id + '-' + date.id"
									class="proposal-matrix__others-item"
									:title="(participant.name || participant.address) + ': ' + participantVoteLabel(participant.id, date.id)">
									<span class="proposal-matrix__others-visual" aria-hidden="true">
										<NcAvatar
											:user="participant.name || participant.address"
											:displayName="participant.name || participant.address"
											:disableTooltip="true"
											:isNoUser="true"
											:size="32" />
										<span class="proposal-matrix__others-vote" :class="'proposal-matrix__others-vote--' + participantVoteClass(participant.id, date.id)">
											<component :is="participantVoteIcon(participant.id, date.id)" :size="12" />
										</span>
									</span>
									<span class="hidden-visually">{{ participant.name || participant.address }}: {{ participantVoteLabel(participant.id, date.id) }}</span>
								</li>
							</ul>
						</td>
						<template v-if="!stacked">
							<td v-for="participant in proposal.participants" :key="participant.id + '-' + date.id" class="proposal-matrix__table-votes">
								<component
									:is="participantVoteIcon(participant.id, date.id)"
									:title="participantVoteLabel(participant.id, date.id)"
									:size="20" />
							</td>
						</template>
						<td v-if="mode === 'organizer'" class="proposal-matrix__table-actions-organizer">
							<NcButton
								variant="tertiary"
								:title="t('calendar', 'Create a meeting for this date and time')"
								@click="$emit('dateConvert', date)">
								<template #icon>
									<CreateIcon />
								</template>
								{{ t('calendar', 'Create') }}
							</NcButton>
						</td>
					</tr>
				</tbody>
			</table>
		</div>
		<div v-else class="proposal-matrix__empty">
			{{ t('calendar', 'No participants or dates available') }}
		</div>
	</div>
</template>

<script setup lang="ts">
import type { Component } from 'vue'
import type { Proposal, ProposalDate, ProposalResponse } from '@/models/proposals/proposals'

import { t } from '@nextcloud/l10n'
import moment from '@nextcloud/moment'
import { useIsMobile } from '@nextcloud/vue/composables/useIsMobile'
import { computed } from 'vue'
import CreateIcon from 'vue-material-design-icons/CalendarOutline'
// icons
import VoteYesIcon from 'vue-material-design-icons/Check'
import VoteNoIcon from 'vue-material-design-icons/Close'
import VoteMaybeIcon from 'vue-material-design-icons/Help'
import VoteNoneIcon from 'vue-material-design-icons/Minus'
// components
import NcAvatar from '@nextcloud/vue/components/NcAvatar'
import NcButton from '@nextcloud/vue/components/NcButton'
import NcCheckboxRadioSwitch from '@nextcloud/vue/components/NcCheckboxRadioSwitch'
import { getTimezoneOffset } from '@/services/timezoneOffsetService'
import { ProposalDateVote } from '@/types/proposals/proposalEnums'

interface DateGroup {
	key: string
	label: string
	dates: ProposalDate[]
}

const props = withDefaults(defineProps<{
	mode: 'organizer' | 'participant'
	proposal: Proposal
	response?: ProposalResponse
	timezoneId?: string
}>(), {
	timezoneId: 'UTC',
})

defineEmits<{
	dateConvert: [date: ProposalDate]
	dateVote: [payload: { date: ProposalDate, vote: ProposalDateVote }]
}>()

const isMobile = useIsMobile()
// On small screens the voting form is one block per date, without the other participants' columns
const stacked = computed<boolean>(() => props.mode === 'participant' && isMobile.value)

const datesGrouped = computed<DateGroup[]>(() => {
	if (!props.proposal) {
		return []
	}
	// Sort dates for predictable grouping
	const dates = [...props.proposal.dates].sort((a, b) => {
		if (!a.date || !b.date) {
			return 0
		}
		return a.date.getTime() - b.date.getTime()
	})
	const groups: Record<string, ProposalDate[]> = {}
	dates.forEach((d) => {
		// Apply timezone offset for grouping by day
		const offset = getTimezoneOffset(d.date, props.timezoneId)
		const key = moment(d.date).utcOffset(offset).format('YYYY-MM-DD')
		if (!groups[key]) {
			groups[key] = []
		}
		groups[key].push(d)
	})
	return Object.entries(groups).map(([key, grp]) => {
		const offset = getTimezoneOffset(grp[0].date, props.timezoneId)
		return {
			key,
			label: moment(grp[0].date).utcOffset(offset).format('dddd, MMMM Do'),
			dates: grp,
		}
	})
})

function dateTimeSpan(date: Date | null): string {
	const offset = getTimezoneOffset(date, props.timezoneId)
	const startDate = moment(date).utcOffset(offset)
	const endDate = moment(date).utcOffset(offset).add(props.proposal.duration, 'minutes')

	const startTime = startDate.format('LT')
	const endTime = endDate.format('LT')

	return `${startTime} - ${endTime}`
}

function dateVoteValue(date: ProposalDate): ProposalDateVote {
	if (date.id === null) {
		return ProposalDateVote.Maybe
	}
	if (!props.response || !props.response.dates || !props.response.dates[date.id]) {
		return ProposalDateVote.Maybe
	}
	return props.response.dates[date.id].vote
}

function participantVoteIcon(participantId: number | null, dateId: number | null): Component {
	const vote = participantVote(participantId, dateId)
	switch (vote) {
		case ProposalDateVote.Yes:
			return VoteYesIcon
		case ProposalDateVote.No:
			return VoteNoIcon
		case ProposalDateVote.Maybe:
			return VoteMaybeIcon
		default:
			return VoteNoneIcon
	}
}

function participantVoteClass(participantId: number | null, dateId: number | null): string {
	switch (participantVote(participantId, dateId)) {
		case ProposalDateVote.Yes:
			return 'yes'
		case ProposalDateVote.No:
			return 'no'
		case ProposalDateVote.Maybe:
			return 'maybe'
		default:
			return 'none'
	}
}

function participantVoteLabel(participantId: number | null, dateId: number | null): string {
	const vote = participantVote(participantId, dateId)
	switch (vote) {
		case ProposalDateVote.Yes:
			return t('calendar', 'Yes')
		case ProposalDateVote.No:
			return t('calendar', 'No')
		case ProposalDateVote.Maybe:
			return t('calendar', 'Maybe')
		default:
			return t('calendar', 'None')
	}
}

function participantVote(participantId: number | null, dateId: number | null): ProposalDateVote | null {
	if (!props.proposal || !participantId || !dateId) {
		return null // No response / unknown
	}

	// Find the vote for this participant and date combination
	const vote = props.proposal.votes.find((v) => v.participant === participantId && v.date === dateId)

	return vote ? vote.vote : null // null indicates no response
}
</script>

<style lang="scss" scoped>

.proposal-matrix-wrapper--stacked {
	.proposal-matrix__details {
		max-height: none;
	}

	.proposal-matrix__table,
	.proposal-matrix__table thead,
	.proposal-matrix__table tbody,
	.proposal-matrix__table tr,
	.proposal-matrix__table th,
	.proposal-matrix__table td {
		display: block;
	}

	.proposal-matrix__table th {
		white-space: normal;
	}

	.proposal-matrix__table tbody {
		border: none;
		border-bottom: 1px solid var(--color-border);
		padding-block: calc(var(--default-grid-baseline) * 2);
	}

	.proposal-matrix__table-actions-participant {
		min-width: 0;
		padding-inline: 0;
	}

	.voting-options-container :deep(.checkbox-radio-switch) {
		flex: 1;
	}

	.voting-options-container :deep(.checkbox-content) {
		justify-content: center;
		width: 100%;
		max-width: none;
	}

	.proposal-matrix__table tr:hover {
		background-color: transparent;
	}

	.proposal-matrix__table tbody:last-of-type {
		border-bottom: none;
	}

	.proposal-matrix__others {
		display: flex;
		flex-wrap: wrap;
		gap: calc(var(--default-grid-baseline) * 2);
		margin: calc(var(--default-grid-baseline) * 3) 0 0;
		padding: 0;
		list-style: none;
	}

	.proposal-matrix__others-visual {
		position: relative;
		display: flex;
	}

	.proposal-matrix__others-vote {
		position: absolute;
		inset-inline-end: calc(var(--default-grid-baseline) * -1);
		inset-block-end: calc(var(--default-grid-baseline) * -1);
		display: flex;
		align-items: center;
		justify-content: center;
		width: calc(var(--default-grid-baseline) * 4);
		height: calc(var(--default-grid-baseline) * 4);
		border-radius: 50%;
		background-color: var(--color-main-background);
		box-shadow: 0 0 0 1px var(--color-border);
		color: var(--color-text-maxcontrast);

		&--yes {
			color: var(--color-success-text);
		}

		&--no {
			color: var(--color-error-text);
		}

		&--maybe {
			color: var(--color-warning-text);
		}
	}
}

.proposal-matrix__details {
	max-height: 50vh;
	overflow-y: auto;
}

.proposal-matrix__table {
	border-collapse: separate;
	border-spacing: 0;

	thead {
		position: sticky;
		top: 0;
		z-index: 100;
		background-color: var(--color-main-background);
	}

	thead th {
		padding-bottom: calc(var(--default-grid-baseline) * 2);
	}

	tbody {
		border: 1px solid var(--color-border);
	}
}

.proposal-matrix__table-header-participant {
	vertical-align: bottom;
	text-align: start;
	font-weight: 600;
	font-size: calc(var(--default-grid-baseline) * 5);
}

.proposal-matrix__table-participant-header {
	text-align: center;
	padding-inline: calc(var(--default-grid-baseline) * 2);
	width: calc(var(--default-grid-baseline) * 24);
}

.proposal-matrix__table-participant-header-avatar {
	display: flex;
	flex-direction: column;
	align-items: center;
	gap: calc(var(--default-grid-baseline) * 1);
}

.proposal-matrix__table-participant-header-name {
	font-weight: 600;
	white-space: nowrap;
	overflow: hidden;
	text-overflow: ellipsis;
	max-width: calc(var(--default-grid-baseline) * 22);
}

.proposal-matrix__table-row-label {
	pointer-events: none;

	&:hover {
		background-color: transparent !important;
	}
}

.proposal-matrix__table-day-label {
	font-weight: 600;
	font-size: calc(var(--default-grid-baseline) * 4);
	color: var(--color-text-primary);
}

.proposal-matrix__empty {
	text-align: center;
	padding: calc(var(--default-grid-baseline) * 4);
	color: var(--color-text-maxcontrast);
}

.proposal-matrix__table-actions-participant {
	padding: calc(var(--default-grid-baseline) * 1);
	min-width: 250px;
}

.proposal-matrix__table-action-header {
	width: auto;
	white-space: nowrap;
}

.voting-options-container {
	display: flex;
	flex-direction: row;
	gap: 0;
	align-items: center;
	justify-content: flex-start;
	flex-wrap: nowrap;

	:deep(.checkbox-radio-switch--button-variant) {
		border: none !important;
		background-color: var(--color-primary-light) !important;
	}

	:deep(.checkbox-radio-switch--button-variant .checkbox-radio-switch__content) {
		border: none !important;
	}

}

.vote-option {
	display: flex;
	align-items: center;
	justify-content: center;
	gap: calc(var(--default-grid-baseline) * 1);
	white-space: nowrap;

	:deep(.material-design-icon.check-icon svg),
	:deep(.material-design-icon.close-icon svg),
	:deep(.material-design-icon.help-icon svg) {
		stroke: currentColor;
		stroke-width: 1px;
	}

	:deep(.material-design-icon.help-icon svg) {
		height: 18px;
	}
}

.vote-option svg {
	width: 16px;
	height: 16px;
}

.proposal-matrix__table-votes {
	text-align: center;
	padding-inline: calc(var(--default-grid-baseline) * 1);
	padding-block: calc(var(--default-grid-baseline) * 2);

	:deep(.material-design-icon.check-icon) {
		color: var(--color-success-text);
		background-color: rgba(90, 90, 90, 0.1);
		padding: calc(var(--default-grid-baseline) * 2);
		border-radius: calc(var(--default-grid-baseline) * 1);
	}

	:deep(.material-design-icon.close-icon) {
		color: var(--color-error-text);
		background-color: rgba(90, 90, 90, 0.1);
		padding: calc(var(--default-grid-baseline) * 2);
		border-radius: calc(var(--default-grid-baseline) * 1);
	}

	:deep(.material-design-icon.help-icon) {
		color: var(--color-element-warning);
		background-color: rgba(90, 90, 90, 0.1);
		padding: calc(var(--default-grid-baseline) * 2);
		border-radius: calc(var(--default-grid-baseline) * 1);
	}

	:deep(.material-design-icon.minus-icon) {
		color: var(--color-text-maxcontrast);
		background-color: rgba(90, 90, 90, 0.1);
		padding: calc(var(--default-grid-baseline) * 2);
		border-radius: calc(var(--default-grid-baseline) * 1);
	}

	:deep(.material-design-icon.check-icon svg),
	:deep(.material-design-icon.close-icon svg),
	:deep(.material-design-icon.help-icon svg),
	:deep(.material-design-icon.minus-icon svg) {
		stroke: currentColor;
		stroke-width: 1.6px;
		stroke-linecap: round;
		stroke-linejoin: round;
		paint-order: stroke fill;
	}

	:deep(.material-design-icon.help-icon svg) {
		height: 18px;
	}
}

</style>
