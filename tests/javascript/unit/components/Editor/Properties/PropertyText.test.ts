/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import PropertyText from '@/components/Editor/Properties/PropertyText.vue'

/**
 * @param props Props to override
 * @param options Additional mount options
 */
function mountText(props = {}, options = {}) {
	return mount(PropertyText, {
		...options,
		props: {
			propModel: { readableName: 'Location', icon: 'MapMarker' },
			isReadOnly: false,
			value: 'Office',
			...props,
		},
	})
}

describe('components/Editor/Properties/PropertyText', () => {
	it.each([
		[null, false],
		['  ', false],
		['Office', true],
	])('shows read-only value %o: %s', (value, expected) => {
		const wrapper = mountText({ isReadOnly: true, value })

		expect(wrapper.find('.property-text').exists()).toBe(expected)
	})

	it.each([
		['Room 1', 'Room 1'],
		['   ', null],
	])('emits input %o as %o', async (input, expected) => {
		const wrapper = mountText()

		await wrapper.get('textarea').setValue(input)

		expect(wrapper.emitted('update:value')).toEqual([[expected]])
	})

	it.each([
		[{ value: 'See https://nextcloud.com' }, true],
		[{ value: 'See https://nextcloud.com', linkifyLinks: false }, false],
		[{ value: 'no link here' }, false],
		[{ value: 'a.b' }, false],
		[{ value: null }, false],
	])('shows clickable links for %o: %s', (props, expected) => {
		const wrapper = mountText({ linkifyLinks: true, ...props })

		expect(wrapper.find('textarea').exists()).toBe(!expected)
		expect(wrapper.find('a').exists()).toBe(expected)
	})

	it('switches to the focused textarea when clicking next to a link and back on blur', async () => {
		const wrapper = mountText({ value: 'See https://nextcloud.com', linkifyLinks: true }, { attachTo: document.body })

		await wrapper.get('.property-text__readonly-value').trigger('click')
		await nextTick()

		const textarea = wrapper.get('textarea')
		expect(document.activeElement).toBe(textarea.element)

		await textarea.trigger('blur')

		expect(wrapper.find('textarea').exists()).toBe(false)
		wrapper.unmount()
	})

	it('keeps showing the links when clicking a link', async () => {
		const wrapper = mountText({ value: 'See https://nextcloud.com', linkifyLinks: true })

		await wrapper.get('a').trigger('click')

		expect(wrapper.find('textarea').exists()).toBe(false)
	})

	it('keeps showing the links of read-only events when clicked', async () => {
		const wrapper = mountText({ value: 'See https://nextcloud.com', linkifyLinks: true, isReadOnly: true })

		await wrapper.get('.property-text__readonly-value').trigger('click')

		expect(wrapper.find('textarea').exists()).toBe(false)
		expect(wrapper.find('a').exists()).toBe(true)
		expect(wrapper.find('.property-text__input--linkify').exists()).toBe(true)
	})
})
