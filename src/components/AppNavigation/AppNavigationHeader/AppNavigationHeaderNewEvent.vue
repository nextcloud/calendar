<!--
  - SPDX-FileCopyrightText: 2019 Nextcloud GmbH and Nextcloud contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->

<script setup lang="ts">
import { emit } from '@nextcloud/event-bus'
import { t } from '@nextcloud/l10n'
import { NcButton } from '@nextcloud/vue'
import { useHotKey } from '@nextcloud/vue/composables/useHotKey'
import { useIsMobile } from '@nextcloud/vue/composables/useIsMobile'
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Plus from 'vue-material-design-icons/Plus.vue'

const route = useRoute()
const router = useRouter()
const isMobile = useIsMobile()

const newEventButtonAriaLabel = computed(() => t('calendar', 'Create new event'))

/**
 * Opens the new event dialog
 */
async function newEvent(): Promise<void> {
	if (isMobile.value) {
		emit('toggle-navigation', { open: false })
	}
	await router.push({ path: `/new/${route.params.view}`, query: route.query })
}

useHotKey('c', () => newEvent())
</script>

<template>
	<NcButton
		class="new-event"
		variant="primary"
		:aria-label="newEventButtonAriaLabel"
		@click="newEvent">
		<template #icon>
			<Plus :size="20" />
		</template>
		{{ t('calendar', 'Event') }}
	</NcButton>
</template>
