/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { NcButton, NcTimezonePicker } from '@nextcloud/vue'
import { shallowMount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import PropertyTitleTimePicker from '@/components/Editor/Properties/PropertyTitleTimePicker.vue'

/**
 * @param props Props to override
 */
async function mountPicker(props = {}) {
	const wrapper = shallowMount(PropertyTitleTimePicker, {
		props: {
			isReadOnly: false,
			startDate: new Date('2026-12-08T10:00:00Z'),
			startTimezone: 'Europe/Berlin',
			endDate: new Date('2026-12-08T11:00:00Z'),
			endTimezone: 'Europe/Berlin',
			isAllDay: false,
			canModifyAllDay: true,
			userTimezone: 'Europe/Berlin',
			...props,
		},
	})
	// The time zone pickers are revealed after mounting
	await wrapper.vm.$nextTick()
	return wrapper
}

describe('components/Editor/Properties/PropertyTitleTimePicker', () => {
	beforeEach(() => {
		setActivePinia(createPinia())
	})

	it('labels the time zone button with its purpose and the current time zone', async () => {
		const wrapper = await mountPicker()

		expect(wrapper.findComponent(NcButton).attributes('aria-label')).toBe('Change time zone (current: Europe/Berlin)')
	})

	it('shows the time zone pickers when start and end time zone differ', async () => {
		const wrapper = await mountPicker({ endTimezone: 'America/New_York' })

		expect(wrapper.findAllComponents(NcTimezonePicker)).toHaveLength(2)
	})

	it('applies a new start time zone to the end as well', async () => {
		const wrapper = await mountPicker({ endTimezone: 'America/New_York' })

		wrapper.findAllComponents(NcTimezonePicker)[0].vm.$emit('update:modelValue', 'Asia/Tokyo')

		expect(wrapper.emitted('updateStartTimezone')).toEqual([['Asia/Tokyo']])
		expect(wrapper.emitted('updateEndTimezone')).toEqual([['Asia/Tokyo']])
	})

	it('ignores an unchanged time zone', async () => {
		const wrapper = await mountPicker({ endTimezone: 'America/New_York' })

		wrapper.findAllComponents(NcTimezonePicker)[0].vm.$emit('update:modelValue', null)
		wrapper.findAllComponents(NcTimezonePicker)[1].vm.$emit('update:modelValue', null)

		expect(wrapper.emitted('updateStartTimezone')).toBeUndefined()
		expect(wrapper.emitted('updateEndTimezone')).toBeUndefined()
	})

	it('hides the end date of read-only all-day events on a single day', async () => {
		const wrapper = await mountPicker({
			isReadOnly: true,
			isAllDay: true,
			startDate: new Date(2026, 11, 8),
			endDate: new Date(2026, 11, 8),
		})

		expect(wrapper.find('.property-title-time-picker-read-only-wrapper--end-date').exists()).toBe(false)
	})
})
