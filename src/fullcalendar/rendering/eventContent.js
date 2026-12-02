/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
import { getCurrentUser } from '@nextcloud/auth'
import { generateUrl } from '@nextcloud/router'

// More than fit in the widest column of the day view
const MAX_PREVIEWS = 50

/**
 * Content of events in the calendar grid. Photos from the Photos app show as square previews,
 * opening the photos of that day in the viewer. Other events use the default content.
 *
 * @param {object} data The destructuring object
 * @param {EventApi} data.event The fullcalendar event
 * @return {true|{domNodes: HTMLElement[]}}
 */
export default function({ event }) {
	const photos = event.extendedProps.photos
	if (!photos) {
		return true
	}

	const link = document.createElement('a')
	link.classList.add('fc-event-nc-photos__link')
	link.href = generateUrl(`/f/${photos[0].fileid}`)
	link.title = event.title
	link.setAttribute('aria-label', event.title)
	// Keep the calendar from starting a new event when clicking a preview
	link.addEventListener('mousedown', (e) => e.stopPropagation())
	link.addEventListener('touchstart', (e) => e.stopPropagation())
	link.addEventListener('click', (e) => {
		e.preventDefault()
		openInViewer(photos, Number(e.target.dataset?.index) || 0)
	})

	const images = photos.slice(0, MAX_PREVIEWS).map((photo, index) => {
		const image = createPreview(photo)
		image.dataset.index = index
		return image
	})
	// The next photos, faded out, when not all previews fit
	const more = document.createElement('span')
	more.classList.add('fc-event-nc-photos__more')
	more.append(document.createElement('img'), document.createElement('img'))
	// Inside the link, so its focus outline does not fade out with the previews
	const previews = document.createElement('span')
	previews.classList.add('fc-event-nc-photos__previews')
	previews.append(...images, more)
	link.append(previews)

	const observer = new ResizeObserver(() => {
		if (!previews.isConnected) {
			observer.disconnect()
			return
		}
		fitPreviews(previews, images, more, photos)
	})
	observer.observe(previews)

	return { domNodes: [link] }
}

/**
 * Open the photos of a day in the viewer, at the given one.
 * The viewer is only loaded when needed.
 *
 * @param {object[]} photos All photos of the day
 * @param {number} index The photo to open
 */
export async function openInViewer(photos, index) {
	const [{ File, Permission }, { defaultRemoteURL, defaultRootPath }, { getViewer }] = await Promise.all([
		import('@nextcloud/files'),
		import('@nextcloud/files/dav'),
		import('@nextcloud/viewer'),
	])
	const nodes = photos.map((photo) => new File({
		id: photo.fileid,
		source: `${defaultRemoteURL}${defaultRootPath}${photo.filename}`,
		root: defaultRootPath,
		mime: photo.mime,
		owner: getCurrentUser()?.uid ?? null,
		permissions: Permission.READ,
		attributes: { etag: photo.etag },
	}))
	await getViewer().open(nodes, nodes[index] ?? nodes[0])
}

/**
 * Create the square preview of a photo
 *
 * @param {object} photo The photo
 * @param {HTMLImageElement} [image] The element to use
 * @return {HTMLImageElement}
 */
function createPreview(photo, image = document.createElement('img')) {
	image.src = generateUrl(`/core/preview?fileId=${photo.fileid}&x=64&y=64&a=0&etag=${photo.etag}`)
	image.alt = ''
	image.loading = 'lazy'
	return image
}

/**
 * Show as many previews as fit, then the next ones faded out in the remaining space,
 * which is at least half a preview
 *
 * @param {HTMLElement} container The element with the previews
 * @param {HTMLImageElement[]} images The previews
 * @param {HTMLElement} more The element with the faded previews of the next two photos
 * @param {object[]} photos All photos of the day
 */
export function fitPreviews(container, images, more, photos) {
	const width = container.clientWidth
	const size = images[0].offsetWidth
	const gap = parseFloat(getComputedStyle(container).columnGap) || 0
	const show = (count) => images.forEach((image, index) => {
		image.style.display = index < count ? '' : 'none'
	})

	if (photos.length <= images.length && photos.length * (size + gap) - gap <= width) {
		show(photos.length)
		more.style.display = 'none'
		container.classList.remove('fc-event-nc-photos__previews--more')
		return
	}

	more.style.display = ''
	container.classList.add('fc-event-nc-photos__previews--more')
	const shown = Math.max(1, Math.min(images.length, Math.floor((width - size / 2) / (size + gap))))
	show(shown)
	for (const [offset, image] of [...more.children].entries()) {
		const index = shown + offset
		image.style.display = index < photos.length ? '' : 'none'
		if (index < photos.length && image.dataset.index !== String(index)) {
			image.dataset.index = index
			createPreview(photos[index], image)
		}
	}
}
