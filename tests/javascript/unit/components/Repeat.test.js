/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
import Repeat from '@/components/Editor/Repeat/Repeat.vue'

describe('components/Editor/Repeat/Repeat', () => {
	it('marks an unsupported rule as supported and refreshes whether all-day can be modified', () => {
		const markRecurrenceRuleAsSupported = vi.fn()
		const recurrenceRule = { isUnsupported: true }
		const calendarObjectInstance = {
			canModifyAllDay: false,
			eventComponent: {
				canModifyAllDay: vi.fn().mockReturnValue(true),
			},
		}
		const vm = {
			$emit: vi.fn(),
			recurrenceRule,
			calendarObjectInstanceStore: {
				calendarObjectInstance,
				markRecurrenceRuleAsSupported,
			},
		}

		Repeat.methods.modified.call(vm)

		expect(markRecurrenceRuleAsSupported).toHaveBeenCalledWith({ recurrenceRule })
		expect(calendarObjectInstance.canModifyAllDay).toBe(true)
		expect(vm.$emit).not.toHaveBeenCalled()
	})
})
