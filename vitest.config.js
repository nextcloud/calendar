/*!
 * SPDX-FileCopyrightText: 2025 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import vue from '@vitejs/plugin-vue'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

export default defineConfig({
	plugins: [vue()],
	resolve: {
		alias: [
			{ find: '@', replacement: fileURLToPath(new URL('./src', import.meta.url)) },
			// Webpack resolves icons imported without the extension, Vite doesn't
			{ find: /^vue-material-design-icons\/(\w+)$/, replacement: 'vue-material-design-icons/$1.vue' },
		],
	},
	test: {
		include: ['tests/javascript/unit/**/*.{test,spec}.?(c|m)[jt]s?(x)'],
		setupFiles: [
			'tests/javascript/unit/setup.js',
		],
		globals: true,
		environment: 'jsdom',
		// Required for transforming CSS files
		pool: 'vmForks',
		// vm workers keep every test file in memory until they are recycled at this limit,
		// the default (system memory / workers) can exceed the heap limit on small runners
		vmMemoryLimit: '1GB',
		// Increase timeouts for slow CI environments
		testTimeout: 300000, // 2 minutes per test
		hookTimeout: 60000, // 60 seconds for hooks,
		server: {
			deps: {
				// Workaround "SyntaxError: Cannot use import statement outside a module"
				// caused by "import { Picker, Emoji, EmojiIndex } from 'emoji-mart-vue-fast/src'"
				// in NcEmojiPicker.vue
				inline: '@nextcloud/vue',
			},
		},
	},
})
