<!--
  - SPDX-FileCopyrightText: 2019 Nextcloud GmbH and Nextcloud contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->

<script setup lang="ts">
import { t } from '@nextcloud/l10n'
import { NcActionButton, NcActions, NcButton } from '@nextcloud/vue'
import { computed } from 'vue'
import CheckIcon from 'vue-material-design-icons/Check.vue'
import CheckAllIcon from 'vue-material-design-icons/CheckAll.vue'

const props = withDefaults(defineProps<{
	canUpdateOccurrence: boolean
	canUpdateFuture: boolean
	canUpdateSeries: boolean
	isNew: boolean
	isReadOnly: boolean
	showMoreButton?: boolean
	moreButtonType?: string
	disabled?: boolean
}>(), {
	showMoreButton: false,
	moreButtonType: undefined,
	disabled: false,
})

const emit = defineEmits<{
	saveOccurrence: []
	saveFuture: []
	saveSeries: []
	showMore: []
}>()

const allowedUpdateScopeCount = computed<number>(() => {
	return [props.canUpdateOccurrence, props.canUpdateFuture, props.canUpdateSeries].filter(Boolean).length
})

const canUpdateExisting = computed<boolean>(() => !props.isReadOnly && !props.isNew)

const showSaveButton = computed<boolean>(() => !props.isReadOnly && props.isNew)
const showUpdateButton = computed<boolean>(() => canUpdateExisting.value && allowedUpdateScopeCount.value === 1 && props.canUpdateOccurrence)
const showUpdateFutureButton = computed<boolean>(() => canUpdateExisting.value && allowedUpdateScopeCount.value === 1 && props.canUpdateFuture)
const showUpdateSeriesButton = computed<boolean>(() => canUpdateExisting.value && allowedUpdateScopeCount.value === 1 && props.canUpdateSeries)
const showUpdateMenu = computed<boolean>(() => canUpdateExisting.value && allowedUpdateScopeCount.value > 1)
</script>

<template>
	<div class="save-buttons">
		<NcButton
			v-if="showMoreButton"
			:type="moreButtonType"
			:disabled="disabled"
			@click="emit('showMore')">
			{{ t('calendar', 'More details') }}
		</NcButton>
		<NcButton
			v-if="showSaveButton"
			variant="primary"
			:disabled="disabled"
			@click="emit('saveOccurrence')">
			<template #icon>
				<CheckIcon :size="20" />
			</template>
			{{ t('calendar', 'Save') }}
		</NcButton>
		<NcButton
			v-if="showUpdateButton"
			variant="primary"
			:disabled="disabled"
			@click="emit('saveOccurrence')">
			<template #icon>
				<CheckIcon :size="20" />
			</template>
			{{ t('calendar', 'Update') }}
		</NcButton>
		<NcButton
			v-if="showUpdateSeriesButton"
			variant="primary"
			:disabled="disabled"
			@click="emit('saveSeries')">
			{{ t('calendar', 'Update entire series') }}
		</NcButton>
		<NcButton
			v-if="showUpdateFutureButton"
			variant="primary"
			:disabled="disabled"
			@click="emit('saveFuture')">
			{{ t('calendar', 'Update this and future occurrences') }}
		</NcButton>
		<NcActions v-if="showUpdateMenu" :primary="true" :menuName="t('calendar', 'Update')">
			<template #icon>
				<CheckIcon :size="20" />
			</template>
			<NcActionButton v-if="canUpdateSeries" @click="emit('saveSeries')">
				<template #icon>
					<CheckIcon :size="20" />
				</template>
				{{ t('calendar', 'Update entire series') }}
			</NcActionButton>
			<NcActionButton v-if="canUpdateFuture" @click="emit('saveFuture')">
				<template #icon>
					<CheckAllIcon :size="20" />
				</template>
				{{ t('calendar', 'Update this and future occurrences') }}
			</NcActionButton>
			<NcActionButton v-if="canUpdateOccurrence" @click="emit('saveOccurrence')">
				<template #icon>
					<CheckIcon :size="20" />
				</template>
				{{ t('calendar', 'Update this occurrence') }}
			</NcActionButton>
		</NcActions>

		<!-- Allow additional buttons -->
		<slot />
	</div>
</template>

<style lang="scss" scoped>
.save-buttons {
	display: flex;
	justify-content: end;
	gap: var(--default-grid-baseline);
}
</style>
