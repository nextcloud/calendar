/*!
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { mount } from '@vue/test-utils'
import EmptyCalendar from '@/components/EmptyCalendar.vue'

/**
 * @param props The props of the empty calendar
 */
function mountEmptyCalendar(props: Record<string, unknown> = {}) {
	return mount(EmptyCalendar, {
		props,
		global: {
			mocks: {
				$t: (app: string, text: string) => text,
			},
		},
	})
}

describe('components/EmptyCalendar', () => {
	it('should explain that a public calendar is gone', () => {
		const wrapper = mountEmptyCalendar({ isPublic: true })

		expect(wrapper.text()).toContain('Public calendar does not exist')
		expect(wrapper.text()).toContain('Maybe the share was deleted or has expired?')
	})

	it.each([true, false])('should space a widget: %s', (isWidget) => {
		const wrapper = mountEmptyCalendar({ isWidget })

		expect(wrapper.classes('empty-calendar--widget')).toBe(isWidget)
	})

	it('should explain that a private calendar is not available', () => {
		const wrapper = mountEmptyCalendar()

		expect(wrapper.text()).toContain('Calendar not available')
		expect(wrapper.text()).toContain('This calendar does not exist or you do not have access to it.')
	})
})
