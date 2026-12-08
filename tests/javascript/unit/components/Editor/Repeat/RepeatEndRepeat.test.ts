/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { NcSelect } from '@nextcloud/vue'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import RepeatEndRepeat from '@/components/Editor/Repeat/RepeatEndRepeat.vue'
import useCalendarObjectInstanceStore from '@/store/calendarObjectInstance.js'

/**
 * @param props Props to pass
 */
function mountEndRepeat(props = {}) {
	return mount(RepeatEndRepeat, { props })
}

describe('components/Editor/Repeat/RepeatEndRepeat', () => {
	beforeEach(() => {
		setActivePinia(createPinia())
		useCalendarObjectInstanceStore().calendarObjectInstance = {
			startDate: new Date('2026-12-08T10:00:00Z'),
		}
	})

	it.each([
		[{}, 'never'],
		[{ count: 5 }, 'after'],
		[{ until: new Date('2027-01-01') }, 'on date'],
	])('selects the end type matching %o', (props, label) => {
		const wrapper = mountEndRepeat(props)

		expect(wrapper.findComponent(NcSelect).props('modelValue')).toMatchObject({ label })
	})

	it.each([
		['never', 'setInfinite'],
		['until', 'changeToUntil'],
		['count', 'changeToCount'],
	])('emits the change for end type %s', (value, event) => {
		const wrapper = mountEndRepeat()

		wrapper.findComponent(NcSelect).vm.$emit('update:modelValue', { label: value, value })

		expect(wrapper.emitted(event)).toEqual([[]])
	})

	it.each([
		['1', [[1]]],
		['3500', [[3500]]],
		['0', undefined],
		['3501', undefined],
	])('emits count %s only within 1 to 3500', async (value, expected) => {
		const wrapper = mountEndRepeat({ count: 2 })

		await wrapper.get('input[type="number"]').setValue(value)

		expect(wrapper.emitted('setCount')).toEqual(expected)
	})
})
