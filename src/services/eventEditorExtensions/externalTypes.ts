/*!
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

/*
 * Temporary types for libraries and other subsystems that are not typed yet,
 * so that the event editor extension subsystem stays fully typed.
 * Each type covers only what is used here, and is replaced once its source is typed.
 */

/**
 * Calendar object of the edited event (see `src/models/calendarObject.js`),
 * typed only as far as it is used here.
 *
 * Can be replaced by the type of the calendar object once `src/models/calendarObject.js` is typed,
 * e.g. migrated to TypeScript.
 */
export interface EventEditorCalendarObject {
	id?: string | null
	uid: string
	calendarId: string
}
