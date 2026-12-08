<!--
  - SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->

<script setup lang="ts">
import { showError, showSuccess } from '@nextcloud/dialogs'
import { t } from '@nextcloud/l10n'
import { NcButton } from '@nextcloud/vue'
import { computed } from 'vue'
import ContentCopy from 'vue-material-design-icons/ContentCopy.vue'
import EmailOutline from 'vue-material-design-icons/EmailOutline.vue'
import logger from '@/utils/logger.js'

const props = withDefaults(defineProps<{
	displayName: string
	email: string
	hasMembers?: boolean
}>(), {
	hasMembers: false,
})

const mailtoLink = computed(() => `mailto:${props.email}`)

/**
 * Copies name and email address of the attendee to the clipboard
 */
async function handleCopy(): Promise<void> {
	try {
		await navigator.clipboard.writeText(`${props.displayName} <${props.email}>`)
		showSuccess(t('calendar', 'Copied to clipboard'))
	} catch (error) {
		logger.error('Failed to copy attendee to clipboard', { error })
		showError(t('calendar', 'Failed to copy'))
	}
}
</script>

<template>
	<div class="attendee-display" :class="{ 'attendee-display--compact': hasMembers }">
		<div class="attendee-display__name">
			<slot name="displayname">
				{{ displayName }}
			</slot>
			<span v-if="email && !hasMembers" class="attendee-display__email">
				{{ email }}
			</span>
		</div>
		<span v-if="email && !hasMembers" class="attendee-display__button-wrapper">
			<NcButton
				class="attendee-display__button"
				variant="tertiary-no-background"
				:aria-label="t('calendar', 'Copy name and email address')"
				@click="handleCopy">
				<template #icon>
					<ContentCopy :size="16" />
				</template>
			</NcButton>
			<NcButton
				class="attendee-display__button"
				variant="tertiary-no-background"
				:title="email"
				:aria-label="t('calendar', 'Send email to {email}', { email })"
				:href="mailtoLink"
				tag="a">
				<template #icon>
					<EmailOutline :size="16" />
				</template>
			</NcButton>
		</span>
	</div>
</template>

<style lang="scss" scoped>
.attendee-display {
	display: flex;
	align-items: center;
	gap: var(--default-grid-baseline);
	overflow: hidden;
	margin-bottom: calc(var(--default-grid-baseline) * 4);

	&--compact {
		margin-bottom: 0;
	}

	&__name {
		text-overflow: ellipsis;
		overflow: hidden;
		white-space: nowrap;
	}

	&__email {
		margin-inline-start: calc(var(--default-grid-baseline) * 2);
		opacity: 0.45;
	}

	&__button-wrapper {
		flex-shrink: 0;
		display: flex;
	}

	&__button {
		flex-shrink: 0;
	}
}
</style>
