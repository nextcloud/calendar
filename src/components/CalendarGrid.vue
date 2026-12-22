<!--
  - SPDX-FileCopyrightText: 2020 Nextcloud GmbH and Nextcloud contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->

<template>
	<FullCalendar
		ref="fullCalendar"
		:class="isWidget ? 'fullcalendar-widget' : ''"
		:options="options" />
	<Teleport v-if="reference" :to="reference.element">
		<NcPopover
			class="reference-popover"
			popoverBaseClass="reference-popover__popper"
			:noFocusTrap="true"
			:autoBoundaryMaxSize="true"
			placement="bottom"
			:shown="true"
			:triggers="[]"
			popupRole="dialog"
			@applyShow="focusReferencePopover"
			@update:shown="setReferencePopoverShown">
			<template #trigger="{ attrs }">
				<span v-bind="attrs" />
			</template>
			<DeckCardPopover
				ref="deckCardPopover"
				:deckCard="reference.data.richObject"
				@close="closeReference" />
		</NcPopover>
	</Teleport>
</template>

<script>

import dayGridPlugin from '@fullcalendar/daygrid'
import interactionPlugin from '@fullcalendar/interaction'
import listPlugin from '@fullcalendar/list'
import multiMonthPlugin from '@fullcalendar/multimonth'
import timeGridPlugin from '@fullcalendar/timegrid'
// Import FullCalendar itself
import FullCalendar from '@fullcalendar/vue3'
import { DateTimeValue } from '@nextcloud/calendar-js'
import { NcPopover } from '@nextcloud/vue'
// Import other dependencies
import debounce from 'debounce'
import { mapState, mapStores } from 'pinia'
import { isNavigationFailure, NavigationFailureType } from 'vue-router'
// Import event sources
import DeckCardPopover from '@/components/DeckCardPopover.vue'
import eventSource from '@/fullcalendar/eventSources/eventSource.js'
// Import interaction handlers
import eventAllow from '@/fullcalendar/interaction/eventAllow.js'
import eventClick from '@/fullcalendar/interaction/eventClick.js'
import eventDrop from '@/fullcalendar/interaction/eventDrop.js'
import eventResize from '@/fullcalendar/interaction/eventResize.js'
import navLinkDayClick from '@/fullcalendar/interaction/navLinkDayClick.js'
import navLinkWeekClick from '@/fullcalendar/interaction/navLinkWeekClick.js'
import select from '@/fullcalendar/interaction/select.js'
// Import localization plugins
import { getDateFormattingConfig } from '@/fullcalendar/localization/dateFormattingConfig.js'
import { getFullCalendarLocale } from '@/fullcalendar/localization/localeProvider.js'
import momentPlugin from '@/fullcalendar/localization/momentPlugin.js'
// Import rendering handlers
import dayCellDidMount from '@/fullcalendar/rendering/dayCellDidMount.js'
import dayHeaderDidMount from '@/fullcalendar/rendering/dayHeaderDidMount.js'
import eventDidMount from '@/fullcalendar/rendering/eventDidMount.js'
import {
	allDayFirst,
	allDayOrder,
	partDayOrder,
} from '@/fullcalendar/rendering/eventOrder.js'
import noEventsDidMount from '@/fullcalendar/rendering/noEventsDidMount.js'
// Import timezone plugins
import VTimezoneNamedTimezone from '@/fullcalendar/timezones/vtimezoneNamedTimezoneImpl.js'
import { resolveReference } from '@/services/referenceService.ts'
import useCalendarObjectsStore from '@/store/calendarObjects.js'
import useCalendarsStore from '@/store/calendars.js'
import useFetchedTimeRangesStore from '@/store/fetchedTimeRanges.js'
import useSettingsStore from '@/store/settings.js'
import useWidgetStore from '@/store/widget.js'
import { findCalendarByUrl } from '@/utils/calendar.ts'
import { getAllObjectsInTimeRange } from '@/utils/calendarObject.js'
import { getYYYYMMDDFromFirstdayParam } from '@/utils/date.js'
import { getCalendarView, ROLLING_YEAR_LIST_VIEW } from '@/utils/router.js'

export default {
	name: 'CalendarGrid',
	components: {
		FullCalendar,
		DeckCardPopover,
		NcPopover,
	},

	props: {
		isWidget: {
			type: Boolean,
			default: false,
		},

		url: {
			type: String,
			required: false,
		},

		/**
		 * Whether or not the user is authenticated
		 */
		isAuthenticatedUser: {
			type: Boolean,
			required: true,
		},
	},

	data() {
		return {
			reference: null,
			referenceRequest: 0,
			updateTodayJob: null,
			updateTodayJobPreviousDate: null,
		}
	},

	computed: {
		...mapStores(
			useCalendarsStore,
			useSettingsStore,
			useCalendarObjectsStore,
			useFetchedTimeRangesStore,
		),

		...mapState(useSettingsStore, {
			timezoneId: 'getResolvedTimezone',
		}),

		...mapState(useSettingsStore, [
			'eventLimit',
			'showWeekends',
			'showWeekNumbers',
			'slotDuration',
			'searchQuery',
		]),

		...mapState(useCalendarObjectsStore, ['modificationCount']),
		...mapState(useWidgetStore, [
			'widgetView',
			'widgetDate',
		]),

		options() {
			const firstDay = this.isWidget ? this.widgetDate : this.$route?.params.firstDay
			const initialView = this.isWidget
				? getCalendarView(this.widgetView, 'year')
				: getCalendarView(this.$route?.params.view, this.$route?.query?.show)

			return {
				// Initialization:
				initialDate: getYYYYMMDDFromFirstdayParam(firstDay ?? 'now'),
				initialView,
				// Data
				eventSources: this.eventSources,
				// Events without a calendar, such as the selection of a new event, use the color of the calendar new events are created in
				eventColor: this.calendarsStore.sortedCalendars[0]?.color,
				// Plugins
				plugins: this.plugins,
				// Interaction
				editable: this.isEditable,
				selectable: this.isAuthenticatedUser,
				eventAllow,
				eventClick: eventClick(
					this.$router,
					this.$route,
					window,
					this.isWidget,
					this.$refs,
					this.isAuthenticatedUser && !this.isWidget ? this.showReference : undefined,
				),

				eventDrop: this.isWidget ? false : (...args) => eventDrop(this.$refs.fullCalendar.getApi())(...args),
				eventResize: this.isWidget ? false : eventResize(),
				eventResizableFromStart: true,
				navLinkDayClick: this.isWidget ? false : navLinkDayClick(this.$router, this.$route),
				navLinkWeekClick: this.isWidget ? false : navLinkWeekClick(this.$router, this.$route),
				select: this.isWidget ? false : select(this.$router, this.$route, window),
				navLinks: true,
				selectLongPressDelay: 500,
				// Localization
				...getDateFormattingConfig(),
				...getFullCalendarLocale(),
				// Rendering
				dayCellDidMount,
				dayHeaderDidMount,
				eventDidMount,
				noEventsDidMount,
				eventOrder: [allDayFirst, allDayOrder, partDayOrder],
				forceEventDuration: false,
				headerToolbar: false,
				height: '100%',
				slotDuration: this.slotDuration,
				expandRows: true,
				weekNumbers: this.showWeekNumbers,
				weekends: this.showWeekends,
				dayMaxEventRows: this.eventLimit,
				selectMirror: true,
				lazyFetching: false,
				nowIndicator: true,
				progressiveEventRendering: true,
				unselectAuto: false,
				// Timezones:
				timeZone: this.timezoneId,
				// Disable jumping in week view and day view when clicking on any event using the simple editor
				scrollTimeReset: false,
				// There is a custom resize observer
				handleWindowResize: false,
				// Dropping Tasks
				droppable: true,
				eventReceive: this.handleEventReceive,
				eventShortHeight: 38,
				loading: this.scrollToCalendarDate,
			}
		},

		eventSources() {
			if (this.isWidget) {
				const calendar = this.url ? findCalendarByUrl(this.calendarsStore.calendars, this.url) : undefined
				if (!calendar) {
					return []
				}
				return [calendar].map(eventSource())
			}
			return this.calendarsStore.enabledCalendars.map(eventSource())
		},

		/**
		 * FullCalendar Plugins
		 *
		 * @return {(PluginDef)[]}
		 */
		plugins() {
			return [
				momentPlugin,
				VTimezoneNamedTimezone,
				dayGridPlugin,
				interactionPlugin,
				listPlugin,
				timeGridPlugin,
				multiMonthPlugin,
			]
		},

		isEditable() {
			// We do not allow drag and drop when the editor is open.
			return this.isAuthenticatedUser
				&& this.$route?.name !== 'EditPopoverView'
				&& this.$route?.name !== 'EditFullView'
		},
	},

	watch: {
		widgetView(newView) {
			const calendarApi = this.$refs.fullCalendar.getApi()
			calendarApi.changeView(getCalendarView(newView, 'year'))
		},

		widgetDate(newDate) {
			const calendarApi = this.$refs.fullCalendar.getApi()
			calendarApi.gotoDate(getYYYYMMDDFromFirstdayParam(newDate))
		},

		modificationCount: debounce(function() {
			const calendarApi = this.$refs.fullCalendar.getApi()
			calendarApi.refetchEvents()
		}, 50),

		searchQuery: debounce(function() {
			const calendarApi = this.$refs.fullCalendar.getApi()
			calendarApi.refetchEvents()
		}, 300),
	},

	/**
	 * FullCalendar 5 is using calculated px values for the width
	 * of its views.
	 * Hence a simple `width: 100%` won't assure that the calendar-grid
	 * is always using the full available width.
	 *
	 * Toggling the AppNavigation or AppFull will change the amount
	 * of available space, but it will not be covered by the window
	 * resize event, because the actual window size did not change.
	 *
	 * To make sure, that the calendar-grid is always using all space,
	 * we have to register a resize-observer here, that will automatically
	 * update the fullCalendar size, when the available space changes.
	 */
	mounted() {
		if (window.ResizeObserver) {
			this.updateSizeDebounced = debounce(() => {
				this.$refs.fullCalendar
					.getApi()
					.updateSize()
			}, 100)
			this.resizeObserver = new ResizeObserver(this.updateSizeDebounced)
			this.resizeObserver.observe(this.$refs.fullCalendar.$el)
		}
	},

	beforeUnmount() {
		this.resizeObserver?.disconnect()
		this.updateSizeDebounced?.clear()
		clearInterval(this.updateTodayJob)
	},

	async created() {
		this.updateTodayJob = setInterval(() => {
			const newDate = getYYYYMMDDFromFirstdayParam('now')

			if (this.updateTodayJobPreviousDate === null) {
				this.updateTodayJobPreviousDate = newDate
				return
			}

			if (this.updateTodayJobPreviousDate !== newDate) {
				this.updateTodayJobPreviousDate = newDate

				const calendarApi = this.$refs.fullCalendar.getApi()
				calendarApi.render()
			}
		}, 1000)

		/**
		 * This view is not used as a router view,
		 * hence we can't use beforeRouteUpdate directly.
		 */
		if (!this.isWidget) {
			this.$router.beforeEach((to, from, next) => {
				const view = getCalendarView(to.params.view, to.query.show)
				const viewChanged = view !== getCalendarView(from.params.view, from.query.show)

				if (to.params.firstDay !== from.params.firstDay || (viewChanged && view === ROLLING_YEAR_LIST_VIEW)) {
					const calendarApi = this.$refs.fullCalendar.getApi()
					calendarApi.gotoDate(getYYYYMMDDFromFirstdayParam(to.params.firstDay))
				}
				if (viewChanged) {
					const calendarApi = this.$refs.fullCalendar.getApi()
					calendarApi.changeView(view)
					this.saveNewView(to.params.view)
				}

				if ((from.name === 'NewPopoverView' || from.name === 'NewFullView')
					&& to.name !== 'NewPopoverView'
					&& to.name !== 'NewFullView') {
					const calendarApi = this.$refs.fullCalendar.getApi()
					calendarApi.unselect()
				}

				next()
			})

			// Navigating to the current route skips beforeEach but still triggers afterEach
			this.$router.afterEach((to, from, failure) => {
				if (isNavigationFailure(failure, NavigationFailureType.duplicated) && to.params.firstDay === 'now') {
					this.scrollToCalendarDate(false)
				}
			})

			// Trigger the select event programmatically on initial page load to show the new event
			// in the grid. Wait for the next tick because the ref isn't available right away.
			await this.$nextTick()
			if (['NewPopoverView', 'NewFullView'].includes(this.$route.name)) {
				const start = new Date(parseInt(this.$route.params.dtstart) * 1000)
				const end = new Date(parseInt(this.$route.params.dtend) * 1000)
				if (!isNaN(start.getTime()) && !isNaN(end.getTime())) {
					const calendarApi = this.$refs.fullCalendar.getApi()
					calendarApi.select({
						start,
						end,
						allDay: this.$route.params.allDay === '1',
					})
				}
			}
		}
	},

	methods: {
		/**
		 * Resolve a reference and show it in a popover next to the clicked element.
		 *
		 * @param {object} data The destructuring object
		 * @param {string} data.url The link to resolve
		 * @param {HTMLElement} data.el The clicked element
		 * @return {Promise<boolean>} Whether the popover is shown
		 */
		async showReference({ url, el }) {
			const request = ++this.referenceRequest
			this.reference = null
			const data = await resolveReference(url)
			if (data?.richObjectType !== 'deck-card' || request !== this.referenceRequest) {
				return false
			}

			this.reference = {
				element: el.querySelector('.fc-list-event-title') ?? el,
				returnFocusElement: el,
				data,
			}
			return true
		},

		setReferencePopoverShown(shown) {
			if (!shown) {
				this.reference = null
			}
		},

		/**
		 * Move focus into the reference popover once it is visible.
		 */
		focusReferencePopover() {
			requestAnimationFrame(() => this.$refs.deckCardPopover?.$el.focus())
		},

		/**
		 * Close the reference popover and return focus to the clicked event.
		 */
		closeReference() {
			this.reference?.returnFocusElement.focus()
			this.reference = null
		},

		/**
		 * Scroll the monthly views to today or the yearly list to the selected date.
		 *
		 * @param {boolean} isLoading Whether the calendar is still loading
		 */
		scrollToCalendarDate(isLoading) {
			if (isLoading) {
				return
			}
			this.$nextTick(() => {
				const fullCalendar = this.$refs.fullCalendar
				const calendarApi = fullCalendar?.getApi()
				const view = calendarApi?.view.type
				if (view === ROLLING_YEAR_LIST_VIEW) {
					const date = calendarApi.formatIso(calendarApi.getDate(), true)
					const days = fullCalendar.$el.querySelectorAll('.fc-list-day[data-date]')
					const target = Array.from(days).find((day) => day.dataset.date >= date)
					this.scrollToElement(target, { block: 'start' })
					return
				}

				if (view === 'dayGridMonth' || view === 'listMonth') {
					const today = fullCalendar.$el.querySelector('.fc-day-today')
					this.scrollToElement(today, { block: view === 'dayGridMonth' ? 'nearest' : 'start', behavior: 'smooth' })
				}
			})
		},

		/**
		 * Scroll to an element of the grid. In a widget only the scroller of the grid moves,
		 * as scrollIntoView() also scrolls the page the widget is embedded in.
		 *
		 * @param {Element|null|undefined} element The element to scroll to
		 * @param {ScrollIntoViewOptions} options The options of scrollIntoView(), a widget supports the blocks start and nearest
		 */
		scrollToElement(element, options) {
			if (!this.isWidget) {
				element?.scrollIntoView(options)
				return
			}

			const scroller = element?.closest('.fc-scroller')
			if (!scroller) {
				return
			}

			const elementRect = element.getBoundingClientRect()
			const scrollerRect = scroller.getBoundingClientRect()
			let top = elementRect.top - scrollerRect.top
			if (options.block === 'nearest') {
				top = Math.min(top, Math.max(elementRect.bottom - scrollerRect.bottom, 0))
			}
			scroller.scrollBy({ top, behavior: options.behavior })
		},

		/**
		 * When a user changes the view, remember it and
		 * use it the next time they open the calendar app
		 */
		saveNewView: debounce(function(initialView) {
			if (this.isAuthenticatedUser) {
				this.settingsStore.setInitialView({ initialView })
			}
		}, 5000),

		/**
		 * Add a todo task without end date to the calendar
		 *
		 * @param {object} info The FullCalendar eventReceive info
		 */
		async handleEventReceive(info) {
			const { event } = info
			const { objectId, vobjectId, calendarId } = event.extendedProps

			// 1. Get the calenderobject by ID
			const calendarObject = this.calendarObjectsStore.getCalendarObjectById(objectId)

			// 2. Create the due date
			event.setEnd(event.start)
			const dueDate = DateTimeValue.fromJSDate(event.start, false)

			// 3. Update the 'DUE' property for the vtodo object
			const allObjectsInTimeRange = getAllObjectsInTimeRange(calendarObject, event.start, event.start)
			const vtodo = allObjectsInTimeRange.find((el) => el.id === vobjectId)

			// 3.1 Set to Date only value if view is month or year and start date is null or date only value
			const view = this.$route?.params.view
			const isDateOnlyView = view === 'dayGridMonth' || view === 'multiMonthYear'

			if (isDateOnlyView && (!vtodo.hasProperty('dtstart') || vtodo.startDate.isDate)) {
				dueDate.isDate = true
			} else if (!isDateOnlyView && vtodo.startDate?.isDate) {
				vtodo.startDate.isDate = false
			}

			// 3.2 Now do the actual update
			vtodo.deleteAllProperties('due') // Clean old one
			vtodo.updatePropertyWithValue('due', dueDate)

			// 4. Check if start date is before due date and fix it then
			if (vtodo.hasProperty('dtstart') && vtodo.startDate.compare(dueDate) >= 0) {
				const dtStart = dueDate.clone()
				vtodo.updatePropertyWithValue('dtstart', dtStart)
			}

			vtodo.undirtify()

			// 5. Update the calendarobject
			await this.calendarObjectsStore.updateCalendarObject({ calendarObject })

			// 6. Update the affected calendar (maybe unnecessary)
			const calendar = this.calendarsStore.getCalendarById(calendarId)

			const fetchedTimeRanges = this.fetchedTimeRangesStore
				.getAllTimeRangesForCalendar(calendar.id)
			for (const timeRange of fetchedTimeRanges) {
				this.fetchedTimeRangesStore.removeTimeRange({
					timeRangeId: timeRange.id,
				})
				this.calendarsStore.deleteFetchedTimeRangeFromCalendarMutation({
					calendar,
					fetchedTimeRangeId: timeRange.id,
				})
			}

			// 7. Remove the event that was created by full calendar
			event.remove()
		},
	},
}
</script>

<style scoped lang="scss">
.reference-popover {
	position: absolute;
	inset: 0;
	pointer-events: none;
}

:deep(.fc-list-event-title) {
	position: relative;
}

.fullcalendar-widget{
	min-height: 500px;
	:deep(.fc-col-header-cell-cushion){
		font-size: 9px;
	}
}
</style>

<style lang="scss">
// The popover is rendered outside of this component, so it can't be styled with scoped styles
.reference-popover__popper {
	outline: none;

	.v-popper__wrapper {
		box-shadow: 0 var(--default-grid-baseline) calc(var(--default-grid-baseline) * 5) var(--color-box-shadow) !important;
		border-radius: var(--border-radius-large) !important;
	}

	.v-popper__inner {
		display: flex;
		flex-direction: column;
		border: 1px solid var(--color-border);
		border-radius: var(--border-radius-large) !important;

		// Let the popover content shrink to the available height
		> div:first-child {
			display: flex;
			flex-direction: column;
			min-height: 0;
		}
	}
}
</style>
