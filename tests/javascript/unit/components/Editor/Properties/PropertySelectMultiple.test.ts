/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import type { PropertyOption } from '@/composables/usePropertyModel.ts'

import { NcSelect } from '@nextcloud/vue'
import { shallowMount } from '@vue/test-utils'
import PropertySelectMultiple from '@/components/Editor/Properties/PropertySelectMultiple.vue'
import PropertySelectMultipleColoredTag from '@/components/Editor/Properties/PropertySelectMultipleColoredTag.vue'

/**
 * @param value The selected values
 * @param isReadOnly Whether the event is read-only
 */
function mountSelect(value: string[], isReadOnly = false) {
	return shallowMount(PropertySelectMultiple, {
		props: {
			propModel: {
				readableName: 'Categories',
				icon: 'Tag',
				options: [
					{ value: 'Holiday', label: 'Holiday' },
					{ value: 'Business', label: 'Business' },
				],
			},
			isReadOnly,
			value,
		},
	})
}

/**
 * @param wrapper The mounted component
 */
function select(wrapper: ReturnType<typeof mountSelect>) {
	return wrapper.findComponent(NcSelect)
}

/**
 * @param options Options of the select
 */
function values(options: PropertyOption[]) {
	return options.map((option) => option.value)
}

describe('components/Editor/Properties/PropertySelectMultiple', () => {
	it('selects the current values, adding unknown ones as options', () => {
		const wrapper = mountSelect(['Business', 'Custom'])

		expect(values(select(wrapper).props('modelValue'))).toEqual(['Business', 'Custom'])
		expect(values(select(wrapper).props('options'))).toEqual(['Business', 'Custom', 'Holiday'])
	})

	it('adds a value', async () => {
		const wrapper = mountSelect([])

		select(wrapper).vm.$emit('option:selecting', { value: 'Holiday', label: 'Holiday' })
		await wrapper.vm.$nextTick()

		expect(wrapper.emitted('addSingleValue')).toEqual([['Holiday']])
		expect(values(select(wrapper).props('modelValue'))).toEqual(['Holiday'])
	})

	it('keeps a removed custom value as option', async () => {
		const wrapper = mountSelect(['Custom'])

		select(wrapper).vm.$emit('option:deselected', { value: 'Custom', label: 'Custom' })
		await wrapper.vm.$nextTick()

		expect(wrapper.emitted('removeSingleValue')).toEqual([['Custom']])
		expect(select(wrapper).props('modelValue')).toEqual([])
		expect(values(select(wrapper).props('options'))).toContain('Custom')
	})

	it('shows read-only values as tags', () => {
		const wrapper = mountSelect(['Holiday', 'Custom'], true)

		expect(wrapper.findAllComponents(PropertySelectMultipleColoredTag).map((tag) => tag.props('option'))).toEqual(['Holiday', 'Custom'])
	})

	it('is hidden when read-only without values', () => {
		const wrapper = mountSelect([], true)

		expect(wrapper.html()).toBe('<!--v-if-->')
	})
})
