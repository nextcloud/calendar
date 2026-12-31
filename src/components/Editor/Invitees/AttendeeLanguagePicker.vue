<!--
  - SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->

<script setup lang="ts">
import type { Attendee } from '@/types/editor/invitees.ts'

import { loadState } from '@nextcloud/initial-state'
import { t } from '@nextcloud/l10n'
import { NcSelect } from '@nextcloud/vue'
import { computed, ref, useId, watch } from 'vue'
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

watch(stagedLanguage, (selection: LanguageOption) => {
	calendarObjectInstanceStore.changeAttendeeLanguage({
		attendee: props.attendee,
		language: selection?.code ?? null,
	})
	emit('close')
})
</script>

<template>
	<div class="attendee-language-picker">
		<p class="attendee-language-picker__hint">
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
	</div>
</template>

<style lang="scss" scoped>
.attendee-language-picker {
	padding: calc(var(--default-grid-baseline) * 2);
	min-width: 260px;
}

.attendee-language-picker__hint {
	color: var(--color-text-maxcontrast);
	margin-bottom: calc(var(--default-grid-baseline) * 2);
}
</style>
