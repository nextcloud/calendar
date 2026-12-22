<!--
  - SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->

<script setup lang="ts">
import type { CalendarLink } from '@/services/calendarLinkService.ts'
import type { CalendarInterface } from '@/types/calendar.ts'

import { n, t } from '@nextcloud/l10n'
import debounce from 'debounce'
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import NcAppNavigationCaption from '@nextcloud/vue/components/NcAppNavigationCaption'
import NcAppNavigationIconBullet from '@nextcloud/vue/components/NcAppNavigationIconBullet'
import NcEmptyContent from '@nextcloud/vue/components/NcEmptyContent'
import NcListItem from '@nextcloud/vue/components/NcListItem'
import NcLoadingIcon from '@nextcloud/vue/components/NcLoadingIcon'
import NcTextField from '@nextcloud/vue/components/NcTextField'
import AlertCircleOutline from 'vue-material-design-icons/AlertCircleOutline.vue'
import CalendarBlank from 'vue-material-design-icons/CalendarBlank.vue'
import LinkVariantOff from 'vue-material-design-icons/LinkVariantOff.vue'
import { initializeClientForUserView } from '@/services/caldavService.js'
import { fetchCalendarLinks, findLinkedCalendar } from '@/services/calendarLinkService.ts'
import useCalendarsStore from '@/store/calendars.js'
import usePrincipalsStore from '@/store/principals.js'
import { findCalendarByUrl } from '@/utils/calendar.ts'
import logger from '@/utils/logger.js'

interface PickerItem {
	calendar: CalendarInterface
	link: string
	description: string
}

interface PickerGroup {
	id: string
	name?: string
	items: PickerItem[]
}

const calendarsStore = useCalendarsStore()
const principalsStore = usePrincipalsStore()

const root = useTemplateRef<HTMLElement>('root')
const searchField = useTemplateRef<InstanceType<typeof NcTextField>>('searchField')

const query = ref('')
const loading = ref(true)
const failed = ref(false)
const links = ref<CalendarLink[]>([])
/** The calendar for the pasted link, null if there is none that can be embedded, undefined as long as no link was checked */
const pastedItem = ref<PickerItem | null>()

const pastedLink = computed<string | null>(() => {
	const text = query.value.trim()
	return /^https?:\/\/\S+$/i.test(text) ? text : null
})

/** The calendars that can be embedded, with the link that is the same for everyone with access to them */
const calendarItems = computed<PickerItem[]>(() => {
	const birthdayCalendar = calendarsStore.getBirthdayCalendar

	return (calendarsStore.sortedCalendarsAll as CalendarInterface[])
		// It can't be shared, so nobody else would see it
		.filter((calendar) => calendar !== birthdayCalendar)
		.flatMap((calendar) => {
			const link = findCalendarByUrl(links.value, calendar.url)?.link
			return link ? [{ calendar, link, description: getDescription(calendar) }] : []
		})
})

const checkPastedLink = debounce(async (link: string) => {
	const item = await findPastedItem(link)
	// The link can be replaced by another one while it is checked
	if (pastedLink.value === link) {
		pastedItem.value = item
	}
}, 300)

// A link that was pasted while the calendars are loading is checked afterwards
watch([pastedLink, loading], ([link]) => {
	pastedItem.value = undefined
	checkPastedLink.clear()
	if (link && !loading.value && !failed.value) {
		checkPastedLink(link)
	}
})

const items = computed<PickerItem[]>(() => {
	if (pastedLink.value) {
		return pastedItem.value ? [pastedItem.value] : []
	}

	const search = query.value.trim().toLocaleLowerCase()
	return calendarItems.value.filter(({ calendar }) => calendar.displayName.toLocaleLowerCase().includes(search))
})

const groups = computed<PickerGroup[]>(() => pastedLink.value
	? [{ id: 'calendar-reference-picker-pasted', items: items.value }]
	: [
			{
				id: 'calendar-reference-picker-own',
				name: t('calendar', 'My calendars'),
				items: items.value.filter(({ calendar }) => !calendar.isSharedWithMe),
			},
			{
				id: 'calendar-reference-picker-shared',
				name: t('calendar', 'Shared calendars'),
				items: items.value.filter(({ calendar }) => calendar.isSharedWithMe),
			},
		].filter((group) => group.items.length > 0))

onBeforeUnmount(() => checkPastedLink.clear())

onMounted(async () => {
	searchField.value?.focus()

	try {
		const [calendarLinks] = await Promise.all([fetchCalendarLinks(), loadCalendars()])
		links.value = calendarLinks
	} catch (error) {
		logger.error('Could not load the calendars for the calendar picker', { error })
		failed.value = true
	} finally {
		loading.value = false
	}
})

/**
 * Load the calendars of the current user into the store.
 */
async function loadCalendars(): Promise<void> {
	await initializeClientForUserView()
	await principalsStore.fetchCurrentUserPrincipal()
	await calendarsStore.loadCollections()
}

/**
 * Find the calendar for a pasted link. The link of a calendar from the list replaces the pasted one, as the CalDAV link of a sharee doesn't work for other sharees.
 *
 * @param link The pasted link
 * @return The calendar with the link to insert, or null if it can't be embedded
 */
async function findPastedItem(link: string): Promise<PickerItem | null> {
	// Browsers cache the answer of the server for an hour, also when the calendar was shared with the user in the meantime
	const itemWithLink = calendarItems.value.find((item) => item.link === link)
	if (itemWithLink) {
		return itemWithLink
	}

	const calendar = await findLinkedCalendar(link, calendarItems.value.map((item) => item.calendar))
	return calendar && (calendarItems.value.find((item) => item.calendar === calendar) ?? { calendar, link, description: link })
}

/**
 * Describe who the calendar is shared with.
 *
 * @param calendar The calendar to describe
 */
function getDescription(calendar: CalendarInterface): string {
	if (calendar.isSharedWithMe) {
		return t('calendar', 'Shared with you')
	}

	const [firstShare] = calendar.shares
	if (!firstShare) {
		return calendar.publishURL
			? t('calendar', 'Only shared with a public link')
			: t('calendar', 'Only visible to you')
	}

	// The template escapes the names. Escaping or sanitizing them here as well would change names like "R&D <Berlin>".
	const sharee = firstShare.displayName ?? ''
	if (calendar.shares.length === 1) {
		return t('calendar', 'Shared with {sharee}', { sharee }, { escape: false, sanitize: false })
	}

	return n('calendar', 'Shared with {sharee} and %n other', 'Shared with {sharee} and %n others', calendar.shares.length - 1, { sharee }, { escape: false, sanitize: false })
}

/**
 * Insert the link into the text the picker was opened from.
 *
 * @param link The link to insert
 */
function insert(link: string): void {
	// getLinkWithPicker() of @nextcloud/vue waits for submit, getReferenceWithPicker() for pick
	root.value?.dispatchEvent(new CustomEvent('submit', { detail: link, bubbles: true }))
	root.value?.dispatchEvent(new CustomEvent('pick', { detail: { link }, bubbles: true }))
}

/**
 * Whether a key belongs to an input method, like the enter that confirms Japanese text. Safari marks that enter only with the key code 229.
 *
 * @param event The keydown event
 */
function isForInputMethod(event: KeyboardEvent): boolean {
	return event.isComposing || event.keyCode === 229
}

/**
 * Insert the pasted calendar link or the only matching calendar, or move to the first of several matching calendars.
 *
 * @param event The keydown event of the search field
 */
function onSearchSubmit(event: KeyboardEvent): void {
	if (isForInputMethod(event)) {
		return
	}

	event.preventDefault()
	if (items.value.length === 1) {
		insert(items.value[0].link)
	} else {
		moveFocus(1)
	}
}

/**
 * Move the focus with the arrow keys.
 *
 * @param event The keydown event of the arrow
 * @param step 1 to move down, -1 to move up
 */
function onArrow(event: KeyboardEvent, step: number): void {
	if (isForInputMethod(event)) {
		return
	}

	event.preventDefault()
	moveFocus(step)
}

/**
 * Move the focus between the search field and the links of the list.
 *
 * @param step 1 to move down, -1 to move up
 */
function moveFocus(step: number): void {
	const focusable = [...(root.value?.querySelectorAll<HTMLElement>('input, .calendar-reference-picker__list a[href]') ?? [])]
	const index = focusable.indexOf(document.activeElement as HTMLElement)
	focusable[Math.min(Math.max(index + step, 0), focusable.length - 1)]?.focus()
}
</script>

<template>
	<div
		ref="root"
		class="calendar-reference-picker"
		@keydown.down="onArrow($event, 1)"
		@keydown.up="onArrow($event, -1)">
		<h2 class="calendar-reference-picker__heading">
			{{ t('calendar', 'Calendar') }}
		</h2>

		<NcTextField
			ref="searchField"
			v-model="query"
			:label="t('calendar', 'Search calendars or paste a link')"
			:helperText="t('calendar', 'Only people with access to a calendar see its events.')"
			@keydown.enter="onSearchSubmit" />

		<div class="calendar-reference-picker__results">
			<NcEmptyContent v-if="failed" :name="t('calendar', 'Could not load calendars')">
				<template #icon>
					<AlertCircleOutline />
				</template>
			</NcEmptyContent>

			<NcLoadingIcon
				v-else-if="loading || (pastedLink && pastedItem === undefined)"
				class="calendar-reference-picker__loading"
				:size="44"
				:name="loading ? t('calendar', 'Loading calendars …') : t('calendar', 'Checking link …')" />

			<NcEmptyContent
				v-else-if="pastedLink && !pastedItem"
				:name="t('calendar', 'No calendar found for this link')"
				:description="t('calendar', 'Paste the internal or public link of a calendar you have access to, or search your calendars by name.')">
				<template #icon>
					<LinkVariantOff />
				</template>
			</NcEmptyContent>

			<template v-else>
				<template v-for="group in groups" :key="group.id">
					<NcAppNavigationCaption
						v-if="group.name"
						isHeading
						:headingLevel="3"
						:headingId="group.id"
						:name="group.name" />
					<ul class="calendar-reference-picker__list" :aria-labelledby="group.name ? group.id : undefined">
						<NcListItem
							v-for="item in group.items"
							:key="item.calendar.id"
							:name="item.calendar.displayName"
							:href="item.link"
							@click.exact.prevent="insert(item.link)">
							<template #icon>
								<NcAppNavigationIconBullet :color="item.calendar.color" />
							</template>
							<template #subname>
								{{ item.description }}
							</template>
						</NcListItem>
					</ul>
				</template>

				<NcEmptyContent v-if="groups.length === 0" :name="t('calendar', 'No calendars found')">
					<template #icon>
						<CalendarBlank />
					</template>
				</NcEmptyContent>
			</template>
		</div>
	</div>
</template>

<style scoped lang="scss">
.calendar-reference-picker {
	display: flex;
	flex-direction: column;
	gap: calc(var(--default-grid-baseline) * 2);
	width: 100%;
	padding: calc(var(--default-grid-baseline) * 3) calc(var(--default-grid-baseline) * 4) calc(var(--default-grid-baseline) * 4);

	&__heading {
		margin: 0;
		text-align: center;
	}

	&__loading {
		margin-block: calc(var(--default-grid-baseline) * 8);
	}

	&__results {
		// Fits the loading icon, the empty content and a short list alike, so the dialog hardly changes its size while the user types
		min-height: calc(var(--default-clickable-area) * 8);
		max-height: calc(var(--default-clickable-area) * 10);
		overflow-y: auto;
	}

	&__list {
		display: flex;
		flex-direction: column;
		gap: var(--default-grid-baseline);
	}
}
</style>
