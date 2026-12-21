<!--
  - SPDX-FileCopyrightText: 2019 Nextcloud GmbH and Nextcloud contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->

<template>
	<div class="today-button-section">
		<NcButton
			:aria-label="title"
			class="button"
			:name="title"
			@click="today()">
			{{ $t('calendar', 'Today') }}
		</NcButton>
	</div>
</template>

<script>
import moment from '@nextcloud/moment'
import { NcButton } from '@nextcloud/vue'
import { useToday } from '@/composables/useToday.ts'

export default {
	name: 'EmbedHeaderTodayButton',
	components: {
		NcButton,
	},

	setup() {
		return {
			todayDate: useToday(),
		}
	},

	computed: {
		title() {
			return moment(this.todayDate).format('ll')
		},
	},

	methods: {
		today() {
			const name = this.$route.name
			const params = { ...this.$route.params, firstDay: 'now' }

			// Don't push new route when day didn't change
			if (this.$route.params.firstDay === 'now') {
				return
			}

			this.$router.push({ name, params, query: this.$route.query })
		},
	},
}
</script>
