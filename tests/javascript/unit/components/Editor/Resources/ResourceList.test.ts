/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import type { ResourceAttendee } from '@/types/editor/resources.ts'

import { NcButton } from '@nextcloud/vue'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import ResourceList from '@/components/Editor/Resources/ResourceList.vue'
import ResourceListItem from '@/components/Editor/Resources/ResourceListItem.vue'
import ResourceListSearch from '@/components/Editor/Resources/ResourceListSearch.vue'
import RoomSelectionModal from '@/components/Editor/Resources/RoomSelectionModal.vue'
import { getResource } from './fixtures.ts'
import { advancedPrincipalPropertySearch } from '@/services/caldavService.js'
import { checkResourceAvailability } from '@/services/freeBusyService.js'
import useCalendarObjectInstanceStore from '@/store/calendarObjectInstance.js'
import usePrincipalsStore from '@/store/principals.js'

const initialState = vi.hoisted(() => ({ resourceBookingEnabled: true }))
vi.mock('@nextcloud/initial-state', async (importOriginal) => {
	const original = await importOriginal<{ loadState: (app: string, key: string, fallback?: unknown) => unknown }>()
	return {
		...original,
		loadState: (app: string, key: string, fallback?: unknown) => {
			if (app === 'calendar' && key === 'resource_booking_enabled') {
				return initialState.resourceBookingEnabled
			}
			return original.loadState(app, key, fallback)
		},
	}
})
vi.mock('@/services/caldavService.js', () => ({
	advancedPrincipalPropertySearch: vi.fn(),
}))
vi.mock('@/services/freeBusyService.js', () => ({
	checkResourceAvailability: vi.fn(),
}))

/**
 * Create an attendee that is a person
 *
 * @param email Address of the attendee
 */
function getPerson(email: string): ResourceAttendee {
	return getResource(email, {}, 'INDIVIDUAL')
}

describe('components/Editor/Resources/ResourceList', () => {
	let store: ReturnType<typeof useCalendarObjectInstanceStore>
	let principalsStore: ReturnType<typeof usePrincipalsStore>
	let unavailableEmails: string[]

	/**
	 * Mounts the list with stubbed children
	 *
	 * @param isReadOnly Whether the event is read-only
	 */
	function mountList(isReadOnly = false) {
		return mount(ResourceList, {
			props: { isReadOnly },
			global: {
				stubs: {
					ResourceListItem: true,
					ResourceListSearch: true,
					RoomSelectionModal: true,
				},
			},
		})
	}

	/**
	 * The resources shown in the list, with their availability or whether they are a suggestion
	 *
	 * @param wrapper The mounted list
	 */
	function items(wrapper: ReturnType<typeof mountList>) {
		return wrapper.findAllComponents(ResourceListItem).map((item) => ({
			uri: item.props('resource').uri,
			availability: item.props('availability'),
			isSuggestion: item.props('isSuggestion'),
		}))
	}

	beforeEach(() => {
		vi.useFakeTimers()
		setActivePinia(createPinia())
		initialState.resourceBookingEnabled = true

		store = useCalendarObjectInstanceStore()
		store.calendarObjectInstance = {
			attendees: [],
			organizer: { uri: 'mailto:me@example.com', commonName: 'Me' },
			location: null,
			startDate: new Date('2026-01-01T10:00:00Z'),
			endDate: new Date('2026-01-01T11:00:00Z'),
			eventComponent: { startDate: 'start', endDate: 'end', location: null },
		}

		principalsStore = usePrincipalsStore()
		principalsStore.principalsById = { me: { id: 'me', emailAddress: 'me@example.com' } }
		principalsStore.currentUserPrincipal = 'me'

		vi.mocked(advancedPrincipalPropertySearch).mockReset().mockResolvedValue([])
		unavailableEmails = []
		vi.mocked(checkResourceAvailability).mockReset().mockImplementation(async (options) => {
			for (const option of options) {
				if (unavailableEmails.includes(option.email)) {
					option.isAvailable = false
				}
			}
		})
	})

	afterEach(() => {
		vi.useRealTimers()
	})

	it('is hidden without resources when resource booking is disabled', () => {
		initialState.resourceBookingEnabled = false

		expect(mountList().find('.resource-list').exists()).toBe(false)

		store.calendarObjectInstance.attendees = [getResource('room-a@example.com')]
		expect(mountList().find('.resource-list').exists()).toBe(true)
	})

	it('lists the resources of the event but not the people', () => {
		store.calendarObjectInstance.attendees = [
			getPerson('bob@example.com'),
			getResource('room-a@example.com'),
			getResource('beamer@example.com', {}, 'RESOURCE'),
		]

		const wrapper = mountList()

		expect(items(wrapper).map((item) => item.uri)).toEqual(['mailto:room-a@example.com', 'mailto:beamer@example.com'])
		expect(wrapper.findComponent(ResourceListSearch).props('alreadyInvitedEmails')).toEqual(['room-a@example.com', 'beamer@example.com'])
		expect(wrapper.findComponent(ResourceListItem).props('organizerDisplayName')).toBe('Me')
	})

	it('only offers search and room selection when the user can book resources', () => {
		principalsStore.principals = [{ id: 'room', isCalendarRoom: true }]
		const wrapper = mountList()
		expect(wrapper.findComponent(ResourceListSearch).exists()).toBe(true)
		expect(wrapper.findComponent(NcButton).exists()).toBe(true)

		expect(mountList(true).findComponent(ResourceListSearch).exists()).toBe(false)
		expect(mountList(true).findComponent(NcButton).exists()).toBe(false)

		principalsStore.principalsById.me.emailAddress = null
		expect(mountList().findComponent(ResourceListSearch).exists()).toBe(false)
	})

	it('opens and closes the room selection', async () => {
		principalsStore.principals = [{ id: 'room', isCalendarRoom: true }]
		const wrapper = mountList()

		await wrapper.findComponent(NcButton).trigger('click')
		const modal = wrapper.findComponent(RoomSelectionModal)
		expect(modal.props('roomPrincipals')).toEqual([{ id: 'room', isCalendarRoom: true }])

		modal.vm.$emit('close')
		await flushPromises()
		expect(wrapper.findComponent(RoomSelectionModal).exists()).toBe(false)
	})

	it('adds a resource and uses its address as the location', async () => {
		const addAttendee = vi.spyOn(store, 'addAttendee').mockImplementation(({ uri }) => {
			store.calendarObjectInstance.attendees.push(getResource(uri))
		})
		const changeLocation = vi.spyOn(store, 'changeLocation').mockImplementation(() => {})
		const wrapper = mountList()

		wrapper.findComponent(ResourceListSearch).vm.$emit('addResource', {
			commonName: 'Room A',
			email: 'room-a@example.com',
			calendarUserType: 'ROOM',
			displayName: 'Room A',
			isAvailable: true,
			roomAddress: 'Main street 1',
		})

		expect(addAttendee).toHaveBeenCalledWith({
			commonName: 'Room A',
			uri: 'room-a@example.com',
			calendarUserType: 'ROOM',
			participationStatus: 'NEEDS-ACTION',
			role: 'REQ-PARTICIPANT',
			rsvp: true,
			language: undefined,
			timezoneId: undefined,
			organizer: principalsStore.principalsById.me,
		})
		expect(changeLocation).toHaveBeenCalledWith({ location: 'Main street 1' })
	})

	it('keeps the location when the event has one or several resources', () => {
		vi.spyOn(store, 'addAttendee').mockImplementation(({ uri }) => {
			store.calendarObjectInstance.attendees.push(getResource(uri))
		})
		const changeLocation = vi.spyOn(store, 'changeLocation').mockImplementation(() => {})
		store.calendarObjectInstance.attendees = [getResource('room-a@example.com')]
		const wrapper = mountList()

		wrapper.findComponent(ResourceListSearch).vm.$emit('addResource', { email: 'room-b@example.com', roomAddress: 'Main street 2' })
		expect(changeLocation).not.toHaveBeenCalled()

		store.calendarObjectInstance.attendees = []
		store.calendarObjectInstance.location = 'Office'
		wrapper.findComponent(ResourceListSearch).vm.$emit('addResource', { email: 'room-b@example.com', roomAddress: 'Main street 2' })
		expect(changeLocation).not.toHaveBeenCalled()
	})

	it('removes a resource', () => {
		const removeAttendee = vi.spyOn(store, 'removeAttendee').mockImplementation(() => {})
		const resource = getResource('room-a@example.com')
		store.calendarObjectInstance.attendees = [resource]
		const wrapper = mountList()

		wrapper.findComponent(ResourceListItem).vm.$emit('removeResource', resource)

		expect(removeAttendee).toHaveBeenCalledWith({ attendee: resource })
	})

	it('suggests up to three available rooms that seat all attendees', async () => {
		store.calendarObjectInstance.attendees = [getPerson('bob@example.com'), getPerson('carol@example.com')]
		vi.mocked(advancedPrincipalPropertySearch).mockResolvedValue([
			{ displayname: 'Room A', email: 'room-a@example.com', calendarUserType: 'ROOM' },
			{ displayname: 'Booked', email: 'booked@example.com', calendarUserType: 'ROOM' },
			{ displayname: 'Room B', email: 'room-b@example.com', calendarUserType: 'ROOM' },
			{ displayname: 'Room C', email: 'room-c@example.com', calendarUserType: 'ROOM' },
			{ displayname: 'Room D', email: 'room-d@example.com', calendarUserType: 'ROOM' },
		])
		unavailableEmails = ['booked@example.com']

		const wrapper = mountList()
		await flushPromises()

		expect(advancedPrincipalPropertySearch).toHaveBeenCalledWith({ capacity: 2 })
		expect(checkResourceAvailability).toHaveBeenCalledWith(expect.any(Array), 'me@example.com', 'start', 'end')
		expect(items(wrapper)).toEqual([
			{ uri: 'room-a@example.com', availability: null, isSuggestion: true },
			{ uri: 'room-b@example.com', availability: null, isSuggestion: true },
			{ uri: 'room-c@example.com', availability: null, isSuggestion: true },
		])
	})

	it('adds a suggested room', async () => {
		vi.mocked(advancedPrincipalPropertySearch).mockResolvedValue([
			{ displayname: 'Room A', email: 'room-a@example.com', calendarUserType: 'ROOM', roomAddress: 'Main street 1' },
		])
		const addAttendee = vi.spyOn(store, 'addAttendee').mockImplementation(() => {})
		const wrapper = mountList()
		await flushPromises()

		wrapper.findComponent(ResourceListItem).vm.$emit('addSuggestion', wrapper.findComponent(ResourceListItem).props('resource'))

		expect(addAttendee).toHaveBeenCalledWith(expect.objectContaining({ commonName: 'Room A', uri: 'room-a@example.com', calendarUserType: 'ROOM' }))
	})

	it('drops the suggestions once a resource is booked', async () => {
		vi.mocked(advancedPrincipalPropertySearch).mockResolvedValue([
			{ displayname: 'Room A', email: 'room-a@example.com', calendarUserType: 'ROOM' },
		])
		const wrapper = mountList()
		await flushPromises()
		expect(items(wrapper)).toHaveLength(1)

		store.calendarObjectInstance.attendees.push(getResource('room-b@example.com'))
		await flushPromises()

		expect(items(wrapper).map((item) => item.isSuggestion)).toEqual([false])
		expect(advancedPrincipalPropertySearch).toHaveBeenCalledTimes(1)
	})

	it('suggests nothing to attendees who are not the organizer', async () => {
		store.calendarObjectInstance.organizer = { uri: 'mailto:alice@example.com', commonName: null }
		vi.mocked(advancedPrincipalPropertySearch).mockResolvedValue([
			{ displayname: 'Room A', email: 'room-a@example.com', calendarUserType: 'ROOM' },
		])

		const wrapper = mountList()
		await vi.advanceTimersByTimeAsync(700)

		expect(advancedPrincipalPropertySearch).not.toHaveBeenCalled()
		expect(checkResourceAvailability).not.toHaveBeenCalled()
		expect(items(wrapper)).toEqual([])
		expect(wrapper.findComponent(ResourceListItem).exists()).toBe(false)
	})

	it('predicts whether pending resources can be booked', async () => {
		store.calendarObjectInstance.attendees = [
			getResource('room-a@example.com'),
			getResource('booked@example.com'),
			getResource('accepted@example.com', { participationStatus: 'ACCEPTED' }),
			getResource('failed@example.com', {}, 'ROOM', '3.7'),
		]
		unavailableEmails = ['booked@example.com']
		let resolveCheck = () => {}
		vi.mocked(checkResourceAvailability).mockImplementation(async (options) => {
			await new Promise<void>((resolve) => {
				resolveCheck = resolve
			})
			for (const option of options) {
				if (unavailableEmails.includes(option.email)) {
					option.isAvailable = false
				}
			}
		})

		const wrapper = mountList()
		await vi.advanceTimersByTimeAsync(700)

		expect(items(wrapper).map((item) => item.availability)).toEqual(['checking', 'checking', null, null])

		resolveCheck()
		await flushPromises()

		expect(checkResourceAvailability).toHaveBeenCalledWith(
			[{ email: 'room-a@example.com', isAvailable: true }, { email: 'booked@example.com', isAvailable: false }],
			'me@example.com',
			'start',
			'end',
		)
		expect(items(wrapper).map((item) => item.availability)).toEqual(['available', 'unavailable', null, null])
	})

	it('keeps the last prediction when the check fails', async () => {
		store.calendarObjectInstance.attendees = [getResource('booked@example.com')]
		unavailableEmails = ['booked@example.com']
		const wrapper = mountList()
		await vi.advanceTimersByTimeAsync(700)
		expect(items(wrapper)[0].availability).toBe('unavailable')

		vi.mocked(checkResourceAvailability).mockRejectedValue(new Error('network'))
		store.calendarObjectInstance.endDate = new Date('2026-01-01T12:00:00Z')
		await vi.advanceTimersByTimeAsync(700)

		expect(checkResourceAvailability).toHaveBeenCalledTimes(2)
		expect(items(wrapper)[0].availability).toBe('unavailable')
	})

	it('checks the availability again when the event time changes', async () => {
		store.calendarObjectInstance.attendees = [getResource('room-a@example.com')]
		const wrapper = mountList()
		await vi.advanceTimersByTimeAsync(700)
		expect(items(wrapper)[0].availability).toBe('available')

		unavailableEmails = ['room-a@example.com']
		store.calendarObjectInstance.startDate = new Date('2026-01-01T09:00:00Z')
		await vi.advanceTimersByTimeAsync(700)

		expect(items(wrapper)[0].availability).toBe('unavailable')
	})

	it('ignores the result of an outdated availability check', async () => {
		store.calendarObjectInstance.attendees = [getResource('room-a@example.com')]
		const pendingChecks: (() => void)[] = []
		vi.mocked(checkResourceAvailability).mockImplementation(async (options) => {
			const isAvailable = pendingChecks.length > 0
			await new Promise<void>((resolve) => pendingChecks.push(resolve))
			options[0].isAvailable = isAvailable
		})
		const wrapper = mountList()
		await vi.advanceTimersByTimeAsync(700)
		store.calendarObjectInstance.startDate = new Date('2026-01-01T09:00:00Z')
		await vi.advanceTimersByTimeAsync(700)

		pendingChecks[1]()
		await flushPromises()
		pendingChecks[0]()
		await flushPromises()

		expect(items(wrapper)[0].availability).toBe('available')
	})

	it('treats the user as organizer of an event without organizer', async () => {
		store.calendarObjectInstance.organizer = null
		vi.mocked(advancedPrincipalPropertySearch).mockResolvedValue([
			{ displayname: 'Room A', email: 'room-a@example.com', calendarUserType: 'ROOM' },
		])

		const wrapper = mountList()
		await flushPromises()

		expect(items(wrapper).map((item) => item.uri)).toEqual(['room-a@example.com'])
	})

	it('does not check the availability of a read-only event', async () => {
		store.calendarObjectInstance.attendees = [getResource('room-a@example.com')]

		const wrapper = mountList(true)
		await vi.advanceTimersByTimeAsync(700)

		expect(checkResourceAvailability).not.toHaveBeenCalled()
		expect(items(wrapper)[0].availability).toBeNull()
	})
})
