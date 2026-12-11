/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import type { AlarmUnit } from '@/types/editor/alarm.ts'

import { NcSelect } from '@nextcloud/vue'
import { mount } from '@vue/test-utils'
import AlarmTimeUnitSelect from '@/components/Editor/Alarm/AlarmTimeUnitSelect.vue'

/**
 * @param unit The current unit
 * @param isAllDay Whether the event is all-day
 */
function mountSelect(unit: AlarmUnit, isAllDay: boolean) {
	return mount(AlarmTimeUnitSelect, { props: { unit, isAllDay, disabled: false } })
}

describe('components/Editor/Alarm/AlarmTimeUnitSelect', () => {
	it.each<[AlarmUnit, boolean, AlarmUnit[]]>([
		['minutes', false, ['minutes', 'hours', 'days', 'weeks']],
		['seconds', false, ['seconds', 'minutes', 'hours', 'days', 'weeks']],
		['days', true, ['days', 'weeks']],
		['hours', true, ['minutes', 'hours', 'days', 'weeks']],
	])('offers the right units for %s (all-day: %s)', (unit, isAllDay, expected) => {
		const select = mountSelect(unit, isAllDay).findComponent(NcSelect)

		expect(select.props('options').map((option: { unit: AlarmUnit }) => option.unit)).toEqual(expected)
		expect(select.props('modelValue')).toMatchObject({ unit })
	})

	it('emits the selected unit', () => {
		const wrapper = mountSelect('minutes', false)

		wrapper.findComponent(NcSelect).vm.$emit('update:modelValue', { label: 'hours', unit: 'hours' })

		expect(wrapper.emitted('change')).toEqual([['hours']])
	})
})
