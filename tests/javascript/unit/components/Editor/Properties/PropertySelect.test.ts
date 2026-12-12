/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { NcSelect } from '@nextcloud/vue'
import { shallowMount } from '@vue/test-utils'
import PropertySelect from '@/components/Editor/Properties/PropertySelect.vue'
import { PROPERTY_ICONS } from '@/composables/usePropertyModel.ts'

const propModel = {
	readableName: 'Status',
	icon: 'Check',
	options: [
		{ value: 'CONFIRMED', label: 'Confirmed' },
		{ value: 'TENTATIVE', label: 'Tentative' },
	],
	defaultValue: 'CONFIRMED',
}

/**
 * @param props Props to override
 */
function mountSelect(props = {}) {
	return shallowMount(PropertySelect, {
		props: { propModel, isReadOnly: false, value: 'TENTATIVE', ...props },
	})
}

describe('components/Editor/Properties/PropertySelect', () => {
	it('shows the icon of the property model', () => {
		const wrapper = mountSelect()

		expect(wrapper.findComponent(PROPERTY_ICONS.Check).exists()).toBe(true)
	})

	it.each([
		['TENTATIVE', 'Tentative'],
		[null, 'Confirmed'],
	])('selects the option of value %s, falling back to the default', (value, label) => {
		const wrapper = mountSelect({ value })

		expect(wrapper.findComponent(NcSelect).props('modelValue')).toMatchObject({ label })
	})

	it('emits the value of the selected option', () => {
		const wrapper = mountSelect()

		wrapper.findComponent(NcSelect).vm.$emit('update:modelValue', propModel.options[0])

		expect(wrapper.emitted('update:value')).toEqual([['CONFIRMED']])
	})

	it('shows the label of the value when read-only', () => {
		const wrapper = mountSelect({ isReadOnly: true })

		expect(wrapper.text()).toBe('Tentative')
	})
})
