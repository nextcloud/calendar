/*!
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import type { CalendarLink } from '@/services/calendarLinkService.ts'

import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import CalendarReferencePicker from '@/views/CalendarReferencePicker.vue'
import { getDefaultCalendarObject } from '@/models/calendar.js'
import { fetchCalendarLinks, findLinkedCalendar } from '@/services/calendarLinkService.ts'
import useCalendarsStore from '@/store/calendars.js'
import usePrincipalsStore from '@/store/principals.js'

vi.mock('@/services/caldavService.js', async (importOriginal) => ({
	...(await importOriginal<object>()),
	initializeClientForUserView: vi.fn(),
}))
vi.mock('@/services/calendarLinkService.ts', () => ({
	fetchCalendarLinks: vi.fn(),
	findLinkedCalendar: vi.fn(),
}))

const ALICE = '/remote.php/dav/principals/users/alice/'
const BOB = '/remote.php/dav/principals/users/bob/'

const personal = getDefaultCalendarObject({ id: 'personal', displayName: 'Personal', url: '/remote.php/dav/calendars/alice/personal/', owner: ALICE, order: 0 })
const project = getDefaultCalendarObject({
	id: 'project',
	displayName: 'Project Apollo',
	url: '/remote.php/dav/calendars/alice/project/',
	owner: ALICE,
	order: 1,
	shares: [{ displayName: 'Team Marketing' }, { displayName: 'Bob' }, { displayName: 'Carol' }],
})
const marketing = getDefaultCalendarObject({ id: 'marketing', displayName: 'Team Marketing', url: '/remote.php/dav/calendars/alice/marketing_shared_by_bob/', owner: BOB, isSharedWithMe: true, order: 2 })
const tasks = getDefaultCalendarObject({ id: 'tasks', displayName: 'Tasks', url: '/remote.php/dav/calendars/alice/tasks/', owner: ALICE, supportsEvents: false, supportsTasks: true })
const birthdays = getDefaultCalendarObject({ id: 'birthdays', displayName: 'Contact birthdays', url: '/remote.php/dav/calendars/alice/contact_birthdays/', owner: ALICE, readOnly: true })
const federated = getDefaultCalendarObject({ id: 'federated', displayName: 'Partner calendar', url: '/remote.php/dav/calendars/alice/federated/', owner: BOB, isSharedWithMe: true })

const calendars = [marketing, tasks, project, birthdays, federated, personal]

/**
 * @param calendar The calendar to link
 * @param calendar.id The id of the calendar
 * @param calendar.url The CalDAV URL of the calendar
 */
function linkTo(calendar: { id: string, url: string }): CalendarLink {
	return { url: calendar.url, link: `https://cloud.test/apps/calendar/calendar/${calendar.id}` }
}

const links = [personal, project, marketing, tasks, birthdays].map(linkTo)

/**
 * Mount the picker once the calendars of the current user are loaded.
 *
 * @param options The calendars of the user and their links
 * @param options.calendars The calendars in the calendar home of the user
 * @param options.links The links returned by the server
 */
async function mountPicker({ calendars: userCalendars = calendars, links: userLinks = links }: { calendars?: typeof calendars, links?: CalendarLink[] | Promise<CalendarLink[]> } = {}) {
	const calendarsStore = useCalendarsStore()
	vi.spyOn(calendarsStore, 'loadCollections').mockImplementation(async () => {
		calendarsStore.calendars = userCalendars
	})
	const principalsStore = usePrincipalsStore()
	vi.spyOn(principalsStore, 'fetchCurrentUserPrincipal').mockResolvedValue(undefined)
	vi.mocked(fetchCalendarLinks).mockReturnValue(Promise.resolve(userLinks))

	const wrapper = mount(CalendarReferencePicker, { attachTo: document.body })
	await flushPromises()
	return wrapper
}

/**
 * @param wrapper The mounted picker
 */
function getItems(wrapper: Awaited<ReturnType<typeof mountPicker>>) {
	return wrapper.findAll('.calendar-reference-picker__list a')
}

describe('views/CalendarReferencePicker test suite', () => {
	let submitted: ReturnType<typeof vi.fn>
	let picked: ReturnType<typeof vi.fn>

	beforeEach(() => {
		setActivePinia(createPinia())
		submitted = vi.fn()
		picked = vi.fn()
		document.body.addEventListener('submit', submitted)
		document.body.addEventListener('pick', picked)
	})

	afterEach(() => {
		document.body.removeEventListener('submit', submitted)
		document.body.removeEventListener('pick', picked)
		document.body.innerHTML = ''
		vi.restoreAllMocks()
	})

	it('should focus the search field', async () => {
		const wrapper = await mountPicker()

		expect(document.activeElement).toBe(wrapper.find('input').element)
	})

	it('should group the calendars that can be embedded like the calendar navigation', async () => {
		const wrapper = await mountPicker()

		const headings = wrapper.findAll('h3').map((heading) => heading.text())
		const items = getItems(wrapper)

		expect(headings).toEqual(['My calendars', 'Shared calendars'])
		expect(items.map((item) => item.attributes('href'))).toEqual([
			'https://cloud.test/apps/calendar/calendar/personal',
			'https://cloud.test/apps/calendar/calendar/project',
			'https://cloud.test/apps/calendar/calendar/marketing',
		])
	})

	it('should list the calendars of a user whose id is encoded differently in the links', async () => {
		const ofEmailUser = { ...personal, url: '/remote.php/dav/calendars/alice@corp.test/personal/' }
		const link = { ...linkTo(personal), url: '/remote.php/dav/calendars/alice%40corp.test/personal/' }

		const wrapper = await mountPicker({ calendars: [ofEmailUser], links: [link] })

		expect(getItems(wrapper).map((item) => item.attributes('href'))).toEqual([link.link])
	})

	it('should describe who can see each calendar', async () => {
		const wrapper = await mountPicker()

		const [personalItem, projectItem, marketingItem] = getItems(wrapper)

		expect(personalItem.text()).toContain('Only visible to you')
		expect(projectItem.text()).toContain('Shared with Team Marketing and 2 others')
		expect(marketingItem.text()).toContain('Shared with you')
	})

	it('should tell when a calendar is only published', async () => {
		const published = { ...personal, publishURL: 'https://cloud.test/remote.php/dav/public-calendars/AbC123' }

		const wrapper = await mountPicker({ calendars: [published], links: [linkTo(published)] })

		expect(getItems(wrapper)[0].text()).toContain('Only shared with a public link')
	})

	it.each([
		[[{ displayName: 'R&D <Berlin>' }], 'Shared with R&D <Berlin>'],
		[[{ displayName: 'R&D <Berlin>' }, { displayName: 'Bob' }, { displayName: 'Carol' }], 'Shared with R&D <Berlin> and 2 others'],
	])('should show the names of sharees unchanged: %j', async (shares, description) => {
		const shared = { ...project, shares }

		const wrapper = await mountPicker({ calendars: [shared], links: [linkTo(shared)] })

		expect(getItems(wrapper)[0].text()).toContain(description)
	})

	it('should filter the calendars by name', async () => {
		const wrapper = await mountPicker()

		await wrapper.find('input').setValue('apollo')

		expect(getItems(wrapper).map((item) => item.attributes('href'))).toEqual(['https://cloud.test/apps/calendar/calendar/project'])
		expect(wrapper.findAll('h3').map((heading) => heading.text())).toEqual(['My calendars'])
	})

	it('should insert a calendar when it is clicked', async () => {
		const wrapper = await mountPicker()

		await getItems(wrapper)[2].trigger('click')

		expect(submitted).toHaveBeenCalledTimes(1)
		expect(submitted.mock.calls[0][0].detail).toBe('https://cloud.test/apps/calendar/calendar/marketing')
		expect(picked.mock.calls[0][0].detail).toEqual({ link: 'https://cloud.test/apps/calendar/calendar/marketing' })
	})

	it('should let the browser open a calendar in a new tab', async () => {
		const wrapper = await mountPicker()

		await getItems(wrapper)[0].trigger('click', { ctrlKey: true })

		expect(submitted).not.toHaveBeenCalled()
	})

	it('should insert the only match on enter', async () => {
		const wrapper = await mountPicker()
		const input = wrapper.find('input')
		await input.setValue('marketing')

		await input.trigger('keydown', { key: 'Enter' })

		expect(submitted.mock.calls[0][0].detail).toBe('https://cloud.test/apps/calendar/calendar/marketing')
	})

	it('should move to the first of several matching calendars on enter', async () => {
		const wrapper = await mountPicker()
		const input = wrapper.find('input')
		await input.setValue('p')

		await input.trigger('keydown', { key: 'Enter' })

		expect(submitted).not.toHaveBeenCalled()
		expect(document.activeElement).toBe(getItems(wrapper)[0].element)
	})

	it('should stay in the search field on enter when no calendar matches', async () => {
		const wrapper = await mountPicker()
		const input = wrapper.find('input')
		await input.setValue('nothing like this')

		await input.trigger('keydown', { key: 'Enter' })

		expect(submitted).not.toHaveBeenCalled()
		expect(document.activeElement).toBe(input.element)
	})

	describe('pasted links', () => {
		const calendarLink = `${window.location.origin}/apps/calendar/calendar/12`
		const linkedCalendar = getDefaultCalendarObject({ url: '/remote.php/dav/calendars/bob/marketing_shared_by_alice/', displayName: 'Team Marketing (alice)', color: '#E9322D' })

		/**
		 * Paste a link into the search field and wait until the picker checked it.
		 *
		 * @param wrapper The mounted picker
		 * @param link The pasted link
		 */
		async function paste(wrapper: Awaited<ReturnType<typeof mountPicker>>, link: string) {
			await wrapper.find('input').setValue(link)
			vi.advanceTimersByTime(300)
			await flushPromises()
		}

		beforeEach(() => {
			vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
			vi.mocked(findLinkedCalendar).mockReset()
		})

		afterEach(() => {
			vi.useRealTimers()
		})

		it('should offer a pasted calendar link under the name of its calendar', async () => {
			vi.mocked(findLinkedCalendar).mockResolvedValue(linkedCalendar)
			const wrapper = await mountPicker()

			await paste(wrapper, ` ${calendarLink} `)
			await wrapper.find('input').trigger('keydown', { key: 'Enter' })

			expect(findLinkedCalendar).toHaveBeenCalledWith(calendarLink, [personal, project, marketing])
			expect(getItems(wrapper).map((item) => item.attributes('href'))).toEqual([calendarLink])
			expect(wrapper.text()).toContain('Team Marketing (alice)')
			expect(wrapper.text()).not.toContain('No calendars found')
			expect(submitted.mock.calls[0][0].detail).toBe(calendarLink)
		})

		it('should insert the link that works for everyone instead of the CalDAV link of a calendar from the list', async () => {
			vi.mocked(findLinkedCalendar).mockImplementation(async (link, embeddable) => embeddable.find(({ url }) => link.endsWith(url)) ?? null)
			const wrapper = await mountPicker()

			await paste(wrapper, `${window.location.origin}${marketing.url}`)
			await wrapper.find('input').trigger('keydown', { key: 'Enter' })

			expect(getItems(wrapper).map((item) => item.attributes('href'))).toEqual([linkTo(marketing).link])
			expect(submitted.mock.calls[0][0].detail).toBe(linkTo(marketing).link)
		})

		it('should not ask the server about the link of a calendar from the list, as browsers cache the answer', async () => {
			const wrapper = await mountPicker()

			await paste(wrapper, linkTo(marketing).link)

			expect(findLinkedCalendar).not.toHaveBeenCalled()
			expect(getItems(wrapper).map((item) => item.attributes('href'))).toEqual([linkTo(marketing).link])
			expect(wrapper.text()).toContain('Team Marketing')
		})

		it('should not insert a pasted link before the calendars are loaded', async () => {
			vi.mocked(findLinkedCalendar).mockResolvedValue(linkedCalendar)
			let loadLinks: (calendarLinks: CalendarLink[]) => void = () => {}
			const wrapper = await mountPicker({
				links: new Promise((resolve) => {
					loadLinks = resolve
				}),
			})

			await paste(wrapper, calendarLink)
			await wrapper.find('input').trigger('keydown', { key: 'Enter' })

			expect(wrapper.findComponent({ name: 'NcLoadingIcon' }).exists()).toBe(true)
			expect(submitted).not.toHaveBeenCalled()

			loadLinks(links)
			await flushPromises()
			vi.advanceTimersByTime(300)
			await flushPromises()

			expect(getItems(wrapper)).toHaveLength(1)
		})

		it('should explain when a link cannot be checked because the calendars could not be loaded', async () => {
			vi.mocked(fetchCalendarLinks).mockRejectedValueOnce(new Error('500'))
			const wrapper = await mountPicker()

			await paste(wrapper, calendarLink)
			await wrapper.find('input').trigger('keydown', { key: 'Enter' })

			expect(wrapper.text()).toContain('Could not load calendars')
			expect(wrapper.text()).not.toContain('No calendar found for this link')
			expect(findLinkedCalendar).not.toHaveBeenCalled()
			expect(submitted).not.toHaveBeenCalled()
		})

		it('should not insert a link without a calendar the user can access', async () => {
			vi.mocked(findLinkedCalendar).mockResolvedValue(null)
			const wrapper = await mountPicker()

			await paste(wrapper, calendarLink)
			await wrapper.find('input').trigger('keydown', { key: 'Enter' })

			expect(wrapper.text()).toContain('No calendar found for this link')
			expect(submitted).not.toHaveBeenCalled()
		})

		it('should only check the link once it stopped changing', async () => {
			vi.mocked(findLinkedCalendar).mockResolvedValue(null)
			const wrapper = await mountPicker()
			const input = wrapper.find('input')

			await input.setValue(`${window.location.origin}/apps/calendar/calendar/1`)
			await input.trigger('keydown', { key: 'Enter' })

			expect(wrapper.findComponent({ name: 'NcLoadingIcon' }).exists()).toBe(true)
			expect(submitted).not.toHaveBeenCalled()

			await paste(wrapper, calendarLink)

			expect(findLinkedCalendar).toHaveBeenCalledTimes(1)
			expect(findLinkedCalendar).toHaveBeenCalledWith(calendarLink, expect.anything())
			expect(wrapper.findComponent({ name: 'NcLoadingIcon' }).exists()).toBe(false)
		})

		it('should not check a link that was removed before it stopped changing', async () => {
			const wrapper = await mountPicker()

			await wrapper.find('input').setValue(calendarLink)
			await wrapper.find('input').setValue('')
			vi.advanceTimersByTime(300)
			await flushPromises()

			expect(findLinkedCalendar).not.toHaveBeenCalled()
		})

		it('should ignore the answer about a link that was replaced in the meantime', async () => {
			let answerFirstLink: (calendar: null) => void = () => {}
			vi.mocked(findLinkedCalendar)
				.mockReturnValueOnce(new Promise((resolve) => {
					answerFirstLink = resolve
				}))
				.mockResolvedValueOnce(linkedCalendar)
			const wrapper = await mountPicker()

			await paste(wrapper, `${window.location.origin}/apps/calendar/calendar/1`)
			await paste(wrapper, calendarLink)
			answerFirstLink(null)
			await flushPromises()

			expect(wrapper.findComponent({ name: 'NcLoadingIcon' }).exists()).toBe(false)
			expect(wrapper.text()).toContain('Team Marketing (alice)')
		})
	})

	it('should move the focus between the search field and the calendars', async () => {
		const wrapper = await mountPicker()
		const input = wrapper.find('input')
		const items = getItems(wrapper)

		await input.trigger('keydown', { key: 'ArrowDown' })
		expect(document.activeElement).toBe(items[0].element)

		await items[0].trigger('keydown', { key: 'ArrowDown' })
		expect(document.activeElement).toBe(items[1].element)

		await items[1].trigger('keydown', { key: 'ArrowUp' })
		await items[0].trigger('keydown', { key: 'ArrowUp' })
		expect(document.activeElement).toBe(input.element)
	})

	it.each([
		['the arrow keys of an input method', { key: 'ArrowDown', isComposing: true }],
		['the enter of an input method', { key: 'Enter', isComposing: true }],
		['the enter of an input method in Safari', { key: 'Enter', keyCode: 229 }],
	])('should ignore %s', async (_, init) => {
		const wrapper = await mountPicker()
		const input = wrapper.find('input')
		await input.setValue('apollo')
		const event = new KeyboardEvent('keydown', { ...init, bubbles: true, cancelable: true })

		input.element.dispatchEvent(event)

		expect(event.defaultPrevented).toBe(false)
		expect(document.activeElement).toBe(input.element)
		expect(submitted).not.toHaveBeenCalled()
	})

	it('should explain when no calendar can be embedded', async () => {
		const wrapper = await mountPicker({ calendars: [tasks, birthdays], links: [linkTo(tasks), linkTo(birthdays)] })

		expect(getItems(wrapper)).toHaveLength(0)
		expect(wrapper.text()).toContain('No calendars found')
	})

	it('should explain when the calendars cannot be loaded', async () => {
		vi.mocked(fetchCalendarLinks).mockRejectedValueOnce(new Error('500'))

		const wrapper = await mountPicker()

		expect(wrapper.text()).toContain('Could not load calendars')
		expect(getItems(wrapper)).toHaveLength(0)
	})
})
