/**
 * SPDX-FileCopyrightText: 2019 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { showError } from '@nextcloud/dialogs'
import { t } from '@nextcloud/l10n'
import { generateUrl, getRootUrl } from '@nextcloud/router'
import { createRouter, createWebHistory } from 'vue-router'
import Calendar from '@/views/Calendar.vue'
import EditFull from '@/views/EditFull.vue'
import EditSimple from '@/views/EditSimple.vue'
import useProposalStore from '@/store/proposalStore'
import logger from '@/utils/logger.js'
import {
	EditorRouteName,
	getDefaultEndDateForNewEvent,
	getDefaultStartDateForNewEvent,
	getInitialView,
	getPreferredEditorRoute,
} from '@/utils/router.js'

const webRootWithIndexPHP = getRootUrl() + '/index.php'
const doesURLContainIndexPHP = window.location.pathname.startsWith(webRootWithIndexPHP)
const base = generateUrl('apps/calendar', {}, {
	noRewrite: doesURLContainIndexPHP,
})

const router = createRouter({
	history: createWebHistory(base),
	routes: [
		{
			path: '/p/:tokens/:view/:firstDay',
			component: Calendar,
			name: 'PublicCalendarView',
			children: [
				{
					path: '/p/:tokens/:view/:firstDay/view/popover/:object/:recurrenceId',
					name: EditorRouteName.PublicEditPopoverView,
					component: EditSimple,
				},
				{
					path: '/p/:tokens/:view/:firstDay/view/full/:object/:recurrenceId',
					name: EditorRouteName.PublicEditFullView,
					component: EditFull,
				},
			],
		},
		{
			path: '/embed/:tokens/:view/:firstDay',
			component: Calendar,
			name: 'EmbedCalendarView',
			children: [
				{
					path: '/embed/:tokens/:view/:firstDay/view/popover/:object/:recurrenceId',
					name: EditorRouteName.EmbedEditPopoverView,
					component: EditSimple,
				},
				{
					path: '/embed/:tokens/:view/:firstDay/view/full/:object/:recurrenceId',
					name: EditorRouteName.EmbedEditFullView,
					component: EditFull,
				},
			],
		},
		/**
		 * This route is the root-view that does not contain any parameters so far.
		 * Users usually access it by clicking the calendar-icon in the navigation bar.
		 *
		 * It automatically redirects you to the calendar view, showing the current month
		 * in the user's preferred view.
		 */
		{
			path: '/',
			redirect: (to) => {
				const view = getInitialView()
				return {
					path: `/${view}/now`,
					query: { show: view === 'listMonth' ? 'year' : undefined, ...to.query },
				}
			},
		},
		{
			path: '/p/:tokens/:fancyName?',
			redirect: (to) => `/p/${to.params.tokens}/${getInitialView()}/now`,
		},
		{
			path: '/public/:tokens/:fancyName?',
			redirect: (to) => `/p/${to.params.tokens}/${getInitialView()}/now`,
		},
		{
			path: '/embed/:tokens',
			redirect: (to) => `/embed/${to.params.tokens}/${getInitialView()}/now`,
		},
		{
			path: '/new/:view?',
			redirect: (to) => `/${to.params.view || getInitialView()}/now/new/${getPreferredEditorRoute()}/0/${getDefaultStartDateForNewEvent()}/${getDefaultEndDateForNewEvent()}`,
		},
		{
			path: '/new/:allDay/:dtstart/:dtend',
			redirect: (to) => `/${getInitialView()}/${to.params.dtstart}/new/${getPreferredEditorRoute()}/${to.params.allDay}/${to.params.dtstart}/${to.params.dtend}`,
		},
		{
			path: '/edit/:object',
			redirect: (to) => `/${getInitialView()}/now/edit/${getPreferredEditorRoute()}/${to.params.object}/next`,
		},
		{
			path: '/edit/:object/:recurrenceId',
			redirect: (to) => `/${getInitialView()}/now/edit/${getPreferredEditorRoute()}/${to.params.object}/${to.params.recurrenceId}`,
		},
		{
			path: '/proposal/view/:proposalId',
			redirect: (to) => `/${getInitialView()}/now/proposal/${to.params.proposalId}`,
		},
		/**
		 * This is the main route that contains the current view and viewed day
		 * It has to be last, so that other routes starting with /p/, etc. match first
		 */
		{
			path: '/:view([a-zA-Z]+)/:firstDay(now|[0-9]+-[0-9]{2}-[0-9]{2})',
			component: Calendar,
			name: 'CalendarView',
			children: [
				{
					path: '/:view/:firstDay/edit/popover/:object/:recurrenceId',
					name: EditorRouteName.EditPopoverView,
					component: EditSimple,
				},
				{
					path: '/:view/:firstDay/edit/full/:object/:recurrenceId',
					name: EditorRouteName.EditFullView,
					component: EditFull,
				},
				// Redirect the old sidebar route until Calendar drops support for Nextcloud < 32
				// Ref https://github.com/nextcloud/server/pull/52410
				{
					path: '/:view/:firstDay/edit/sidebar/:object/:recurrenceId',
					redirect: {
						name: EditorRouteName.EditFullView,
					},
				},
				{
					path: '/:view/:firstDay/new/popover/:allDay/:dtstart/:dtend',
					name: EditorRouteName.NewPopoverView,
					component: EditSimple,
				},
				{
					path: '/:view/:firstDay/new/full/:allDay/:dtstart/:dtend',
					name: EditorRouteName.NewFullView,
					component: EditFull,
				},
				{
					path: '/:view/:firstDay/proposal/:proposalId',
					name: 'ProposalViewLink',
					beforeEnter: async (to) => {
						const proposalStore = useProposalStore()
						const proposalId = Number(to.params.proposalId)

						try {
							const found = await proposalStore.openProposal(proposalId)
							if (!found) {
								showError(t('calendar', 'This meeting proposal no longer exists'))
							}
						} catch (error) {
							logger.error('Failed to open meeting proposal', { error })
							showError(t('calendar', 'Failed to open meeting proposal'))
						}

						return {
							name: 'CalendarView',
							params: {
								view: to.params.view,
								firstDay: to.params.firstDay,
							},
						}
					},
				},
			],
		},
	],
})

export default router
