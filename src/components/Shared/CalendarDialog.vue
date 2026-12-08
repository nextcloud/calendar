<!--
  - SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->

<template>
	<NcDialog
		v-if="dialogCurrent"
		class="calendar-dialog"
		:open="true"
		:name="dialogCurrent.options.name"
		:message="dialogCurrent.options.message"
		:noClose="dialogCurrent.options.persistent"
		:buttons="buttons"
		@closing="onClosing"
		@update:open="onUpdateOpen" />
</template>

<script setup lang="ts">
import { computed } from 'vue'
import NcDialog from '@nextcloud/vue/components/NcDialog'
import { useDialog } from '@/composables/useDialog'

const { dialogCurrent, answerDialog, closeDialog } = useDialog()

const buttons = computed(() => (dialogCurrent.value?.options.actions ?? []).map((action) => ({
	label: action.label,
	variant: action.variant,
	icon: action.icon,
	disabled: action.disabled,
	// NcDialog passes the callback result on as the closing payload
	callback: () => action.key,
})))

/**
 * @param result Return value of the clicked button's callback, undefined when dismissed
 */
function onClosing(result: unknown): void {
	answerDialog(typeof result === 'string' ? result : undefined)
}

/**
 * @param open New open state of the dialog
 */
function onUpdateOpen(open: boolean): void {
	if (!open) {
		closeDialog()
	}
}
</script>

<style lang="scss" scoped>
.calendar-dialog {
	// Above the event popover of EditSimple
	z-index: 1000000 !important;

	// Messages can contain long links
	:deep(.dialog__text) {
		overflow-wrap: break-word;
	}
}
</style>
