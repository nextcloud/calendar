<!--
  - SPDX-FileCopyrightText: 2019 Nextcloud GmbH and Nextcloud contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->

<script setup lang="ts">
import type { RecurrenceRule } from '@/types/editor/repeat.ts'

import { t } from '@nextcloud/l10n'
import { computed } from 'vue'
import formatRecurrenceRule from '@/filters/recurrenceRuleFormat.js'
import useSettingsStore from '@/store/settings.js'

const props = defineProps<{
	/** The recurrence-rule object as defined on the eventComponent */
	recurrenceRule: RecurrenceRule
}>()

const settingsStore = useSettingsStore()

/** The summary is hidden for events that do not repeat */
const display = computed(() => props.recurrenceRule.frequency !== 'NONE')

const formattedRecurrenceRule = computed<string>(() => formatRecurrenceRule(props.recurrenceRule, settingsStore.momentLocale))
</script>

<template>
	<span v-if="display">
		{{ formattedRecurrenceRule }}
	</span>
	<span v-else>
		{{ t('calendar', 'Does not repeat') }}
	</span>
</template>
