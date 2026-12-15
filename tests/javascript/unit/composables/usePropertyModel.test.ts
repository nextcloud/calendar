/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { reactive } from 'vue'
import { PROPERTY_ICONS, usePropertyModel } from '@/composables/usePropertyModel.ts'

describe('composables/usePropertyModel', () => {
	it('exposes the display values of the property model', () => {
		const { icon, info, placeholder, readableName } = usePropertyModel({
			propModel: { icon: 'Tag', info: 'Info', placeholder: 'Add tags', readableName: 'Categories' },
		})

		expect(icon.value).toBe(PROPERTY_ICONS.Tag)
		expect(info.value).toBe('Info')
		expect(placeholder.value).toBe('Add tags')
		expect(readableName.value).toBe('Categories')
	})

	it('falls back to empty values', () => {
		const { icon, info, placeholder, readableName } = usePropertyModel({ propModel: {} })

		expect(icon.value).toBeUndefined()
		expect(info.value).toBe('')
		expect(placeholder.value).toBe('')
		expect(readableName.value).toBe('')
	})

	it('follows changes of the property model', () => {
		const props = reactive({ propModel: { icon: 'Check' } })
		const { icon } = usePropertyModel(props)

		props.propModel = { icon: 'Bell' }

		expect(icon.value).toBe(PROPERTY_ICONS.Bell)
	})
})
