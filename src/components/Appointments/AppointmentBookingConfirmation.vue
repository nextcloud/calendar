<!--
  - SPDX-FileCopyrightText: 2021 Nextcloud GmbH and Nextcloud contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->

<script setup lang="ts">
import { NcEmptyContent as EmptyContent } from '@nextcloud/vue'
import EmailIcon from 'vue-material-design-icons/EmailOutline.vue'
</script>

<template>
	<div class="appointment-booking-confirmation">
		<EmptyContent :name="$t('calendar', 'Your booking request has been sent')" :description="$t('calendar', 'The organizer needs to approve your appointment. You will receive an email once it has been accepted. You can close this page now.')">
			<template #icon>
				<EmailIcon decorative />
			</template>
		</EmptyContent>
	</div>
</template>

<style lang="scss" scoped>
.appointment-booking-confirmation {
	max-width: 500px;

	.empty-content {
		margin-bottom: 20px;
		margin-top: 0;
	}
}
</style>
