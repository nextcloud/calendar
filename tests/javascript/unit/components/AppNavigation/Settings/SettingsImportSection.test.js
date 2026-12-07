/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { showError } from '@nextcloud/dialogs'
import { translate, translatePlural } from '@nextcloud/l10n'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import SettingsImportSection from '@/components/AppNavigation/Settings/SettingsImportSection.vue'
import { readFileAsText } from '@/services/readFileAsTextService.js'
import useImportFilesStore from '@/store/importFiles.js'
import useImportStateStore from '@/store/importState.js'

vi.mock('@nextcloud/dialogs', () => ({
	showError: vi.fn(),
	showSuccess: vi.fn(),
	showWarning: vi.fn(),
}))

vi.mock('@/services/readFileAsTextService.js', () => ({
	readFileAsText: vi.fn(),
}))

const VALID_ICS = [
	'BEGIN:VCALENDAR',
	'VERSION:2.0',
	'PRODID:-//test//EN',
	'BEGIN:VEVENT',
	'UID:event-1',
	'DTSTAMP:20260101T000000Z',
	'DTSTART:20260102T100000Z',
	'DTEND:20260102T110000Z',
	'SUMMARY:Test',
	'END:VEVENT',
	'END:VCALENDAR',
].join('\r\n')

/**
 * @param {string[]} names File names to select
 */
function selection(names) {
	return {
		target: {
			files: names.map((name) => ({
				name,
				type: 'text/calendar',
				size: 1,
				lastModified: 1,
			})),
		},
	}
}

/**
 * @return {object} Mounted component
 */
function mountSection() {
	return mount(SettingsImportSection, {
		props: { isDisabled: false },
		global: {
			mocks: { $t: translate, $n: translatePlural },
			stubs: { ImportScreen: true },
		},
	})
}

describe('components/AppNavigation/Settings/SettingsImportSection', () => {
	beforeEach(() => {
		setActivePinia(createPinia())
		vi.clearAllMocks()
	})

	it('reports an unreadable entry and returns to idle', async () => {
		readFileAsText.mockRejectedValue(new DOMException('unreadable', 'NotReadableError'))
		const wrapper = mountSection()
		const importStateStore = useImportStateStore()
		const setInputValue = vi.spyOn(wrapper.vm.$refs.importInput, 'value', 'set')

		await expect(wrapper.vm.processFiles(selection(['dir.ical']))).resolves.toBeUndefined()

		expect(showError.mock.calls[0][0]).toContain('dir.ical')
		expect(showError).toHaveBeenLastCalledWith('No valid files found, aborting import')
		expect(importStateStore.stage).toBe('default')
		expect(setInputValue).toHaveBeenCalledWith('')
	})

	it('keeps importing the readable entries when another one is unreadable', async () => {
		readFileAsText
			.mockRejectedValueOnce(new DOMException('unreadable', 'NotReadableError'))
			.mockResolvedValueOnce(VALID_ICS)
		const wrapper = mountSection()
		const importFilesStore = useImportFilesStore()
		const importStateStore = useImportStateStore()

		await expect(wrapper.vm.processFiles(selection(['dir.ical', 'file.ics']))).resolves.toBeUndefined()

		expect(showError).toHaveBeenCalledTimes(1)
		expect(showError.mock.calls[0][0]).toContain('dir.ical')
		expect(importFilesStore.importFiles).toHaveLength(1)
		expect(importFilesStore.importFiles[0].name).toBe('file.ics')
		expect(importStateStore.stage).toBe('awaitingUserSelect')
	})

	it('selects a readable file without errors', async () => {
		readFileAsText.mockResolvedValue(VALID_ICS)
		const wrapper = mountSection()
		const importFilesStore = useImportFilesStore()
		const importStateStore = useImportStateStore()

		await wrapper.vm.processFiles(selection(['file.ics']))

		expect(showError).not.toHaveBeenCalled()
		expect(importFilesStore.importFiles).toHaveLength(1)
		expect(importStateStore.stage).toBe('awaitingUserSelect')
	})
})
