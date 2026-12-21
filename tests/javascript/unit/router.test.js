/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { showError } from '@nextcloud/dialogs'
import { createPinia, setActivePinia } from 'pinia'
import router from '@/router.js'
import useSettingsStore from '@/store/settings.js'

vi.mock('@nextcloud/dialogs', () => ({
	showError: vi.fn(),
}))

vi.mock('@nextcloud/l10n', async (importOriginal) => ({
	...await importOriginal(),
	t: (app, text) => text,
}))

vi.mock('@nextcloud/router', () => ({
	generateUrl: (path) => '/' + path,
	getRootUrl: () => '',
}))

const openProposalMock = vi.fn()
vi.mock('@/store/proposalStore', () => ({
	default: () => ({ openProposal: openProposalMock }),
}))

vi.mock('@nextcloud/initial-state', () => ({
	loadState: vi.fn().mockImplementation((app, key) => {
		if (key === 'initial_view') {
			return 'dayGridMonth'
		}

		if (key === 'skip_popover') {
			return false
		}

		throw new Error(`Unexpected loadState call: ${app}/${key}`)
	}),
}))

vi.mock('@/views/Calendar.vue', () => ({ default: { template: '<div/>' } }))

describe('router redirect test suite', () => {
	beforeEach(() => {
		// Simulate a large screen so the redirects open the popover
		// (jsdom defaults window.innerWidth to 0, which would force 'full' unconditionally)
		window.innerWidth = 1920
		window.innerHeight = 1080
		setActivePinia(createPinia())

		openProposalMock.mockReset()
		showError.mockClear()
	})

	it('redirects / to the initial view', async () => {
		await router.push('/')
		expect(router.currentRoute.value.path).toBe('/dayGridMonth/now')
	})

	it('redirects /p/:tokens to the initial view with the real token', async () => {
		await router.push('/p/e9NifA4gGmfHJo54')
		expect(router.currentRoute.value.path).toBe('/p/e9NifA4gGmfHJo54/dayGridMonth/now')
	})

	it('redirects /public/:tokens to /p/:tokens with the real token', async () => {
		await router.push('/public/e9NifA4gGmfHJo54')
		expect(router.currentRoute.value.path).toBe('/p/e9NifA4gGmfHJo54/dayGridMonth/now')
	})

	it('redirects /embed/:tokens to the initial view with the real token', async () => {
		await router.push('/embed/e9NifA4gGmfHJo54')
		expect(router.currentRoute.value.path).toBe('/embed/e9NifA4gGmfHJo54/dayGridMonth/now')
	})

	it('redirects /new to the initial view', async () => {
		await router.push('/new')
		expect(router.currentRoute.value.path).toMatch(/^\/dayGridMonth\/now\/new\/popover\/0\/\d+\/\d+$/)
	})

	it('redirects /edit/:object with the real object id', async () => {
		await router.push('/edit/someObjectId')
		expect(router.currentRoute.value.path).toBe('/dayGridMonth/now/edit/popover/someObjectId/next')
	})

	it('redirects /edit/:object to the full editor once the user switched off the popover', async () => {
		useSettingsStore().skipPopover = true

		await router.push('/edit/otherObjectId')
		expect(router.currentRoute.value.path).toBe('/dayGridMonth/now/edit/full/otherObjectId/next')
	})

	it('redirects /edit/:object/:recurrenceId with the real object id and recurrence id', async () => {
		await router.push('/edit/someObjectId/20260512T100000')
		expect(router.currentRoute.value.path).toBe('/dayGridMonth/now/edit/popover/someObjectId/20260512T100000')
	})

	it('redirects /new/:allDay/:dtstart/:dtend with the real param values', async () => {
		await router.push('/new/0/2026-05-12/2026-05-13')
		expect(router.currentRoute.value.path).toBe('/dayGridMonth/2026-05-12/new/popover/0/2026-05-12/2026-05-13')
	})

	it('redirects /proposal/view/:proposalId to the initial view and opens the proposal', async () => {
		openProposalMock.mockResolvedValueOnce(true)

		await router.push('/proposal/view/123')

		expect(openProposalMock).toHaveBeenCalledWith(123)
		expect(showError).not.toHaveBeenCalled()
		expect(router.currentRoute.value.path).toBe('/dayGridMonth/now')
	})

	it('shows an error but still redirects when the proposal no longer exists', async () => {
		openProposalMock.mockResolvedValueOnce(false)

		await router.push('/proposal/view/999')

		expect(openProposalMock).toHaveBeenCalledWith(999)
		expect(showError).toHaveBeenCalledTimes(1)
		expect(router.currentRoute.value.path).toBe('/dayGridMonth/now')
	})

	it('shows an error but still redirects when looking up the proposal fails', async () => {
		openProposalMock.mockRejectedValueOnce(new Error('network error'))

		await router.push('/proposal/view/123')

		expect(showError).toHaveBeenCalledTimes(1)
		expect(router.currentRoute.value.path).toBe('/dayGridMonth/now')
	})
})
