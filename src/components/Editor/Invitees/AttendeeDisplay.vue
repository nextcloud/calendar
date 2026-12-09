<!--
  - SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->

<template>
	<div class="attendee-display" :class="{ 'attendee-display--compact': hasMembers }">
		<div class="attendee-display__name">
			<slot name="displayname">
				{{ displayName }}
			</slot>
			<span v-if="email && !hasMembers" class="attendee-display__email">
				{{ email }}
			</span>
		</div>
	</div>
</template>

<script>
export default {
	name: 'AttendeeDisplay',

	props: {
		displayName: {
			type: String,
			required: true,
		},

		email: {
			type: String,
			required: true,
		},

		hasMembers: {
			type: Boolean,
			default: false,
		},
	},
}
</script>

<style lang="scss" scoped>
.attendee-display {
	display: flex;
	align-items: center;
	gap: var(--default-grid-baseline);
	overflow: hidden;
	margin-bottom: calc(var(--default-grid-baseline) * 4);

	&--compact {
		margin-bottom: 0;
	}

	&__name {
		text-overflow: ellipsis;
		overflow: hidden;
		white-space: nowrap;
	}

	&__email {
		margin-inline-start: calc(var(--default-grid-baseline) * 2);
		opacity: 0.45;
	}
}
</style>
