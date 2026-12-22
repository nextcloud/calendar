/*!
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import axios from '@nextcloud/axios'
import { getDefaultCalendarObject } from '@/models/calendar.js'
import { findPublicCalendarsByTokens } from '@/services/caldavService.js'
import { fetchCalendarLinks, findLinkedCalendar } from '@/services/calendarLinkService.ts'
import { resolveReference } from '@/services/referenceService.ts'

vi.mock('@nextcloud/axios')
vi.mock('@nextcloud/router', () => ({
	generateUrl: vi.fn((url) => `/index.php${url}`),
	getBaseUrl: vi.fn(() => 'https://cloud.test'),
}))
vi.mock('@/services/caldavService.js', () => ({ findPublicCalendarsByTokens: vi.fn() }))
vi.mock('@/services/referenceService.ts', () => ({ resolveReference: vi.fn() }))

describe('services/calendarLinkService test suite', () => {
	afterEach(() => {
		vi.clearAllMocks()
	})

	it('should fetch the calendar links', async () => {
		const links = [{ url: '/remote.php/dav/calendars/alice/personal/', link: 'https://cloud.test/apps/calendar/calendar/1' }]
		vi.mocked(axios.get).mockResolvedValue({ data: links })

		await expect(fetchCalendarLinks()).resolves.toEqual(links)
		expect(axios.get).toHaveBeenCalledWith('/index.php/apps/calendar/v1/calendars/links')
	})

	describe('finding the calendar of a link', () => {
		const calendarLink = 'https://cloud.test/apps/calendar/calendar/1'
		const publicLink = 'https://cloud.test/apps/calendar/p/AbC123'
		const personal = getDefaultCalendarObject({ url: '/remote.php/dav/calendars/alice@corp.test/personal/' })
		const team = getDefaultCalendarObject({ url: '/remote.php/dav/calendars/alice@corp.test/team_shared_by_bob/' })

		/**
		 * @param richObject The data of the reference
		 * @param richObjectType The type of the reference
		 */
		function mockReference(richObject: object, richObjectType = 'calendar_widget') {
			vi.mocked(resolveReference).mockResolvedValue({ richObjectType, richObject, openGraphObject: {}, accessible: true })
		}

		it('should find a calendar of the user', async () => {
			mockReference({ url: '/remote.php/dav/calendars/alice%40corp.test/team_shared_by_bob/', isPublic: false })

			const calendar = await findLinkedCalendar(calendarLink, [personal, team])

			expect(calendar).toBe(team)
			expect(resolveReference).toHaveBeenCalledWith(calendarLink)
		})

		it('should find a public calendar', async () => {
			mockReference({ url: '/remote.php/dav/public-calendars/AbC123/', isPublic: true, token: 'AbC123' })
			vi.mocked(findPublicCalendarsByTokens).mockResolvedValue([{
				url: '/remote.php/dav/public-calendars/AbC123/',
				displayname: 'Holidays',
				color: '#0082c9',
				components: ['VEVENT'],
				currentUserPrivilegeSet: [],
				isWriteable: () => true,
				isShareable: () => true,
				isPublishable: () => true,
			}])

			const calendar = await findLinkedCalendar(publicLink, [personal])

			expect(calendar).toMatchObject({ displayName: 'Holidays', color: '#0082c9' })
			expect(findPublicCalendarsByTokens).toHaveBeenCalledWith(['AbC123'])
		})

		it('should find no public calendar that does not exist anymore', async () => {
			mockReference({ url: '/remote.php/dav/public-calendars/AbC123/', isPublic: true, token: 'AbC123' })
			vi.mocked(findPublicCalendarsByTokens).mockResolvedValue([])

			await expect(findLinkedCalendar(publicLink, [personal])).resolves.toBeNull()
		})

		it.each([
			['that is not accessible', () => vi.mocked(resolveReference).mockResolvedValue(null)],
			['to something else', () => mockReference({ url: personal.url }, 'open-graph')],
			['to a calendar that cannot be embedded', () => mockReference({ url: '/remote.php/dav/calendars/alice@corp.test/tasks/' })],
		])('should find no calendar for a link %s', async (_, answer) => {
			answer()

			await expect(findLinkedCalendar(calendarLink, [personal])).resolves.toBeNull()
		})

		it.each([
			'https://other.test/apps/calendar/calendar/1',
			'https://cloud.test.other.test/apps/calendar/calendar/1',
		])('should not ask the server about links to other servers (%s)', async (link) => {
			await expect(findLinkedCalendar(link, [])).resolves.toBeNull()
			expect(resolveReference).not.toHaveBeenCalled()
		})
	})
})
