<!--
  - SPDX-FileCopyrightText: 2019 Nextcloud GmbH and Nextcloud contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->

<script setup lang="ts">
import type { Attendee } from '@/types/editor/invitees.ts'

import { loadState } from '@nextcloud/initial-state'
import { n, t } from '@nextcloud/l10n'
import {
	NcActionButton as ActionButton,
	NcActionCheckbox as ActionCheckbox,
	NcActionLink as ActionLink,
	NcActionRadio as ActionRadio,
	NcActions as Actions,
	NcActionSeparator as ActionSeparator,
	NcButton,
	NcPopover,
} from '@nextcloud/vue'
import { computed, onMounted, ref, useId, watch } from 'vue'
import ChevronDown from 'vue-material-design-icons/ChevronDown.vue'
import ChevronUp from 'vue-material-design-icons/ChevronUp.vue'
import ContentCopy from 'vue-material-design-icons/ContentCopy.vue'
import EmailOutline from 'vue-material-design-icons/EmailOutline.vue'
import Translate from 'vue-material-design-icons/Translate.vue'
import Delete from 'vue-material-design-icons/TrashCanOutline.vue'
import AvatarParticipationStatus from '@/components/Editor/AvatarParticipationStatus.vue'
import AttendeeDisplay from '@/components/Editor/Invitees/AttendeeDisplay.vue'
import AttendeeLanguagePicker from '@/components/Editor/Invitees/AttendeeLanguagePicker.vue'
import { getAttendeeDetails } from '@/services/attendeeDetails.js'
import useCalendarObjectInstanceStore from '@/store/calendarObjectInstance.js'
import { removeMailtoPrefix } from '@/utils/attendee.js'
import { copyAttendeeToClipboard } from '@/utils/clipboard.ts'

const props = withDefaults(defineProps<{
	attendee: Attendee
	organizerDisplayName: string
	isReadOnly: boolean
	members?: Attendee[]
	isViewedByOrganizer?: boolean
}>(), {
	members: () => [],
	isViewedByOrganizer: false,
})

const emit = defineEmits<{
	removeAttendee: [attendee: Attendee]
}>()

const calendarObjectInstanceStore = useCalendarObjectInstanceStore()

const memberListExpanded = ref(false)
const timezone = ref<string | null>(null)
const showLanguagePicker = ref(false)

const radioName = useId() + '-role-radio-input-group'

const isGroup = computed(() => props.attendee.attendeeProperty.userType === 'GROUP')

const removeAttendeeText = computed(() => isGroup.value ? t('calendar', 'Remove group') : t('calendar', 'Remove attendee'))

/** Common name of the attendee or the uri without the 'mailto:' prefix */
const commonName = computed<string>(() => {
	if (props.attendee.commonName) {
		return props.attendee.commonName
	}

	if (props.attendee.uri) {
		return removeMailtoPrefix(props.attendee.uri)
	}

	return ''
})

/** Email address without the 'mailto:' prefix */
const attendeeEmail = computed<string>(() => props.attendee.uri ? removeMailtoPrefix(props.attendee.uri) : '')

const hasContactActions = computed(() => !!attendeeEmail.value && !props.members.length)

const canEdit = computed(() => !props.isReadOnly && props.isViewedByOrganizer)

const attendeeLanguageOverrideAvailable = loadState<boolean>('calendar', 'attendee_language_override_available', true)

const showLanguageAction = computed(() => canEdit.value && !props.members.length && !isGroup.value && attendeeLanguageOverrideAvailable)

const attendeeLanguages = loadState<{ code: string, name: string }[]>('calendar', 'attendee_languages', [])

/** Menu label of the language action, showing the current override if any */
const languageActionText = computed(() => {
	if (!props.attendee.language) {
		return t('calendar', 'Set invitation language')
	}
	const found = attendeeLanguages.find((language) => language.code === props.attendee.language)
	return t('calendar', 'Invitation language: {language}', { language: found?.name ?? props.attendee.language })
})

watch(() => calendarObjectInstanceStore.calendarObjectInstance.isAllDay, (isAllDay: boolean) => {
	if (isAllDay) {
		timezone.value = null
	} else {
		loadTimezone()
	}
})

onMounted(() => {
	if (!calendarObjectInstanceStore.calendarObjectInstance.isAllDay) {
		loadTimezone()
	}
})

/**
 * Loads the timezone of the attendee, shown for timed events only
 */
function loadTimezone(): void {
	getAttendeeDetails(props.attendee.uri).then((details: { timezone?: string } | null) => {
		timezone.value = details?.timezone ?? null
	})
}

/**
 * Toggles the RSVP flag of the attendee
 */
function toggleRSVP(): void {
	calendarObjectInstanceStore.toggleAttendeeRSVP({
		attendee: props.attendee,
	})
}

/**
 * Updates the role of the attendee
 *
 * @param role The new role of the attendee
 */
function changeRole(role: string): void {
	calendarObjectInstanceStore.changeAttendeesRole({
		attendee: props.attendee,
		role,
	})
}
</script>

<template>
	<div class="invitees-list-item">
		<AvatarParticipationStatus
			:attendeeIsOrganizer="false"
			:isViewedByOrganizer="isViewedByOrganizer"
			:isResource="false"
			:participationStatus="attendee.participationStatus"
			:scheduleStatus="attendee.attendeeProperty.getParameterFirstValue('SCHEDULE-STATUS')"
			:organizerDisplayName="organizerDisplayName"
			:commonName="commonName"
			:timezone="timezone"
			:isGroup="isGroup" />

		<AttendeeDisplay
			:displayName="commonName"
			:email="attendeeEmail"
			:hasMembers="!!members.length">
			<template #displayname>
				{{ commonName }}
				<span
					v-if="members.length"
					class="invitees-list-item__member-count">
					({{ n('calendar', '%n member', '%n members', members.length) }})
				</span>
			</template>
		</AttendeeDisplay>

		<div class="invitees-list-item__actions">
			<NcButton
				v-if="members.length"
				class="icon-collapse"
				:class="{ 'icon-collapse--open': memberListExpanded }"
				variant="tertiary"
				@click="memberListExpanded = !memberListExpanded">
				<template #icon>
					<ChevronUp
						v-if="memberListExpanded"
						:size="20" />
					<ChevronDown
						v-else
						:size="20" />
				</template>
			</NcButton>
			<NcPopover
				v-if="hasContactActions || canEdit"
				:shown="showLanguagePicker"
				:triggers="[]"
				placement="bottom-end"
				popupRole="dialog"
				@update:shown="showLanguagePicker = $event">
				<template #trigger>
					<Actions>
						<template v-if="hasContactActions">
							<ActionLink :href="`mailto:${attendeeEmail}`">
								<template #icon>
									<EmailOutline :size="20" />
								</template>
								{{ t('calendar', 'Send email') }}
							</ActionLink>
							<ActionButton :closeAfterClick="true" @click="copyAttendeeToClipboard(commonName, attendeeEmail)">
								<template #icon>
									<ContentCopy :size="20" />
								</template>
								{{ t('calendar', 'Copy name and email address') }}
							</ActionButton>
						</template>
						<ActionSeparator v-if="hasContactActions && canEdit" />

						<ActionCheckbox
							v-if="canEdit && !members.length"
							:modelValue="attendee.rsvp"
							@update:modelValue="toggleRSVP">
							{{ t('calendar', 'Request reply') }}
						</ActionCheckbox>

						<ActionRadio
							v-if="canEdit && !members.length"
							:name="radioName"
							value="CHAIR"
							:modelValue="attendee.role"
							@update:modelValue="changeRole">
							{{ t('calendar', 'Chairperson') }}
						</ActionRadio>
						<ActionRadio
							v-if="canEdit && !members.length"
							:name="radioName"
							value="REQ-PARTICIPANT"
							:modelValue="attendee.role"
							@update:modelValue="changeRole">
							{{ t('calendar', 'Required participant') }}
						</ActionRadio>
						<ActionRadio
							v-if="canEdit && !members.length"
							:name="radioName"
							value="OPT-PARTICIPANT"
							:modelValue="attendee.role"
							@update:modelValue="changeRole">
							{{ t('calendar', 'Optional participant') }}
						</ActionRadio>
						<ActionRadio
							v-if="canEdit && !members.length"
							:name="radioName"
							value="NON-PARTICIPANT"
							:modelValue="attendee.role"
							@update:modelValue="changeRole">
							{{ t('calendar', 'Non-participant') }}
						</ActionRadio>

						<ActionButton v-if="showLanguageAction" :closeAfterClick="true" @click="showLanguagePicker = true">
							<template #icon>
								<Translate :size="20" />
							</template>
							{{ languageActionText }}
						</ActionButton>

						<ActionButton v-if="canEdit" :closeAfterClick="true" @click="emit('removeAttendee', attendee)">
							<template #icon>
								<Delete :size="20" decorative />
							</template>
							{{ removeAttendeeText }}
						</ActionButton>
					</Actions>
				</template>
				<AttendeeLanguagePicker
					:attendee="attendee"
					@close="showLanguagePicker = false" />
			</NcPopover>
		</div>

		<div
			v-if="members.length"
			class="member-list"
			:class="{ 'member-list--open': memberListExpanded }">
			<InviteesListItem
				v-for="member in members"
				:key="member.uri ?? undefined"
				:attendee="member"
				:isReadOnly="isReadOnly"
				:organizerDisplayName="organizerDisplayName"
				:members="member.members"
				:isViewedByOrganizer="isViewedByOrganizer"
				@removeAttendee="emit('removeAttendee', member)" />
		</div>
	</div>
</template>

<style lang="scss" scoped>
.invitees-list-item {
	flex-wrap: wrap;
}

.invitees-list-item__actions {
	display: flex;
}

.avatar-participation-status {
	margin-top: 5px;
}

.attendee-display {
	flex: 1;
	min-width: 0;
}

.invitees-list-item__member-count {
	color: var(--color-text-maxcontrast);
	font-weight: 300;
}

.member-list {
	height: auto;
	max-height: 0;
	flex-basis: 100%;
	overflow: hidden;
	transition: all 0.3s ease;
	padding: 0;
	opacity: 0;
}

.member-list--open {
	max-height: 1000px;
	transition: all 0.3s ease;
	padding: 0 0 10px 15px;
	opacity: 1;
}
</style>
