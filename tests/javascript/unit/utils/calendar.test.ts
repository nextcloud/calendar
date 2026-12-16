/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { findCalendarByUrl } from '@/utils/calendar.ts'

describe('utils/calendar findCalendarByUrl', () => {
	it('should find a calendar by its url', () => {
		const calendars = [
			{ url: '/remote.php/dav/calendars/admin/work/' },
			{ url: '/remote.php/dav/calendars/admin/personal/' },
		]

		const calendar = findCalendarByUrl(calendars, '/remote.php/dav/calendars/admin/personal/')

		expect(calendar).toBe(calendars[1])
	})

	it('should find a calendar regardless of the percent-encoding of its url', () => {
		const calendars = [
			{ url: '/remote.php/dav/calendars/jane@example.com/team_shared_by_alice/' },
		]

		const calendar = findCalendarByUrl(calendars, '/remote.php/dav/calendars/jane%40example.com/team_shared_by_alice/')

		expect(calendar).toBe(calendars[0])
	})

	it('should not find a calendar with another url', () => {
		const calendars = [
			{ url: '/remote.php/dav/calendars/bob/team_shared_by_alice/' },
		]

		const calendar = findCalendarByUrl(calendars, '/remote.php/dav/calendars/bob/team_shared_by_alice_shared_by_user1/')

		expect(calendar).toBeUndefined()
	})

	it('should not fail on a malformed percent-encoding', () => {
		const calendars = [
			{ url: '/remote.php/dav/calendars/bob/100%/' },
		]

		const calendar = findCalendarByUrl(calendars, '/remote.php/dav/calendars/bob/100%/')

		expect(calendar).toBe(calendars[0])
	})
})
