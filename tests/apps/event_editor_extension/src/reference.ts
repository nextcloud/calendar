/*!
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

// Renders the reference provided by ReferenceController with `NcReferenceWidget`, like apps rendering references do.
// The widget of the Calendar app must already be registered when the component is set up,
// which `Util::addScript` ensures by loading this script after the scripts of the Calendar app.
// The reference can be removed, like e.g. Talk does when the message with the reference is deleted.

import { loadState } from '@nextcloud/initial-state'
import { createApp, h, ref } from 'vue'
import { NcReferenceWidget } from '@nextcloud/vue/components/NcRichText'

type Reference = InstanceType<typeof NcReferenceWidget>['$props']['reference']

const reference = loadState<Reference>('event_editor_extension', 'reference')
const isShown = ref(true)

createApp(() => [
	h('button', { type: 'button', onClick: () => { isShown.value = false } }, 'Remove reference'),
	isShown.value ? h(NcReferenceWidget, { reference, interactive: true }) : null,
])
	.mount('#event-editor-extension-reference')
