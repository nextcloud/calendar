<!--
  - SPDX-FileCopyrightText: 2019 Nextcloud GmbH and Nextcloud contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->

<script setup lang="ts">
import type { Attendee, AttendeeSearchResult } from '@/types/editor/invitees.ts'

import HttpClient from '@nextcloud/axios'
import { showInfo } from '@nextcloud/dialogs'
import { n, t } from '@nextcloud/l10n'
import { linkTo } from '@nextcloud/router'
import {
	NcAvatar as Avatar,
	NcSelect,
} from '@nextcloud/vue'
import debounce from 'debounce'
import { ref } from 'vue'
import GoogleCirclesCommunitiesIcon from 'vue-material-design-icons/GoogleCirclesCommunities.vue'
import {
	circleGetMembers,
	circleSearchByName,
} from '@/services/circleService.js'
import isCirclesEnabled from '@/services/isCirclesEnabled.js'
import { removeMailtoPrefix } from '@/utils/attendee.js'
import logger from '@/utils/logger.js'
import { randomId } from '@/utils/randomId.js'

interface ContactsSearchResult {
	name: string | null
	emails: string[]
	type?: string
	source?: string
	photo?: string | null
	lang?: string | null
	tzid?: string | null
	/** Number of members of a contact group */
	members?: number
}

interface CircleSearchResult {
	id: string
	displayname: string
	instance: string
	population: number
}

const props = defineProps<{
	alreadyInvitedEmails: string[]
	organizer?: Attendee | null
}>()

const emit = defineEmits<{
	addAttendee: [attendee: AttendeeSearchResult]
}>()

// Source of the Regex: https://stackoverflow.com/a/46181
// eslint-disable-next-line
const EMAIL_REGEX = /^(([^<>()\[\]\\.,;:\s@"]+(\.[^<>()\[\]\\.,;:\s@"]+)*)|(".+"))@((\[[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}\])|(([a-zA-Z\-0-9]+\.)+[a-zA-Z]{2,}))$/

const isLoading = ref(false)
const inputGiven = ref(false)
const matches = ref<AttendeeSearchResult[]>([])
const isInvalidEmail = ref(false)

const placeholder = t('calendar', 'Search for emails, users, contacts, contact groups or teams')

/**
 * Disables the internal filtering of NcSelect, results are filtered by the server
 */
function filterAttendees(): boolean {
	return true
}

const findAttendees = debounce(async (rawQuery: string) => {
	isLoading.value = true
	isInvalidEmail.value = false
	const results: AttendeeSearchResult[] = []
	const query = removeMailtoPrefix(rawQuery.trim()).replace(/^<(.*)>$/, '$1')

	if (query.length > 0) {
		const promises = [
			findAttendeesFromContactsAPI(query),
		]
		if (isCirclesEnabled) {
			promises.push(findAttendeesFromCircles(query))
		}

		const [contactsResults, circleResults] = await Promise.all(promises)
		results.push(...contactsResults)
		if (isCirclesEnabled) {
			results.push(...circleResults)
		}

		const isEmail = EMAIL_REGEX.test(query)
		if (isEmail) {
			const alreadyInList = results.find((attendee) => attendee.email.toLowerCase() === query.toLowerCase())
			if (!alreadyInList) {
				results.unshift({
					calendarUserType: 'INDIVIDUAL',
					commonName: query,
					email: query,
					isUser: false,
					avatar: null,
					language: null,
					timezoneId: null,
					hasMultipleEMails: false,
					dropdownName: query,
				})
			}
		}

		isInvalidEmail.value = results.length === 0 && query.includes('@') && !isEmail

		// Generate a unique id for every result to make the avatar components reactive
		for (const match of results) {
			match.uid = randomId()
		}

		isLoading.value = false
		inputGiven.value = true
	} else {
		inputGiven.value = false
		isLoading.value = false
	}

	matches.value = results
}, 500)

/**
 * Adds the selected result, inviting the members of teams and contact groups
 *
 * @param selectedValue The selected search result
 */
function addAttendee(selectedValue: AttendeeSearchResult): void {
	if (selectedValue.type === 'circle') {
		showInfo(t('calendar', 'Note that members of circles get invited but are not synced yet.'))
		resolveCircleMembers(selectedValue.id!)
	}
	if (selectedValue.type === 'contactsgroup') {
		showInfo(t('calendar', 'Note that members of contact groups get invited but are not synced yet.'))
		getContactGroupMembers(selectedValue.commonName)
		emit('addAttendee', {
			calendarUserType: 'GROUP',
			commonName: selectedValue.commonName,
			dropdownName: selectedValue.dropdownName,
			email: selectedValue.email,
			isUser: false,
			subtitle: selectedValue.subtitle,
			type: 'contactsgroup',
		})
		return
	}
	emit('addAttendee', selectedValue)
}

/**
 * Invites the members of a team, except the organizer
 *
 * @param circleId Id of the team
 */
async function resolveCircleMembers(circleId: string): Promise<void> {
	let results
	try {
		// Going to query custom backend to fetch Circle members since we're going to use
		// mail addresses of local circle members. The Circles API doesn't expose member
		// emails yet. Change approved by @miaulalala and @ChristophWurst.
		results = await circleGetMembers(circleId)
	} catch (error) {
		logger.debug(error)
		return
	}

	emitMembers(results.data)
}

/**
 * Invites the members of a contact group, except the organizer
 *
 * @param groupName Name of the contact group
 */
async function getContactGroupMembers(groupName: string): Promise<void> {
	let results
	try {
		results = await HttpClient.post(linkTo('calendar', 'index.php') + '/v1/autocompletion/groupmembers', {
			groupName,
		})
	} catch (error) {
		logger.error('Failed to fetch contact group members', { error })
		return
	}

	emitMembers(results.data)
}

/**
 * @param members Members of a team or contact group
 */
function emitMembers(members: AttendeeSearchResult[]): void {
	for (const member of members) {
		if (!props.organizer || member.email !== props.organizer.uri) {
			emit('addAttendee', member)
		}
	}
}

/**
 * Searches users, contacts and contact groups, one result per email address
 *
 * @param query The search term
 */
async function findAttendeesFromContactsAPI(query: string): Promise<AttendeeSearchResult[]> {
	let response
	try {
		response = await HttpClient.post(linkTo('calendar', 'index.php') + '/v1/autocompletion/attendee', {
			search: query,
		})
	} catch (error) {
		logger.debug(error)
		return []
	}

	const results: AttendeeSearchResult[] = []
	for (const result of response.data as ContactsSearchResult[]) {
		const hasMultipleEMails = result.emails.length > 1

		for (const email of result.emails) {
			let name
			if (result.name && !hasMultipleEMails) {
				name = result.name
			} else if (result.name && hasMultipleEMails) {
				name = `${result.name} (${email})`
			} else {
				name = email
			}

			if (email && props.alreadyInvitedEmails.includes(removeMailtoPrefix(email))) {
				continue
			}

			if (result.type === 'contactsgroup') {
				results.push({
					calendarUserType: 'GROUP',
					commonName: result.name!,
					subtitle: n('calendar', '%n member', '%n members', result.members!),
					email,
					isUser: false,
					avatar: result.photo,
					language: result.lang,
					timezoneId: result.tzid,
					hasMultipleEMails: false,
					dropdownName: name + ' ' + email,
					type: 'contactsgroup',
				})
				continue
			}

			results.push({
				calendarUserType: 'INDIVIDUAL',
				commonName: result.name!,
				email,
				isUser: result.source === 'system',
				avatar: result.photo,
				language: result.lang,
				timezoneId: result.tzid,
				hasMultipleEMails,
				dropdownName: name + ' ' + email,
			})
		}
	}

	return results
}

/**
 * Searches teams by name
 *
 * @param query The search term
 */
async function findAttendeesFromCircles(query: string): Promise<AttendeeSearchResult[]> {
	let results: CircleSearchResult[]
	try {
		results = await circleSearchByName(query)
	} catch (error) {
		logger.debug(error)
		return []
	}

	return results.map((circle) => ({
		commonName: circle.displayname,
		calendarUserType: 'GROUP',
		email: 'circle+' + circle.id + '@' + circle.instance,
		isUser: false,
		dropdownName: circle.displayname,
		type: 'circle',
		id: circle.id,
		subtitle: n('calendar', '%n member', '%n members', circle.population),
	}))
}
</script>

<template>
	<NcSelect
		class="invitees-search__vselect"
		:options="matches"
		:searchable="true"
		:filterBy="filterAttendees"
		:max-height="600"
		:placeholder="placeholder"
		:class="{ showContent: inputGiven, 'icon-loading': isLoading }"
		:clearable="false"
		:ariaLabelCombobox="t('calendar', 'Search for attendees')"
		inputId="invitees-search-uid"
		label="dropdownName"
		@search="findAttendees"
		@option:selected="addAttendee">
		<template v-if="isInvalidEmail" #no-options>
			{{ t('calendar', 'This is not a valid email address') }}
		</template>
		<template #option="option">
			<div class="invitees-search-list-item">
				<!-- We need to specify a unique key here for the avatar to be reactive. -->
				<Avatar
					v-if="option.isUser"
					:key="option.uid"
					:url="option.avatar"
					:displayName="option.dropdownName" />
				<Avatar v-else-if="option.type === 'circle'">
					<template #icon>
						<GoogleCirclesCommunitiesIcon :size="20" />
					</template>
				</Avatar>
				<Avatar
					v-if="!option.isUser && option.type !== 'circle'"
					:key="option.uid"
					:url="option.avatar"
					:displayName="option.commonName" />

				<div class="invitees-search-list-item__label">
					<div>
						{{ option.commonName }}
					</div>
					<div v-if="option.email !== option.commonName && option.type !== 'circle' && option.type !== 'contactsgroup'">
						{{ option.email }}
					</div>
					<div v-if="option.type === 'circle' || option.type === 'contactsgroup'">
						{{ option.subtitle }}
					</div>
				</div>
			</div>
		</template>
	</NcSelect>
</template>

<style scoped>
:deep(.avatardiv) {
	overflow: visible !important;
}

:deep(.vs__search::placeholder) {
	text-overflow: ellipsis;
}
</style>
