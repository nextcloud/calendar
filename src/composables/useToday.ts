/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import type { Ref } from 'vue'

import { readonly, ref } from 'vue'
import { getYYYYMMDDFromDate } from '@/utils/date.js'

const CHECK_INTERVAL_MS = 1000

const today = ref<string>(getYYYYMMDDFromDate(new Date()))
let checkJob: ReturnType<typeof setInterval> | null = null

/**
 * The current local date as YYYY-MM-DD
 *
 * @remarks
 * The value is shared by all callers and changes when the date rolls over,
 * so anything resolving the "now" route parameter can react to it.
 */
export function useToday(): Readonly<Ref<string>> {
	if (checkJob === null) {
		checkJob = setInterval(() => {
			today.value = getYYYYMMDDFromDate(new Date())
		}, CHECK_INTERVAL_MS)
	}

	return readonly(today)
}
