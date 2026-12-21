/*!
 * SPDX-FileCopyrightText: 2019 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { createPinia, setActivePinia } from 'pinia'
import useDavRestrictionsStore from '@/store/davRestrictions.js'

describe('store/davRestrictions test suite', () => {
	const originalVersion = OC.config.version

	afterEach(() => {
		OC.config.version = originalVersion
	})
	beforeEach(() => {
		setActivePinia(createPinia())
	})

	it('should provide a default state', () => {
		const davRestrictionsStore = useDavRestrictionsStore()

		// Minimum Date should be the start of Unix-Date
		expect(davRestrictionsStore.minimumDate).toEqual('1970-01-01T00:00:00Z')

		// Maximum Date should prevent the Year 2038 problem
		expect(davRestrictionsStore.maximumDate).toEqual('2037-12-31T23:59:59Z')
	})

	it.each([
		['35.0.0', '1970-01-01T00:00:00Z', '2037-12-31T23:59:59Z'],
		['35.0.99', '1970-01-01T00:00:00Z', '2037-12-31T23:59:59Z'],
		['36.0.0', null, null],
		['36.0.0-dev', null, null],
		['37.0.0', null, null],
	])('sets the date limits on Nextcloud %s', (version, minimumDate, maximumDate) => {
		OC.config.version = version

		const store = useDavRestrictionsStore()

		expect(store.minimumDate).toBe(minimumDate)
		expect(store.maximumDate).toBe(maximumDate)
	})

	it('should provide a mutation to set the default value', () => {
		const davRestrictionsStore = useDavRestrictionsStore()

		davRestrictionsStore.loadDavRestrictionsFromServer({
			minimumDate: '2010-01-01T00:00:00Z',
			maximumDate: '2019-12-31T23:59:59Z',
		})

		expect(davRestrictionsStore.$state).toEqual({
			minimumDate: '2010-01-01T00:00:00Z',
			maximumDate: '2019-12-31T23:59:59Z',
		})
	})
})
