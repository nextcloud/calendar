/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { NcTextField } from '@nextcloud/vue'
import { mount } from '@vue/test-utils'
import ResourceSeatingCapacity from '@/components/Editor/Resources/ResourceSeatingCapacity.vue'

describe('components/Editor/Resources/ResourceSeatingCapacity', () => {
	it('emits the entered capacity as a number', () => {
		const wrapper = mount(ResourceSeatingCapacity, { props: { modelValue: NaN } })

		wrapper.findComponent(NcTextField).vm.$emit('update:modelValue', '12')

		expect(wrapper.emitted('update:modelValue')).toEqual([[12]])
	})

	it('emits NaN when the input is cleared', () => {
		const wrapper = mount(ResourceSeatingCapacity, { props: { modelValue: 12 } })

		wrapper.findComponent(NcTextField).vm.$emit('update:modelValue', '')

		expect(wrapper.emitted('update:modelValue')![0][0]).toBeNaN()
	})
})
