<!--
  - SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->

<script setup lang="ts">
import type { Attendee } from '@/types/editor/invitees.ts'

import { loadState } from '@nextcloud/initial-state'
import { t } from '@nextcloud/l10n'
import { NcDialog, NcSelect } from '@nextcloud/vue'
import { computed, ref, useId } from 'vue'
import useCalendarObjectInstanceStore from '@/store/calendarObjectInstance.js'

interface LanguageOption {
	code: string | null
	name: string
}

const props = defineProps<{
	attendee: Attendee
}>()

const emit = defineEmits<{
	close: []
}>()

const calendarObjectInstanceStore = useCalendarObjectInstanceStore()

const inputId = useId() + '-language-input'

const availableLanguages = loadState<{ code: string, name: string }[]>('calendar', 'attendee_languages', [])

const languageOptions = computed<LanguageOption[]>(() => {
	const options: LanguageOption[] = [
		{ code: null, name: t('calendar', 'Default language') },
	]
	if (props.attendee.language !== null && props.attendee.language !== undefined
		&& !availableLanguages.some((language) => language.code === props.attendee.language)) {
		options.push({ code: props.attendee.language, name: props.attendee.language })
	}
	return [...options, ...availableLanguages]
})

const stagedLanguage = ref<LanguageOption>(
	languageOptions.value.find((option) => option.code === (props.attendee.language ?? null))
	?? languageOptions.value[0],
)

const dialogButtons = computed(() => [{
	label: t('calendar', 'Save'),
	variant: 'primary' as const,
	callback: () => applySelection(),
}])

/**
 * Write the staged language override to the attendee and close
 */
function applySelection(): void {
	calendarObjectInstanceStore.changeAttendeeLanguage({
		attendee: props.attendee,
		language: stagedLanguage.value.code,
	})
	emit('close')
}
</script>

<template>
	<NcDialog
		:open="true"
		:name="t('calendar', 'Invitation language')"
		size="small"
		:buttons="dialogButtons"
		@update:open="emit('close')">
		<p class="attendee-language__hint">
			{{ t('calendar', 'Override the language of the invitation emails sent to this attendee.') }}
		</p>
		<label :for="inputId" class="hidden-visually">{{ t('calendar', 'Language') }}</label>
		<NcSelect
			v-model="stagedLanguage"
			:inputId="inputId"
			:labelOutside="true"
			:options="languageOptions"
			label="name"
			:clearable="false"
			:placeholder="t('calendar', 'Select a language')" />
	</NcDialog>
</template>

<style lang="scss" scoped>
.attendee-language__hint {
	color: var(--color-text-maxcontrast);
	margin-bottom: calc(var(--default-grid-baseline) * 2);
}
</style>
