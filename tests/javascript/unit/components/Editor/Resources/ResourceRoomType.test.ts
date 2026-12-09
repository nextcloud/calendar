/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { NcSelect } from '@nextcloud/vue'
import { mount } from '@vue/test-utils'
import ResourceRoomType from '@/components/Editor/Resources/ResourceRoomType.vue'

describe('components/Editor/Resources/ResourceRoomType', () => {
	it('offers any room type and all supported room types', () => {
		const wrapper = mount(ResourceRoomType, { props: { modelValue: '' } })

		const values = wrapper.findComponent(NcSelect).props('options').map((option: { value: string }) => option.value)
		expect(values).toEqual(['', 'meeting-room', 'lecture-hall', 'seminar-room', 'other'])
	})

	it('selects the option of the current room type', () => {
		const wrapper = mount(ResourceRoomType, { props: { modelValue: 'lecture-hall' } })

		expect(wrapper.findComponent(NcSelect).props('modelValue')).toEqual({ value: 'lecture-hall', label: 'Lecture hall' })
	})

	it('selects nothing when any room type is allowed', () => {
		const wrapper = mount(ResourceRoomType, { props: { modelValue: '' } })

		expect(wrapper.findComponent(NcSelect).props('modelValue')).toBeNull()
	})

	it('emits the value of the selected room type', () => {
		const wrapper = mount(ResourceRoomType, { props: { modelValue: '' } })
		const select = wrapper.findComponent(NcSelect)

		select.vm.$emit('update:modelValue', { value: 'seminar-room', label: 'Seminar room' })
		select.vm.$emit('update:modelValue', null)

		expect(wrapper.emitted('update:modelValue')).toEqual([['seminar-room'], ['']])
	})
})
