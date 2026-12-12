<!--
  - SPDX-FileCopyrightText: 2019 Nextcloud GmbH and Nextcloud contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->

<script setup lang="ts">
import type { PropertyModel } from '@/composables/usePropertyModel.ts'

import { Linkify as vLinkify } from '@nextcloud/vue'
import { find as findLinks } from 'linkifyjs'
import { computed, nextTick, ref } from 'vue'
import { usePropertyModel } from '@/composables/usePropertyModel.ts'
import vAutosize from '@/directives/autosize.js'
import logger from '@/utils/logger.js'

const props = withDefaults(defineProps<{
	/** Information about the displayed property, see `src/models/rfcProps.js` */
	propModel: PropertyModel
	/** Whether the event is viewed read-only */
	isReadOnly: boolean
	/** The text value of the property */
	value: string | null
	/** Whether to show the icon left of the input */
	showIcon?: boolean
	/** Whether links in the value are clickable while the textarea is not focused */
	linkifyLinks?: boolean
	isDescription?: boolean
}>(), {
	showIcon: true,
	linkifyLinks: false,
	isDescription: false,
})

const emit = defineEmits<{
	'update:value': [value: string | null]
}>()

const { icon, info, placeholder, readableName } = usePropertyModel(props)

const textareaHasFocus = ref(false)

/** Links are shown clickable instead of the textarea while it is not focused */
const showLinksClickable = computed(() => props.linkifyLinks
	&& textareaHasFocus.value === false
	&& typeof props.value === 'string'
	&& props.value.length > 4
	&& findLinks(props.value).length > 0)

/** Read-only properties without a value are hidden */
const display = computed(() => !props.isReadOnly || (typeof props.value === 'string' && props.value.trim() !== ''))

/** Default number of rows of the textarea, the description gets more than one */
const rows = computed(() => props.propModel.defaultNumberOfRows || 1)

/**
 * Emits the new value, empty values are emitted as null
 *
 * @param event The input event of the textarea
 */
function changeValue(event: Event): void {
	const value = (event.target as HTMLTextAreaElement).value

	emit('update:value', value.trim() === '' ? null : value)
}

/**
 * Replaces the clickable links with the textarea when clicking next to a link
 *
 * @param event The click event on the element showing the links
 */
function handleShowTextarea(event: MouseEvent): void {
	if (props.isReadOnly || props.linkifyLinks === false) {
		return
	}
	if ((event.target as HTMLElement | null)?.tagName === 'A') {
		return
	}
	if (textareaHasFocus.value === true) {
		// the textarea is shown already, should never happen
		logger.error('this.textareaHasFocus is true but click event is dispatched on div')
		return
	}

	const parent = (event.currentTarget as HTMLElement).parentElement
	textareaHasFocus.value = true

	nextTick(() => {
		const textarea = parent?.firstElementChild as HTMLTextAreaElement | null | undefined
		if (!textarea) {
			return
		}

		textarea.focus()
		if (props.value && props.value.length > 64) {
			textarea.selectionStart = textarea.selectionEnd = 0
		} else {
			textarea.selectionStart = textarea.selectionEnd = 64
		}
	})
}

/**
 * @param hasFocus Whether the textarea currently has focus
 */
function handleToggleTextareaFocus(hasFocus: boolean): void {
	if (props.linkifyLinks === false) {
		return
	}

	textareaHasFocus.value = hasFocus
}
</script>

<template>
	<div
		v-if="display"
		class="property-text"
		:class="{ 'property-text--readonly': isReadOnly }">
		<component
			:is="icon"
			:title="info"
			:size="20"
			:name="readableName"
			class="property-text__icon"
			:class="{ 'property-text__icon--hidden': !showIcon }" />

		<div
			class="property-text__input"
			:class="{ 'property-text__input--readonly': isReadOnly, 'property-text__input--linkify': showLinksClickable }">
			<textarea
				v-if="!isReadOnly && !showLinksClickable"
				v-autosize="true"
				:aria-label="readableName"
				:placeholder="placeholder"
				:rows="rows"
				:name="readableName"
				:value="value"
				:class="{ 'textarea--description': isDescription }"
				@focus="handleToggleTextareaFocus(true)"
				@blur="handleToggleTextareaFocus(false)"
				@input.prevent.stop="changeValue" />
			<!-- eslint-disable-next-line vue/singleline-html-element-content-newline -->
			<div
				v-else
				v-linkify="{ text: value, linkify: true }"
				class="property-text__readonly-value"
				:class="{ 'linkify-links': linkifyLinks && !isReadOnly }"
				:style="{ 'min-height': '0' }"
				@click="handleShowTextarea" />
		</div>
	</div>
</template>

<style lang="scss" scoped>
.property-text {
	position: relative;
}

.property-text__icon {
	position: absolute;
	top: calc(var(--default-grid-baseline) * 1);
}

.property-text__input {
	padding-inline-start: calc(var(--default-grid-baseline) * 9);
}

.edit-simple .property-text__input {
	padding-inline-start: calc(var(--default-grid-baseline) * 12);
}

.property-text--readonly .property-text__input {
	padding-inline-start: calc(var(--default-grid-baseline) * 9);
}

.property-text__readonly-value {
	white-space: pre-wrap;
	overflow-wrap: break-word;
}

.textarea--description {
	height: 120px;
	overflow-y: auto;
}

textarea {
	margin: 0 !important;
	margin-bottom: -8px !important;
	resize: none;
}
</style>
