<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2024 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Calendar\Reference;

use OCA\Calendar\AppInfo\Application;
use OCA\Calendar\Service\CalendarResolverService;
use OCP\Calendar\ICalendar;
use OCP\Calendar\ICalendarIsShared;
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
		private IUserManager $userManager,
		private CalendarResolverService $calendarResolver,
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
		return $this->l10n->t('Calendar');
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
		if ($this->getCalendarIdFromLink($referenceText) !== null) {
			return true;
		}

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
					$calendar = $this->findViewerCalendar($referenceText);
					if ($this->userId === null || $calendar === null) {
						return $this->getUnavailableReference($referenceText);
					}
					$title = $calendar->getDisplayName() ?: $calendar->getUri();
					$reference->setTitle($title);
					$reference->setDescription($this->l10n->t('Calendar'));
					$reference->setRichObject(
						'calendar_widget',
						[
							'title' => $title,
							'isPublic' => false,
							'url' => $this->calendarResolver->getDavUrl($this->userId, $calendar->getUri()),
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

	/**
	 * A reference to a calendar that does not exist or that the current user can't access
	 */
	private function getUnavailableReference(string $referenceText): IReference {
		$reference = new Reference($referenceText);
		$reference->setAccessible(false);
		$reference->setTitle($this->l10n->t('Calendar'));
		$reference->setDescription($this->l10n->t('Calendar not available'));
		$reference->setRichObject('calendar_widget', ['isPublic' => false]);
		return $reference;
	}

	private function getCalendarIdFromLink(string $url): ?int {
		foreach (['/apps/', '/index.php/apps/'] as $appsPath) {
			$start = $this->urlGenerator->getAbsoluteURL($appsPath . Application::APP_ID . '/calendar/');
			if (preg_match('/^' . preg_quote($start, '/') . '(\d+)$/i', $url, $matches) === 1) {
				return (int)$matches[1];
			}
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
	 * Find the calendar of a link in the calendar home of the current user. A CalDAV link points into
	 * the calendar home of the user who copied it, so the calendar is looked up there first.
	 */
	private function findViewerCalendar(string $referenceText): ?ICalendar {
		if ($this->userId === null) {
			return null;
		}

		$calendarId = $this->getCalendarIdFromLink($referenceText);
		if ($calendarId !== null) {
			return $this->calendarResolver->findById($this->userId, $calendarId);
		}

		$link = $this->parsePrivateLink($referenceText);
		if ($link === null) {
			return null;
		}

		[$linkUserId, $linkCalendarUri] = $link;
		if (!$this->userManager->userExists($linkUserId)) {
			return null;
		}

		$linkedCalendar = array_find(
			$this->calendarResolver->findAll($linkUserId),
			static fn (ICalendar $calendar): bool => $calendar->getUri() === $linkCalendarUri,
		);
		if ($linkedCalendar === null) {
			return null;
		}

		foreach ($this->calendarResolver->findAll($this->userId) as $calendar) {
			// Keys of federated calendars and subscriptions come from other tables than those of local calendars
			if ($calendar::class !== $linkedCalendar::class || $calendar->getKey() !== $linkedCalendar->getKey()) {
				continue;
			}

			// Like CalDAV, only tell sharees about the owner of a calendar, not about its other sharees
			if ($linkUserId !== $this->userId && $this->isSharedWithPrincipal($linkedCalendar) && $this->isSharedWithPrincipal($calendar)) {
				return null;
			}

			return $calendar;
		}

		return null;
	}

	private function isSharedWithPrincipal(ICalendar $calendar): bool {
		return !($calendar instanceof ICalendarIsShared) || $calendar->isShared();
	}

	private function getType(string $url): string {
		if ($this->getCalendarIdFromLink($url) !== null) {
			return 'private';
		}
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
	 * A link resolves differently for each user and language, and anew once the user gets or loses access to its calendar or the calendar is renamed.
	 */
	#[\Override]
	public function getCacheKey(string $referenceId): ?string {
		$calendar = $this->findViewerCalendar($referenceId);
		return implode('|', [$this->userId, $this->l10n->getLanguageCode(), $calendar?->getUri(), $calendar?->getDisplayName()]);
	}
}
