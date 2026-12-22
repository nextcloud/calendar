<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2024 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Calendar\Reference;

use OCA\Calendar\AppInfo\Application;
use OCP\Calendar\ICalendar;
use OCP\Calendar\ICalendarIsShared;
use OCP\Calendar\IManager;
use OCP\Collaboration\Reference\ADiscoverableReferenceProvider;
use OCP\Collaboration\Reference\IReference;
use OCP\Collaboration\Reference\Reference;
use OCP\IL10N;
use OCP\IURLGenerator;
use OCP\IUserManager;

class ReferenceProvider extends ADiscoverableReferenceProvider {
	private const PATH_SEGMENT_PATTERN = '(?!(?:\\.|%2e){1,2}\\/)[^\\/\\\\?#]+';
	/** The end of a public link, also with the view, date and query string that the public page adds to it in the address bar */
	private const PUBLIC_LINK_PATTERN = '\\/p\\/[a-zA-Z0-9]+(?:\\/[a-zA-Z]+\\/(?:now|[0-9]+-[0-9]{2}-[0-9]{2})(?:\\?[^#]*)?)?';

	public function __construct(
		private IL10N $l10n,
		private IURLGenerator $urlGenerator,
		private IManager $calendarManager,
		private IUserManager $userManager,
		private ?string $userId,
	) {
	}

	#[\Override]
	public function getId(): string {
		return 'calendar';
	}

	/**
	 * @inheritDoc
	 */
	#[\Override]
	public function getTitle(): string {
		return 'Calendar';
	}

	/**
	 * @inheritDoc
	 */
	#[\Override]
	public function getOrder(): int {
		return 20;
	}

	/**
	 * @inheritDoc
	 */
	#[\Override]
	public function getIconUrl(): string {
		return $this->urlGenerator->getAbsoluteURL(
			$this->urlGenerator->imagePath(Application::APP_ID, 'calendar-dark.svg')
		);
	}

	#[\Override]
	public function matchReference(string $referenceText): bool {
		$start = $this->urlGenerator->getAbsoluteURL('/apps/' . Application::APP_ID);
		$startIndex = $this->urlGenerator->getAbsoluteURL('/index.php/apps/' . Application::APP_ID);
		if (preg_match('/^' . preg_quote($start, '/') . self::PUBLIC_LINK_PATTERN . '$/i', $referenceText) === 1 || preg_match('/^' . preg_quote($startIndex, '/') . self::PUBLIC_LINK_PATTERN . '$/i', $referenceText) === 1) {
			return true;
		}

		return $this->parsePrivateLink($referenceText) !== null;
	}

	#[\Override]
	public function resolveReference(string $referenceText): ?IReference {
		if ($this->matchReference($referenceText)) {
			$type = $this->getType($referenceText);
			$reference = new Reference($referenceText);
			$reference->setTitle('calendar');
			$reference->setDescription('calendar widget');

			switch ($type) {
				case 'public':
					$token = $this->getCalendarTokenFromLink($referenceText);
					$url = $this->getUrlFromLink($token, 'public');
					$reference->setRichObject(
						'calendar_widget',
						[
							'title' => 'calendar',
							'token' => $token,
							'isPublic' => true,
							'url' => $url,
						]
					);
					break;
				case 'private':
					$url = $this->getViewerCalendarUrl($referenceText);
					$reference->setRichObject(
						'calendar_widget',
						[
							'title' => 'calendar',
							'isPublic' => false,
							'url' => $url,
						]
					);
					break;
				default:
					return null;
			}

			return $reference;
		}

		return null;
	}

	private function getCalendarTokenFromLink(string $url): ?string {
		if (preg_match('/\/p\/([a-zA-Z0-9]+)/', $url, $output_array)) {
			return $output_array[1];
		}
		return null;
	}
	private function getUrlFromLink(string $data, string $type): ?string {
		if ($type === 'public') {
			return "{$this->urlGenerator->getWebroot()}/remote.php/dav/public-calendars/{$data}/";
		}
		return null;
	}

	/**
	 * @return array{0: string, 1: string}|null The user id and calendar uri of a private calendar link
	 */
	private function parsePrivateLink(string $referenceText): ?array {
		$start = $this->urlGenerator->getAbsoluteURL('/remote.php/dav/calendars');
		$pattern = '/^' . preg_quote($start, '/') . '\/(' . self::PATH_SEGMENT_PATTERN . ')\/(' . self::PATH_SEGMENT_PATTERN . ')\/$/i';
		if (preg_match($pattern, $referenceText, $matches) !== 1) {
			return null;
		}
		return [rawurldecode($matches[1]), rawurldecode($matches[2])];
	}

	/**
	 * A private link points into the calendar home of the user who copied it,
	 * so look up the same calendar in the calendar home of the current user.
	 */
	private function getViewerCalendarUrl(string $referenceText): ?string {
		$link = $this->parsePrivateLink($referenceText);
		if ($link === null || $this->userId === null) {
			return null;
		}

		[$linkUserId, $linkCalendarUri] = $link;
		if (!$this->userManager->userExists($linkUserId)) {
			return null;
		}

		$viewerCalendars = $this->calendarManager->getCalendarsForPrincipal('principals/users/' . $this->userId);
		$linkedCalendar = current($this->calendarManager->getCalendarsForPrincipal('principals/users/' . $linkUserId, [$linkCalendarUri]));
		if ($linkedCalendar === false) {
			return null;
		}

		foreach ($viewerCalendars as $calendar) {
			// Keys of federated calendars and subscriptions come from other tables than those of local calendars
			if ($calendar::class !== $linkedCalendar::class || $calendar->getKey() !== $linkedCalendar->getKey()) {
				continue;
			}

			// Like CalDAV, only tell sharees about the owner of a calendar, not about its other sharees
			if ($linkUserId !== $this->userId && $this->isSharedWithPrincipal($linkedCalendar) && $this->isSharedWithPrincipal($calendar)) {
				return null;
			}

			return $this->urlGenerator->getWebroot() . '/remote.php/dav/calendars/' . rawurlencode($this->userId) . '/' . rawurlencode($calendar->getUri()) . '/';
		}

		return null;
	}

	private function isSharedWithPrincipal(ICalendar $calendar): bool {
		return !($calendar instanceof ICalendarIsShared) || $calendar->isShared();
	}

	private function getType(string $url): string {
		if (preg_match('/\/p\/([a-zA-Z0-9]+)/', $url) === 1) {
			return 'public';
		}
		if (preg_match('/\/dav\/calendars\/([^\/]+)\/([^\/]+)/', $url) === 1) {
			return 'private';
		}
		return 'unknown';
	}

	#[\Override]
	public function getCachePrefix(string $referenceId): string {
		return $referenceId;
	}

	/**
	 * @inheritDoc
	 */
	#[\Override]
	public function getCacheKey(string $referenceId): ?string {
		return $this->userId ?? '';
	}
}
