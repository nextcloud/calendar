/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
import eventContent, { fitPreviews } from '@/fullcalendar/rendering/eventContent.js'

vi.mock('@nextcloud/router', () => ({
	generateUrl: (url) => '/index.php' + url,
}))

describe('fullcalendar/eventContent test suite', () => {
	beforeEach(() => {
		window.ResizeObserver = vi.fn(function() {
			this.observe = vi.fn()
			this.disconnect = vi.fn()
		})
	})

	afterEach(() => {
		delete window.OCA
		delete window.ResizeObserver
	})

	it('should use the default content for other events', () => {
		expect(eventContent({ event: { title: 'Meeting', extendedProps: {} } })).toBe(true)
	})

	it('should show previews of photos, opening the photos of the day in the viewer', () => {
		const photos = [12, 34, 56, 78, 90].map((fileid) => ({ fileid, filename: `/Photos/${fileid}.jpg`, basename: `${fileid}.jpg`, mime: 'image/jpeg', etag: `e${fileid}` }))

		const { domNodes: [link] } = eventContent({ event: { title: '5 photos', extendedProps: { photos } } })
		expect(window.ResizeObserver.mock.instances[0].observe).toHaveBeenCalledWith(link.querySelector('.fc-event-nc-photos__previews'))

		expect(link.getAttribute('href')).toEqual('/index.php/f/12')
		expect(link.getAttribute('aria-label')).toEqual('5 photos')
		expect([...link.querySelectorAll('.fc-event-nc-photos__previews > img')].map((img) => img.getAttribute('src'))).toEqual([
			'/index.php/core/preview?fileId=12&x=64&y=64&a=0&etag=e12',
			'/index.php/core/preview?fileId=34&x=64&y=64&a=0&etag=e34',
			'/index.php/core/preview?fileId=56&x=64&y=64&a=0&etag=e56',
			'/index.php/core/preview?fileId=78&x=64&y=64&a=0&etag=e78',
			'/index.php/core/preview?fileId=90&x=64&y=64&a=0&etag=e90',
		])

		window.OCA = { Viewer: { open: vi.fn() } }
		const click = new MouseEvent('click', { cancelable: true, bubbles: true })
		link.querySelectorAll('.fc-event-nc-photos__previews > img')[2].dispatchEvent(click)
		expect(click.defaultPrevented).toBe(true)
		expect(window.OCA.Viewer.open).toHaveBeenCalledWith({
			path: '/Photos/56.jpg',
			list: photos.map((photo) => ({ ...photo, hasPreview: true })),
		})

		// A faded preview opens its photo
		const faded = link.querySelector('.fc-event-nc-photos__more img')
		faded.dataset.index = 3
		faded.dispatchEvent(new MouseEvent('click', { cancelable: true, bubbles: true }))
		expect(window.OCA.Viewer.open).toHaveBeenLastCalledWith(expect.objectContaining({ path: '/Photos/78.jpg' }))
	})

	it('should keep the link to the file without the viewer', () => {
		const { domNodes: [link] } = eventContent({ event: { title: '1 photo', extendedProps: { photos: [{ fileid: 12, filename: '/Photos/12.jpg', etag: 'e12' }] } } })

		const click = new MouseEvent('click', { cancelable: true })
		link.dispatchEvent(click)
		expect(click.defaultPrevented).toBe(false)
	})

	describe('fitPreviews', () => {
		const photos = (count) => Array.from({ length: count }, (_, index) => ({ fileid: index + 1, etag: `e${index + 1}` }))
		// Previews of 24px without gaps
		const setup = (count, width) => {
			const link = document.createElement('a')
			Object.defineProperty(link, 'clientWidth', { value: width })
			const images = Array.from({ length: count }, () => {
				const image = document.createElement('img')
				Object.defineProperty(image, 'offsetWidth', { value: 24 })
				return image
			})
			const more = document.createElement('span')
			more.append(document.createElement('img'), document.createElement('img'))
			return { link, images, more, visible: () => images.filter((image) => image.style.display !== 'none').length }
		}

		it('should show all previews that fit', () => {
			const { link, images, more, visible } = setup(3, 100)
			fitPreviews(link, images, more, photos(3))
			expect(visible()).toBe(3)
			expect(more.style.display).toBe('none')
			expect(link.classList.contains('fc-event-nc-photos__previews--more')).toBe(false)
		})

		it('should show as many previews as fit, then the next two faded out', () => {
			// 3 previews (72px) and at least half a preview (12px) fit in 100px
			const { link, images, more, visible } = setup(10, 100)
			fitPreviews(link, images, more, photos(10))
			expect(visible()).toBe(3)
			expect(more.style.display).toBe('')
			expect(link.classList.contains('fc-event-nc-photos__previews--more')).toBe(true)
			expect([...more.children].map((image) => image.dataset.index)).toEqual(['3', '4'])
			expect(more.firstChild.getAttribute('src')).toBe('/index.php/core/preview?fileId=4&x=64&y=64&a=0&etag=e4')
		})

		it('should fade only the photos there are', () => {
			const { link, images, more, visible } = setup(5, 100)
			fitPreviews(link, images, more, photos(5))
			expect(visible()).toBe(3)
			expect([...more.children].map((image) => image.style.display)).toEqual(['', ''])

			const second = setup(4, 90)
			fitPreviews(second.link, second.images, second.more, photos(4))
			expect(second.visible()).toBe(3)
			expect([...second.more.children].map((image) => image.style.display)).toEqual(['', 'none'])
		})

		it('should fade the next photos beyond the rendered previews', () => {
			const { link, images, more, visible } = setup(2, 100)
			fitPreviews(link, images, more, photos(120))
			expect(visible()).toBe(2)
			expect(more.firstChild.dataset.index).toBe('2')
		})

		it('should always show one preview', () => {
			const { link, images, more, visible } = setup(5, 30)
			fitPreviews(link, images, more, photos(5))
			expect(visible()).toBe(1)
			expect(more.style.display).toBe('')
		})
	})
})
