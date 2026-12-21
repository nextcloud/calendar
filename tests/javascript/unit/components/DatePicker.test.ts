/*!
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { shallowMount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import DatePicker from '@/components/Shared/DatePicker.vue'

vi.mock('@nextcloud/vue', () => ({
	NcDateTimePicker: {
		name: 'DateTimePicker',
		props: ['min', 'max', 'modelValue', 'type', 'ariaLabel'],
		emits: ['update:modelValue', 'blur'],
		template: '<input>',
	},
}))

describe('components/Shared/DatePicker', () => {
	const originalVersion = OC.config.version
	const oldDate = new Date('1960-01-01T12:00:00Z')

	beforeEach(() => {
		setActivePinia(createPinia())
	})

	afterEach(() => {
		OC.config.version = originalVersion
	})

	it.each([
		['35.0.0', false],
		['36.0.0', true],
		['37.0.0', true],
	])('gates pre-1970 date selection on Nextcloud %s', (version, allowed) => {
		OC.config.version = version
		const wrapper = shallowMount(DatePicker, { props: { date: oldDate } })
		const picker = wrapper.findComponent({ name: 'DateTimePicker' })

		picker.vm.$emit('update:modelValue', oldDate)
		picker.vm.$emit('blur')

		expect(picker.props('min')).toEqual(allowed ? null : new Date('1970-01-01T00:00:00Z'))
		expect(wrapper.emitted('change')).toEqual(allowed ? [[oldDate]] : undefined)
	})

	it('preserves an explicit minimum date on Nextcloud 36', () => {
		OC.config.version = '36.0.0'
		const min = new Date('2000-01-01T00:00:00Z')
		const wrapper = shallowMount(DatePicker, { props: { date: min, min } })
		const picker = wrapper.findComponent({ name: 'DateTimePicker' })

		picker.vm.$emit('update:modelValue', oldDate)
		picker.vm.$emit('blur')

		expect(picker.props('min')).toEqual(min)
		expect(wrapper.emitted('change')).toBeUndefined()
	})

	it.each([
		['35.0.0', false],
		['36.0.0', true],
		['37.0.0', true],
	])('gates post-2037 date selection on Nextcloud %s', (version, allowed) => {
		OC.config.version = version
		const futureDate = new Date('2040-01-01T00:00:00Z')
		const wrapper = shallowMount(DatePicker, { props: { date: futureDate } })
		const picker = wrapper.findComponent({ name: 'DateTimePicker' })

		picker.vm.$emit('update:modelValue', futureDate)
		picker.vm.$emit('blur')

		expect(picker.props('max')).toEqual(allowed ? null : new Date('2037-12-31T23:59:59Z'))
		expect(wrapper.emitted('change')).toEqual(allowed ? [[futureDate]] : undefined)
	})

	it('preserves an explicit maximum date on Nextcloud 36', () => {
		OC.config.version = '36.0.0'
		const max = new Date('2030-01-01T00:00:00Z')
		const wrapper = shallowMount(DatePicker, { props: { date: max, max } })
		const picker = wrapper.findComponent({ name: 'DateTimePicker' })

		picker.vm.$emit('update:modelValue', new Date('2040-01-01T00:00:00Z'))
		picker.vm.$emit('blur')

		expect(picker.props('max')).toEqual(max)
		expect(wrapper.emitted('change')).toBeUndefined()
	})
})
