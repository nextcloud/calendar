/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { showError, showSuccess } from '@nextcloud/dialogs'
import { NcActionButton, NcButton } from '@nextcloud/vue'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import InvitationResponseButtons from '@/components/Editor/InvitationResponseButtons.vue'
import useCalendarObjectInstanceStore from '@/store/calendarObjectInstance.js'

vi.mock('@nextcloud/dialogs', () => ({
	showError: vi.fn(),
	showSuccess: vi.fn(),
}))

describe('components/Editor/InvitationResponseButtons', () => {
	let store: ReturnType<typeof useCalendarObjectInstanceStore>

	/**
	 * Mounts the buttons with the actions menu rendered inline
	 *
	 * @param props Props to override
	 */
	function mountButtons(props = {}) {
		return mount(InvitationResponseButtons, {
			props: {
				attendee: { participationStatus: 'NEEDS-ACTION' },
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
	 * Labels of the shown buttons
	 *
	 * @param wrapper The mounted buttons
	 */
	function buttonLabels(wrapper: ReturnType<typeof mountButtons>): string[] {
		return wrapper.findAllComponents(NcButton).map((button) => button.text())
	}

	/**
	 * Set the event that is responded to
	 *
	 * @param isRecurring Whether the event is part of a recurrence set
	 * @param isException Whether the event is a recurrence exception
	 */
	function setEvent(isRecurring: boolean, isException = false) {
		store.calendarObjectInstance = {
			eventComponent: {
				isPartOfRecurrenceSet: () => isRecurring,
				isRecurrenceException: () => isException,
			},
		}
	}

	beforeEach(() => {
		setActivePinia(createPinia())
		store = useCalendarObjectInstanceStore()
		setEvent(false)
		vi.mocked(showError).mockClear()
		vi.mocked(showSuccess).mockClear()
	})

	it.each([
		[false, false, ['Accept', 'Decline', 'Tentative']],
		[true, false, ['Accept entire series', 'Decline entire series', 'Tentative for entire series']],
		[true, true, ['Accept this occurrence', 'Decline this occurrence', 'Tentative for this occurrence']],
	])('labels the responses for the scope (recurring: %s, exception: %s)', (isRecurring, isException, expected) => {
		setEvent(isRecurring, isException)

		expect(buttonLabels(mountButtons())).toEqual(expected)
	})

	it.each([
		['ACCEPTED', ['Decline', 'Tentative']],
		['DECLINED', ['Accept', 'Tentative']],
		['TENTATIVE', ['Accept', 'Decline']],
	])('hides the current response %s', (participationStatus, expected) => {
		expect(buttonLabels(mountButtons({ attendee: { participationStatus } }))).toEqual(expected)
	})

	it('moves the tentative response into a menu when narrow', () => {
		const wrapper = mountButtons({ narrow: true })

		expect(buttonLabels(wrapper)).toEqual(['Accept', 'Decline'])
		expect(wrapper.findComponent(NcActionButton).text()).toBe('Tentative')
	})

	it('grows horizontally when asked to', () => {
		expect(mountButtons({ growHorizontally: true }).classes()).toContain('invitation-response-buttons--grow')
	})

	it.each([
		[0, 'ACCEPTED', 'The invitation has been accepted successfully.'],
		[1, 'DECLINED', 'The invitation has been declined successfully.'],
		[2, 'TENTATIVE', 'Your participation has been marked as tentative.'],
	])('saves response %i as %s and closes', async (index, participationStatus, message) => {
		const save = vi.spyOn(store, 'saveAttendeeParticipationResponse').mockResolvedValue(undefined)
		const attendee = { participationStatus: 'NEEDS-ACTION' }
		const wrapper = mountButtons({ attendee })

		await wrapper.findAllComponents(NcButton)[index].trigger('click')
		await flushPromises()

		expect(save).toHaveBeenCalledWith({ attendee, participationStatus })
		expect(showSuccess).toHaveBeenCalledWith(message)
		expect(wrapper.emitted('close')).toHaveLength(1)
	})

	it('saves the tentative response from the menu', async () => {
		const save = vi.spyOn(store, 'saveAttendeeParticipationResponse').mockResolvedValue(undefined)
		const wrapper = mountButtons({ narrow: true })

		wrapper.findComponent(NcActionButton).vm.$emit('click')
		await flushPromises()

		expect(save).toHaveBeenCalledWith(expect.objectContaining({ participationStatus: 'TENTATIVE' }))
	})

	it.each([
		[0, 'Failed to accept the invitation.'],
		[1, 'Failed to decline the invitation.'],
		[2, 'Failed to set the participation status to tentative.'],
	])('shows an error when response %i cannot be saved', async (index, message) => {
		vi.spyOn(store, 'saveAttendeeParticipationResponse').mockRejectedValue(new Error('network'))
		const wrapper = mountButtons()

		await wrapper.findAllComponents(NcButton)[index].trigger('click')
		await flushPromises()

		expect(showError).toHaveBeenCalledWith(message)
		expect(showSuccess).not.toHaveBeenCalled()
		expect(wrapper.emitted('close')).toBeUndefined()
		expect(wrapper.findAllComponents(NcButton).every((button) => !button.props('disabled'))).toBe(true)
	})

	it('disables the responses while saving', async () => {
		let resolveSave = () => {}
		vi.spyOn(store, 'saveAttendeeParticipationResponse').mockReturnValue(new Promise<void>((resolve) => {
			resolveSave = resolve
		}))
		const wrapper = mountButtons()

		await wrapper.findAllComponents(NcButton)[0].trigger('click')
		expect(wrapper.findAllComponents(NcButton).map((button) => button.props('disabled'))).toEqual([true, true, true])

		resolveSave()
		await flushPromises()
		expect(wrapper.findAllComponents(NcButton).map((button) => button.props('disabled'))).toEqual([false, false, false])
	})
})
