/**
 * SPDX-FileCopyrightText: 2021 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

/**
 * Remove the mailto prefix from a URI and return it
 *
 * @param {string} uri URI to remove the prefix from
 * @return {string} URI without a mailto prefix
 */
export function removeMailtoPrefix(uri) {
	if (typeof uri !== 'string') {
		return ''
	}

	if (uri.toLowerCase().startsWith('mailto:')) {
		return uri.slice(7)
	}

	return uri
}

/**
 * Add the mailto prefix to a URI if it doesn't have one yet and return it
 *
 * @param {string} uri URI to add the prefix to
 * @return {string} URI with a mailto prefix
 */
export function addMailtoPrefix(uri) {
	if (typeof uri !== 'string') {
		return 'mailto:'
	}

	if (uri.startsWith('mailto:')) {
		return uri
	}

	return `mailto:${uri}`
}

/**
 * Get the display name of an organizer
 *
 * @param {?object} organizer Organizer object to extract a display name from
 * @return {string} Display name of given organizer
 */
export function organizerDisplayName(organizer) {
	if (!organizer) {
		return ''
	}

	if (organizer.commonName) {
		return organizer.commonName
	}

	return removeMailtoPrefix(organizer.uri)
}

/**
 * Check if a resource booking is still pending, i.e. the resource has neither
 * accepted nor declined and the server has not reported a scheduling result yet
 *
 * @param {string} participationStatus PARTSTAT of the resource attendee
 * @param {string} scheduleStatus SCHEDULE-STATUS parameter value of the resource attendee
 * @return {boolean} True if the booking outcome is still unknown
 */
export function isPendingResourceBooking(participationStatus, scheduleStatus) {
	return !['ACCEPTED', 'DECLINED', 'TENTATIVE'].includes(participationStatus)
		&& (!scheduleStatus || scheduleStatus === '1.0')
}

/**
 * Get all attendees that are rooms
 *
 * @param {object[]} attendees Attendees of an event
 * @return {object[]} Attendees with a ROOM calendar user type
 */
export function getRoomAttendees(attendees) {
	if (!Array.isArray(attendees)) {
		return []
	}

	return attendees.filter((attendee) => attendee?.attendeeProperty?.userType === 'ROOM')
}

/*
 * Heuristically check if an email address looks like a mailing list address
 *
 * @param {string} email Email address to check (with or without mailto: prefix)
 * @return {boolean} True if the address looks like a mailing list
 */
export function looksLikeMailingList(email) {
	if (typeof email !== 'string') {
		return false
	}

	const address = removeMailtoPrefix(email).toLowerCase()
	const atIndex = address.indexOf('@')
	if (atIndex === -1) {
		return false
	}

	const local = address.slice(0, atIndex)
	const domain = address.slice(atIndex + 1)

	const exactMatches = new Set([
		'list',
		'lists',
		'ml',
		'announce',
		'announcements',
		'noreply',
		'no-reply',
		'newsletter',
		'newsletters',
		'mailer-daemon',
		'postmaster',
		'sympa',
		'majordomo',
		'listserv',
		'mailman',
		'dmarc',
		'bounce',
		'bounces',
		'subscribe',
		'unsubscribe',
	])
	if (exactMatches.has(local)) {
		return true
	}

	const suffixes = [
		'-bounces',
		'-request',
		'-subscribe',
		'-unsubscribe',
		'-owner',
		'-help',
		'-announce',
		'-devel',
		'-discuss',
		'-commits',
		'-bugs',
		'-patches',
		'-users',
		'-list',
		'+bounces',
		'+subscribe',
	]
	if (suffixes.some((s) => local.endsWith(s))) {
		return true
	}

	const knownDomains = new Set([
		'googlegroups.com',
		'groups.io',
		'freelists.org',
		'yahoogroups.com',
		'listserv.com',
		'topica.com',
	])
	if (knownDomains.has(domain)) {
		return true
	}

	const knownSubdomainPrefixes = ['lists.', 'ml.', 'listserv.', 'mailman.', 'sympa.']
	if (knownSubdomainPrefixes.some((p) => domain.startsWith(p))) {
		return true
	}

	return false
}

/**
 * Check if the current user may act as the organizer of an event.
 * This is the case if the current user is the organizer, or if the event
 * lives in a calendar delegated to the current user with write access and
 * the organizer is the delegator.
 *
 * @param {string} currentUserPrincipalEmail Email address of the current user
 * @param {?string} organizer URI of the organizer (with or without mailto prefix)
 * @param {?object} calendar Calendar the event belongs to
 * @param {?string} delegatorEmail Email address of the delegator of the calendar
 * @return {boolean}
 */
export function isOrganizerOrDelegate(currentUserPrincipalEmail, organizer, calendar, delegatorEmail) {
	if (!organizer || !currentUserPrincipalEmail) {
		return true
	}

	const organizerEmail = removeMailtoPrefix(organizer).toLowerCase()
	if (organizerEmail === removeMailtoPrefix(currentUserPrincipalEmail).toLowerCase()) {
		return true
	}

	if (!calendar?.isDelegated || calendar.readOnly || !(calendar.canCreateObject || calendar.canModifyObject)) {
		return false
	}

	return !!delegatorEmail && organizerEmail === removeMailtoPrefix(delegatorEmail).toLowerCase()
}
