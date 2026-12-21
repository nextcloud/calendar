<!--
  - SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->

<template>
	<a
		:href="richObject.url"
		class="event"
		target="_blank">
		<div class="event__image">
			<CalendarIcon :size="50" />
		</div>

		<div class="event__content">
			<div class="line-one">
				<strong class="title">{{ richObject.title }}</strong>
				<span class="separator">•</span>
				<span v-if="richObject.calendarColor" class="color" :style="{ backgroundColor: richObject.calendarColor }" />
				<span class="name">{{ richObject.calendarName }}</span>
			</div>
			<div v-if="startMilliseconds !== null" class="line-two" :title="dateTitle">
				{{ t('calendar', 'Start: {date}', { date: startLabel }) }}
				<span v-if="duration" class="duration">
					<span class="separator">•</span>
					<span>{{ duration }}</span>
				</span>
			</div>
		</div>
	</a>
</template>

<script setup lang="ts">
import { n, t } from '@nextcloud/l10n'
import moment from '@nextcloud/moment'
import { useFormatRelativeTime, useFormatTime } from '@nextcloud/vue/composables/useFormatDateTime'
import { computed } from 'vue'
import CalendarIcon from 'vue-material-design-icons/Calendar.vue'

interface EventRichObject {
	title: string
	calendarName: string
	calendarColor: string | null
	startTimestamp: number | null
	endTimestamp: number | null
	allDay: boolean
	url: string
}

const props = defineProps<{
	richObject: EventRichObject
}>()

// All-day start dates are sent as midnight UTC, so they must be formatted in UTC to show the right day
const ALL_DAY_FORMAT: Intl.DateTimeFormatOptions = { dateStyle: 'long', timeZone: 'UTC' }
const TIMED_FORMAT: Intl.DateTimeFormatOptions = { dateStyle: 'full', timeStyle: 'short' }

const startMilliseconds = computed(() => props.richObject.startTimestamp === null ? null : props.richObject.startTimestamp * 1000)

const absoluteStart = useFormatTime(
	() => startMilliseconds.value ?? 0,
	() => ({ format: props.richObject.allDay ? ALL_DAY_FORMAT : TIMED_FORMAT }),
)
const relativeStart = useFormatRelativeTime(() => startMilliseconds.value ?? 0, { ignoreSeconds: true })

const startLabel = computed(() => props.richObject.allDay ? absoluteStart.value : relativeStart.value)
const dateTitle = computed(() => props.richObject.allDay ? undefined : absoluteStart.value)

const duration = computed(() => {
	const start = props.richObject.startTimestamp
	const end = props.richObject.endTimestamp
	if (!start || !end || end <= start) {
		return null
	}

	const dur = moment.duration(end - start, 'seconds')
	const days = Math.floor(dur.asDays())
	const hours = dur.hours()
	const minutes = dur.minutes()

	const parts: string[] = []
	if (days > 0) {
		parts.push(n('calendar', '%n day', '%n days', days))
	}
	if (hours > 0) {
		parts.push(n('calendar', '%n hour', '%n hours', hours))
	}
	if (minutes > 0) {
		parts.push(n('calendar', '%n minute', '%n minutes', minutes))
	}

	return parts.length > 0 ? parts.join(' ') : null
})
</script>

<style lang="scss" scoped>
.event {
	width: 100%;
	padding-inline: calc(var(--default-grid-baseline) * 3);
	display: flex;
	gap: var(--default-grid-baseline);
	text-decoration: none;
	color: var(--color-main-text);

	&__image {
		margin-inline-end: calc(var(--default-grid-baseline) * 3);
		display: flex;
		align-items: center;
	}

	&__content {
		display: flex;
		flex-direction: column;
		flex: 1;
		min-width: 0;
		justify-content: center;

		.separator {
			padding-inline: var(--default-grid-baseline);
			flex-shrink: 0;
		}

		.line-one {
			display: flex;
			align-items: center;
			// Keeps the text clear of the actions menu that host apps like Text overlay on the top right corner
			padding-inline-end: var(--default-clickable-area);

			.title,
			.name {
				overflow: hidden;
				white-space: nowrap;
				text-overflow: ellipsis;
			}

			.color {
				display: inline-block;
				width: calc(var(--default-grid-baseline) * 4);
				height: calc(var(--default-grid-baseline) * 4);
				border-radius: 50%;
				flex-shrink: 0;
			}

			.name {
				flex-shrink: 0;
				max-width: 50%;
				margin-inline-start: var(--default-grid-baseline);
			}
		}

		.line-two {
			display: flex;
			align-items: center;
			font-size: 0.9em;
			color: var(--color-text-maxcontrast);
		}
	}
}
</style>
