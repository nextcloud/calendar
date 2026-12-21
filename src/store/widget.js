/**
 * SPDX-FileCopyrightText: 2024 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { defineStore } from 'pinia'

export default defineStore('widget', {
	state: () => {
		return {
			widgetView: 'dayGridMonth',
			widgetDate: 'now',
		}
	},
	actions: {
		setWidgetView({ viewName }) {
			this.widgetView = viewName
		},

		setWidgetDate({ widgetDate }) {
			this.widgetDate = widgetDate
		},
	},
})
