/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
import axios from '@nextcloud/axios'
import { translatePlural as n } from '@nextcloud/l10n'
import { generateUrl } from '@nextcloud/router'
import { getUnixTimestampFromDate } from '@/utils/date.js'

/**
 * FullCalendar event source with one background event for each day with photos, from the Photos app
 */
export default {
	id: 'photos',
	async events({ start, end, timeZone }) {
		const { data: photos } = await axios.get(generateUrl('/apps/photos/api/v1/photos-by-date'), {
			params: {
				start: getUnixTimestampFromDate(start),
				end: getUnixTimestampFromDate(end),
			},
		})

		// The day as YYYY-MM-DD in the time zone of the calendar
		const dayFormat = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' })
		const photosByDay = {}
		for (const photo of photos) {
			const day = dayFormat.format(new Date(photo.takenAt * 1000))
			photosByDay[day] ??= []
			photosByDay[day].push(photo)
		}

		return Object.entries(photosByDay).map(([day, dayPhotos]) => ({
			id: `photos-${day}`,
			title: n('calendar', '%n photo', '%n photos', dayPhotos.length),
			start: day,
			allDay: true,
			display: 'background',
			backgroundColor: 'transparent',
			classNames: ['fc-event-nc-photos'],
			extendedProps: { photos: dayPhotos },
		}))
	},
}
