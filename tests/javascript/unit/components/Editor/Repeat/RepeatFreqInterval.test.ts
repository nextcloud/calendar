/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { mount } from '@vue/test-utils'
import RepeatFreqInterval from '@/components/Editor/Repeat/RepeatFreqInterval.vue'
import RepeatFreqSelect from '@/components/Editor/Repeat/RepeatFreqSelect.vue'

describe('components/Editor/Repeat/RepeatFreqInterval', () => {
	it.each([
		['1', [[1]]],
		['366', [[366]]],
		['0', undefined],
		['367', undefined],
		['', undefined],
	])('emits interval %s only within 1 to 366', async (value, expected) => {
		const wrapper = mount(RepeatFreqInterval, { props: { frequency: 'DAILY', interval: 2 } })

		await wrapper.get('input').setValue(value)

		expect(wrapper.emitted('changeInterval')).toEqual(expected)
	})

	it('hides the interval input for events that do not repeat', () => {
		const wrapper = mount(RepeatFreqInterval, { props: { frequency: 'NONE', interval: 1 } })

		expect(wrapper.find('input[type="number"]').exists()).toBe(false)
	})

	it('forwards frequency changes', () => {
		const wrapper = mount(RepeatFreqInterval, { props: { frequency: 'DAILY', interval: 1 } })

		wrapper.findComponent(RepeatFreqSelect).vm.$emit('change', 'WEEKLY')

		expect(wrapper.emitted('changeFrequency')).toEqual([['WEEKLY']])
	})
})
