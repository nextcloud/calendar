/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import useSettingsStore from '@/store/settings.js'
import useUiStore from '@/store/ui.ts'

vi.mock('@nextcloud/initial-state', () => ({
	loadState: vi.fn((app, key, fallback) => fallback),
}))

const editTarget = { mode: 'edit', objectId: 'object-1', recurrenceId: '1735722000' } as const
const otherEditTarget = { mode: 'edit', objectId: 'object-2', recurrenceId: '1735722000' } as const
const newTarget = { mode: 'new', allDay: false, start: 1735689600, end: 1735693200 } as const

const large = { innerWidth: 1920, innerHeight: 1080 }

/**
 * Creates a router with the calendar view and editor routes
 */
async function createTestRouter() {
	const component = { render: () => null }
	const router = createRouter({
		history: createMemoryHistory(),
		routes: [
			{
				path: '/:view/:firstDay',
				name: 'CalendarView',
				component,
				children: [
					{ path: '/:view/:firstDay/edit/popover/:object/:recurrenceId', name: 'EditPopoverView', component },
					{ path: '/:view/:firstDay/edit/full/:object/:recurrenceId', name: 'EditFullView', component },
					{ path: '/:view/:firstDay/new/popover/:allDay/:dtstart/:dtend', name: 'NewPopoverView', component },
					{ path: '/:view/:firstDay/new/full/:allDay/:dtstart/:dtend', name: 'NewFullView', component },
				],
			},
		],
	})
	await router.push('/dayGridMonth/now')
	return router
}

describe('store/ui test suite', () => {
	beforeEach(() => {
		setActivePinia(createPinia())
		window.innerWidth = large.innerWidth
		window.innerHeight = large.innerHeight
	})

	describe('resolveEditorKind', () => {
		it.each([
			['widget', true, 'popover'],
			['dialog', false, 'full'],
			['router', false, 'popover'],
			['router', true, 'full'],
		] as const)('in the %s host with skip popover %s opens the %s', (host, skipPopover, kind) => {
			const uiStore = useUiStore()
			uiStore.setHost(host)
			useSettingsStore().skipPopover = skipPopover

			expect(uiStore.resolveEditorKind(large)).toBe(kind)
		})

		it('falls back to the full editor on small screens', () => {
			const uiStore = useUiStore()

			expect(uiStore.resolveEditorKind({ innerWidth: 800, innerHeight: 1080 })).toBe('full')
		})
	})

	describe('without router', () => {
		it('opens, expands and closes the editor', async () => {
			const uiStore = useUiStore()
			uiStore.setHost('dialog')

			await uiStore.openEditor(newTarget, 'popover')
			expect(uiStore.editor).toEqual({ kind: 'popover', target: newTarget })
			expect(uiStore.isCreatingEvent).toBe(true)

			await uiStore.expandEditor()
			expect(uiStore.editor).toEqual({ kind: 'full', target: newTarget })

			await uiStore.closeEditor()
			expect(uiStore.editor).toBeNull()
			expect(uiStore.isEditorOpen).toBe(false)
		})

		it('does not expand the popover of a widget', async () => {
			const uiStore = useUiStore()
			uiStore.setHost('widget')

			await uiStore.openEditor(editTarget)
			await uiStore.expandEditor()

			expect(uiStore.editor).toEqual({ kind: 'popover', target: editTarget })
		})

		it('keeps the editor of a new event when another time range is selected', async () => {
			const uiStore = useUiStore()
			uiStore.setHost('dialog')
			await uiStore.openEditor(newTarget, 'full')

			const changedTarget = { ...newTarget, end: newTarget.end + 3600 }
			await uiStore.openEditor(changedTarget, 'popover')

			expect(uiStore.editor).toEqual({ kind: 'full', target: changedTarget })
		})
	})

	describe('with router', () => {
		it('takes the editor state of the current route', async () => {
			const router = await createTestRouter()
			await router.push('/dayGridMonth/now/edit/full/object-1/1735722000')

			const uiStore = useUiStore()
			uiStore.setHost('router', router)

			expect(uiStore.editor).toEqual({ kind: 'full', target: editTarget })
			expect(uiStore.isEditingExistingEvent).toBe(true)
		})

		it('opens the editor by navigating, keeping the calendar view', async () => {
			const router = await createTestRouter()
			await router.push({ path: '/listMonth/2026-01-01', query: { show: 'year' } })
			const uiStore = useUiStore()
			uiStore.setHost('router', router)

			await uiStore.openEditor(editTarget, 'popover')

			expect(router.currentRoute.value.fullPath).toBe('/listMonth/2026-01-01/edit/popover/object-1/1735722000?show=year')
			expect(uiStore.editor).toEqual({ kind: 'popover', target: editTarget })
		})

		it('expands and closes the editor by navigating', async () => {
			const router = await createTestRouter()
			const uiStore = useUiStore()
			uiStore.setHost('router', router)
			await uiStore.openEditor(newTarget, 'popover')

			await uiStore.expandEditor()
			expect(router.currentRoute.value.name).toBe('NewFullView')
			expect(uiStore.editor?.kind).toBe('full')

			await uiStore.closeEditor()
			expect(router.currentRoute.value.path).toBe('/dayGridMonth/now')
			expect(uiStore.editor).toBeNull()
		})

		it('follows navigation that does not go through the store, e.g. the back button', async () => {
			const router = await createTestRouter()
			const uiStore = useUiStore()
			uiStore.setHost('router', router)

			await router.push('/dayGridMonth/now/edit/popover/object-1/1735722000')
			expect(uiStore.editor).toEqual({ kind: 'popover', target: editTarget })

			await router.push('/dayGridMonth/now')
			expect(uiStore.editor).toBeNull()
		})

		it('replaces the event of the editor without a new history entry', async () => {
			const router = await createTestRouter()
			const uiStore = useUiStore()
			uiStore.setHost('router', router)
			await uiStore.openEditor({ ...editTarget, recurrenceId: 'next' }, 'full')
			const replace = vi.spyOn(router, 'replace')

			await uiStore.replaceEditorTarget(editTarget)

			expect(replace).toHaveBeenCalledOnce()
			expect(uiStore.editor).toEqual({ kind: 'full', target: editTarget })
		})

		it('does not navigate when the event is already open', async () => {
			const router = await createTestRouter()
			const uiStore = useUiStore()
			uiStore.setHost('router', router)
			await uiStore.openEditor(editTarget, 'popover')
			const push = vi.spyOn(router, 'push')

			await uiStore.openEditor({ ...editTarget }, 'full')

			expect(push).not.toHaveBeenCalled()
		})

		it.each([
			[false, '/dayGridMonth/now/edit/popover/object-1/1735722000'],
			[true, '/dayGridMonth/now/edit/popover/object-2/1735722000'],
		])('asks the leave guard before the editor changes, allowed: %s', async (allowed, path) => {
			const router = await createTestRouter()
			const uiStore = useUiStore()
			uiStore.setHost('router', router)
			await uiStore.openEditor(editTarget, 'popover')
			const guard = vi.fn().mockResolvedValue(allowed)
			uiStore.setEditorLeaveGuard(guard)

			await uiStore.openEditor(otherEditTarget, 'popover')

			expect(guard).toHaveBeenCalledExactlyOnceWith({ kind: 'popover', target: otherEditTarget })
			expect(router.currentRoute.value.path).toBe(path)
			expect(uiStore.editor?.target).toEqual(allowed ? otherEditTarget : editTarget)
		})

		it('stops following the router of a previous host', async () => {
			const router = await createTestRouter()
			const uiStore = useUiStore()
			uiStore.setHost('router', router)
			uiStore.setHost('widget')

			await router.push('/dayGridMonth/now/edit/popover/object-1/1735722000')

			expect(uiStore.editor).toBeNull()
		})
	})
})
