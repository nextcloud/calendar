/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import type { VueWrapper } from '@vue/test-utils'

import { getFilePickerBuilder, showError } from '@nextcloud/dialogs'
import { NcActionButton, NcChip, NcListItem } from '@nextcloud/vue'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { parseXML } from 'webdav'
import AttachmentsList from '@/components/Editor/Attachments/AttachmentsList.vue'
import { getFileInfo, uploadLocalAttachment } from '@/services/attachmentService.js'
import useCalendarObjectInstanceStore from '@/store/calendarObjectInstance.js'
import usePrincipalsStore from '@/store/principals.js'
import useSettingsStore from '@/store/settings.js'

const picker = vi.hoisted(() => ({ pick: vi.fn() }))

vi.mock('@nextcloud/dialogs', () => {
	const builder = {
		setMultiSelect: () => builder,
		allowDirectories: () => builder,
		addButton: () => builder,
		build: () => picker,
	}
	return {
		getFilePickerBuilder: vi.fn(() => builder),
		showError: vi.fn(),
	}
})
vi.mock('webdav', () => ({
	parseXML: vi.fn(),
}))
vi.mock('@/services/attachmentService.js', () => ({
	getFileInfo: vi.fn(),
	uploadLocalAttachment: vi.fn(),
}))

describe('components/Editor/Attachments/AttachmentsList', () => {
	let store: ReturnType<typeof useCalendarObjectInstanceStore>
	let settingsStore: ReturnType<typeof useSettingsStore>
	const currentUserDav = { userId: 'me' }

	/**
	 * Mounts the list with its menus rendered inline
	 *
	 * @param props Props to override
	 */
	function mountList(props = {}) {
		return mount(AttachmentsList, {
			props: {
				isReadOnly: false,
				...props,
			},
			global: {
				stubs: {
					NcActions: { template: '<div><slot /></div>' },
					NcDialog: {
						name: 'NcDialog',
						props: ['name', 'buttons', 'open'],
						emits: ['update:open'],
						template: '<div class="dialog"><slot /></div>',
					},
				},
			},
		})
	}

	/**
	 * The menu entry with the given label
	 *
	 * @param wrapper The mounted list, or a part of it
	 * @param label Label of the entry
	 */
	function findAction(wrapper: Pick<VueWrapper, 'findAllComponents'>, label: string) {
		return wrapper.findAllComponents(NcActionButton).find((button) => button.text() === label)
	}

	beforeEach(() => {
		setActivePinia(createPinia())
		store = useCalendarObjectInstanceStore()
		store.calendarObjectInstance = {
			attachments: [
				{ fileName: '/Documents/agenda.pdf', uri: '/f/12', path: '/agenda.pdf', formatType: 'application/pdf', xNcHasPreview: true, xNcFileId: 12 },
				{ fileName: '/Photos', uri: 'https://example.com/photos', path: '/Photos', formatType: null, xNcHasPreview: false },
			],
		}
		const principalsStore = usePrincipalsStore()
		principalsStore.principalsById = { me: { id: 'me', dav: currentUserDav } }
		principalsStore.currentUserPrincipal = 'me'
		settingsStore = useSettingsStore()

		vi.stubGlobal('OC', { MimeType: { getIconUrl: (mime: string) => `/icons/${mime}.svg` } })
		vi.mocked(showError).mockClear()
		picker.pick.mockReset()
		vi.mocked(getFileInfo).mockReset().mockResolvedValue('<xml />')
		vi.mocked(parseXML).mockReset().mockImplementation(async () => ({
			multistatus: { response: [{ propstat: { prop: { fileid: 42, 'has-preview': false } } }] },
		}))
		vi.mocked(uploadLocalAttachment).mockReset()
	})

	afterEach(() => {
		vi.unstubAllGlobals()
	})

	it('lists the attachments with their previews', () => {
		const wrapper = mountList()

		expect(wrapper.find('.attachments-summary-inner-label').text()).toBe('2 attachments')
		const items = wrapper.findAllComponents(NcListItem)
		expect(items.map((item) => item.props('name'))).toEqual(['agenda.pdf', 'Photos'])
		expect(items.map((item) => item.find('img').attributes('src'))).toEqual([
			expect.stringContaining('/core/preview?fileId=12&x=100&y=100&a=0'),
			'/icons/folder.svg',
		])
	})

	it('shows the type icon of an attachment without preview', () => {
		store.calendarObjectInstance.attachments = [{ fileName: '/notes.txt', uri: '/f/1', path: '/notes.txt', formatType: 'text/plain', xNcHasPreview: false }]

		expect(mountList().find('img').attributes('src')).toBe('/icons/text/plain.svg')
	})

	it('tells when there are no attachments', () => {
		store.calendarObjectInstance.attachments = []

		const wrapper = mountList()

		expect(wrapper.find('.attachments-summary-inner-label').text()).toBe('No attachments')
		expect(wrapper.find('.attachments-list').exists()).toBe(false)
	})

	it('removes an attachment', () => {
		const deleteAttachment = vi.spyOn(store, 'deleteAttachment').mockImplementation(() => {})
		const wrapper = mountList()

		findAction(wrapper.findAllComponents(NcListItem)[1], 'Delete file')!.vm.$emit('click')

		expect(deleteAttachment).toHaveBeenCalledWith({ attachment: store.calendarObjectInstance.attachments[1] })
	})

	it('offers no changes to a read-only event', () => {
		const wrapper = mountList({ isReadOnly: true })

		expect(wrapper.findAllComponents(NcActionButton)).toHaveLength(0)
	})

	it('attaches a file picked from Files', async () => {
		const addAttachmentWithProperty = vi.spyOn(store, 'addAttachmentWithProperty').mockImplementation(() => {})
		picker.pick.mockResolvedValue('/Documents/report.pdf')
		const wrapper = mountList()

		findAction(wrapper, 'Add from Files')!.vm.$emit('click')
		await flushPromises()

		expect(getFilePickerBuilder).toHaveBeenCalledWith('Choose a file to add as attachment')
		expect(getFileInfo).toHaveBeenCalledWith('/Documents/report.pdf', 'me')
		expect(addAttachmentWithProperty).toHaveBeenCalledWith({
			calendarObjectInstance: store.calendarObjectInstance,
			sharedData: expect.objectContaining({
				fileid: 42,
				fileName: '/Documents/report.pdf',
				url: expect.stringContaining('/f/42'),
				value: expect.stringContaining('/f/42'),
			}),
		})
	})

	it('refuses to attach a file twice', async () => {
		const addAttachmentWithProperty = vi.spyOn(store, 'addAttachmentWithProperty').mockImplementation(() => {})
		picker.pick.mockResolvedValue('/Documents/agenda.pdf')
		const wrapper = mountList()

		findAction(wrapper, 'Add from Files')!.vm.$emit('click')
		await flushPromises()

		expect(showError).toHaveBeenCalledWith('Attachment agenda.pdf already exist!')
		expect(getFileInfo).not.toHaveBeenCalled()
		expect(addAttachmentWithProperty).not.toHaveBeenCalled()
	})

	it('uploads files from the device and attaches them', async () => {
		const addAttachmentWithProperty = vi.spyOn(store, 'addAttachmentWithProperty').mockImplementation(() => {})
		vi.spyOn(settingsStore, 'createAttachmentsFolder').mockResolvedValue('/Calendar/')
		vi.mocked(uploadLocalAttachment).mockResolvedValue([{ path: '/photo.jpg' }, { path: '/notes.txt' }])
		const wrapper = mountList()
		const input = wrapper.find('input[type="file"]')
		const files = [new File(['a'], 'photo.jpg'), new File(['b'], 'notes.txt')]
		Object.defineProperty(input.element, 'files', { value: files })
		const setValue = vi.fn()
		Object.defineProperty(input.element, 'value', { set: setValue, get: () => '' })
		const click = vi.spyOn(input.element as HTMLInputElement, 'click')

		findAction(wrapper, 'Upload from device')!.vm.$emit('click')
		expect(click).toHaveBeenCalled()

		await input.trigger('change')
		await flushPromises()

		expect(uploadLocalAttachment).toHaveBeenCalledWith('/Calendar/', files, currentUserDav, store.calendarObjectInstance.attachments)
		expect(getFileInfo).toHaveBeenCalledWith('/Calendar/photo.jpg', 'me')
		expect(getFileInfo).toHaveBeenCalledWith('/Calendar/notes.txt', 'me')
		expect(addAttachmentWithProperty).toHaveBeenCalledTimes(2)
		expect(addAttachmentWithProperty.mock.calls.map(([{ sharedData }]) => sharedData.fileName)).toEqual(['/Calendar/photo.jpg', '/Calendar/notes.txt'])
		expect(setValue).toHaveBeenCalledWith('')
	})

	it('tells when files cannot be uploaded', async () => {
		vi.spyOn(settingsStore, 'createAttachmentsFolder').mockRejectedValue(new Error('quota'))
		const wrapper = mountList()

		await wrapper.find('input[type="file"]').trigger('change')
		await flushPromises()

		expect(showError).toHaveBeenCalledWith('Could not upload attachment(s)')
	})

	it('asks before opening an attachment of this instance', async () => {
		const open = vi.spyOn(window, 'open').mockImplementation(() => null)
		const wrapper = mountList()

		await wrapper.findAllComponents(NcListItem)[0].vm.$emit('click')

		const dialog = wrapper.findComponent({ name: 'NcDialog' })
		expect(dialog.text()).toBe(`You are about to navigate to ${window.location.origin}/f/12. Are you sure to proceed?`)
		expect(open).not.toHaveBeenCalled()

		dialog.props('buttons')[1].callback()
		expect(open).toHaveBeenCalledWith(`${window.location.origin}/f/12`, '_blank', 'noopener noreferrer')
	})

	it('names the host of an external attachment', async () => {
		const wrapper = mountList()

		await wrapper.findAllComponents(NcListItem)[1].vm.$emit('click')

		expect(wrapper.findComponent({ name: 'NcDialog' }).text())
			.toBe('You are about to navigate to example.com. Are you sure to proceed? Link: https://example.com/photos')
	})

	it('closes the confirmation when cancelled', async () => {
		const wrapper = mountList()
		await wrapper.findAllComponents(NcListItem)[1].vm.$emit('click')

		wrapper.findComponent({ name: 'NcDialog' }).props('buttons')[0].callback()
		await flushPromises()

		expect(wrapper.findComponent({ name: 'NcDialog' }).exists()).toBe(false)
	})

	it('refuses to open an invalid link', async () => {
		store.calendarObjectInstance.attachments = [{ fileName: '/bad', uri: 'http://[invalid', path: '/bad' }]
		const wrapper = mountList()

		await wrapper.findComponent(NcListItem).vm.$emit('click')

		expect(wrapper.findComponent({ name: 'NcDialog' }).exists()).toBe(false)
	})

	it('shows the attachments as chips when compact', async () => {
		const deleteAttachment = vi.spyOn(store, 'deleteAttachment').mockImplementation(() => {})
		const wrapper = mountList({ compact: true })

		const chips = wrapper.findAllComponents(NcChip)
		expect(chips.map((chip) => chip.props('text'))).toEqual(['agenda.pdf', 'Photos'])
		expect(chips[0].props('noClose')).toBe(false)
		expect(wrapper.find('.attachments-summary').exists()).toBe(false)

		chips[0].vm.$emit('close')
		expect(deleteAttachment).toHaveBeenCalledWith({ attachment: store.calendarObjectInstance.attachments[0] })

		chips[1].vm.$emit('click')
		await flushPromises()
		expect(wrapper.findComponent({ name: 'NcDialog' }).exists()).toBe(true)
	})

	it('shows nothing when compact without attachments', () => {
		store.calendarObjectInstance.attachments = []

		expect(mountList({ compact: true }).find('.attachments-compact').exists()).toBe(false)
	})

	it('does not allow removing chips of a read-only event', () => {
		expect(mountList({ compact: true, isReadOnly: true }).findComponent(NcChip).props('noClose')).toBe(true)
	})
})
