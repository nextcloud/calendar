<!--
  - SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->

<template>
	<div v-if="isLoading || source" class="subscription-source">
		<div class="subscription-source__icon">
			<LinkIcon :size="20" />
		</div>

		<p class="subscription-source__label">
			{{ t('calendar', 'Subscribed from') }}
			<span class="subscription-source__url" :title="source">
				{{ source ?? t('calendar', 'Loading the address …') }}
			</span>
		</p>

		<NcActions>
			<NcActionButton :disabled="!source" @click="copySource">
				<template #icon>
					<ContentCopy :size="20" />
				</template>
				{{ t('calendar', 'Copy subscription link') }}
			</NcActionButton>
		</NcActions>
	</div>
</template>

<script setup lang="ts">
import { showError, showSuccess } from '@nextcloud/dialogs'
import { t } from '@nextcloud/l10n'
import { NcActionButton, NcActions } from '@nextcloud/vue'
import { onMounted, ref } from 'vue'
import ContentCopy from 'vue-material-design-icons/ContentCopy.vue'
import LinkIcon from 'vue-material-design-icons/Link.vue'
import { findAllSubscriptions } from '@/services/caldavService.js'
import { findCalendarByUrl } from '@/utils/calendar.ts'
import logger from '@/utils/logger.js'

const props = defineProps<{
	calendarUrl: string
}>()

const isLoading = ref(true)
const source = ref<string>()

onMounted(async () => {
	try {
		const subscriptions: { url: string, source?: string }[] = await findAllSubscriptions()
		source.value = findCalendarByUrl(subscriptions, props.calendarUrl)?.source
	} catch (error) {
		logger.error('Could not load the source of the subscription', { error })
	} finally {
		isLoading.value = false
	}
})

/**
 * Copy the address, e.g. to subscribe to it in another app
 */
async function copySource() {
	try {
		await navigator.clipboard.writeText(source.value!)
		showSuccess(t('calendar', 'Calendar link copied to clipboard.'))
	} catch (error) {
		logger.debug('Could not copy the source of the subscription', { error })
		showError(t('calendar', 'Calendar link could not be copied to clipboard.'))
	}
}
</script>

<style lang="scss" scoped>
.subscription-source {
	display: flex;
	align-items: center;
	gap: calc(var(--default-grid-baseline) * 2);
	margin-bottom: calc(var(--default-grid-baseline) * 2);

	&__icon {
		display: flex;
		flex: 0 0 auto;
		align-items: center;
		justify-content: center;
		width: calc(var(--default-grid-baseline) * 8);
		height: calc(var(--default-grid-baseline) * 8);
		border-radius: 50%;
		color: var(--color-main-background);
		background-color: var(--color-text-maxcontrast);
	}

	&__label {
		display: flex;
		flex: 1 1 auto;
		flex-direction: column;
		min-width: 0;
		line-height: 1.2em;
	}

	&__url {
		overflow: hidden;
		color: var(--color-text-maxcontrast);
		text-overflow: ellipsis;
		white-space: nowrap;
	}
}
</style>
