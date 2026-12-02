/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { defineComponent, h } from 'vue'
import InviteesListSearch from '@/components/Editor/Invitees/InviteesListSearch.vue'

export const Default = defineComponent({
	props: {
		width: {
			type: Number,
			default: 500,
		},
	},

	setup(props) {
		return () => h('div', { class: 'invitees-list', style: { width: `${props.width}px` } }, [
			h(InviteesListSearch, {
				alreadyInvitedEmails: [],
			}),
		])
	},
})
