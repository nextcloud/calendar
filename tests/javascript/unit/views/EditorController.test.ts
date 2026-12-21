/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import type { EditorLeaveGuard } from '@/store/ui.ts'

import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import EditorController from '@/views/EditorController.vue'
import useCalendarObjectInstanceStore from '@/store/calendarObjectInstance.js'
import useCalendarsStore from '@/store/calendars.js'
import useUiStore from '@/store/ui.ts'

const { save, editorStub } = vi.hoisted(() => {
	const save = vi.fn()
	/**
	 * @param name The name of the stubbed editor
	 */
	function editorStub(name: string) {
		return defineComponent({
			name,
			props: ['isWidget', 'loading', 'loadError', 'anchorRoot'],
			data: () => ({ requiresActionOnRouteLeave: true }),
			methods: { save },
			render: () => h('div'),
		})
	}
	return { save, editorStub }
})

vi.mock('@/views/EditSimple.vue', () => ({ default: editorStub('EditSimple') }))
vi.mock('@/views/EditFull.vue', () => ({ default: editorStub('EditFull') }))

const editTarget = { mode: 'edit', objectId: 'object-1', recurrenceId: '1735722000' } as const
const otherEditTarget = { mode: 'edit', objectId: 'object-2', recurrenceId: '1735722000' } as const
const newTarget = { mode: 'new', allDay: false, start: 1735689600, end: 1735693200 } as const

/**
 * Mounts the controller in a host without router and captures its leave guard
 */
function mountController() {
	const uiStore = useUiStore()
	uiStore.setHost('dialog')
	const setEditorLeaveGuard = vi.spyOn(uiStore, 'setEditorLeaveGuard')

	const wrapper = mount(EditorController)
	const canLeave = setEditorLeaveGuard.mock.calls[0][0] as EditorLeaveGuard
	return { wrapper, uiStore, canLeave }
}

describe('views/EditorController', () => {
	let instanceStore: ReturnType<typeof useCalendarObjectInstanceStore>

	beforeEach(() => {
		setActivePinia(createPinia())
		save.mockReset()

		useCalendarsStore().initialCalendarsLoaded = true
		instanceStore = useCalendarObjectInstanceStore()
		vi.spyOn(instanceStore, 'getCalendarObjectInstanceByObjectIdAndRecurrenceId').mockResolvedValue()
		vi.spyOn(instanceStore, 'getCalendarObjectInstanceForNewEvent').mockResolvedValue()
		vi.spyOn(instanceStore, 'updateCalendarObjectInstanceForNewEvent').mockReturnValue()
		vi.spyOn(instanceStore, 'resolveClosestRecurrenceIdForCalendarObject').mockResolvedValue(1735722000)
		vi.spyOn(instanceStore, 'resetCalendarObjectInstanceObjectIdAndRecurrenceId').mockReturnValue()
	})

	describe('loading', () => {
		it('loads an existing event once, also when switching to the full editor', async () => {
			const { wrapper, uiStore } = mountController()

			await uiStore.openEditor(editTarget, 'popover')
			await flushPromises()
			expect(wrapper.findComponent({ name: 'EditSimple' }).props()).toMatchObject({ loading: false, loadError: null })

			await uiStore.expandEditor()
			await flushPromises()

			expect(instanceStore.getCalendarObjectInstanceByObjectIdAndRecurrenceId).toHaveBeenCalledExactlyOnceWith({
				objectId: 'object-1',
				recurrenceId: '1735722000',
			})
			expect(wrapper.findComponent({ name: 'EditSimple' }).exists()).toBe(false)
			expect(wrapper.findComponent({ name: 'EditFull' }).props()).toMatchObject({ loading: false, loadError: null })
		})

		it('keeps a new event and only changes its time when another time range is selected', async () => {
			const { uiStore } = mountController()

			await uiStore.openEditor(newTarget, 'popover')
			await flushPromises()
			await uiStore.openEditor({ ...newTarget, end: newTarget.end + 3600 })
			await flushPromises()

			expect(instanceStore.getCalendarObjectInstanceForNewEvent).toHaveBeenCalledOnce()
			expect(instanceStore.updateCalendarObjectInstanceForNewEvent).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
				isAllDay: false,
				start: newTarget.start,
				end: newTarget.end + 3600,
			}))
		})

		it('resolves the next occurrence and loads it', async () => {
			const { uiStore } = mountController()

			await uiStore.openEditor({ ...editTarget, recurrenceId: 'next' }, 'full')
			await flushPromises()

			expect(uiStore.editor).toEqual({ kind: 'full', target: editTarget })
			expect(instanceStore.getCalendarObjectInstanceByObjectIdAndRecurrenceId).toHaveBeenCalledExactlyOnceWith({
				objectId: 'object-1',
				recurrenceId: '1735722000',
			})
		})

		it('shows an error when the event can not be loaded', async () => {
			vi.mocked(instanceStore.getCalendarObjectInstanceByObjectIdAndRecurrenceId).mockRejectedValue(new Error('Not found'))
			const { wrapper, uiStore } = mountController()

			await uiStore.openEditor(editTarget, 'popover')
			await flushPromises()

			expect(wrapper.findComponent({ name: 'EditSimple' }).props()).toMatchObject({
				loading: false,
				loadError: expect.any(String),
			})
		})

		it('waits for the calendars before loading the event', async () => {
			const calendarsStore = useCalendarsStore()
			calendarsStore.initialCalendarsLoaded = false
			const { wrapper, uiStore } = mountController()

			await uiStore.openEditor(editTarget, 'popover')
			await flushPromises()
			expect(instanceStore.getCalendarObjectInstanceByObjectIdAndRecurrenceId).not.toHaveBeenCalled()
			expect(wrapper.findComponent({ name: 'EditSimple' }).props('loading')).toBe(true)

			calendarsStore.initialCalendarsLoaded = true
			await flushPromises()
			expect(instanceStore.getCalendarObjectInstanceByObjectIdAndRecurrenceId).toHaveBeenCalledOnce()
			expect(wrapper.findComponent({ name: 'EditSimple' }).props('loading')).toBe(false)
		})

		it('resets the edited event when the editor is closed', async () => {
			const { wrapper, uiStore } = mountController()
			await uiStore.openEditor(editTarget, 'popover')
			await flushPromises()

			await uiStore.closeEditor()
			await flushPromises()

			expect(instanceStore.resetCalendarObjectInstanceObjectIdAndRecurrenceId).toHaveBeenCalledOnce()
			expect(wrapper.findComponent({ name: 'EditSimple' }).exists()).toBe(false)
		})

		it('tells the popover whether it is shown in a widget', async () => {
			const uiStore = useUiStore()
			uiStore.setHost('widget')
			const wrapper = mount(EditorController)

			await uiStore.openEditor(editTarget)
			await flushPromises()

			expect(wrapper.findComponent({ name: 'EditSimple' }).props('isWidget')).toBe(true)
		})
	})

	describe('leaving the editor', () => {
		it.each([
			[true, true],
			[false, false],
		])('saves the changes when another event is opened, saved: %s', async (saved, allowed) => {
			save.mockResolvedValue(saved)
			const { uiStore, canLeave } = mountController()
			await uiStore.openEditor(editTarget, 'popover')
			await flushPromises()

			await expect(canLeave({ kind: 'popover', target: otherEditTarget })).resolves.toBe(allowed)
			expect(save).toHaveBeenCalledOnce()
		})

		it('does not leave the editor when saving fails', async () => {
			save.mockRejectedValue(new Error('Failed'))
			const { uiStore, canLeave } = mountController()
			await uiStore.openEditor(editTarget, 'popover')
			await flushPromises()

			await expect(canLeave(null)).resolves.toBe(false)
		})

		it('does not save when the same event stays open in the full editor', async () => {
			const { uiStore, canLeave } = mountController()
			await uiStore.openEditor(editTarget, 'popover')
			await flushPromises()

			await expect(canLeave({ kind: 'full', target: { ...editTarget } })).resolves.toBe(true)
			expect(save).not.toHaveBeenCalled()
		})

		it('does not save when the changes were already handled', async () => {
			const { wrapper, uiStore, canLeave } = mountController()
			await uiStore.openEditor(editTarget, 'popover')
			await flushPromises()
			wrapper.findComponent({ name: 'EditSimple' }).vm.requiresActionOnRouteLeave = false

			await expect(canLeave(null)).resolves.toBe(true)
			expect(save).not.toHaveBeenCalled()
		})

		it('discards a new event when an existing event is opened', async () => {
			const { uiStore, canLeave } = mountController()
			await uiStore.openEditor(newTarget, 'popover')
			await flushPromises()

			await expect(canLeave({ kind: 'popover', target: editTarget })).resolves.toBe(true)
			expect(save).not.toHaveBeenCalled()
		})

		it('saves a new event when the editor is closed', async () => {
			save.mockResolvedValue(true)
			const { uiStore, canLeave } = mountController()
			await uiStore.openEditor(newTarget, 'popover')
			await flushPromises()

			await expect(canLeave(null)).resolves.toBe(true)
			expect(save).toHaveBeenCalledOnce()
		})

		it('stops guarding once unmounted', () => {
			const { wrapper, uiStore } = mountController()
			const setEditorLeaveGuard = vi.mocked(uiStore.setEditorLeaveGuard)

			wrapper.unmount()

			expect(setEditorLeaveGuard).toHaveBeenLastCalledWith(null)
		})
	})
})
