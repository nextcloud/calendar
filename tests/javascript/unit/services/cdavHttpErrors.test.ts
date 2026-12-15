/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import axios from '@nextcloud/axios'
import DavClient from '@nextcloud/cdav-library'

describe('published DAV client error handling', () => {
	beforeEach(() => {
		vi.spyOn(axios, 'request')
	})

	afterEach(() => {
		vi.restoreAllMocks()
	})

	it.each([404, 412])('preserves an HTTP %s response even when the Axios error has a request', async (status) => {
		const body = '<d:error xmlns:d="DAV:"><d:message>Event changed or deleted</d:message></d:error>'
		const headers = { 'content-type': 'application/xml', 'x-request-id': 'dav-error' }
		const error = Object.assign(new Error(`Request failed with status code ${status}`), {
			isAxiosError: true,
			request: {},
			response: { status, data: body, headers },
			status,
		})
		vi.mocked(axios.request).mockRejectedValue(error)
		const client = new DavClient({ rootUrl: 'http://localhost/remote.php/dav/' })

		await expect(client.connect({ enableCalDAV: true })).rejects.toMatchObject({ status, body, headers })
	})

	it('keeps a request without an HTTP response distinguishable from a server error', async () => {
		const error = Object.assign(new Error('Network Error'), { isAxiosError: true, request: {} })
		vi.mocked(axios.request).mockRejectedValue(error)
		const client = new DavClient({ rootUrl: 'http://localhost/remote.php/dav/' })

		await expect(client.connect({ enableCalDAV: true })).rejects.toMatchObject({ status: -1, body: null })
	})
})
