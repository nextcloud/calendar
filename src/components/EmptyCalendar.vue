<!--
  - SPDX-FileCopyrightText: 2019 Nextcloud GmbH and Nextcloud contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->

<template>
	<EmptyContent
		v-bind="content"
		:class="{ 'empty-calendar--widget': isWidget }">
		<template #icon>
			<CalendarBlank decorative />
		</template>
	</EmptyContent>
</template>

<script>
import EmptyContent from '@nextcloud/vue/components/NcEmptyContent'
import CalendarBlank from 'vue-material-design-icons/CalendarBlank.vue'

export default {
	name: 'EmptyCalendar',
	components: {
		EmptyContent,
		CalendarBlank,
	},

	props: {
		isPublic: {
			type: Boolean,
			default: false,
		},

		isWidget: {
			type: Boolean,
			default: false,
		},
	},

	computed: {
		content() {
			if (this.isPublic) {
				return {
					name: this.$t('calendar', 'Public calendar does not exist'),
					description: this.$t('calendar', 'Maybe the share was deleted or has expired?'),
				}
			}

			return {
				name: this.$t('calendar', 'Calendar not available'),
				description: this.$t('calendar', 'This calendar does not exist or you do not have access to it.'),
			}
		},
	},
}
</script>

<style lang="scss" scoped>
.empty-calendar--widget {
	padding-block: calc(var(--default-grid-baseline) * 4);
}
</style>
