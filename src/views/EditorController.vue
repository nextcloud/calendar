<!--
  - SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->

<script setup lang="ts">
import type { EditorState, EditorTarget } from '@/store/ui.ts'

import { t } from '@nextcloud/l10n'
import { computed, onBeforeUnmount, ref, useTemplateRef, watch } from 'vue'
import EditFull from '@/views/EditFull.vue'
import EditSimple from '@/views/EditSimple.vue'
import useCalendarObjectInstanceStore from '@/store/calendarObjectInstance.js'
import useCalendarsStore from '@/store/calendars.js'
import useSettingsStore from '@/store/settings.js'
import useUiStore from '@/store/ui.ts'
import { dateFactory } from '@/utils/date.js'
import logger from '@/utils/logger.js'
import { getEditorTargetKey } from '@/utils/router.js'

interface EditorComponent {
	requiresActionOnRouteLeave: boolean
	save(): Promise<boolean>
}

withDefaults(defineProps<{
	/** The element of the calendar the popover is anchored in, the whole document if not set */
	anchorRoot?: HTMLElement | null
}>(), {
	anchorRoot: null,
})

const uiStore = useUiStore()
const calendarsStore = useCalendarsStore()
const calendarObjectInstanceStore = useCalendarObjectInstanceStore()
const settingsStore = useSettingsStore()

const editorComponent = useTemplateRef<EditorComponent>('editorComponent')
const isLoading = ref(true)
const loadError = ref<string | null>(null)

const targetKey = computed(() => uiStore.editor ? getEditorTargetKey(uiStore.editor.target) : null)
const isWidget = computed(() => uiStore.host === 'widget')

/** The event that is loaded, or being loaded, into the calendar-object-instance store */
let shownTarget: EditorTarget | null = null
/** Incremented for every load, so a slower previous load does not overwrite the state */
let loadRequest = 0

watch(() => uiStore.editor?.target ?? null, showTarget, { immediate: true })

uiStore.setEditorLeaveGuard(canLeave)
onBeforeUnmount(() => uiStore.setEditorLeaveGuard(null))

/**
 * Loads the event to show, unless it is already loaded
 *
 * @param target The event to show, null if the editor is closed
 */
async function showTarget(target: EditorTarget | null): Promise<void> {
	const previous = shownTarget
	shownTarget = target

	if (target === null) {
		if (previous !== null) {
			loadRequest++
			calendarObjectInstanceStore.resetCalendarObjectInstanceObjectIdAndRecurrenceId()
		}
		return
	}

	if (previous !== null && getEditorTargetKey(previous) === getEditorTargetKey(target)) {
		// A new event keeps its changes when another time range is selected
		if (target.mode === 'new' && previous.mode === 'new'
			&& (target.allDay !== previous.allDay || target.start !== previous.start || target.end !== previous.end)) {
			calendarObjectInstanceStore.updateCalendarObjectInstanceForNewEvent({
				isAllDay: target.allDay,
				start: target.start,
				end: target.end,
				timezoneId: settingsStore.getResolvedTimezone,
			})
		}
		return
	}

	await load(target)
}

/**
 * @param target The event to load into the calendar-object-instance store
 */
async function load(target: EditorTarget): Promise<void> {
	const request = ++loadRequest
	isLoading.value = true
	loadError.value = null

	let resolvesTarget = false
	try {
		await calendarsLoaded()
		if (target.mode === 'new') {
			await calendarObjectInstanceStore.getCalendarObjectInstanceForNewEvent({
				isAllDay: target.allDay,
				start: target.start,
				end: target.end,
				timezoneId: settingsStore.getResolvedTimezone,
			})
		} else if (target.recurrenceId === 'next') {
			const recurrenceId = await calendarObjectInstanceStore.resolveClosestRecurrenceIdForCalendarObject({
				objectId: target.objectId,
				closeToDate: dateFactory(),
			})
			if (request === loadRequest) {
				// The resolved occurrence is loaded as a target of its own
				resolvesTarget = true
				await uiStore.replaceEditorTarget({ ...target, recurrenceId: String(recurrenceId) })
			}
		} else {
			await calendarObjectInstanceStore.getCalendarObjectInstanceByObjectIdAndRecurrenceId({
				objectId: target.objectId,
				recurrenceId: target.recurrenceId,
			})
		}
	} catch (error) {
		logger.error('Failed to load the event for the editor', { error })
		if (request === loadRequest) {
			loadError.value = t('calendar', 'It might have been deleted, or there was a typo in a link')
		}
	} finally {
		if (request === loadRequest && !resolvesTarget) {
			isLoading.value = false
		}
	}
}

/**
 * Resolves once the calendars were fetched from the server
 */
function calendarsLoaded(): Promise<void> {
	if (calendarsStore.initialCalendarsLoaded) {
		return Promise.resolve()
	}

	return new Promise((resolve) => {
		const stop = watch(() => calendarsStore.initialCalendarsLoaded, (loaded) => {
			if (loaded) {
				stop()
				resolve()
			}
		})
	})
}

/**
 * Saves the changes of the open editor when the user leaves its event without saving or cancelling
 *
 * @param to The editor state to change to
 * @return Whether the editor may be left
 */
async function canLeave(to: EditorState | null): Promise<boolean> {
	const current = uiStore.editor
	const editor = editorComponent.value
	if (current === null || editor === null) {
		return true
	}

	// The same event stays open, e.g. in another editor or calendar view
	if (to !== null && getEditorTargetKey(to.target) === getEditorTargetKey(current.target)) {
		return true
	}

	// The changes were already saved, cancelled or deleted
	if (!editor.requiresActionOnRouteLeave) {
		return true
	}

	// Opening an existing event discards a new one, which is only saved explicitly
	if (current.target.mode === 'new' && to?.target.mode === 'edit') {
		return true
	}

	// No occurrence is loaded until the next one is resolved
	if (current.target.mode === 'edit' && current.target.recurrenceId === 'next') {
		return true
	}

	try {
		return await editor.save()
	} catch (error) {
		logger.debug('Saving the event before leaving the editor failed', { error })
		return false
	}
}
</script>

<template>
	<template v-if="uiStore.editor">
		<EditSimple
			v-if="uiStore.editor.kind === 'popover'"
			ref="editorComponent"
			:key="targetKey"
			:isWidget="isWidget"
			:loading="isLoading"
			:loadError="loadError"
			:anchorRoot="anchorRoot" />
		<EditFull
			v-else
			ref="editorComponent"
			:key="targetKey"
			:isWidget="isWidget"
			:loading="isLoading"
			:loadError="loadError" />
	</template>
</template>
