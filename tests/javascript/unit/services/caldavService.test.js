/**
 * SPDX-FileCopyrightText: 2019 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

const findAllScheduleOutboxes = vi.hoisted(() => vi.fn())

vi.mock('@nextcloud/cdav-library', () => ({
	default: class {
		calendarHomes = [{ findAllScheduleOutboxes }]
	},
}))
vi.mock('@nextcloud/router', () => ({ generateRemoteUrl: () => '/remote.php/dav' }))

describe('services/caldavService', () => {
	let findSchedulingOutbox

	beforeEach(async () => {
		vi.resetModules()
		findAllScheduleOutboxes.mockReset()
		;({ findSchedulingOutbox } = await import('@/services/caldavService.js'))
	})

	it('looks up the scheduling outbox only once', async () => {
		const outbox = { url: '/outbox/' }
		findAllScheduleOutboxes.mockResolvedValue([outbox])

		const [first, second] = await Promise.all([findSchedulingOutbox(), findSchedulingOutbox()])

		expect(first).toBe(outbox)
		expect(second).toBe(outbox)
		expect(await findSchedulingOutbox()).toBe(outbox)
		expect(findAllScheduleOutboxes).toHaveBeenCalledTimes(1)
	})

	it('looks up the scheduling outbox again after a failure', async () => {
		const outbox = { url: '/outbox/' }
		findAllScheduleOutboxes
			.mockRejectedValueOnce(new Error('Network error'))
			.mockResolvedValueOnce([outbox])

		await expect(findSchedulingOutbox()).rejects.toThrow('Network error')
		expect(await findSchedulingOutbox()).toBe(outbox)
		expect(findAllScheduleOutboxes).toHaveBeenCalledTimes(2)
	})
})
