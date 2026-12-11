<!--
  - SPDX-FileCopyrightText: 2023 Nextcloud GmbH and Nextcloud contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->
<script setup lang="ts">
import { getFilePickerBuilder, showError } from '@nextcloud/dialogs'
import { n, t } from '@nextcloud/l10n'
import { generateUrl, getBaseUrl } from '@nextcloud/router'
import {
	NcActionButton,
	NcActions,
	NcChip,
	NcDialog,
	NcListItem,
} from '@nextcloud/vue'
import { computed, ref, useTemplateRef } from 'vue'
import { parseXML } from 'webdav'
import Close from 'vue-material-design-icons/Close.vue'
import Folder from 'vue-material-design-icons/FolderOutline.vue'
import Paperclip from 'vue-material-design-icons/Paperclip.vue'
import Plus from 'vue-material-design-icons/Plus.vue'
import Upload from 'vue-material-design-icons/UploadOutline.vue'
import {
	getFileInfo,
	uploadLocalAttachment,
} from '@/services/attachmentService.js'
import useCalendarObjectInstanceStore from '@/store/calendarObjectInstance.js'
import usePrincipalsStore from '@/store/principals.js'
import useSettingsStore from '@/store/settings.js'
import logger from '@/utils/logger.js'

/**
 * Attachment object as created by `src/models/attachment.js`
 */
interface Attachment {
	fileName: string
	uri: string
	path?: string
	formatType?: string | null
	xNcHasPreview?: boolean
	xNcFileId?: string | number
}

interface ConfirmationButton {
	label: string
	type?: 'primary'
	callback: () => void
}

withDefaults(defineProps<{
	isReadOnly?: boolean
	compact?: boolean
}>(), {
	isReadOnly: true,
	compact: false,
})

const principalsStore = usePrincipalsStore()
const settingsStore = useSettingsStore()
const calendarObjectInstanceStore = useCalendarObjectInstanceStore()

const localAttachments = useTemplateRef<HTMLInputElement>('localAttachments')

const showOpenConfirmation = ref(false)
const openConfirmationMessage = ref('')
const openConfirmationButtons = ref<ConfirmationButton[]>([])

const attachments = computed<Attachment[]>(() => calendarObjectInstanceStore.calendarObjectInstance.attachments)

/**
 * Share a file of the user and attach the share link to the event
 *
 * @param path Path of the file in the files of the user
 */
async function addAttachmentFromFiles(path: string): Promise<void> {
	// TODO do not share file, move to PHP
	const data = await getFileInfo(path, principalsStore.getCurrentUserPrincipal.dav.userId)
	const davRes = await parseXML(data)
	const davRespObj = davRes?.multistatus?.response[0]?.propstat?.prop
	davRespObj.fileName = path
	davRespObj.url = generateUrl(`/f/${davRespObj.fileid}`)
	davRespObj.value = davRespObj.url
	calendarObjectInstanceStore.addAttachmentWithProperty({
		calendarObjectInstance: calendarObjectInstanceStore.calendarObjectInstance,
		sharedData: davRespObj,
	})
}

/**
 * Remove an attachment from the event
 *
 * @param attachment The attachment to remove
 */
function deleteAttachmentFromEvent(attachment: Attachment): void {
	calendarObjectInstanceStore.deleteAttachment({
		attachment,
	})
}

/**
 * Pick a file from the files of the user and attach it
 */
async function openFilesModal(): Promise<void> {
	const picker = getFilePickerBuilder(t('calendar', 'Choose a file to add as attachment'))
		.setMultiSelect(false)
		.allowDirectories(true)
		.addButton({
			label: t('calendar', 'Pick'),
			type: 'primary',
			callback: (nodes) => logger.debug('Picked attachment', { nodes }),
		})
		.build()
	try {
		const filename = await picker.pick(t('calendar', 'Choose a file to share as a link'))
		if (!isDuplicateAttachment(filename)) {
			await addAttachmentFromFiles(filename)
		}
	} catch (error) {
		logger.error(`Failed to attach file: ${error}`, { error })
	}
}

/**
 * Check if a file is attached already, and tell the user if so
 *
 * @param path Path of the file
 */
function isDuplicateAttachment(path: string): boolean {
	for (const attachment of attachments.value) {
		if (attachment.fileName === path) {
			showError(t('calendar', 'Attachment {name} already exist!', { name: getBaseName(path) }))
			return true
		}
	}
	return false
}

/**
 * Upload the files picked from the device and attach them
 *
 * @param e The change event of the file input
 */
async function onLocalAttachmentSelected(e: Event): Promise<void> {
	const input = e.target as HTMLInputElement
	try {
		const attachmentsFolder: string = await settingsStore.createAttachmentsFolder()
		const uploaded = await uploadLocalAttachment(attachmentsFolder, Array.from(input.files ?? []), principalsStore.getCurrentUserPrincipal.dav, attachments.value)
		for (const attachment of uploaded) {
			addAttachmentFromFiles(`${attachmentsFolder.replace(/\/$/, '')}${attachment.path}`)
		}

		input.value = ''
	} catch (error) {
		logger.error('Could not upload attachment(s)', { error })
		showError(t('calendar', 'Could not upload attachment(s)'))
	}
}

/**
 * Get the preview of an attachment, or the icon of its type
 *
 * @param attachment The attachment
 */
function getPreview(attachment: Attachment): string {
	if (attachment.xNcHasPreview) {
		return generateUrl(`/core/preview?fileId=${attachment.xNcFileId}&x=100&y=100&a=0`)
	}
	return attachment.formatType
		? OC.MimeType.getIconUrl(attachment.formatType)
		: OC.MimeType.getIconUrl('folder')
}

/**
 * Get the last segment of a path
 *
 * @param name The path
 */
function getBaseName(name: string): string {
	return name.split('/').pop() as string
}

/**
 * Open an attachment after the user confirmed to navigate to it
 *
 * @param rawUrl URL of the attachment
 */
function openFile(rawUrl: string): void {
	let url: URL
	try {
		url = new URL(rawUrl, getBaseUrl())
	} catch (error) {
		logger.error(`Refusing to open invalid URL: ${rawUrl}`, { error })
		return
	}

	const baseUrl = new URL(getBaseUrl())
	if (url.href.startsWith(baseUrl.href)) {
		showConfirmationDialog(
			t('calendar', 'You are about to navigate to {link}. Are you sure to proceed?', { link: url.href }),
			url,
		)
		return
	}

	// Otherwise, show a confirmation dialog for external links
	showConfirmationDialog(
		t('calendar', 'You are about to navigate to {host}. Are you sure to proceed? Link: {link}', {
			host: url.host,
			link: url.href,
		}),
		url,
	)
}

/**
 * Open the confirmation dialog for suspicious or external attachments.
 *
 * @param message The confirmation message to show.
 * @param url The URL to navigate to after getting the user's confirmation.
 */
function showConfirmationDialog(message: string, url: URL): void {
	openConfirmationMessage.value = message
	openConfirmationButtons.value = [
		{
			label: t('calendar', 'Cancel'),
			callback: () => {
				showOpenConfirmation.value = false
			},
		},
		{
			label: t('calendar', 'Proceed'),
			type: 'primary',
			callback: () => {
				window.open(url.href, '_blank', 'noopener noreferrer')
			},
		},
	]
	showOpenConfirmation.value = true
}
</script>

<template>
	<div id="attachments">
		<input
			ref="localAttachments"
			class="attachments-input"
			type="file"
			multiple
			:aria-label="t('calendar', 'Upload files as attachments')"
			@change="onLocalAttachmentSelected">
		<template v-if="!compact">
			<div class="attachments-summary">
				<div class="attachments-summary-inner">
					<Paperclip :size="20" />
					<div v-if="attachments.length > 0" class="attachments-summary-inner-label">
						{{ n('calendar', '{count} attachment', '{count} attachments', attachments.length, { count: attachments.length }) }}
					</div>
					<div v-else class="attachments-summary-inner-label">
						{{ t('calendar', 'No attachments') }}
					</div>
				</div>

				<NcActions v-if="!isReadOnly">
					<template #icon>
						<Plus :size="20" />
					</template>
					<NcActionButton :closeAfterClick="true" @click="openFilesModal">
						<template #icon>
							<Folder :size="20" />
						</template>
						{{ t('calendar', 'Add from Files') }}
					</NcActionButton>
					<NcActionButton :closeAfterClick="true" @click="localAttachments?.click()">
						<template #icon>
							<Upload :size="20" />
						</template>
						{{ t('calendar', 'Upload from device') }}
					</NcActionButton>
				</NcActions>
			</div>
			<div v-if="attachments.length > 0">
				<ul class="attachments-list">
					<NcListItem
						v-for="attachment in attachments"
						:key="attachment.path"
						class="attachments-list-item"
						:forceDisplayActions="true"
						:name="getBaseName(attachment.fileName)"
						@click="openFile(attachment.uri)">
						<template #icon>
							<img :src="getPreview(attachment)" class="attachment-icon">
						</template>
						<template #actions>
							<NcActionButton
								v-if="!isReadOnly"
								:closeAfterClick="true"

								@click="deleteAttachmentFromEvent(attachment)">
								<template #icon>
									<Close :size="20" />
								</template>
								{{ t('calendar', 'Delete file') }}
							</NcActionButton>
						</template>
					</NcListItem>
				</ul>
			</div>
		</template>
		<div v-else-if="attachments.length > 0" class="attachments-compact">
			<Paperclip :size="20" class="attachments-compact-icon" />
			<div class="attachments-compact-chips">
				<NcChip
					v-for="attachment in attachments"
					:key="attachment.path"
					class="attachments-compact-chip"
					:text="getBaseName(attachment.fileName)"
					:noClose="isReadOnly"
					@click="openFile(attachment.uri)"
					@close="deleteAttachmentFromEvent(attachment)">
					<template #icon>
						<img :src="getPreview(attachment)" class="attachments-compact-chip-icon">
					</template>
				</NcChip>
			</div>
		</div>

		<NcDialog
			v-if="showOpenConfirmation"
			v-model:open="showOpenConfirmation"
			:name="t('calendar', 'Confirmation')"
			:buttons="openConfirmationButtons">
			<p class="external-link-message">
				{{ openConfirmationMessage }}
			</p>
		</NcDialog>
	</div>
</template>

<style lang="scss" scoped>
.attachments-input {
	display: none;
}

.attachments-summary {
	display:flex;
	align-items: center;
	justify-content: space-between;
	padding-inline-start: 6px;

	.attachments-summary-inner {
		display:flex;
		align-items: center;

		span {
			width: 34px;
			height: 34px;
			margin-inline: -13px 5px;
		}

		.attachments-summary-inner-label {
			padding: 0 7px;
			font-weight: bold;
		}
	}
}

.attachments-list {
	margin: 0 -8px;

	.attachments-list-item {
		padding: 0;
		// Reduce height to 44px
		:deep(.list-item) {
			padding: 0 8px;
		}

		:deep(.list-item-content) {
			// Align text with other properties
			padding-inline-start: 18px;
		}
	}
}

#attachments .empty-content {
	margin-top: 1rem;
	text-align: center;
}

.button-group {
	display: flex;
	align-content: center;
	justify-content: center;

	button:first-child {
		margin-inline-end: 6px;
	}
}

.attachment-icon {
	width: 24px;
	height: 24px;
	border-radius: var(--border-radius);
}

.attachments-compact {
	display: flex;
	align-items: center;
	gap: 8px;

	.attachments-compact-icon {
		flex-shrink: 0;
	}

	.attachments-compact-chips {
		display: flex;
		flex-wrap: wrap;
		gap: 4px;
	}
}

.attachments-compact-chip-icon {
	width: var(--chip-size);
	height: var(--chip-size);
	border-radius: var(--border-radius);
	object-fit: cover;
}

.external-link-message {
	overflow-wrap: break-word;
}
</style>
