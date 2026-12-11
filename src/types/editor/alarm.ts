// SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

export type AlarmUnit = 'seconds' | 'minutes' | 'hours' | 'days' | 'weeks'

/**
 * Alarm object as created by `getDefaultAlarmObject()` in `src/models/alarm.js`
 */
export interface Alarm {
	/** The calendar-js alarm component */
	alarmComponent: {
		getFirstPropertyFirstValue(name: string): unknown
	} | null
	/** DISPLAY, EMAIL, AUDIO or any other type found in the calendar data */
	type: string | null
	isRelative: boolean
	/** Date of an absolute alarm */
	absoluteDate: Date | null
	absoluteTimezoneId: string | null
	relativeIsBefore: boolean | null
	relativeIsRelatedToStart: boolean | null
	relativeUnitTimed: AlarmUnit | null
	relativeAmountTimed: number | null
	relativeUnitAllDay: AlarmUnit | null
	relativeAmountAllDay: number | null
	relativeHoursAllDay: number | null
	relativeMinutesAllDay: number | null
	/** Total amount of seconds of a relative alarm, null for absolute alarms */
	relativeTrigger: number | null
}
