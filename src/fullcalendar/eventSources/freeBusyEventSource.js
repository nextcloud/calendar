/**
 * SPDX-FileCopyrightText: 2025 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

/**
 * Returns an event source for event free-busy
 *
 * @param {string} id Identification for this source
 * @param {function(Date, Date): Promise<{events?: object[], error?: Error}>} loadBusySlots Loads the busy slots of a range
 * @return {{startEditable: boolean, resourceEditable: boolean, editable: boolean, id: string, durationEditable: boolean, events: events, color: string}}
 */
export default function(id, loadBusySlots) {
	return {
		id: 'free-busy-event-source-' + id,
		editable: false,
		startEditable: false,
		durationEditable: false,
		resourceEditable: false,
		events: async ({ start, end }, successCallback, failureCallback) => {
			const result = await loadBusySlots(start, end)
			if (result.error) {
				failureCallback(result.error)
			} else {
				successCallback(result.events)
			}
		},
	}
}
