/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { findCalendarByReferenceUrl } from '@/utils/calendar.ts'

const adminPrincipal = '/remote.php/dav/principals/users/admin/'
const emailPrincipal = '/remote.php/dav/principals/users/jane%40example.com/'

describe('utils/calendar findCalendarByReferenceUrl', () => {
	it('should find a calendar by its exact url', () => {
		const calendars = [
			{ url: '/remote.php/dav/calendars/admin/work/', owner: adminPrincipal },
			{ url: '/remote.php/dav/calendars/admin/personal/', owner: adminPrincipal },
		]

		const calendar = findCalendarByReferenceUrl(calendars, '/remote.php/dav/calendars/admin/personal/')

		expect(calendar).toBe(calendars[1])
	})

	it('should find a calendar shared with the current user by the link of its owner', () => {
		const calendars = [
			{ url: '/remote.php/dav/calendars/bob/personal/', owner: '/remote.php/dav/principals/users/bob/' },
			{ url: '/remote.php/dav/calendars/bob/personal_shared_by_admin/', owner: adminPrincipal },
		]

		const calendar = findCalendarByReferenceUrl(calendars, '/remote.php/dav/calendars/admin/personal/')

		expect(calendar).toBe(calendars[1])
	})

	it('should find an owned calendar by the link of a sharee', () => {
		const calendars = [
			{ url: '/remote.php/dav/calendars/admin/personal/', owner: adminPrincipal },
		]

		const calendar = findCalendarByReferenceUrl(calendars, '/remote.php/dav/calendars/bob/personal_shared_by_admin/')

		expect(calendar).toBe(calendars[0])
	})

	it('should find a calendar shared with the current user by the link of another sharee', () => {
		const calendars = [
			{ url: '/remote.php/dav/calendars/alice/personal_shared_by_admin/', owner: adminPrincipal },
		]

		const calendar = findCalendarByReferenceUrl(calendars, '/remote.php/dav/calendars/bob/personal_shared_by_admin/')

		expect(calendar).toBe(calendars[0])
	})

	it('should compare encoded user ids', () => {
		const calendars = [
			{ url: '/remote.php/dav/calendars/bob/team_shared_by_jane%40example.com/', owner: emailPrincipal },
		]

		const calendar = findCalendarByReferenceUrl(calendars, '/remote.php/dav/calendars/jane%40example.com/team/')

		expect(calendar).toBe(calendars[0])
	})

	it('should not match a calendar of another owner with the same uri', () => {
		const calendars = [
			{ url: '/remote.php/dav/calendars/bob/personal/', owner: '/remote.php/dav/principals/users/bob/' },
			{ url: '/remote.php/dav/calendars/bob/personal_shared_by_alice/', owner: '/remote.php/dav/principals/users/alice/' },
		]

		const calendar = findCalendarByReferenceUrl(calendars, '/remote.php/dav/calendars/admin/personal/')

		expect(calendar).toBeUndefined()
	})
})
