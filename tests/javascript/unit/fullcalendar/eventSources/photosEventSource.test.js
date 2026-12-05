/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
import axios from '@nextcloud/axios'
import { translatePlural } from '@nextcloud/l10n'
import photosEventSource from '@/fullcalendar/eventSources/photosEventSource.js'

vi.mock('@nextcloud/axios')
vi.mock('@nextcloud/l10n')
vi.mock('@nextcloud/router', () => ({
	generateUrl: (url) => '/index.php' + url,
}))

describe('fullcalendar/photosEventSource test suite', () => {
	it('should provide one background event per day in the time zone of the calendar', async () => {
		translatePlural.mockImplementation((app, singular, plural, count) => (count === 1 ? singular : plural).replace('%n', count))
		const photo = (fileid, takenAt) => ({ fileid, filename: `/Photos/${fileid}.jpg`, takenAt: Date.parse(takenAt) / 1000 })
		const photos = [
			photo(1, '2026-09-19T08:00:00Z'),
			photo(2, '2026-09-19T21:00:00Z'),
			// Already the next day in Berlin
			photo(3, '2026-09-19T22:30:00Z'),
		]
		axios.get.mockResolvedValueOnce({ data: photos })

		const events = await photosEventSource.events({
			start: new Date('2026-08-31T00:00:00Z'),
			end: new Date('2026-10-12T00:00:00Z'),
			timeZone: 'Europe/Berlin',
		})

		expect(axios.get).toHaveBeenCalledWith('/index.php/apps/photos/api/v1/photos-by-date', {
			params: { start: 1788134400, end: 1791763200 },
		})
		expect(events).toEqual([
			expect.objectContaining({ id: 'photos-2026-09-19', title: '2 photos', start: '2026-09-19', allDay: true, display: 'background', extendedProps: { photos: [photos[0], photos[1]] } }),
			expect.objectContaining({ id: 'photos-2026-09-20', title: '1 photo', start: '2026-09-20', extendedProps: { photos: [photos[2]] } }),
		])
	})
})
