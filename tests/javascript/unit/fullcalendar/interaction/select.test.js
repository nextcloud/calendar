/**
 * SPDX-FileCopyrightText: 2019 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
import { createPinia, setActivePinia } from 'pinia'
import select from '@/fullcalendar/interaction/select.js'
import useSettingsStore from '@/store/settings.js'
import useUiStore from '@/store/ui.ts'

const start = new Date(Date.UTC(2019, 0, 1, 0, 0, 0, 0))
const end = new Date(Date.UTC(2019, 0, 2, 0, 0, 0, 0))
const target = { mode: 'new', allDay: true, start: 1546300800, end: 1546387200 }

describe('fullcalendar/select test suite', () => {
	beforeEach(() => {
		setActivePinia(createPinia())
	})

	it.each([
		[false, { innerWidth: 1920, innerHeight: 1080 }, 'popover'],
		[true, { innerWidth: 1920, innerHeight: 1080 }, 'full'],
		// The same size opens the full editor when clicking an existing event
		[false, { innerWidth: 600, innerHeight: 1080 }, 'full'],
		[false, { innerWidth: 1920, innerHeight: 400 }, 'full'],
	])('should open the new event editor (skip popover: %s, %j): %s', (skipPopover, window, kind) => {
		useSettingsStore().skipPopover = skipPopover

		select(window)({ start, end, allDay: true })

		expect(useUiStore().editor).toEqual({ kind, target })
	})

	it('should keep the open new event editor when selecting another time range', () => {
		useSettingsStore().skipPopover = false
		const uiStore = useUiStore()
		uiStore.editor = { kind: 'full', target: { mode: 'new', allDay: false, start: 1546297200, end: 1546300800 } }

		select({ innerWidth: 1920, innerHeight: 1080 })({ start, end, allDay: true })

		expect(uiStore.editor).toEqual({ kind: 'full', target })
	})
})
