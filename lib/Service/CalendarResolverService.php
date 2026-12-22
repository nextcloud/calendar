<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Calendar\Service;

use OCP\Calendar\ICalendar;
use OCP\Calendar\ICreateFromString;
use OCP\Calendar\IManager;
use OCP\IURLGenerator;

class CalendarResolverService {
	/** @var array<string, list<ICalendar>> */
	private array $calendarsByUser = [];

	public function __construct(
		private IManager $calendarManager,
		private IURLGenerator $urlGenerator,
	) {
	}

	/**
	 * All calendars that aren't deleted, also federated ones and subscriptions
	 *
	 * @return list<ICalendar>
	 */
	public function findAll(string $userId): array {
		return $this->calendarsByUser[$userId] ??= array_values(array_filter(
			$this->calendarManager->getCalendarsForPrincipal("principals/users/$userId"),
			static fn (ICalendar $calendar): bool => !$calendar->isDeleted(),
		));
	}

	/**
	 * Own and shared calendars, without federated calendars and subscriptions, whose ids come from other tables and can be the same as the id of a local calendar
	 *
	 * @return list<ICalendar>
	 */
	public function findAllLocal(string $userId): array {
		return array_values(array_filter(
			$this->findAll($userId),
			static fn (ICalendar $calendar): bool => $calendar instanceof ICreateFromString,
		));
	}

	public function findById(string $userId, int $calendarId): ?ICalendar {
		return array_find(
			$this->findAllLocal($userId),
			static fn (ICalendar $calendar): bool => $calendar->getKey() === (string)$calendarId,
		);
	}

	/**
	 * The CalDAV URL of a calendar in the calendar home of a user
	 */
	public function getDavUrl(string $userId, string $calendarUri): string {
		return $this->urlGenerator->getWebroot() . '/remote.php/dav/calendars/' . rawurlencode($userId) . '/' . rawurlencode($calendarUri) . '/';
	}

	/**
	 * The link to a local calendar, which is the same for its owner and all sharees
	 */
	public function getLink(ICalendar $calendar): string {
		return $this->urlGenerator->linkToRouteAbsolute('calendar.calendar.index', [
			'calendarId' => $calendar->getKey(),
		]);
	}
}
