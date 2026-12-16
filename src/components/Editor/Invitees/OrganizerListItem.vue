<!--
  - SPDX-FileCopyrightText: 2019 Nextcloud GmbH and Nextcloud contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->

<script setup lang="ts">
import type { Attendee, OrganizerOption } from '@/types/editor/invitees.ts'

import { t } from '@nextcloud/l10n'
import { computed } from 'vue'
import NcActionButton from '@nextcloud/vue/components/NcActionButton'
import NcActionLink from '@nextcloud/vue/components/NcActionLink'
import NcActions from '@nextcloud/vue/components/NcActions'
import NcActionSeparator from '@nextcloud/vue/components/NcActionSeparator'
import ContentCopy from 'vue-material-design-icons/ContentCopy.vue'
import Crown from 'vue-material-design-icons/CrownOutline.vue'
import EmailOutline from 'vue-material-design-icons/EmailOutline.vue'
import AvatarParticipationStatus from '@/components/Editor/AvatarParticipationStatus.vue'
import AttendeeDisplay from '@/components/Editor/Invitees/AttendeeDisplay.vue'
import { removeMailtoPrefix } from '@/utils/attendee.js'
import { copyAttendeeToClipboard } from '@/utils/clipboard.ts'

const props = withDefaults(defineProps<{
	organizer: Attendee
	organizerSelection: OrganizerOption[]
	isReadOnly: boolean
	isSharedWithMe: boolean
	isViewedByOrganizer?: boolean
}>(), {
	isViewedByOrganizer: false,
})

const emit = defineEmits<{
	changeOrganizer: [person: OrganizerOption, attend: boolean]
}>()

/** Common name of the organizer or the uri without the 'mailto:' prefix */
const commonName = computed<string>(() => {
	if (props.organizer.commonName) {
		return props.organizer.commonName
	}

	if (props.organizer.uri) {
		return removeMailtoPrefix(props.organizer.uri)
	}

	return ''
})

/** Email address without the 'mailto:' prefix */
const organizerEmail = computed<string>(() => props.organizer.uri ? removeMailtoPrefix(props.organizer.uri) : '')

const canChangeOrganizer = computed(() => !props.isReadOnly && props.isSharedWithMe)

/**
 * Whether the given address is the one of the current organizer
 *
 * @param address The email address to check
 */
function isSelectedOrganizer(address: string): boolean {
	return removeMailtoPrefix(props.organizer.uri) === address
}
</script>

<template>
	<div class="invitees-list-item">
		<AvatarParticipationStatus
			:attendeeIsOrganizer="true"
			:isViewedByOrganizer="isViewedByOrganizer"
			:isResource="false"
			:commonName="commonName"
			:organizerDisplayName="commonName"
			:scheduleStatus="organizer.attendeeProperty.getParameterFirstValue('SCHEDULE-STATUS')"
			participationStatus="ACCEPTED" />

		<AttendeeDisplay
			:displayName="commonName"
			:email="organizerEmail" />

		<div class="invitees-list-item__organizer-hint">
			{{ t('calendar', '(organizer)') }}
		</div>
		<div class="invitees-list-item__actions">
			<NcActions v-if="organizerEmail || canChangeOrganizer">
				<template v-if="organizerEmail">
					<NcActionLink :href="`mailto:${organizerEmail}`">
						<template #icon>
							<EmailOutline :size="20" />
						</template>
						{{ t('calendar', 'Send email') }}
					</NcActionLink>
					<NcActionButton :closeAfterClick="true" @click="copyAttendeeToClipboard(commonName, organizerEmail)">
						<template #icon>
							<ContentCopy :size="20" />
						</template>
						{{ t('calendar', 'Copy name and email address') }}
					</NcActionButton>
				</template>
				<NcActionSeparator v-if="organizerEmail && canChangeOrganizer" />
				<template v-for="person in organizerSelection">
					<NcActionButton
						v-if="canChangeOrganizer && !isSelectedOrganizer(person.address)"
						:key="person.address + '-1'"
						:closeAfterClick="true"
						@click="emit('changeOrganizer', person, false)">
						<template #icon>
							<Crown :size="20" />
						</template>
						{{ t('calendar', 'Make {label} the organizer', { label: person.label }) }}
					</NcActionButton>
					<NcActionButton
						v-if="canChangeOrganizer && !isSelectedOrganizer(person.address)"
						:key="person.address + '-2'"
						:closeAfterClick="true"
						@click="emit('changeOrganizer', person, true)">
						<template #icon>
							<Crown :size="20" />
						</template>
						{{ t('calendar', 'Make {label} the organizer and attend', { label: person.label }) }}
					</NcActionButton>
				</template>
			</NcActions>
		</div>
	</div>
</template>

<style lang="scss" scoped>
.invitees-list-item__organizer-hint {
	margin-bottom: 14px;
}

.avatar-participation-status {
	margin-top: 10px;
}
</style>
