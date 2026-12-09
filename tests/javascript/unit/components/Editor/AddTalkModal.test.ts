/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { showError, showSuccess } from '@nextcloud/dialogs'
import { NcButton, NcFormBoxButton, NcListItem } from '@nextcloud/vue'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import AddTalkModal from '@/components/Editor/AddTalkModal.vue'
import { addParticipantAsModerator, createRoom, generateRoomUrl, listRooms } from '@/services/talkService'
import useCalendarObjectInstanceStore from '@/store/calendarObjectInstance.js'

const capabilities = vi.hoisted(() => ({ canCreate: true }))

vi.mock('@nextcloud/initial-state', async (importOriginal) => {
	const original = await importOriginal<{ loadState: (app: string, key: string, fallback?: unknown) => unknown }>()
	return {
		...original,
		loadState: (app: string, key: string, fallback?: unknown) => {
			if (app === 'core' && key === 'capabilities') {
				return { spreed: { config: { conversations: { 'can-create': capabilities.canCreate } } } }
			}
			return original.loadState(app, key, fallback)
		},
	}
})
vi.mock('@nextcloud/dialogs', () => ({
	showError: vi.fn(),
	showSuccess: vi.fn(),
}))
vi.mock('@/services/talkService', () => ({
	listRooms: vi.fn(),
	createRoom: vi.fn(),
	addParticipantAsModerator: vi.fn(),
	generateRoomUrl: vi.fn((room: { token: string }) => `https://nc.example/call/${room.token}`),
}))

/**
 * Create a conversation
 *
 * @param token Token of the conversation
 * @param props Properties to override
 */
function getRoom(token: string, props = {}) {
	return {
		id: token.length,
		token,
		displayName: `Room ${token}`,
		type: 2,
		participantType: 1,
		objectType: '',
		lastActivity: 0,
		...props,
	}
}

describe('components/Editor/AddTalkModal', () => {
	let eventComponent: {
		addConference: ReturnType<typeof vi.fn>
		getConferenceList: ReturnType<typeof vi.fn>
		deleteProperty: ReturnType<typeof vi.fn>
	}
	let store: ReturnType<typeof useCalendarObjectInstanceStore>

	/**
	 * Mounts the modal with its content rendered inline
	 *
	 * @param props Props to override
	 */
	function mountModal(props = {}) {
		return mount(AddTalkModal, {
			props,
			global: {
				stubs: {
					NcModal: { name: 'NcModal', template: '<div><slot /></div>', emits: ['close'] },
				},
			},
		})
	}

	/**
	 * The button with the given label
	 *
	 * @param wrapper The mounted modal
	 * @param label Label of the button
	 */
	function findButton(wrapper: ReturnType<typeof mountModal>, label: string) {
		return wrapper.findAllComponents(NcButton).find((button) => button.text() === label)!
	}

	/**
	 * Click the button to create a conversation
	 *
	 * @param wrapper The mounted modal
	 * @param type Type of the conversation
	 */
	async function clickCreate(wrapper: ReturnType<typeof mountModal>, type: 'public' | 'private') {
		const label = `Create ${type} conversation`
		wrapper.findAllComponents(NcFormBoxButton).find((button) => button.text() === label)!.vm.$emit('click')
		await flushPromises()
	}

	beforeEach(() => {
		capabilities.canCreate = true
		setActivePinia(createPinia())
		eventComponent = {
			addConference: vi.fn(),
			getConferenceList: vi.fn(() => ['old-conference']),
			deleteProperty: vi.fn(),
		}
		store = useCalendarObjectInstanceStore()
		store.calendarObjectInstance = { eventComponent, location: '', description: '', title: 'Team meeting' }
		vi.mocked(listRooms).mockReset().mockResolvedValue([])
		vi.mocked(createRoom).mockReset().mockResolvedValue(getRoom('new'))
		vi.mocked(addParticipantAsModerator).mockReset().mockResolvedValue(undefined)
		vi.mocked(generateRoomUrl).mockClear()
		vi.mocked(showError).mockClear()
		vi.mocked(showSuccess).mockClear()
	})

	it('lists the conversations the user moderates, most recently active first', async () => {
		vi.mocked(listRooms).mockResolvedValue([
			getRoom('group', { lastActivity: 1 }),
			getRoom('public', { type: 3, participantType: 2, lastActivity: 3 }),
			getRoom('member', { participantType: 3 }),
			getRoom('one-to-one', { type: 1 }),
			getRoom('verification', { type: 3, objectType: 'share:password' }),
			getRoom('other-event', { objectType: 'event' }),
			getRoom('recent', { lastActivity: 2 }),
		])

		const wrapper = mountModal()
		await flushPromises()

		expect(wrapper.findAllComponents(NcListItem).map((item) => item.props('name'))).toEqual(['Room public', 'Room recent', 'Room group'])
	})

	it('tells when there is no conversation', async () => {
		const wrapper = mountModal()
		expect(wrapper.text()).toContain('Fetching Talk rooms…')

		await flushPromises()
		expect(wrapper.text()).toContain('No Talk room available')
	})

	it('tells when the conversations cannot be loaded', async () => {
		vi.mocked(listRooms).mockRejectedValue(new Error('network'))

		const wrapper = mountModal()
		await flushPromises()

		expect(showError).toHaveBeenCalledWith('Error fetching Talk conversations.')
		expect(wrapper.text()).toContain('No Talk room available')
	})

	it('adds the selected conversation as conference and location', async () => {
		vi.mocked(listRooms).mockResolvedValue([getRoom('abc')])
		const wrapper = mountModal()
		await flushPromises()
		expect(findButton(wrapper, 'Select conversation').props('disabled')).toBe(true)

		await wrapper.findComponent(NcListItem).vm.$emit('click')
		await findButton(wrapper, 'Select conversation').trigger('click')

		expect(eventComponent.deleteProperty).toHaveBeenCalledWith('old-conference')
		expect(eventComponent.addConference).toHaveBeenCalledWith('https://nc.example/call/abc', 'Nextcloud Talk', ['AUDIO', 'VIDEO', 'CHAT'])
		expect(wrapper.emitted('updateLocation')).toEqual([['https://nc.example/call/abc']])
		expect(wrapper.emitted('updateDescription')).toBeUndefined()
		expect(showSuccess).toHaveBeenCalledWith('Successfully added Talk conversation link to location.')
		expect(wrapper.emitted('close')).toHaveLength(1)
	})

	it('appends the link to the description when the event has a location', async () => {
		store.calendarObjectInstance.location = 'Office'
		store.calendarObjectInstance.description = 'Agenda'
		vi.mocked(listRooms).mockResolvedValue([getRoom('abc')])
		const wrapper = mountModal()
		await flushPromises()

		await wrapper.findComponent(NcListItem).vm.$emit('click')
		await findButton(wrapper, 'Select conversation').trigger('click')

		expect(wrapper.emitted('updateLocation')).toBeUndefined()
		expect(wrapper.emitted('updateDescription')).toEqual([['Agenda\r\n\r\nhttps://nc.example/call/abc']])
		expect(showSuccess).toHaveBeenCalledWith('Successfully added Talk conversation link to description.')
	})

	it('uses the link as description when the event has a location but no description', async () => {
		store.calendarObjectInstance.location = 'Office'
		vi.mocked(listRooms).mockResolvedValue([getRoom('abc')])
		const wrapper = mountModal()
		await flushPromises()

		await wrapper.findComponent(NcListItem).vm.$emit('click')
		await findButton(wrapper, 'Select conversation').trigger('click')

		expect(wrapper.emitted('updateDescription')).toEqual([['https://nc.example/call/abc']])
	})

	it('refuses a conversation without a link', async () => {
		vi.mocked(generateRoomUrl).mockReturnValueOnce('')
		vi.mocked(listRooms).mockResolvedValue([getRoom('abc')])
		const wrapper = mountModal()
		await flushPromises()

		await wrapper.findComponent(NcListItem).vm.$emit('click')
		await findButton(wrapper, 'Select conversation').trigger('click')

		expect(showError).toHaveBeenCalledWith('Conversation does not have a valid URL.')
		expect(eventComponent.addConference).not.toHaveBeenCalled()
		expect(wrapper.emitted('close')).toHaveLength(1)
	})

	it.each([
		['public', 3],
		['private', 2],
	] as const)('creates a %s conversation for the event', async (type, roomType) => {
		store.calendarObjectInstance.description = 'Agenda'
		store.calendarObjectInstance.location = null
		const wrapper = mountModal()
		await flushPromises()

		await clickCreate(wrapper, type)

		expect(createRoom).toHaveBeenCalledWith({
			roomType,
			roomName: 'Team meeting',
			objectType: 'event',
			objectId: expect.stringMatching(/^[0-9a-f]{32}$/),
			description: 'Agenda',
		})
		expect(addParticipantAsModerator).not.toHaveBeenCalled()
		expect(wrapper.emitted('updateLocation')).toEqual([['https://nc.example/call/new']])
		expect(wrapper.emitted('close')).toHaveLength(1)
	})

	it('disables creating conversations while one is created', async () => {
		let resolveCreate: (room: ReturnType<typeof getRoom>) => void = () => {}
		vi.mocked(createRoom).mockReturnValue(new Promise((resolve) => {
			resolveCreate = resolve
		}))
		const wrapper = mountModal()
		await flushPromises()

		await clickCreate(wrapper, 'public')
		expect(wrapper.findAllComponents(NcFormBoxButton).map((button) => button.props('disabled'))).toEqual([true, true])

		resolveCreate(getRoom('new'))
		await flushPromises()
		expect(wrapper.findAllComponents(NcFormBoxButton).map((button) => button.props('disabled'))).toEqual([false, false])
	})

	it('names a new conversation for an event without title', async () => {
		store.calendarObjectInstance.title = ''
		const wrapper = mountModal()
		await flushPromises()

		await clickCreate(wrapper, 'public')

		expect(createRoom).toHaveBeenCalledWith(expect.objectContaining({ roomName: 'Talk conversation for event', description: '' }))
	})

	it('makes the delegator a moderator of a new conversation', async () => {
		vi.mocked(addParticipantAsModerator).mockRejectedValue(new Error('forbidden'))
		const wrapper = mountModal({ delegatorUserId: 'carol' })
		await flushPromises()

		await clickCreate(wrapper, 'public')

		expect(addParticipantAsModerator).toHaveBeenCalledWith('new', 'carol')
		expect(wrapper.emitted('updateLocation')).toHaveLength(1)
	})

	it('tells when a conversation cannot be created', async () => {
		vi.mocked(createRoom).mockResolvedValue({ token: '' })
		const wrapper = mountModal()
		await flushPromises()

		await clickCreate(wrapper, 'public')

		expect(showError).toHaveBeenCalledWith('Error creating Talk conversation')
		expect(wrapper.emitted('close')).toBeUndefined()
		expect(wrapper.findAllComponents(NcFormBoxButton).map((button) => button.props('disabled'))).toEqual([false, false])
	})

	it('only offers to create conversations when the user may', async () => {
		capabilities.canCreate = false

		const wrapper = mountModal()
		await flushPromises()

		expect(wrapper.findAllComponents(NcFormBoxButton)).toHaveLength(0)
	})

	it('emits close', () => {
		const wrapper = mountModal()

		wrapper.findComponent({ name: 'NcModal' }).vm.$emit('close')

		expect(wrapper.emitted('close')).toHaveLength(1)
	})
})
