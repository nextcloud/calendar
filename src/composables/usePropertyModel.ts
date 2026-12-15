/**
 * SPDX-FileCopyrightText: 2019 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import type { Component } from 'vue'

import { computed } from 'vue'
import AccountPlusOutline from 'vue-material-design-icons/AccountPlusOutline.vue'
import Bell from 'vue-material-design-icons/BellOutline.vue'
import Briefcase from 'vue-material-design-icons/BriefcaseOutline.vue'
import Check from 'vue-material-design-icons/Check.vue'
import EyedropperVariant from 'vue-material-design-icons/EyedropperVariant.vue'
import Eye from 'vue-material-design-icons/EyeOutline.vue'
import MapMarker from 'vue-material-design-icons/MapMarkerOutline.vue'
import Tag from 'vue-material-design-icons/TagOutline.vue'
import TextBoxOutline from 'vue-material-design-icons/TextBoxOutline.vue'

export interface PropertyOption {
	value: string | number
	label: string
}

/**
 * Describes a property shown in the editor, as defined in `src/models/rfcProps.js`
 */
export interface PropertyModel {
	readableName?: string
	/** Name of the icon, a key of `PROPERTY_ICONS` */
	icon?: string
	placeholder?: string
	tagPlaceholder?: string
	info?: string
	options?: PropertyOption[]
	defaultValue?: string | number
	defaultNumberOfRows?: number
	multiple?: boolean
}

/** Icons that can be referenced by name from a property model */
export const PROPERTY_ICONS: Record<string, Component> = {
	AccountPlusOutline,
	Bell,
	Briefcase,
	Check,
	Eye,
	EyedropperVariant,
	MapMarker,
	Tag,
	TextBoxOutline,
}

/**
 * Display values of a property model
 *
 * @param props Props of the property component
 * @param props.propModel The property model
 */
export function usePropertyModel(props: { propModel: PropertyModel }) {
	const icon = computed<Component | undefined>(() => PROPERTY_ICONS[props.propModel.icon ?? ''])
	const placeholder = computed(() => props.propModel.placeholder || '')
	const info = computed(() => props.propModel.info || '')
	const readableName = computed(() => props.propModel.readableName || '')

	return {
		icon,
		placeholder,
		info,
		readableName,
	}
}
