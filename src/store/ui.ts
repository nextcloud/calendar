/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import type { Router } from 'vue-router'

import { loadState } from '@nextcloud/initial-state'
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import useSettingsStore from '@/store/settings.js'
import {
	getEditorLocation,
	getEditorStateFromRoute,
	getEditorTargetKey,
	getPreferredEditorKind,
} from '@/utils/router.js'

/**
 * Where the calendar UI is rendered:
 * - router: the calendar app, including public and embedded shares; the URL holds the UI state
 * - widget: a reference widget, e.g. on the dashboard, without a router
 * - dialog: the standalone new event dialog, opened from any app
 */
export type UiHost = 'router' | 'widget' | 'dialog'

export type EditorKind = 'popover' | 'full'

type WindowSize = Pick<Window, 'innerWidth' | 'innerHeight'>

export type EditorTarget
	= { mode: 'edit', objectId: string, recurrenceId: string }
		| { mode: 'new', allDay: boolean, start: number, end: number }

export interface EditorState {
	kind: EditorKind
	target: EditorTarget
}

/**
 * Decides whether the editor may change to the given state, e.g. after saving its changes
 */
export type EditorLeaveGuard = (to: EditorState | null) => Promise<boolean>

/**
 * @param a An editor target
 * @param b Another editor target
 */
function isSameTarget(a: EditorTarget, b: EditorTarget): boolean {
	if (a.mode === 'new' && b.mode === 'new') {
		return a.allDay === b.allDay && a.start === b.start && a.end === b.end
	}

	return getEditorTargetKey(a) === getEditorTargetKey(b)
}

export default defineStore('ui', () => {
	const host = ref<UiHost>('router')
	const editor = ref<EditorState | null>(null)

	let router: Router | null = null
	let removeRouterHooks: (() => void)[] = []
	let editorLeaveGuard: EditorLeaveGuard | null = null

	const isEditorOpen = computed(() => editor.value !== null)
	const isEditingExistingEvent = computed(() => editor.value?.target.mode === 'edit')
	const isCreatingEvent = computed(() => editor.value?.target.mode === 'new')

	/**
	 * Sets where the UI is rendered. With a router, the editor state follows the current route.
	 *
	 * @param newHost Where the UI is rendered
	 * @param newRouter The router of the calendar app
	 */
	function setHost(newHost: UiHost, newRouter: Router | null = null): void {
		removeRouterHooks.forEach((remove) => remove())
		removeRouterHooks = []
		host.value = newHost
		router = newRouter
		editor.value = null

		if (router === null) {
			return
		}

		removeRouterHooks = [
			router.beforeEach(async (to) => editorLeaveGuard?.(getEditorStateFromRoute(to)) ?? true),
			router.afterEach((to, _from, failure) => {
				if (!failure) {
					editor.value = getEditorStateFromRoute(to)
				}
			}),
		]
		editor.value = getEditorStateFromRoute(router.currentRoute.value)
	}

	/**
	 * @param guard Decides whether the editor may be left, null to always allow it
	 */
	function setEditorLeaveGuard(guard: EditorLeaveGuard | null): void {
		editorLeaveGuard = guard
	}

	/**
	 * Gets the editor to open, based on the host, the user's preference and the window size
	 *
	 * @param win The window to fit the editor into
	 */
	function resolveEditorKind(win: WindowSize = window): EditorKind {
		if (host.value === 'widget') {
			return 'popover'
		}
		if (host.value === 'dialog') {
			return 'full'
		}

		// The settings are loaded once the calendar is mounted, until then the initial state applies
		const skipPopover = useSettingsStore().skipPopover ?? loadState('calendar', 'skip_popover', false)
		return getPreferredEditorKind(skipPopover, win)
	}

	/**
	 * @param state The editor to show, null to show none
	 */
	async function show(state: EditorState | null): Promise<void> {
		if (router === null) {
			editor.value = state
			return
		}

		await router.push(getEditorLocation(router.currentRoute.value, state?.kind ?? 'popover', state?.target ?? null))
	}

	/**
	 * Opens the editor for an event. A new event that is already being edited keeps its editor.
	 *
	 * @param target The event to edit
	 * @param kind The editor to open
	 */
	async function openEditor(target: EditorTarget, kind: EditorKind = resolveEditorKind()): Promise<void> {
		const current = editor.value
		if (current !== null && getEditorTargetKey(current.target) === getEditorTargetKey(target)) {
			if (isSameTarget(current.target, target)) {
				return
			}
			kind = current.kind
		}

		await show({ kind, target })
	}

	/**
	 * Replaces the event of the open editor without a new history entry,
	 * e.g. once the next occurrence of a recurring event is resolved
	 *
	 * @param target The event to edit
	 */
	async function replaceEditorTarget(target: EditorTarget): Promise<void> {
		if (editor.value === null) {
			return
		}

		const state = { kind: editor.value.kind, target }
		if (router === null) {
			editor.value = state
			return
		}

		await router.replace(getEditorLocation(router.currentRoute.value, state.kind, state.target))
	}

	/**
	 * Switches from the popover to the full editor
	 */
	async function expandEditor(): Promise<void> {
		if (editor.value === null || editor.value.kind === 'full' || host.value === 'widget') {
			return
		}

		await show({ kind: 'full', target: editor.value.target })
	}

	/**
	 * Closes the editor
	 */
	async function closeEditor(): Promise<void> {
		if (editor.value === null) {
			return
		}

		await show(null)
	}

	return {
		host,
		editor,
		isEditorOpen,
		isEditingExistingEvent,
		isCreatingEvent,
		setHost,
		setEditorLeaveGuard,
		resolveEditorKind,
		openEditor,
		replaceEditorTarget,
		expandEditor,
		closeEditor,
	}
})
