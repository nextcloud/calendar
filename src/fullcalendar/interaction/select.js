/**
 * SPDX-FileCopyrightText: 2019 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { errorCatch } from '@/fullcalendar/utils/errors.js'
import useUiStore from '@/store/ui.ts'

/**
 * Provides a function to select a time-range in the calendar-grid.
 * This will open the new event editor. Based on the user's preference,
 * either the popover or the full.
 *
 * @param {Window} window The window object
 * @return {(info: {start: Date, end: Date, allDay: boolean}) => void}
 */
export default function(window) {
	const uiStore = useUiStore()

	return errorCatch(function({ start, end, allDay }) {
		uiStore.openEditor({
			mode: 'new',
			allDay,
			start: Math.floor(start.getTime() / 1000),
			end: Math.floor(end.getTime() / 1000),
		}, uiStore.resolveEditorKind(window))
	}, 'select')
}
