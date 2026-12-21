/*!
 * SPDX-FileCopyrightText: 2020 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { defineStore } from 'pinia'
import { isAfterVersion } from '@/utils/nextcloudVersion.ts'

export default defineStore('davRestrictions', {
	state: () => {
		return {
			// TODO: Remove both date limits once the minimum supported Nextcloud version is 36.
			minimumDate: isAfterVersion(36) ? null : '1970-01-01T00:00:00Z',
			maximumDate: isAfterVersion(36) ? null : '2037-12-31T23:59:59Z',
		}
	},
	actions: {
		loadDavRestrictionsFromServer({ minimumDate, maximumDate }) {
			this.minimumDate = minimumDate
			this.maximumDate = maximumDate
		},
	},
})
