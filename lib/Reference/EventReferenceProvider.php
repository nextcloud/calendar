<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Calendar\Reference;

use DateTimeImmutable;
use DateTimeInterface;
use DateTimeZone;
use OCA\Calendar\AppInfo\Application;
use OCA\Calendar\Service\ObjectResolverService;
use OCP\Calendar\ICalendar;
use OCP\Collaboration\Reference\ADiscoverableReferenceProvider;
use OCP\Collaboration\Reference\IReference;
use OCP\Collaboration\Reference\Reference;
use OCP\IDateTimeFormatter;
use OCP\IL10N;
use OCP\IURLGenerator;
use Sabre\VObject\DateTimeParser;
use Sabre\VObject\InvalidDataException;

/**
 * @psalm-type EventData = array{title: string, startTimestamp: ?int, endTimestamp: ?int, allDay: bool}
 */
class EventReferenceProvider extends ADiscoverableReferenceProvider {
	private const URL_PATH_PATTERN = '\/object\/([^\/?#]+)(?:\/([^\/?#]+))?\/?$';

	public function __construct(
		private readonly IL10N $l10n,
		private readonly IURLGenerator $urlGenerator,
		private readonly ObjectResolverService $objectResolverService,
		private readonly IDateTimeFormatter $dateTimeFormatter,
		private readonly ?string $userId,
	) {
	}

	#[\Override]
	public function getId(): string {
		return 'calendar-event';
	}

	#[\Override]
	public function getTitle(): string {
		return $this->l10n->t('Calendar event');
	}

	#[\Override]
	public function getOrder(): int {
		return 21;
	}

	#[\Override]
	public function getIconUrl(): string {
		return $this->urlGenerator->getAbsoluteURL(
			$this->urlGenerator->imagePath(Application::APP_ID, 'calendar-dark.svg')
		);
	}

	#[\Override]
	public function matchReference(string $referenceText): bool {
		return $this->parseUrl($referenceText) !== null;
	}

	#[\Override]
	public function resolveReference(string $referenceText): ?IReference {
		if ($this->userId === null) {
			return null;
		}

		$parsed = $this->parseUrl($referenceText);
		if ($parsed === null) {
			return null;
		}
		[$uid, $recurrenceId] = $parsed;

		$found = $this->objectResolverService->findObjectByUid($this->userId, $uid);
		if ($found === null) {
			return null;
		}
		$calendar = $found['calendar'];

		$eventData = $this->getEventData($calendar, $found['object'], $uid, $recurrenceId);
		if ($eventData === null) {
			return null;
		}

		$reference = new Reference($referenceText);
		$reference->setTitle($eventData['title']);
		$reference->setDescription($this->formatStart($eventData) ?? $calendar->getDisplayName());
		$reference->setRichObject(
			'calendar_event',
			[
				'title' => $eventData['title'],
				'calendarName' => $calendar->getDisplayName(),
				'calendarColor' => $calendar->getDisplayColor(),
				'startTimestamp' => $eventData['startTimestamp'],
				'endTimestamp' => $eventData['endTimestamp'],
				'allDay' => $eventData['allDay'],
				'url' => $referenceText,
			]
		);
		return $reference;
	}

	/**
	 * @return array{0: string, 1: ?int}|null UID and recurrence id of a link like .../apps/calendar/object/{uid}[/{recurrenceId}]
	 */
	private function parseUrl(string $url): ?array {
		$bases = [
			$this->urlGenerator->getAbsoluteURL('/apps/' . Application::APP_ID),
			$this->urlGenerator->getAbsoluteURL('/index.php/apps/' . Application::APP_ID),
		];

		foreach ($bases as $base) {
			if (preg_match('/^' . preg_quote($base, '/') . self::URL_PATH_PATTERN . '/i', $url, $matches) !== 1) {
				continue;
			}

			$recurrenceId = rawurldecode($matches[2] ?? '');
			return [
				rawurldecode($matches[1]),
				ctype_digit($recurrenceId) ? (int)$recurrenceId : null,
			];
		}

		return null;
	}

	/**
	 * @return EventData|null
	 */
	private function getEventData(ICalendar $calendar, array $object, string $uid, ?int $recurrenceId): ?array {
		$master = $this->findMasterComponent($object['objects'] ?? []);
		if ($master === null) {
			return null;
		}

		$component = $master;
		if ($recurrenceId !== null && (isset($master['RRULE']) || isset($master['RDATE']))) {
			$component = $this->findOccurrence($calendar, $object['objects'], $uid, $recurrenceId) ?? $master;
		}

		$start = $component['DTSTART'][0] ?? null;
		$startTimestamp = $start instanceof DateTimeInterface ? $start->getTimestamp() : null;

		return [
			'title' => $component['SUMMARY'][0] ?? $master['SUMMARY'][0] ?? $this->l10n->t('Untitled event'),
			'startTimestamp' => $startTimestamp,
			'endTimestamp' => $this->getEndTimestamp($component, $startTimestamp),
			'allDay' => isset($component['DTSTART'][1]['VALUE']) && (string)$component['DTSTART'][1]['VALUE'] === 'DATE',
		];
	}

	private function findMasterComponent(array $components): ?array {
		foreach ($components as $component) {
			if (!isset($component['RECURRENCE-ID'])) {
				return $component;
			}
		}
		return $components[0] ?? null;
	}

	/**
	 * Looks for an exception first, as a moved occurrence would fall outside
	 * the time range of the expanded search.
	 */
	private function findOccurrence(ICalendar $calendar, array $components, string $uid, int $recurrenceId): ?array {
		$override = $this->findComponentByRecurrenceId($components, $recurrenceId);
		if ($override !== null) {
			return $override;
		}

		$occurrenceStart = new DateTimeImmutable('@' . $recurrenceId);
		$results = $calendar->search('', [], [
			'uid' => $uid,
			'timerange' => [
				'start' => $occurrenceStart->modify('-1 second'),
				'end' => $occurrenceStart->modify('+1 second'),
			],
		]);

		return $this->findComponentByRecurrenceId($results[0]['objects'] ?? [], $recurrenceId);
	}

	private function findComponentByRecurrenceId(array $components, int $recurrenceId): ?array {
		foreach ($components as $component) {
			$componentRecurrenceId = $component['RECURRENCE-ID'][0] ?? null;
			if ($componentRecurrenceId instanceof DateTimeInterface && $componentRecurrenceId->getTimestamp() === $recurrenceId) {
				return $component;
			}
		}
		return null;
	}

	private function getEndTimestamp(array $component, ?int $startTimestamp): ?int {
		$end = $component['DTEND'][0] ?? null;
		if ($end instanceof DateTimeInterface) {
			return $end->getTimestamp();
		}

		$duration = $component['DURATION'][0] ?? null;
		if ($startTimestamp === null || !is_string($duration)) {
			return null;
		}

		try {
			$interval = DateTimeParser::parseDuration($duration);
		} catch (InvalidDataException) {
			return null;
		}
		return (new DateTimeImmutable('@' . $startTimestamp))->add($interval)->getTimestamp();
	}

	/**
	 * @param EventData $eventData
	 */
	private function formatStart(array $eventData): ?string {
		if ($eventData['startTimestamp'] === null) {
			return null;
		}

		if ($eventData['allDay']) {
			return $this->dateTimeFormatter->formatDate($eventData['startTimestamp'], 'long', new DateTimeZone('UTC'));
		}
		return $this->dateTimeFormatter->formatDateTime($eventData['startTimestamp'], 'long', 'short');
	}

	#[\Override]
	public function getCachePrefix(string $referenceId): string {
		return $referenceId;
	}

	#[\Override]
	public function getCacheKey(string $referenceId): string {
		return $this->userId ?? '';
	}
}
