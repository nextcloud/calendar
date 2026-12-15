<!--
  - SPDX-FileCopyrightText: 2019 Nextcloud GmbH and Nextcloud contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->

<script setup lang="ts">
import type { Attendee, AttendeeSearchResult, OrganizerOption } from '@/types/editor/invitees.ts'

import {
	showError,
	showSuccess,
	showWarning,
} from '@nextcloud/dialogs'
import { n, t } from '@nextcloud/l10n'
import { NcButton, NcCounterBubble } from '@nextcloud/vue'
import { computed, ref } from 'vue'
import AccountMultipleIcon from 'vue-material-design-icons/AccountMultipleOutline.vue'
import ContentCopy from 'vue-material-design-icons/ContentCopy.vue'
import EmailMultipleOutline from 'vue-material-design-icons/EmailMultipleOutline.vue'
import FreeBusy from '@/components/Editor/FreeBusy/FreeBusy.vue'
import InviteesListItem from '@/components/Editor/Invitees/InviteesListItem.vue'
import InviteesListSearch from '@/components/Editor/Invitees/InviteesListSearch.vue'
import OrganizerListItem from '@/components/Editor/Invitees/OrganizerListItem.vue'
import OrganizerNoEmailError from '@/components/Editor/OrganizerNoEmailError.vue'
import useCalendarObjectInstanceStore from '@/store/calendarObjectInstance.js'
import usePrincipalsStore from '@/store/principals.js'
import { organizerDisplayName as getOrganizerDisplayName, isOrganizerOrDelegate, removeMailtoPrefix } from '@/utils/attendee.js'
import logger from '@/utils/logger.js'

const props = withDefaults(defineProps<{
	isReadOnly: boolean
	isSharedWithMe: boolean
	/** The calendar of the event */
	calendar: { owner: string, isDelegated?: boolean, delegatorUrl?: string }
	showHeader: boolean
	hideButtons?: boolean
	hideErrors?: boolean
	/** Maximum number of attendees to show including the organizer, 0 for no limit */
	limit?: number
}>(), {
	hideButtons: false,
	hideErrors: false,
	limit: 0,
})

const emit = defineEmits<{
	updateDates: [dates: unknown]
}>()

const calendarObjectInstanceStore = useCalendarObjectInstanceStore()
const principalsStore = usePrincipalsStore()

const showFreeBusyModel = ref(false)
/** Addresses of attendees added while editing, shown first when the list is limited */
const recentAttendees = ref<string[]>([])

const calendarObjectInstance = computed(() => calendarObjectInstanceStore.calendarObjectInstance)

const invitees = computed<Attendee[]>(() => calendarObjectInstance.value.attendees.filter((attendee: Attendee) => {
	return !['RESOURCE', 'ROOM'].includes(attendee.attendeeProperty.userType)
}))

/** Groups with invited members, assigns the invited members to each group */
const groups = computed<Attendee[]>(() => invitees.value.filter((attendee) => {
	if (attendee.attendeeProperty.userType === 'GROUP') {
		attendee.members = invitees.value.filter((invitee) => {
			return invitee.attendeeProperty.member
				&& invitee.attendeeProperty.member.includes(attendee.uri!)
				&& attendee.attendeeProperty.userType === 'GROUP'
		})
		return attendee.members.length > 0
	}
	return false
}))

const hasOrganizer = computed(() => calendarObjectInstance.value.organizer !== null)

/** All invitees except the organizer, members of invited groups and empty groups */
const inviteesWithoutOrganizer = computed<Attendee[]>(() => {
	if (!calendarObjectInstance.value.organizer) {
		return invitees.value
	}

	return invitees.value
		.filter((attendee) => {
			// Filter attendees which are part of an invited group
			if (groups.value.some((group) => {
				return attendee.attendeeProperty.member
					&& attendee.attendeeProperty.member.includes(group.uri!)
					&& attendee.attendeeProperty.userType === 'INDIVIDUAL'
			})) {
				return false
			}

			// Filter empty groups
			if (attendee.attendeeProperty.userType === 'GROUP') {
				return attendee.members!.length > 0
			}

			return attendee.uri !== calendarObjectInstance.value.organizer.uri
		})
})

/** Invitees without the organizer, limited by the limit prop */
const limitedInviteesWithoutOrganizer = computed<Attendee[]>(() => {
	if (!props.limit) {
		return inviteesWithoutOrganizer.value
	}

	const limit = hasOrganizer.value ? props.limit - 1 : props.limit
	return inviteesWithoutOrganizer.value
		// Push newly added attendees to the top of the list
		.toSorted((a, b) => recentAttendees.value.indexOf(b.uri!) - recentAttendees.value.indexOf(a.uri!))
		.slice(0, limit)
})

const attendeesMailtoLink = computed(() => {
	const emails = inviteesWithoutOrganizer.value
		.map((attendee) => removeMailtoPrefix(attendee.uri))
		.filter(Boolean)

	return emails.length > 0 ? `mailto:${emails.join(',')}` : null
})

const delegatorEmail = computed<string | null>(() => {
	if (!props.calendar.isDelegated) {
		return null
	}
	return principalsStore.getPrincipalByUrl(props.calendar.delegatorUrl)?.emailAddress ?? null
})

const isViewedByOrganizer = computed(() => isOrganizerOrDelegate(
	principalsStore.getCurrentUserPrincipalEmail,
	calendarObjectInstance.value.organizer?.uri,
	props.calendar,
	delegatorEmail.value,
))

const isOrganizer = computed(() => calendarObjectInstance.value.organizer !== null
	&& principalsStore.getCurrentUserPrincipal !== null
	&& isViewedByOrganizer.value)

const organizerDisplayName = computed<string>(() => getOrganizerDisplayName(calendarObjectInstance.value.organizer))

/** The calendar owner and the current user, who can be made the organizer */
const organizerSelection = computed<OrganizerOption[]>(() => {
	const organizers = []
	const owner = principalsStore.getPrincipalByUrl(props.calendar.owner)
	const principal = principalsStore.getCurrentUserPrincipal
	if (owner) {
		organizers.push({
			id: owner.id,
			label: owner.displayname,
			address: owner.emailAddress,
		})
	}
	if (principal && owner.id !== principal.id) {
		organizers.push({
			id: principal.id,
			label: principal.displayname,
			address: principal.emailAddress,
		})
	}
	return organizers
})

const isListEmpty = computed(() => !calendarObjectInstance.value.organizer && invitees.value.length === 0)

const alreadyInvitedEmails = computed<string[]>(() => {
	const emails = invitees.value.map((attendee) => removeMailtoPrefix(attendee.uri))

	// A user should be able to invite themselves if they are not the organizer
	const principal = principalsStore.getCurrentUserPrincipal
	const organizerUri = calendarObjectInstance.value.organizer?.uri
	if (organizerUri) {
		emails.push(removeMailtoPrefix(organizerUri))
	} else if (principal) {
		emails.push(principal.emailAddress)
	}

	return emails
})

const hasUserEmailAddress = computed(() => !!principalsStore.getCurrentUserPrincipal?.emailAddress)

const statusHeader = computed(() => {
	if (!props.isReadOnly) {
		return ''
	}

	const confirmedCount = invitees.value
		.filter((attendee) => attendee.participationStatus === 'ACCEPTED')
		.length + 1 // +1 for organizer
	const waitingCount = invitees.value
		.filter((attendee) => attendee.participationStatus === 'NEEDS-ACTION')
		.length

	// TRANSLATORS Summary of attendee responses, e.g. "3 confirmed, 1 awaiting response". {confirmed} and {waiting} are the translated counters below
	return t('calendar', '{confirmed}, {waiting}', {
		// TRANSLATORS Number of attendees who accepted the invitation
		confirmed: n('calendar', '%n confirmed', '%n confirmed', confirmedCount),
		// TRANSLATORS Number of attendees who have not responded to the invitation yet
		waiting: n('calendar', '%n awaiting response', '%n awaiting response', waitingCount),
	}, undefined, { escape: false })
})

/** The current organizer, or the current user if the event has none */
const selectedOrganizer = computed<{ label: string, address: string } | null>(() => {
	if (calendarObjectInstance.value.organizer) {
		const user = calendarObjectInstance.value.organizer
		return {
			label: user.commonName,
			address: removeMailtoPrefix(user.uri),
		}
	}

	const user = principalsStore.getCurrentUserPrincipal
	if (user) {
		return {
			label: user.displayname,
			address: user.emailAddress,
		}
	}

	return null
})

/**
 * Makes someone else the organizer, optionally keeping the current organizer as attendee
 *
 * @param person The new organizer
 * @param person.address Email address of the new organizer
 * @param person.label Name of the new organizer
 * @param attend Whether the current organizer stays as attendee
 */
function changeOrganizer({ address, label }: OrganizerOption, attend: boolean): void {
	const current = selectedOrganizer.value!
	// remove new organizer from attendees
	for (const attendee of calendarObjectInstance.value.attendees) {
		if (removeMailtoPrefix(attendee.uri) === address || removeMailtoPrefix(attendee.uri) === current.address) {
			removeAttendee(attendee)
		}
	}
	if (attend === true) {
		addAttendee({
			commonName: current.label,
			email: current.address,
			calendarUserType: 'INDIVIDUAL',
			language: null,
			timezoneId: null,
			member: null,
		})
	}
	calendarObjectInstanceStore.setOrganizer({
		commonName: label,
		email: address,
	})
	recentAttendees.value.push(address)
}

/**
 * Adds an attendee, moving an existing attendee into the groups it is a member of
 *
 * @param attendee The attendee to add
 */
function addAttendee(attendee: AttendeeSearchResult): void {
	const { commonName, email, calendarUserType, language, timezoneId, member } = attendee
	let members: string | string[] | null | undefined = member
	let modifiedMember = null
	if (calendarUserType === 'INDIVIDUAL' && member) {
		modifiedMember = calendarObjectInstance.value.attendees.find((attendee: Attendee) => attendee.uri === email)
	}

	if (modifiedMember) {
		const group = modifiedMember.attendeeProperty.member
		calendarObjectInstanceStore.removeAttendee({
			attendee: modifiedMember,
		})
		members = member!.split(',')
		members.push(group)
	}

	calendarObjectInstanceStore.addAttendee({
		commonName,
		uri: email,
		calendarUserType,
		participationStatus: 'NEEDS-ACTION',
		role: 'REQ-PARTICIPANT',
		rsvp: true,
		language,
		timezoneId,
		organizer: principalsStore.getCurrentUserPrincipal,
		member: members,
	})
	recentAttendees.value.push(email)
}

/**
 * Removes an attendee, also from the members of its groups
 *
 * @param attendee The attendee to remove
 */
function removeAttendee(attendee: Attendee): void {
	if (attendee.member) {
		for (const group of groups.value) {
			if (attendee.member.includes(group.uri!)) {
				// Keep all members except the one being removed
				group.members = group.members!.filter((m) => m.uri !== attendee.uri)
			}
		}
	}
	calendarObjectInstanceStore.removeAttendee({
		attendee,
	})
	recentAttendees.value = recentAttendees.value.filter((address) => address !== attendee.uri)

	if (showFreeBusyModel.value && calendarObjectInstance.value.attendees.length === 0) {
		showWarning(t('calendar', 'Please add at least one attendee to use the "Find a time" feature.'))
		showFreeBusyModel.value = false
	}
}

/**
 * @param dates The dates picked in the free/busy view
 */
function saveNewDate(dates: unknown): void {
	emit('updateDates', dates)
	showFreeBusyModel.value = false
}

/**
 * Copies the attendees as tab separated table to the clipboard
 */
async function copyAttendeesToClipboard(): Promise<void> {
	const headers = `${t('calendar', 'Name')}\t${t('calendar', 'Email')}\t${t('calendar', 'Status')}\t${t('calendar', 'Role')}`
	const statusLabels: Record<string, string> = {
		ACCEPTED: t('calendar', 'Accepted'),
		DECLINED: t('calendar', 'Declined'),
		TENTATIVE: t('calendar', 'Tentative'),
		'NEEDS-ACTION': t('calendar', 'Awaiting response'),
		DELEGATED: t('calendar', 'Delegated'),
	}
	const roleLabels: Record<string, string> = {
		CHAIR: t('calendar', 'Chairperson'),
		'REQ-PARTICIPANT': t('calendar', 'Required participant'),
		'OPT-PARTICIPANT': t('calendar', 'Optional participant'),
		'NON-PARTICIPANT': t('calendar', 'Non-participant'),
	}
	const rows = inviteesWithoutOrganizer.value.map((attendee) => {
		const name = attendee.commonName || ''
		const email = removeMailtoPrefix(attendee.uri) || ''
		const status = statusLabels[attendee.participationStatus] || attendee.participationStatus
		const role = roleLabels[attendee.role] || attendee.role
		return `${name}\t${email}\t${status}\t${role}`
	})
	const tsvContent = [headers, ...rows].join('\n')
	try {
		await navigator.clipboard.writeText(tsvContent)
		showSuccess(t('calendar', 'Attendees copied to clipboard'))
	} catch (error) {
		logger.error('Failed to copy attendees to clipboard', { error })
		showError(t('calendar', 'Failed to copy attendees to clipboard'))
	}
}
</script>

<template>
	<div v-if="!(invitees.length === 0 && isReadOnly)" class="invitees-list">
		<div v-if="showHeader" class="invitees-list__header">
			<div class="invitees-list__header__title">
				<AccountMultipleIcon :size="20" />
				<span class="invitees-list__header__title__text">{{ t('calendar', 'Attendees') }}</span>
				<NcCounterBubble :count="invitees.length + 1" />
				<NcButton
					variant="tertiary"
					:disabled="!attendeesMailtoLink"
					:aria-label="t('calendar', 'Send email to all attendees')"
					:title="t('calendar', 'Send email to all attendees')"
					:href="attendeesMailtoLink || undefined"
					:tag="attendeesMailtoLink ? 'a' : 'button'">
					<template #icon>
						<EmailMultipleOutline :size="20" />
					</template>
				</NcButton>
				<NcButton
					variant="tertiary"
					:disabled="invitees.length === 0"
					:aria-label="t('calendar', 'Copy attendees to clipboard')"
					:title="t('calendar', 'Copy attendees to clipboard')"
					@click="copyAttendeesToClipboard">
					<template #icon>
						<ContentCopy :size="20" />
					</template>
				</NcButton>
			</div>

			<template v-if="!hideButtons">
				<NcButton
					v-if="!isReadOnly"
					:disabled="isListEmpty || !isOrganizer"
					@click="showFreeBusyModel = true">
					{{ t('calendar', 'Find a time') }}
				</NcButton>
				<FreeBusy
					v-if="showFreeBusyModel"
					:attendees="calendarObjectInstance.attendees"
					:organizer="calendarObjectInstance.organizer"
					:startDate="calendarObjectInstance.startDate"
					:endDate="calendarObjectInstance.endDate"
					:alreadyInvitedEmails="alreadyInvitedEmails"
					:showDoneButton="true"
					:allDay="calendarObjectInstance.eventComponent.isAllDay()"
					@removeAttendee="removeAttendee"
					@addAttendee="addAttendee"
					@updateDates="saveNewDate"
					@close="showFreeBusyModel = false" />
			</template>
		</div>

		<div v-if="statusHeader" class="invitees-list__subtitle">
			{{ statusHeader }}
		</div>

		<InviteesListSearch
			v-if="!isReadOnly && hasUserEmailAddress"
			:alreadyInvitedEmails="alreadyInvitedEmails"
			:organizer="calendarObjectInstance.organizer"
			@addAttendee="addAttendee" />
		<OrganizerListItem
			v-if="hasOrganizer"
			:isReadOnly="isReadOnly"
			:isSharedWithMe="isSharedWithMe"
			:organizer="calendarObjectInstance.organizer"
			:organizerSelection="organizerSelection"
			:isViewedByOrganizer="isViewedByOrganizer"
			@changeOrganizer="changeOrganizer" />
		<InviteesListItem
			v-for="invitee in limitedInviteesWithoutOrganizer"
			:key="invitee.uri ?? undefined"
			:attendee="invitee"
			:isReadOnly="isReadOnly"
			:organizerDisplayName="organizerDisplayName"
			:members="invitee.members"
			:isViewedByOrganizer="isViewedByOrganizer"
			@removeAttendee="removeAttendee" />
		<div
			v-if="limit > 0 && invitees.length > (limit - 1)"
			class="invitees-list__more">
			{{ n('calendar', '%n more attendee', '%n more attendees', invitees.length + 1 - limit) }}
		</div>
		<OrganizerNoEmailError v-else-if="!isReadOnly && isListEmpty && !hasUserEmailAddress && !hideErrors" />
	</div>
</template>

<style lang="scss" scoped>
.invitees-list {
	&__subtitle {
		color: var(--color-text-maxcontrast);
		margin-inline-start: calc(var(--default-grid-baseline) * 9);
	}

	&__more {
		padding: calc(var(--default-grid-baseline) * 4) 0 0 calc(var(--default-grid-baseline) * 11);
		opacity: 0.75;
	}
}
</style>
