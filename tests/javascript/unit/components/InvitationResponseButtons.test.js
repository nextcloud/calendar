/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
import InvitationResponseButtons from '@/components/Editor/InvitationResponseButtons.vue'

vi.mock('@nextcloud/dialogs')

describe('components/Editor/InvitationResponseButtons', () => {
	it.each([
		[false, false, null],
		[true, false, 'occurrence'],
		[true, true, 'occurrence'],
	])('determines the response scope', (isRecurring, isException, expected) => {
		const vm = {
			calendarObjectInstanceStore: {
				calendarObjectInstance: {
					eventComponent: {
						isPartOfRecurrenceSet: vi.fn().mockReturnValue(isRecurring),
						isRecurrenceException: vi.fn().mockReturnValue(isException),
					},
				},
			},
		}

		expect(InvitationResponseButtons.computed.responseScope.call(vm)).toBe(expected)
	})

	it.each([
		[false, false, false],
		[true, false, true],
		[true, true, false],
	])('offers responding to the entire series only for generated occurrences', (isRecurring, isException, expected) => {
		const vm = {
			calendarObjectInstanceStore: {
				calendarObjectInstance: {
					eventComponent: {
						isPartOfRecurrenceSet: vi.fn().mockReturnValue(isRecurring),
						isRecurrenceException: vi.fn().mockReturnValue(isException),
					},
				},
			},
		}

		expect(InvitationResponseButtons.computed.canRespondToSeries.call(vm)).toBe(expected)
	})

	it.each([
		[false, false, false],
		[true, false, true],
		[false, true, true],
	])('moves the less common responses into a menu', (narrow, canRespondToSeries, expected) => {
		expect(InvitationResponseButtons.computed.showActionsMenu.call({ narrow, canRespondToSeries })).toBe(expected)
	})

	it.each([
		['accept', 'ACCEPTED'],
		['decline', 'DECLINED'],
		['tentative', 'TENTATIVE'],
	])('%s passes the chosen scope to the store', async (method, participationStatus) => {
		const saveAttendeeParticipationResponse = vi.fn().mockResolvedValue()
		const attendee = { participationStatus: 'NEEDS-ACTION' }
		const vm = {
			attendee,
			responseScope: 'occurrence',
			calendarObjectInstanceStore: { saveAttendeeParticipationResponse },
			t: (app, text) => text,
			$emit: vi.fn(),
		}
		vm.setParticipationStatus = InvitationResponseButtons.methods.setParticipationStatus.bind(vm)

		await InvitationResponseButtons.methods[method].call(vm, 'occurrence')
		await InvitationResponseButtons.methods[method].call(vm, 'series')

		expect(saveAttendeeParticipationResponse).toHaveBeenNthCalledWith(1, { attendee, participationStatus, scope: 'occurrence' })
		expect(saveAttendeeParticipationResponse).toHaveBeenNthCalledWith(2, { attendee, participationStatus, scope: 'series' })
		expect(vm.$emit).toHaveBeenCalledWith('close')
	})

	it.each([
		[null, 'Accept', 'Decline', 'Tentative'],
		['occurrence', 'Accept this occurrence', 'Decline this occurrence', 'Tentative for this occurrence'],
	])('labels responses for the selected scope', (responseScope, accept, decline, tentative) => {
		const vm = {
			responseScope,
			t: (app, text) => text,
		}

		expect(InvitationResponseButtons.computed.acceptLabel.call(vm)).toBe(accept)
		expect(InvitationResponseButtons.computed.declineLabel.call(vm)).toBe(decline)
		expect(InvitationResponseButtons.computed.tentativeLabel.call(vm)).toBe(tentative)
	})
})
