/**
 * SPDX-FileCopyrightText: 2019 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { DateTimeValue } from '@nextcloud/calendar-js'
import getTimezoneManager from '@/services/timezoneDataProviderService.js'
import useSettingsStore from '@/store/settings.js'
import logger from '@/utils/logger.js'

/**
 * returns a new Date object
 *
 * @return {Date}
 */
export function dateFactory() {
	return new Date()
}

/**
 * formats a Date object as YYYYMMDD
 *
 * @param {Date} date Date to format
 * @return {string}
 */
export function getYYYYMMDDFromDate(date) {
	return new Date(date.getTime() - (date.getTimezoneOffset() * 60000))
		.toISOString()
		.split('T')[0]
}

/**
 * get unix time from date object
 *
 * @param {Date} date Date to format
 * @return {number}
 */
export function getUnixTimestampFromDate(date) {
	return Math.floor(date.getTime() / 1000)
}

/**
 * Gets a Date-object based on the firstday param used in routes
 *
 * @param {string} firstDayParam The firstday param from the router
 * @return {Date}
 */
export function getDateFromFirstdayParam(firstDayParam) {
	if (firstDayParam === 'now') {
		return dateFactory()
	}

	const [year, month, date] = firstDayParam.split('-')
		.map((str) => parseInt(str, 10))

	if (Number.isNaN(year) || Number.isNaN(month) || Number.isNaN(date)) {
		logger.error('First day parameter contains non-numerical components, falling back to today')
		return dateFactory()
	}

	const dateObject = dateFactory()
	dateObject.setFullYear(year, month - 1, date)
	dateObject.setHours(0, 0, 0, 0)

	return dateObject
}

/**
 * formats firstday param as YYYYMMDD
 *
 * @param {string} firstDayParam The firstday param from the router
 * @return {string}
 */
export function getYYYYMMDDFromFirstdayParam(firstDayParam) {
	if (firstDayParam === 'now') {
		return getYYYYMMDDFromDate(dateFactory())
	}

	return firstDayParam
}

/**
 * Gets a date object based on the given DateTimeValue
 * Ignores given timezone-information
 *
 * @param {DateTimeValue} dateTimeValue Value to get date from
 * @return {Date}
 */
export function getDateFromDateTimeValue(dateTimeValue) {
	return new Date(
		dateTimeValue.year,
		dateTimeValue.month - 1,
		dateTimeValue.day,
		dateTimeValue.hour,
		dateTimeValue.minute,
		0,
		0,
	)
}

/**
 * modifies a date
 *
 * @param {Date} date Date object to modify
 * @param {object} data The destructuring object
 * @param {number} data.day Number of days to add
 * @param {number} data.week Number of weeks to add
 * @param {number} data.month Number of months to add
 * @param {number} data.year Number of years to add
 * @return {Date}
 */
export function modifyDate(date, { day = 0, week = 0, month = 0, year = 0 }) {
	date = new Date(date.getTime())
	date.setDate(date.getDate() + day)
	date.setDate(date.getDate() + week * 7)
	date.setMonth(date.getMonth() + month)
	date.setFullYear(date.getFullYear() + year)

	return date
}

/**
 * Convert a date from UTC to user's timezone
 *
 * @param {Date} date The date to convert (in UTC)
 * @return {Date} Converted date in user's timezone
 */
export function convertDateToUserTimezone(date) {
	const settingsStore = useSettingsStore()
	const userTimezoneId = settingsStore.getResolvedTimezone

	const tzManager = getTimezoneManager()
	const utcTimezone = tzManager.getTimezoneForId('UTC')
	const userTimezone = tzManager.getTimezoneForId(userTimezoneId)

	const dateTimeValue = DateTimeValue.fromJSDate(date, true)
	dateTimeValue.replaceTimezone(utcTimezone)
	return getDateFromDateTimeValue(dateTimeValue.getInTimezone(userTimezone))
}

/**
 * Format a date with specified options
 *
 * @param {Date} date The date to format (in UTC for timed events, local for all-day)
 * @param {string|undefined} locale The locale to use
 * @param {object} options Formatting options
 * @param {boolean} convertTimezone Whether to convert from UTC to user timezone
 * @return {string} Formatted date string
 */
export function formatDateWithTimezone(date, locale, options, convertTimezone = false) {
	const dateToFormat = convertTimezone ? convertDateToUserTimezone(date) : date
	return dateToFormat.toLocaleString(locale ?? 'en_001', options)
}

/**
 * Convert the inclusive end date of an all-day event to FullCalendar's exclusive one
 *
 * @param {Date} end Inclusive end date
 * @return {Date} Exclusive end date
 */
export function toExclusiveAllDayEnd(end) {
	const exclusiveEnd = new Date(end)
	exclusiveEnd.setDate(exclusiveEnd.getDate() + 1)
	return exclusiveEnd
}

/**
 * Convert FullCalendar's exclusive end date of an all-day event to an inclusive one
 *
 * @param {Date} end Exclusive end date
 * @return {Date} Inclusive end date
 */
export function toInclusiveAllDayEnd(end) {
	const inclusiveEnd = new Date(end)
	inclusiveEnd.setDate(inclusiveEnd.getDate() - 1)
	return inclusiveEnd
}

/**
 * Check if an all-day event spans multiple days
 *
 * @param {Date} start Start date
 * @param {Date} end End date (exclusive in FullCalendar)
 * @return {boolean} True if multi-day
 */
export function isMultiDayAllDayEvent(start, end) {
	// FullCalendar all-day end dates are exclusive, so subtract one day
	const adjustedEnd = new Date(end)
	adjustedEnd.setDate(adjustedEnd.getDate() - 1)
	adjustedEnd.setHours(0, 0, 0, 0)

	const startMidnight = new Date(start)
	startMidnight.setHours(0, 0, 0, 0)

	return adjustedEnd.getTime() > startMidnight.getTime()
}
