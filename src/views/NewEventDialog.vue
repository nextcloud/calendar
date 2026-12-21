<!--
  - SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->

<script setup lang="ts">
import { showError } from '@nextcloud/dialogs'
import { t } from '@nextcloud/l10n'
import { NcLoadingIcon, NcModal } from '@nextcloud/vue'
import { computed, onMounted, ref, watch } from 'vue'
import EditorController from '@/views/EditorController.vue'
import { bootstrapEditor } from '@/services/editorBootstrapService.ts'
import useCalendarObjectInstanceStore from '@/store/calendarObjectInstance.js'
import useUiStore from '@/store/ui.ts'
import logger from '@/utils/logger.js'
import { getDefaultEndDateForNewEvent, getDefaultStartDateForNewEvent } from '@/utils/router.js'

import '@/styles/editor.scss'

const emit = defineEmits<{
	/** The dialog was closed and can be unmounted */
	close: []
}>()

const calendarObjectInstanceStore = useCalendarObjectInstanceStore()
const uiStore = useUiStore()

/** Whether all stores the editor needs are set up */
const isBootstrapped = ref(false)

/** The editor is only rendered once it created the event to edit */
const isEditorVisible = computed(() => Boolean(calendarObjectInstanceStore.calendarObjectInstance))

watch(() => uiStore.isEditorOpen, (isOpen) => {
	if (!isOpen) {
		emit('close')
	}
})

onMounted(async () => {
	try {
		await bootstrapEditor()
		isBootstrapped.value = true
	} catch (error) {
		logger.error('Failed to set up the event editor', { error })
		showError(t('calendar', 'Could not open the event editor'))
		emit('close')
		return
	}

	uiStore.setHost('dialog')
	uiStore.openEditor({
		mode: 'new',
		allDay: false,
		start: parseInt(getDefaultStartDateForNewEvent(), 10),
		end: parseInt(getDefaultEndDateForNewEvent(), 10),
	})
})
</script>

<template>
	<EditorController v-if="isBootstrapped" />
	<NcModal
		v-if="!isEditorVisible"
		size="full"
		:name="t('calendar', 'New event')"
		@close="emit('close')">
		<div class="new-event-dialog__loading">
			<NcLoadingIcon :size="44" :name="t('calendar', 'Loading the event editor')" />
		</div>
	</NcModal>
</template>

<style lang="scss" scoped>
.new-event-dialog__loading {
	display: flex;
	align-items: center;
	justify-content: center;
	height: 100%;
}
</style>
