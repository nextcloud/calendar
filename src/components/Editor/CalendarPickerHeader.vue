<!--
  - SPDX-FileCopyrightText: 2024 Nextcloud GmbH and Nextcloud contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup lang="ts">
import type { CalendarInterface } from '@/types/calendar.ts'

import { t } from '@nextcloud/l10n'
import { NcActionButton, NcActions, NcAvatar } from '@nextcloud/vue'
import { computed, onMounted, useTemplateRef } from 'vue'
import usePrincipalsStore from '@/store/principals.js'

const props = defineProps<{
	value: CalendarInterface
	calendars: CalendarInterface[]
	isReadOnly: boolean
	isViewedByAttendee: boolean
}>()

const emit = defineEmits<{
	'update:value': [calendar: CalendarInterface]
}>()

const principalsStore = usePrincipalsStore()

const root = useTemplateRef<HTMLDivElement>('root')

const isDisabled = computed<boolean>(() => props.isReadOnly || props.calendars.length < 2)

const ownerUserId = computed(() => getOwnerUserId(props.value))
const ownerDisplayName = computed(() => getOwnerDisplayName(props.value))
const delegatorUserId = computed(() => getDelegatorUserId(props.value))
const delegatorDisplayName = computed(() => getDelegatorDisplayName(props.value))

/**
 * Gets the user-id of the given calendar's owner
 *
 * @param calendar The calendar object
 */
function getOwnerUserId(calendar: CalendarInterface): string | undefined {
	const principal = principalsStore.getPrincipalByUrl(calendar.owner)
	return principal?.isUser ? principal.userId : undefined
}

/**
 * Gets the display name of the given calendar's owner
 *
 * @param calendar The calendar object
 */
function getOwnerDisplayName(calendar: CalendarInterface): string | undefined {
	return principalsStore.getPrincipalByUrl(calendar.owner)?.displayname
}

/**
 * Gets the user-id of the given delegated calendar's delegator
 *
 * @param calendar The calendar object
 */
function getDelegatorUserId(calendar: CalendarInterface): string | null {
	if (!calendar.delegatorUrl) {
		return null
	}
	return principalsStore.getPrincipalByUrl(calendar.delegatorUrl)?.userId ?? null
}

/**
 * Gets the display name of the given delegated calendar's delegator
 *
 * @param calendar The calendar object
 */
function getDelegatorDisplayName(calendar: CalendarInterface): string | null {
	if (!calendar.delegatorUrl) {
		return null
	}
	const principal = principalsStore.getPrincipalByUrl(calendar.delegatorUrl)
	return principal?.displayname ?? principal?.userId ?? null
}

/**
 * Builds the option label including the "(delegated by X)" suffix when applicable.
 *
 * @param calendar The calendar object
 */
function getOptionLabel(calendar: CalendarInterface): string {
	if (calendar.isDelegated) {
		const delegator = getDelegatorDisplayName(calendar)
		if (delegator) {
			return t('calendar', '{name} (delegated by {delegator})', {
				name: calendar.displayName,
				delegator,
			})
		}
	}
	return calendar.displayName
}

onMounted(() => {
	// Taken from https://pictogrammers.com/library/mdi/icon/menu-down/
	// Material Design icons by Google are available under the Apache 2.0 license
	const menuDownIconUrl = 'url(data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAyNCAyNCI+PHBhdGggZD0iTTcsMTBMMTIsMTVMMTcsMTBIN1oiIC8+PC9zdmc+)'
	root.value!.style.setProperty('--mdi-menu-down', menuDownIconUrl)
})
</script>

<template>
	<div
		ref="root"
		class="calendar-picker-header"
		:class="{
			'calendar-picker-header--readonly': isReadOnly,
			'calendar-picker-header--has-warning': isViewedByAttendee,
		}">
		<NcActions
			variant="tertiary"
			class="calendar-picker-header__picker"
			:class="{
				'calendar-picker-header__picker--has-menu': !isReadOnly && calendars.length > 1,
			}"
			:menuName="getOptionLabel(value)"
			:forceName="true"
			:forceMenu="true"
			:disabled="isDisabled">
			<template #icon>
				<div class="calendar-picker-header__icon">
					<div
						class="calendar-picker-header__icon__dot"
						:style="{ 'background-color': value.color }" />
				</div>
			</template>
			<template #default>
				<NcActionButton
					v-for="calendar in calendars"
					:key="calendar.id"
					class="calendar-picker-header__picker__option"
					:closeAfterClick="true"
					@click="emit('update:value', calendar)">
					<template #icon>
						<div class="calendar-picker-header__picker__option__row">
							<div
								class="calendar-picker-header__icon__dot"
								:style="{ 'background-color': calendar.color }" />
							<span class="calendar-picker-header__picker__option__label">{{ getOptionLabel(calendar) }}</span>
							<NcAvatar
								v-if="calendar.isDelegated"
								class="calendar-picker-header__picker__option__avatar"
								:title="getDelegatorDisplayName(calendar)"
								:disableMenu="true"
								:disableTooltip="true"
								:hideStatus="true"
								:user="getDelegatorUserId(calendar)"
								:displayName="getDelegatorDisplayName(calendar)"
								:size="20" />
							<NcAvatar
								v-else-if="calendar.isSharedWithMe"
								class="calendar-picker-header__picker__option__avatar"
								:title="getOwnerDisplayName(calendar)"
								:disableMenu="true"
								:disableTooltip="true"
								:hideStatus="true"
								:user="getOwnerUserId(calendar)"
								:displayName="getOwnerDisplayName(calendar)"
								:size="20" />
						</div>
					</template>
				</NcActionButton>
			</template>
		</NcActions>
		<NcAvatar
			v-if="value.isDelegated"
			class="calendar-picker-header__avatar"
			:disableMenu="true"
			:title="delegatorDisplayName"
			:disableTooltip="true"
			:user="delegatorUserId"
			:displayName="delegatorDisplayName"
			:size="24" />
		<NcAvatar
			v-else-if="value.isSharedWithMe"
			class="calendar-picker-header__avatar"
			:disableMenu="true"
			:title="ownerDisplayName"
			:disableTooltip="true"
			:user="ownerUserId"
			:displayName="ownerDisplayName"
			:size="24" />
	</div>
</template>

<style lang="scss">
.event-popover,
.deck-card-popover {
	.calendar-picker-header {
		button {
			margin-inline-start: -9px;

			.button-vue__text {
				margin-inline-start: 0;
			}
		}
	}

	.calendar-picker-header--readonly button .button-vue__text {
		margin-inline-start: 2px;
	}
}
</style>

<style lang="scss" scoped>
.calendar-picker-header {
	display: flex;
	margin-inline-start: -10px; // Needed to align the color circle image

	&__picker {
		display: flex;
		min-width: 0;

		&--has-menu {
			// Inject menu down icon via CSS because only text can be specified in the template
			:deep(.button-vue__text::after) {
				content: "";
				display: inline-block;
				width: 20px;
				height: 20px;
				margin-inline-start: 5px;
				margin-bottom: 1px;
				vertical-align: middle;
				background-image: var(--mdi-menu-down);
				filter: var(--background-invert-if-dark);
			}
		}

		&__option {
			:deep(button) {
				align-items: center !important;
			}

			&__row {
				display: flex;
				align-items: center;
				gap: calc(var(--default-grid-baseline) * 2);
				min-width: 0;
				padding-inline-start: var(--default-grid-baseline);
			}

			&__label {
				flex: 0 1 auto;
				min-width: 0;
				overflow: hidden;
				text-overflow: ellipsis;
				text-align: start;
				white-space: nowrap;
			}

			&__avatar {
				flex-shrink: 0;
			}
		}

		// Fix long calendar name ellipsis
		:deep(.v-popper) {
			display: flex;
			min-width: 0;
		}

		:deep(.button-vue__text) {
			display: flex;
			align-items: center;
		}

		// Keep full opacity for disabled buttons
		&:disabled, :deep(:disabled) {
			opacity: 1 !important;
			filter: unset !important;
		}
	}

	&__avatar {
		flex-shrink: 0;
		align-self: center;
		margin-inline-start: var(--default-grid-baseline);
	}

	&__icon {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 44px;
		height: 44px;

		&__dot {
			$dot-size: 16px;
			width: $dot-size;
			height: $dot-size;
			border-radius: $dot-size;
			flex-shrink: 0;
		}
	}
}
</style>
