/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { showError } from '@nextcloud/dialogs'
import { translate, translatePlural } from '@nextcloud/l10n'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import SettingsImportSection from '@/components/AppNavigation/Settings/SettingsImportSection.vue'
import { isStreamImportSupported } from '@/services/importService.ts'
import { readFileAsText } from '@/services/readFileAsTextService.js'
import useImportStore from '@/store/import.ts'

vi.mock('@nextcloud/dialogs', () => ({
	showError: vi.fn(),
	showSuccess: vi.fn(),
	showWarning: vi.fn(),
}))

vi.mock('@/services/readFileAsTextService.js', () => ({
	readFileAsText: vi.fn(),
}))

vi.mock('@/services/importService.ts', () => ({
	isStreamImportSupported: vi.fn(),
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
		isStreamImportSupported.mockReturnValue(false)
	})

	it('reports an unreadable entry and returns to idle', async () => {
		readFileAsText.mockRejectedValue(new DOMException('unreadable', 'NotReadableError'))
		const wrapper = mountSection()
		const importStore = useImportStore()
		const setInputValue = vi.spyOn(wrapper.vm.$refs.importInput, 'value', 'set')

		await expect(wrapper.vm.processFiles(selection(['dir.ical']))).resolves.toBeUndefined()

		expect(showError.mock.calls[0][0]).toContain('dir.ical')
		expect(showError).toHaveBeenLastCalledWith('No valid files found, aborting import')
		expect(importStore.stage).toBe('idle')
		expect(setInputValue).toHaveBeenCalledWith('')
	})

	it('keeps importing the readable entries when another one is unreadable', async () => {
		readFileAsText
			.mockRejectedValueOnce(new DOMException('unreadable', 'NotReadableError'))
			.mockResolvedValueOnce(VALID_ICS)
		const wrapper = mountSection()
		const importStore = useImportStore()

		await expect(wrapper.vm.processFiles(selection(['dir.ical', 'file.ics']))).resolves.toBeUndefined()

		expect(showError).toHaveBeenCalledTimes(1)
		expect(showError.mock.calls[0][0]).toContain('dir.ical')
		expect(importStore.files).toHaveLength(1)
		expect(importStore.files[0].file.name).toBe('file.ics')
		expect(importStore.stage).toBe('selecting')
	})

	it('reports a file of unsupported type and keeps importing the others', async () => {
		readFileAsText.mockResolvedValue(VALID_ICS)
		const wrapper = mountSection()
		const importStore = useImportStore()
		const event = selection(['events.csv', 'file.ics'])
		event.target.files[0].type = 'text/csv'

		await expect(wrapper.vm.processFiles(event)).resolves.toBeUndefined()

		expect(showError).toHaveBeenCalledTimes(1)
		expect(showError.mock.calls[0][0]).toContain('events.csv')
		expect(importStore.files).toHaveLength(1)
		expect(importStore.files[0].file.name).toBe('file.ics')
		expect(importStore.stage).toBe('selecting')
	})

	it('selects a readable file without errors', async () => {
		readFileAsText.mockResolvedValue(VALID_ICS)
		const wrapper = mountSection()
		const importStore = useImportStore()

		await wrapper.vm.processFiles(selection(['file.ics']))

		expect(showError).not.toHaveBeenCalled()
		expect(importStore.files).toHaveLength(1)
		expect(importStore.stage).toBe('selecting')
	})

	describe('with the OCS import endpoint', () => {
		beforeEach(() => {
			isStreamImportSupported.mockReturnValue(true)
		})

		it('adds a jCal file with its summary and without a parser', async () => {
			readFileAsText.mockResolvedValue(JSON.stringify(['vcalendar', [['x-wr-calname', {}, 'text', 'Work']], [['vtodo', [], []]]]))
			const wrapper = mountSection()
			const importStore = useImportStore()
			const event = selection(['tasks.json'])
			event.target.files[0].type = 'application/json'

			await wrapper.vm.processFiles(event)

			expect(showError).not.toHaveBeenCalled()
			expect(importStore.files).toHaveLength(1)
			expect(importStore.files[0].options.format).toBe('jcal')
			expect(importStore.files[0].file.parser).toBeNull()
			expect(importStore.files[0].file.summary).toEqual({
				name: 'Work',
				color: null,
				containsVEvents: false,
				containsVTodos: true,
				containsVJournals: false,
			})
			expect(importStore.stage).toBe('selecting')
		})

		it('reports a file that is not a calendar and returns to idle', async () => {
			readFileAsText.mockResolvedValue('id,title\n1,foo')
			const wrapper = mountSection()
			const importStore = useImportStore()
			const event = selection(['events.csv'])
			event.target.files[0].type = 'text/csv'

			await expect(wrapper.vm.processFiles(event)).resolves.toBeUndefined()

			expect(showError.mock.calls[0][0]).toContain('events.csv')
			expect(showError).toHaveBeenLastCalledWith('No valid files found, aborting import')
			expect(importStore.stage).toBe('idle')
		})
	})
})
