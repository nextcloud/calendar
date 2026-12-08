/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import type { WeekDay } from '@/types/editor/repeat.ts'

import { getDayNamesMin } from '@nextcloud/l10n'
import { mount } from '@vue/test-utils'
import RepeatFreqWeeklyOptions from '@/components/Editor/Repeat/RepeatFreqWeeklyOptions.vue'

/**
 * Clicks the button of a week day, buttons are ordered Monday to Sunday
 *
 * @param byDay Currently selected days
 * @param index Position of the day button to click
 */
async function clickDay(byDay: WeekDay[], index: number) {
	const wrapper = mount(RepeatFreqWeeklyOptions, { props: { byDay } })
	await wrapper.findAll('button')[index].trigger('click')
	return wrapper
}

describe('components/Editor/Repeat/RepeatFreqWeeklyOptions', () => {
	it('lists the week days starting on Monday', () => {
		const wrapper = mount(RepeatFreqWeeklyOptions, { props: { byDay: ['MO'] } })

		const dayNamesMin = getDayNamesMin()

		expect(wrapper.findAll('button').map((button) => button.text())).toEqual([1, 2, 3, 4, 5, 6, 0].map((index) => dayNamesMin[index]))
	})

	it('adds a day that is not selected', async () => {
		const wrapper = await clickDay(['MO'], 6)

		expect(wrapper.emitted('addByDay')).toEqual([['SU']])
		expect(wrapper.emitted('removeByDay')).toBeUndefined()
	})

	it('removes a selected day', async () => {
		const wrapper = await clickDay(['MO', 'TU'], 1)

		expect(wrapper.emitted('removeByDay')).toEqual([['TU']])
	})

	it('keeps the last selected day', async () => {
		const wrapper = await clickDay(['MO'], 0)

		expect(wrapper.emitted('removeByDay')).toBeUndefined()
		expect(wrapper.emitted('addByDay')).toBeUndefined()
	})
})
