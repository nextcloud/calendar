/*!
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import HttpClient from '@nextcloud/axios'
import SharingSearch from '@/components/AppNavigation/EditCalendarModal/SharingSearch.vue'
import { principalPropertySearchByDisplaynameOrEmail } from '@/services/caldavService.js'
import logger from '@/utils/logger.js'

vi.mock('@nextcloud/axios')
vi.mock('@/services/caldavService.js')
vi.mock('@/utils/logger.js', () => ({ default: { error: vi.fn() } }))

const error = new Error('Request failed')

describe('components/AppNavigation/EditCalendarModal/SharingSearch', () => {
	beforeEach(() => {
		vi.clearAllMocks()
		vi.mocked(principalPropertySearchByDisplaynameOrEmail).mockRejectedValue(error)
		vi.mocked(HttpClient.get).mockRejectedValue(error)
	})

	it.each([
		['findShareesFromDav', 'Failed to search for sharees via DAV'],
		['findShareesFromCircles', 'Failed to search for sharees via circles'],
		['findRemoteSharees', 'Failed to search for remote sharees'],
	] as const)('logs the failed request and finds nothing in %s', async (method, message) => {
		const search = SharingSearch.methods![method].bind({ supportsFederatedCalendars: true })

		await expect(search('alice', [], [])).resolves.toEqual([])

		expect(logger.error).toHaveBeenCalledExactlyOnceWith(message, { error })
	})
})
