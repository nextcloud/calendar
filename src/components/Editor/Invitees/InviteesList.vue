<!--
  - SPDX-FileCopyrightText: 2019 Nextcloud GmbH and Nextcloud contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->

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
					@click="openFreeBusy">
					{{ $t('calendar', 'Find a time') }}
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
					@close="closeFreeBusy" />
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
			:key="invitee.email"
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

<script>
import {
	showError,
	showSuccess,
	showWarning,
} from '@nextcloud/dialogs'
import { NcButton, NcCounterBubble } from '@nextcloud/vue'
import { mapState, mapStores } from 'pinia'
import AccountMultipleIcon from 'vue-material-design-icons/AccountMultipleOutline.vue'
import ContentCopy from 'vue-material-design-icons/ContentCopy.vue'
import EmailMultipleOutline from 'vue-material-design-icons/EmailMultipleOutline.vue'
import FreeBusy from '@/components/Editor/FreeBusy/FreeBusy.vue'
import InviteesListItem from '@/components/Editor/Invitees/InviteesListItem.vue'
import InviteesListSearch from '@/components/Editor/Invitees/InviteesListSearch.vue'
import OrganizerListItem from '@/components/Editor/Invitees/OrganizerListItem.vue'
import OrganizerNoEmailError from '@/components/Editor/OrganizerNoEmailError.vue'
import { containsRoomUrl } from '@/services/talkService'
import useCalendarObjectInstanceStore from '@/store/calendarObjectInstance.js'
import useCalendarsStore from '@/store/calendars.js'
import usePrincipalsStore from '@/store/principals.js'
import useSettingsStore from '@/store/settings.js'
import { isOrganizerOrDelegate, organizerDisplayName, removeMailtoPrefix } from '@/utils/attendee.js'

export default {
	name: 'InviteesList',
	components: {
		NcButton,
		FreeBusy,
		OrganizerNoEmailError,
		InviteesListItem,
		InviteesListSearch,
		OrganizerListItem,
		AccountMultipleIcon,
		NcCounterBubble,
		ContentCopy,
		EmailMultipleOutline,
	},

	props: {
		isReadOnly: {
			type: Boolean,
			required: true,
		},

		isSharedWithMe: {
			type: Boolean,
			required: true,
		},

		calendar: {
			type: Object,
			required: true,
		},

		showHeader: {
			type: Boolean,
			required: true,
		},

		hideButtons: {
			type: Boolean,
			default: false,
		},

		hideErrors: {
			type: Boolean,
			default: false,
		},

		limit: {
			type: Number,
			default: 0,
		},
	},

	emits: ['updateDates'],

	data() {
		return {
			creatingTalkRoom: false,
			showFreeBusyModel: false,
			recentAttendees: [],
		}
	},

	computed: {
		...mapStores(usePrincipalsStore, useCalendarsStore, useCalendarObjectInstanceStore),
		...mapState(useCalendarObjectInstanceStore, ['calendarObjectInstance']),
		...mapState(useSettingsStore, ['talkEnabled']),
		noInviteesMessage() {
			return this.$t('calendar', 'No attendees yet')
		},

		invitees() {
			return this.calendarObjectInstance.attendees.filter((attendee) => {
				return !['RESOURCE', 'ROOM'].includes(attendee.attendeeProperty.userType)
			})
		},

		groups() {
			return this.invitees.filter((attendee) => {
				if (attendee.attendeeProperty.userType === 'GROUP') {
					attendee.members = this.invitees.filter((invitee) => {
						return invitee.attendeeProperty.member
							&& invitee.attendeeProperty.member.includes(attendee.uri)
							&& attendee.attendeeProperty.userType === 'GROUP'
					})
					return attendee.members.length > 0
				}
				return false
			})
		},

		/**
		 * All invitees except the organizer.
		 *
		 * @return {object[]}
		 */
		inviteesWithoutOrganizer() {
			if (!this.calendarObjectInstance.organizer) {
				return this.invitees
			}

			return this.invitees
				.filter((attendee) => {
					// Filter attendees which are part of an invited group
					if (this.groups.some(function(group) {
						return attendee.attendeeProperty.member
							&& attendee.attendeeProperty.member.includes(group.uri)
							&& attendee.attendeeProperty.userType === 'INDIVIDUAL'
					})) {
						return false
					}

					// Filter empty groups
					if (attendee.attendeeProperty.userType === 'GROUP') {
						return attendee.members.length > 0
					}

					return attendee.uri !== this.calendarObjectInstance.organizer.uri
				})
		},

		/**
		 * All invitees except the organizer limited by the limit prop.
		 * If the limit prop is 0 all invitees except the organizer are returned.
		 *
		 * @return {object[]}
		 */
		limitedInviteesWithoutOrganizer() {
			const filteredInvitees = this.inviteesWithoutOrganizer

			if (this.limit) {
				const limit = this.hasOrganizer ? this.limit - 1 : this.limit
				return filteredInvitees
					// Push newly added attendees to the top of the list
					.toSorted((a, b) => this.recentAttendees.indexOf(b.uri) - this.recentAttendees.indexOf(a.uri))
					.slice(0, limit)
			}

			return filteredInvitees
		},

		attendeesMailtoLink() {
			const emails = this.inviteesWithoutOrganizer
				.map((attendee) => removeMailtoPrefix(attendee.uri))
				.filter(Boolean)

			return emails.length > 0 ? `mailto:${emails.join(',')}` : null
		},

		isOrganizer() {
			return this.calendarObjectInstance.organizer !== null
				&& this.principalsStore.getCurrentUserPrincipal !== null
				&& this.isViewedByOrganizer
		},

		delegatorEmail() {
			if (!this.calendar?.isDelegated) {
				return null
			}
			return this.principalsStore.getPrincipalByUrl(this.calendar.delegatorUrl)?.emailAddress ?? null
		},

		hasOrganizer() {
			return this.calendarObjectInstance.organizer !== null
		},

		organizerDisplayName() {
			return organizerDisplayName(this.calendarObjectInstance.organizer)
		},

		organizerSelection() {
			const organizers = []
			const owner = this.principalsStore.getPrincipalByUrl(this.calendar.owner)
			const principal = this.principalsStore.getCurrentUserPrincipal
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
		},

		isListEmpty() {
			return !this.calendarObjectInstance.organizer && this.invitees.length === 0
		},

		alreadyInvitedEmails() {
			const emails = this.invitees.map((attendee) => removeMailtoPrefix(attendee.uri))

			// A user should be able to invite themselves if they are not the organizer
			const principal = this.principalsStore.getCurrentUserPrincipal
			const organizerUri = this.calendarObjectInstance.organizer?.uri
			if (organizerUri) {
				emails.push(removeMailtoPrefix(organizerUri))
			} else if (principal) {
				emails.push(principal.emailAddress)
			}

			return emails
		},

		hasUserEmailAddress() {
			const principal = this.principalsStore.getCurrentUserPrincipal
			if (!principal) {
				return false
			}

			return !!principal.emailAddress
		},

		isCreateTalkRoomButtonVisible() {
			return this.talkEnabled
		},

		isCreateTalkRoomButtonDisabled() {
			if (this.creatingTalkRoom) {
				return true
			}

			return containsRoomUrl(this.calendarObjectInstance.location) || containsRoomUrl(this.calendarObjectInstance.description)
		},

		isViewedByOrganizer() {
			return isOrganizerOrDelegate(
				this.principalsStore.getCurrentUserPrincipalEmail,
				this.calendarObjectInstance.organizer?.uri,
				this.calendar,
				this.delegatorEmail,
			)
		},

		statusHeader() {
			if (!this.isReadOnly) {
				return ''
			}

			const confirmedCount = this.invitees
				.filter((attendee) => attendee.participationStatus === 'ACCEPTED')
				.length + 1 // +1 for organizer
			const waitingCount = this.invitees
				.filter((attendee) => attendee.participationStatus === 'NEEDS-ACTION')
				.length

			// TRANSLATORS Summary of attendee responses, e.g. "3 confirmed, 1 awaiting response". {confirmed} and {waiting} are the translated counters below
			return this.t('calendar', '{confirmed}, {waiting}', {
				// TRANSLATORS Number of attendees who accepted the invitation
				confirmed: this.n('calendar', '%n confirmed', '%n confirmed', confirmedCount),
				// TRANSLATORS Number of attendees who have not responded to the invitation yet
				waiting: this.n('calendar', '%n awaiting response', '%n awaiting response', waitingCount),
			}, undefined, { escape: false })
		},

		selectedOrganizer() {
			let organizer = null
			if (this.calendarObjectInstance.organizer) {
				const user = this.calendarObjectInstance.organizer
				organizer = {
					label: user.commonName,
					address: removeMailtoPrefix(user.uri),
				}
			} else if (this.principalsStore.getCurrentUserPrincipal) {
				const user = this.principalsStore.getCurrentUserPrincipal
				organizer = {
					label: user.displayname,
					address: user.emailAddress,
				}
			}
			return organizer
		},
	},

	methods: {
		changeOrganizer({ address, label }, attend) {
			// retrieve current organizer
			const current = this.selectedOrganizer
			// remove new organizer from attendees
			this.calendarObjectInstance.attendees.forEach(function(attendee) {
				if (removeMailtoPrefix(attendee.uri) === address || removeMailtoPrefix(attendee.uri) === current.address) {
					this.removeAttendee(attendee)
				}
			}, this)
			// determine if current organizer needs to be converted to a attendee
			if (attend === true) {
				this.addAttendee({
					commonName: current.label,
					email: current.address,
					calendarUserType: 'INDIVIDUAL',
					language: null,
					timezoneId: null,
					member: null,
				})
			}
			// set new organizer
			this.calendarObjectInstanceStore.setOrganizer({
				commonName: label,
				email: address,
			})
			this.recentAttendees.push(address)
		},

		addAttendee({ commonName, email, calendarUserType, language, timezoneId, member }) {
			let modifiedMember = null
			if (calendarUserType === 'INDIVIDUAL' && member) {
				const modifiedMemberIndex = this.calendarObjectInstance.attendees.findIndex(function(attendee) {
					if (attendee.uri === email) {
						return true
					}
					return false
				})
				modifiedMember = this.calendarObjectInstance.attendees[modifiedMemberIndex]
			}

			if (modifiedMember) {
				const group = modifiedMember.attendeeProperty.member
				this.calendarObjectInstanceStore.removeAttendee({
					attendee: modifiedMember,
				})
				member = member.split(',')
				member.push(group)
			}

			this.calendarObjectInstanceStore.addAttendee({
				commonName,
				uri: email,
				calendarUserType,
				participationStatus: 'NEEDS-ACTION',
				role: 'REQ-PARTICIPANT',
				rsvp: true,
				language,
				timezoneId,
				organizer: this.principalsStore.getCurrentUserPrincipal,
				member,
			})
			this.recentAttendees.push(email)
		},

		removeAttendee(attendee) {
			// Remove attendee from participating group
			if (attendee.member) {
				this.groups.forEach((group) => {
					if (attendee.member.includes(group.uri)) {
						// Keep all members except the one being removed
						group.members = group.members.filter((m) => m.uri !== attendee.uri)
					}
				})
			}
			this.calendarObjectInstanceStore.removeAttendee({
				attendee,
			})
			this.recentAttendees = this.recentAttendees.filter((a) => a.uri !== attendee.email)

			if (this.showFreeBusyModel && this.calendarObjectInstance.attendees.length === 0) {
				showWarning(this.$t('calendar', 'Please add at least one attendee to use the "Find a time" feature.'))
				this.closeFreeBusy()
			}
		},

		openFreeBusy() {
			this.showFreeBusyModel = true
		},

		closeFreeBusy() {
			this.showFreeBusyModel = false
		},

		saveNewDate(dates) {
			this.$emit('updateDates', dates)
			this.showFreeBusyModel = false
		},

		async copyAttendeesToClipboard() {
			const headers = `${this.t('calendar', 'Name')}\t${this.t('calendar', 'Email')}\t${this.t('calendar', 'Status')}\t${this.t('calendar', 'Role')}`
			const statusLabels = {
				ACCEPTED: this.t('calendar', 'Accepted'),
				DECLINED: this.t('calendar', 'Declined'),
				TENTATIVE: this.t('calendar', 'Tentative'),
				'NEEDS-ACTION': this.t('calendar', 'Awaiting response'),
				DELEGATED: this.t('calendar', 'Delegated'),
			}
			const roleLabels = {
				CHAIR: this.t('calendar', 'Chairperson'),
				'REQ-PARTICIPANT': this.t('calendar', 'Required participant'),
				'OPT-PARTICIPANT': this.t('calendar', 'Optional participant'),
				'NON-PARTICIPANT': this.t('calendar', 'Non-participant'),
			}
			const rows = this.inviteesWithoutOrganizer.map((attendee) => {
				const name = attendee.commonName || ''
				const email = removeMailtoPrefix(attendee.uri) || ''
				const status = statusLabels[attendee.participationStatus] || attendee.participationStatus
				const role = roleLabels[attendee.role] || attendee.role
				return `${name}\t${email}\t${status}\t${role}`
			})
			const tsvContent = [headers, ...rows].join('\n')
			try {
				await navigator.clipboard.writeText(tsvContent)
				showSuccess(this.t('calendar', 'Attendees copied to clipboard'))
			} catch (error) {
				logger.error('Failed to copy attendees to clipboard', { error })
				showError(this.t('calendar', 'Failed to copy attendees to clipboard'))
			}
		},
	},
}
</script>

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
