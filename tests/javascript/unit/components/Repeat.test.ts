/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import Repeat from '@/components/Editor/Repeat/Repeat.vue'
import RepeatFreqInterval from '@/components/Editor/Repeat/RepeatFreqInterval.vue'
import useCalendarObjectInstanceStore from '@/store/calendarObjectInstance.js'

/**
 * Mounts the component with the options modal open
 *
 * @param props Props to override
 * @param recurrenceRule Recurrence-rule properties to override
 */
async function mountRepeat(props = {}, recurrenceRule = {}) {
	const store = useCalendarObjectInstanceStore()
	store.calendarObjectInstance = {
		canModifyAllDay: false,
		eventComponent: {
			canModifyAllDay: vi.fn().mockReturnValue(true),
		},
		recurrenceRule: {
			recurrenceRuleValue: null,
			frequency: 'DAILY',
			interval: 1,
			count: null,
			until: null,
			byDay: [],
			byMonth: [],
			byMonthDay: [],
			bySetPosition: null,
			isUnsupported: false,
			...recurrenceRule,
		},
	}
	vi.spyOn(store, 'changeRecurrenceInterval').mockImplementation(() => {})
	vi.spyOn(store, 'markRecurrenceRuleAsSupported').mockImplementation(() => {})

	const wrapper = mount(Repeat, {
		props: {
			isReadOnly: false,
			isEditingBaseInstance: true,
			isEditingExceptionInstance: false,
			...props,
		},
	})
	await wrapper.get('.property-repeat__summary button').trigger('click')

	return { wrapper, store }
}

describe('components/Editor/Repeat/Repeat', () => {
	beforeEach(() => {
		setActivePinia(createPinia())
	})

	it.each([
		[false, [[]]],
		[true, undefined],
	])('requires a future update only outside the base instance (isEditingBaseInstance: %s)', async (isEditingBaseInstance, expectedEmits) => {
		const { wrapper } = await mountRepeat({ isEditingBaseInstance })

		wrapper.findComponent(RepeatFreqInterval).vm.$emit('changeInterval', 2)

		expect(wrapper.emitted('requireFutureUpdate')).toEqual(expectedEmits)
	})

	it('applies the change to the recurrence-rule and refreshes canModifyAllDay', async () => {
		const { wrapper, store } = await mountRepeat()

		wrapper.findComponent(RepeatFreqInterval).vm.$emit('changeInterval', 3)

		expect(store.changeRecurrenceInterval).toHaveBeenCalledWith({
			recurrenceRule: store.calendarObjectInstance.recurrenceRule,
			interval: 3,
		})
		expect(store.markRecurrenceRuleAsSupported).not.toHaveBeenCalled()
		expect(store.calendarObjectInstance.canModifyAllDay).toBe(true)
	})

	it('marks an unsupported recurrence-rule as supported once edited', async () => {
		const { wrapper, store } = await mountRepeat({}, { isUnsupported: true })

		wrapper.findComponent(RepeatFreqInterval).vm.$emit('changeInterval', 3)

		expect(store.markRecurrenceRuleAsSupported).toHaveBeenCalledWith({
			recurrenceRule: store.calendarObjectInstance.recurrenceRule,
		})
	})
})
