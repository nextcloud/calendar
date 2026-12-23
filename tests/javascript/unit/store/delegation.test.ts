/*!
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { createPinia, setActivePinia } from 'pinia'
import { findCalendarsAtUrl, getClient } from '@/services/caldavService.js'
import useCalendarsStore from '@/store/calendars.js'
import useDelegationStore from '@/store/delegation.ts'

vi.mock('@/services/caldavService.js', () => ({
	findCalendarsAtUrl: vi.fn(),
	findPrincipalByUrl: vi.fn(),
	getClient: vi.fn(),
}))
vi.mock('@/store/principals.js', () => ({
	default: () => ({
		getCurrentUserPrincipal: { url: '/remote.php/dav/principals/users/delegate/' },
		fetchPrincipalByUrl: async ({ url }: { url: string }) => ({ url }),
	}),
}))

/**
 * Build a writable cdav calendar in the given delegator's calendar home.
 *
 * @param user The delegator's user id
 */
function writableDavCalendar(user: string) {
	return {
		url: `/remote.php/dav/calendars/${user}/personal/`,
		displayname: 'Personal',
		color: '#0082c9',
		components: ['VEVENT'],
		owner: `/remote.php/dav/principals/users/${user}/`,
		isShareable: () => false,
		isPublishable: () => false,
		canCreateObject: () => true,
		canModifyObject: () => true,
		canDeleteObject: () => true,
	}
}

describe('store/delegation test suite', () => {
	beforeEach(() => {
		setActivePinia(createPinia())
		vi.mocked(getClient).mockReturnValue({
			getCalendarHomeUrlForPrincipal: async (url: string) => url.replace('principals/users', 'calendars'),
		} as never)
		vi.mocked(findCalendarsAtUrl).mockImplementation(async (url: string) => [writableDavCalendar(url.split('/').at(-2) as string)])
	})

	it.each([
		['read', false],
		['write', true],
	] as const)('grants object permissions to calendars of %s delegators', async (permission, allowed) => {
		const delegationStore = useDelegationStore()
		const calendarsStore = useCalendarsStore()
		delegationStore.delegators = [{ principalUrl: '/remote.php/dav/principals/users/alice/', permission }]

		await delegationStore.fetchDelegatedCalendars()

		expect(calendarsStore.calendars).toHaveLength(1)
		expect(calendarsStore.calendars[0]).toMatchObject({
			isDelegated: true,
			canCreateObject: allowed,
			canModifyObject: allowed,
			canDeleteObject: allowed,
		})
	})
})
