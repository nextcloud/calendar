// SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

export type RecurrenceFrequency = 'NONE' | 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY'

export type WeekDay = 'MO' | 'TU' | 'WE' | 'TH' | 'FR' | 'SA' | 'SU'

/**
 * Recurrence-rule object as created by `getDefaultRecurrenceRuleObject()`
 * in `src/models/recurrenceRule.js`
 */
export interface RecurrenceRule {
	/** The calendar-js recurrence-rule value */
	recurrenceRuleValue: unknown
	/** Unsupported frequencies (SECONDLY, MINUTELY, HOURLY) come with `isUnsupported` set */
	frequency: RecurrenceFrequency | string
	/** Positive integer */
	interval: number
	/** Number of occurrences if limited by count, null otherwise */
	count: number | null
	/** Inclusive end date if limited by date, null otherwise */
	until: Date | null
	byDay: WeekDay[]
	byMonth: number[]
	byMonthDay: number[]
	/** Position within the set, e.g. -1 for the last occurrence */
	bySetPosition: number | null
	/** Whether the rule uses parts the editor cannot represent */
	isUnsupported: boolean
}
