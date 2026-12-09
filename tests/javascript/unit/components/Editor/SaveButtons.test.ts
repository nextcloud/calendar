/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { NcActionButton, NcActions, NcButton } from '@nextcloud/vue'
import { mount } from '@vue/test-utils'
import SaveButtons from '@/components/Editor/SaveButtons.vue'

describe('components/Editor/SaveButtons', () => {
	/**
	 * Mounts the buttons with the update menu rendered inline
	 *
	 * @param props Props to override
	 */
	function mountButtons(props = {}) {
		return mount(SaveButtons, {
			props: {
				isReadOnly: false,
				isNew: false,
				canUpdateOccurrence: false,
				canUpdateFuture: false,
				canUpdateSeries: false,
				...props,
			},
			slots: {
				default: '<button class="extra">Extra</button>',
			},
			global: {
				stubs: {
					NcActions: { name: 'NcActions', template: '<div class="update-menu"><slot /></div>' },
				},
			},
		})
	}

	/**
	 * Labels of the buttons and menu entries
	 *
	 * @param wrapper The mounted buttons
	 */
	function labels(wrapper: ReturnType<typeof mountButtons>) {
		return {
			buttons: wrapper.findAllComponents(NcButton).map((button) => button.text()),
			menu: wrapper.findAllComponents(NcActionButton).map((button) => button.text()),
		}
	}

	it.each([
		[{ isNew: true, canUpdateOccurrence: true }, ['Save'], []],
		[{ canUpdateOccurrence: true }, ['Update'], []],
		[{ canUpdateFuture: true }, ['Update this and future occurrences'], []],
		[{ canUpdateSeries: true }, ['Update entire series'], []],
		[{ canUpdateOccurrence: true, canUpdateFuture: true }, [], ['Update this and future occurrences', 'Update this occurrence']],
		[{ canUpdateOccurrence: true, canUpdateFuture: true, canUpdateSeries: true }, [], ['Update entire series', 'Update this and future occurrences', 'Update this occurrence']],
		[{ isReadOnly: true, canUpdateOccurrence: true }, [], []],
		[{ isReadOnly: true, isNew: true }, [], []],
	])('shows the controls for the allowed update scopes %o', (props, buttons, menu) => {
		const wrapper = mountButtons(props)

		expect(labels(wrapper)).toEqual({ buttons, menu })
		expect(wrapper.findComponent(NcActions).exists()).toBe(menu.length > 0)
	})

	it('shows the more button when asked to', () => {
		expect(labels(mountButtons({ isNew: true, showMoreButton: true })).buttons).toEqual(['More details', 'Save'])
	})

	it('disables the buttons', () => {
		const wrapper = mountButtons({ isNew: true, showMoreButton: true, disabled: true })

		expect(wrapper.findAllComponents(NcButton).map((button) => button.props('disabled'))).toEqual([true, true])
	})

	it.each([
		[{ isNew: true }, 'Save', 'saveOccurrence'],
		[{ canUpdateOccurrence: true }, 'Update', 'saveOccurrence'],
		[{ canUpdateFuture: true }, 'Update this and future occurrences', 'saveFuture'],
		[{ canUpdateSeries: true }, 'Update entire series', 'saveSeries'],
		[{ isNew: true, showMoreButton: true }, 'More details', 'showMore'],
	])('button %o "%s" emits %s', async (props, label, event) => {
		const wrapper = mountButtons(props)

		await wrapper.findAllComponents(NcButton).find((button) => button.text() === label)!.trigger('click')

		expect(Object.keys(wrapper.emitted()).filter((name) => name !== 'click')).toEqual([event])
	})

	it.each([
		['Update entire series', 'saveSeries'],
		['Update this and future occurrences', 'saveFuture'],
		['Update this occurrence', 'saveOccurrence'],
	])('menu entry "%s" emits %s', (label, event) => {
		const wrapper = mountButtons({ canUpdateOccurrence: true, canUpdateFuture: true, canUpdateSeries: true })

		wrapper.findAllComponents(NcActionButton).find((button) => button.text() === label)!.vm.$emit('click')

		expect(wrapper.emitted(event)).toHaveLength(1)
	})

	it('renders additional buttons', () => {
		expect(mountButtons().find('.extra').exists()).toBe(true)
	})
})
