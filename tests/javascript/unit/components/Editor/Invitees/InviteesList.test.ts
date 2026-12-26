/*!
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import type { Attendee } from '@/types/editor/invitees.ts'

import { showError } from '@nextcloud/dialogs'
import { NcActionButton, NcActionLink } from '@nextcloud/vue'
import { shallowMount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import InviteesList from '@/components/Editor/Invitees/InviteesList.vue'
import InviteesListItem from '@/components/Editor/Invitees/InviteesListItem.vue'
import InviteesListSearch from '@/components/Editor/Invitees/InviteesListSearch.vue'
import OrganizerListItem from '@/components/Editor/Invitees/OrganizerListItem.vue'
import { getAttendee } from './fixtures.ts'
import useCalendarObjectInstanceStore from '@/store/calendarObjectInstance.js'
import usePrincipalsStore from '@/store/principals.js'

vi.mock('@nextcloud/dialogs')

const owner = { id: 'owner', url: '/remote.php/dav/principals/users/owner/', displayname: 'Owner', emailAddress: 'owner@example.com' }
const me = { id: 'me', url: '/remote.php/dav/principals/users/me/', displayname: 'Me', emailAddress: 'me@example.com' }

describe('components/Editor/Invitees/InviteesList', () => {
	let store: ReturnType<typeof useCalendarObjectInstanceStore>

	/**
	 * @param attendees Attendees of the event
	 * @param props Props to override
	 */
	function mountList(attendees: Attendee[], props = {}) {
		store.calendarObjectInstance = {
			attendees,
			organizer: getAttendee('me@example.com', { commonName: 'Me' }),
		}
		return shallowMount(InviteesList, {
			props: {
				isReadOnly: false,
				isSharedWithMe: false,
				calendar: { owner: owner.url },
				showHeader: true,
				...props,
			},
			global: {
				stubs: {
					NcActions: { template: '<div><slot /></div>' },
				},
			},
		})
	}

	/**
	 * @param wrapper The mounted list
	 */
	function listedUris(wrapper: ReturnType<typeof mountList>) {
		return wrapper.findAllComponents(InviteesListItem).map((item) => item.props('attendee').uri)
	}

	beforeEach(() => {
		setActivePinia(createPinia())
		store = useCalendarObjectInstanceStore()
		const principalsStore = usePrincipalsStore()
		principalsStore.principals = [owner, me]
		principalsStore.principalsById = { owner, me }
		principalsStore.currentUserPrincipal = 'me'
	})

	it('lists invitees without the organizer, rooms, resources and members of invited groups', () => {
		const group = getAttendee('team@example.com', {}, 'GROUP')
		const wrapper = mountList([
			getAttendee('me@example.com'),
			getAttendee('alice@example.com'),
			getAttendee('room@example.com', {}, 'ROOM'),
			getAttendee('projector@example.com', {}, 'RESOURCE'),
			group,
			getAttendee('bob@example.com', { member: 'mailto:team@example.com' }),
		])

		expect(listedUris(wrapper)).toEqual(['mailto:alice@example.com', 'mailto:team@example.com'])
		expect(group.members!.map((member) => member.uri)).toEqual(['mailto:bob@example.com'])
	})

	it('hides groups without invited members', () => {
		const wrapper = mountList([getAttendee('team@example.com', {}, 'GROUP')])

		expect(listedUris(wrapper)).toEqual([])
	})

	it('limits the list including the organizer', () => {
		const wrapper = mountList([
			getAttendee('alice@example.com'),
			getAttendee('bob@example.com'),
			getAttendee('carol@example.com'),
		], { limit: 3 })

		expect(listedUris(wrapper)).toHaveLength(2)
		expect(wrapper.get('.invitees-list__more').text()).toBe('1 more attendee')
	})

	it('summarizes the responses of read-only events', () => {
		const wrapper = mountList([
			getAttendee('alice@example.com', { participationStatus: 'ACCEPTED' }),
			getAttendee('bob@example.com'),
		], { isReadOnly: true })

		expect(wrapper.get('.invitees-list__subtitle').text()).toBe('2 confirmed, 1 awaiting response')
	})

	it('excludes invitees and the organizer from the search', () => {
		const wrapper = mountList([getAttendee('alice@example.com')])

		expect(wrapper.findComponent(InviteesListSearch).props('alreadyInvitedEmails')).toEqual(['alice@example.com', 'me@example.com'])
	})

	it('offers the calendar owner and the current user as organizer', () => {
		const wrapper = mountList([], { isSharedWithMe: true })

		expect(wrapper.findComponent(OrganizerListItem).props('organizerSelection')).toEqual([
			{ id: 'owner', label: 'Owner', address: 'owner@example.com' },
			{ id: 'me', label: 'Me', address: 'me@example.com' },
		])
	})

	it('adds a searched attendee', () => {
		const addAttendee = vi.spyOn(store, 'addAttendee').mockImplementation(() => {})
		const wrapper = mountList([])

		wrapper.findComponent(InviteesListSearch).vm.$emit('addAttendee', {
			commonName: 'Alice',
			email: 'alice@example.com',
			calendarUserType: 'INDIVIDUAL',
			language: 'en',
			timezoneId: 'Europe/Berlin',
		})

		expect(addAttendee).toHaveBeenCalledWith({
			commonName: 'Alice',
			uri: 'alice@example.com',
			calendarUserType: 'INDIVIDUAL',
			participationStatus: 'NEEDS-ACTION',
			role: 'REQ-PARTICIPANT',
			rsvp: true,
			language: 'en',
			timezoneId: 'Europe/Berlin',
			organizer: me,
			member: undefined,
		})
	})

	it('moves an existing attendee into an added group', () => {
		const existing = getAttendee('alice@example.com', { member: 'mailto:old@example.com' })
		existing.uri = 'alice@example.com'
		const removeAttendee = vi.spyOn(store, 'removeAttendee').mockImplementation(() => {})
		const addAttendee = vi.spyOn(store, 'addAttendee').mockImplementation(() => {})
		const wrapper = mountList([existing])

		wrapper.findComponent(InviteesListSearch).vm.$emit('addAttendee', {
			commonName: 'Alice',
			email: 'alice@example.com',
			calendarUserType: 'INDIVIDUAL',
			member: 'mailto:team@example.com',
		})

		expect(removeAttendee).toHaveBeenCalledWith({ attendee: existing })
		expect(addAttendee.mock.calls[0][0].member).toEqual(['mailto:team@example.com', 'mailto:old@example.com'])
	})

	it('keeps the existing language when a group adds the same attendee', () => {
		const existing = getAttendee('alice@example.com', { member: 'mailto:old@example.com', language: 'fr' })
		existing.uri = 'alice@example.com'
		vi.spyOn(store, 'removeAttendee').mockImplementation(() => {})
		const addAttendee = vi.spyOn(store, 'addAttendee').mockImplementation(() => {})
		const wrapper = mountList([existing])

		wrapper.findComponent(InviteesListSearch).vm.$emit('addAttendee', {
			commonName: 'Alice',
			email: 'alice@example.com',
			calendarUserType: 'INDIVIDUAL',
			language: 'de',
			member: 'mailto:team@example.com',
		})

		expect(addAttendee.mock.calls[0][0].language).toBe('fr')
	})

	it('keeps a reset language when a group adds the same attendee', () => {
		const existing = getAttendee('alice@example.com', { member: 'mailto:old@example.com', language: null })
		existing.uri = 'alice@example.com'
		vi.spyOn(store, 'removeAttendee').mockImplementation(() => {})
		const addAttendee = vi.spyOn(store, 'addAttendee').mockImplementation(() => {})
		const wrapper = mountList([existing])

		wrapper.findComponent(InviteesListSearch).vm.$emit('addAttendee', {
			commonName: 'Alice',
			email: 'alice@example.com',
			calendarUserType: 'INDIVIDUAL',
			language: 'de',
			member: 'mailto:team@example.com',
		})

		expect(addAttendee.mock.calls[0][0].language).toBeNull()
	})

	it('makes someone else the organizer and keeps the current one as attendee', () => {
		const removeAttendee = vi.spyOn(store, 'removeAttendee').mockImplementation(() => {})
		const addAttendee = vi.spyOn(store, 'addAttendee').mockImplementation(() => {})
		const setOrganizer = vi.spyOn(store, 'setOrganizer').mockImplementation(() => {})
		const ownerAsAttendee = getAttendee('owner@example.com')
		const wrapper = mountList([ownerAsAttendee], { isSharedWithMe: true })

		wrapper.findComponent(OrganizerListItem).vm.$emit('changeOrganizer', { id: 'owner', label: 'Owner', address: 'owner@example.com' }, true)

		expect(removeAttendee).toHaveBeenCalledWith({ attendee: ownerAsAttendee })
		expect(addAttendee).toHaveBeenCalledWith(expect.objectContaining({ commonName: 'Me', uri: 'me@example.com' }))
		expect(setOrganizer).toHaveBeenCalledWith({ commonName: 'Owner', email: 'owner@example.com' })
	})

	it('copies the attendees as table', async () => {
		const writeText = vi.fn().mockResolvedValue(undefined)
		Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
		const wrapper = mountList([getAttendee('alice@example.com', { commonName: 'Alice', participationStatus: 'ACCEPTED' })])

		await wrapper.getComponent(NcActionButton).vm.$emit('click')

		expect(writeText).toHaveBeenCalledWith('Name\tEmail\tStatus\tRole\nAlice\talice@example.com\tAccepted\tRequired participant')
	})

	it('reports when copying the attendees fails', async () => {
		Object.defineProperty(navigator, 'clipboard', { value: { writeText: vi.fn().mockRejectedValue(new Error('denied')) }, configurable: true })
		const wrapper = mountList([getAttendee('alice@example.com')])

		await wrapper.getComponent(NcActionButton).vm.$emit('click')
		await new Promise((resolve) => setTimeout(resolve))

		expect(showError).toHaveBeenCalledWith('Failed to copy attendees to clipboard')
	})

	it('offers to email all attendees with an email address', () => {
		const wrapper = mountList([getAttendee('alice@example.com'), getAttendee('bob@example.com')])

		expect(wrapper.getComponent(NcActionLink).attributes('href')).toBe('mailto:alice@example.com,bob@example.com')
	})

	it('offers to copy but not to email attendees without an email address', () => {
		const wrapper = mountList([getAttendee('alice@example.com', { commonName: 'Alice', uri: '' })])

		expect(wrapper.findComponent(NcActionLink).exists()).toBe(false)
		expect(wrapper.findComponent(NcActionButton).exists()).toBe(true)
	})

	it('hides the attendee actions without attendees', () => {
		const wrapper = mountList([])

		expect(wrapper.findComponent(NcActionButton).exists()).toBe(false)
	})
})
