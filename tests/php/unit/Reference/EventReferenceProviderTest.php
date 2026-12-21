<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Calendar\Reference;

use ChristophWurst\Nextcloud\Testing\TestCase;
use DateTimeImmutable;
use OCA\Calendar\Service\ObjectResolverService;
use OCP\Calendar\ICalendar;
use OCP\IDateTimeFormatter;
use OCP\IL10N;
use OCP\IURLGenerator;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\MockObject\MockObject;

class EventReferenceProviderTest extends TestCase {
	private const BASE_URL = 'https://nextcloud.example.com';
	private const RECURRENCE_ID = 1772787600;

	private IL10N&MockObject $l10n;
	private IURLGenerator&MockObject $urlGenerator;
	private ObjectResolverService&MockObject $objectResolverService;
	private IDateTimeFormatter&MockObject $dateTimeFormatter;
	private ICalendar&MockObject $calendar;
	private EventReferenceProvider $provider;

	protected function setUp(): void {
		parent::setUp();

		$this->l10n = $this->createMock(IL10N::class);
		$this->l10n->method('t')->willReturnArgument(0);
		$this->urlGenerator = $this->createMock(IURLGenerator::class);
		$this->urlGenerator->method('getAbsoluteURL')->willReturnCallback(fn (string $url) => self::BASE_URL . $url);
		$this->objectResolverService = $this->createMock(ObjectResolverService::class);
		$this->dateTimeFormatter = $this->createMock(IDateTimeFormatter::class);
		$this->calendar = $this->createMock(ICalendar::class);
		$this->calendar->method('getDisplayName')->willReturn('Personal');
		$this->calendar->method('getDisplayColor')->willReturn('#0082c9');

		$this->provider = $this->createProvider('alice');
	}

	private function createProvider(?string $userId): EventReferenceProvider {
		return new EventReferenceProvider(
			$this->l10n,
			$this->urlGenerator,
			$this->objectResolverService,
			$this->dateTimeFormatter,
			$userId,
		);
	}

	public static function referenceProvider(): array {
		return [
			'object link' => [self::BASE_URL . '/apps/calendar/object/abc-123', true],
			'object link with index.php' => [self::BASE_URL . '/index.php/apps/calendar/object/abc-123', true],
			'object link with recurrence id' => [self::BASE_URL . '/apps/calendar/object/abc-123/' . self::RECURRENCE_ID, true],
			'object link with trailing slash' => [self::BASE_URL . '/apps/calendar/object/abc-123/', true],
			'encoded uid' => [self::BASE_URL . '/apps/calendar/object/abc%40example.com', true],
			'other calendar route' => [self::BASE_URL . '/apps/calendar/dayGridMonth/now', false],
			'other instance' => ['https://other.example.com/apps/calendar/object/abc-123', false],
			'too many segments' => [self::BASE_URL . '/apps/calendar/object/abc-123/1/2', false],
			'query string' => [self::BASE_URL . '/apps/calendar/object/abc-123?foo=bar', false],
		];
	}

	#[DataProvider('referenceProvider')]
	public function testMatchReference(string $url, bool $expected): void {
		$result = $this->provider->matchReference($url);

		$this->assertSame($expected, $result);
	}

	public function testResolveReferenceWithoutUser(): void {
		$provider = $this->createProvider(null);
		$this->objectResolverService->expects(self::never())
			->method('findObjectByUid');

		$result = $provider->resolveReference(self::BASE_URL . '/apps/calendar/object/abc-123');

		$this->assertNull($result);
	}

	public function testResolveReferenceDecodesUid(): void {
		$this->objectResolverService->expects(self::once())
			->method('findObjectByUid')
			->with('alice', 'abc@example.com')
			->willReturn(null);

		$result = $this->provider->resolveReference(self::BASE_URL . '/apps/calendar/object/abc%40example.com');

		$this->assertNull($result);
	}

	public function testResolveReferenceForSingleEvent(): void {
		$master = [
			'SUMMARY' => ['Design review', []],
			'DTSTART' => [new DateTimeImmutable('2026-03-06T09:00:00Z'), []],
			'DTEND' => [new DateTimeImmutable('2026-03-06T10:30:00Z'), []],
		];
		$this->mockFoundObject([$master]);
		$this->calendar->expects(self::never())
			->method('search');
		$this->dateTimeFormatter->method('formatDateTime')->willReturn('March 6, 2026, 9:00 AM');

		$reference = $this->provider->resolveReference(self::BASE_URL . '/apps/calendar/object/abc-123/' . self::RECURRENCE_ID);

		$this->assertNotNull($reference);
		$this->assertSame('Design review', $reference->getTitle());
		$this->assertSame('March 6, 2026, 9:00 AM', $reference->getDescription());
		$richObject = $reference->getRichObject();
		$this->assertSame('calendar_event', $reference->getRichObjectType());
		$this->assertSame('Personal', $richObject['calendarName']);
		$this->assertSame(1772787600, $richObject['startTimestamp']);
		$this->assertSame(1772793000, $richObject['endTimestamp']);
		$this->assertFalse($richObject['allDay']);
	}

	public function testResolveReferenceComputesEndFromDuration(): void {
		$master = [
			'SUMMARY' => ['Design review', []],
			'DTSTART' => [new DateTimeImmutable('2026-03-06T09:00:00Z'), []],
			'DURATION' => ['PT45M', []],
		];
		$this->mockFoundObject([$master]);

		$reference = $this->provider->resolveReference(self::BASE_URL . '/apps/calendar/object/abc-123');

		$this->assertSame(1772787600 + 45 * 60, $reference?->getRichObject()['endTimestamp']);
	}

	public function testResolveReferenceForAllDayEvent(): void {
		$master = [
			'SUMMARY' => ['Holiday', []],
			'DTSTART' => [new DateTimeImmutable('2026-03-06T00:00:00Z'), ['VALUE' => 'DATE']],
			'DTEND' => [new DateTimeImmutable('2026-03-07T00:00:00Z'), ['VALUE' => 'DATE']],
		];
		$this->mockFoundObject([$master]);
		$this->dateTimeFormatter->expects(self::once())
			->method('formatDate')
			->willReturn('March 6, 2026');

		$reference = $this->provider->resolveReference(self::BASE_URL . '/apps/calendar/object/abc-123');

		$this->assertTrue($reference?->getRichObject()['allDay']);
		$this->assertSame('March 6, 2026', $reference?->getDescription());
	}

	public function testResolveReferenceUsesMovedException(): void {
		$master = $this->recurringMaster();
		$exception = [
			'SUMMARY' => ['Design review (moved)', []],
			'RECURRENCE-ID' => [new DateTimeImmutable('@' . self::RECURRENCE_ID), []],
			'DTSTART' => [new DateTimeImmutable('2026-03-08T14:00:00Z'), []],
			'DTEND' => [new DateTimeImmutable('2026-03-08T15:00:00Z'), []],
		];
		$this->mockFoundObject([$exception, $master]);
		$this->calendar->expects(self::never())
			->method('search');

		$reference = $this->provider->resolveReference(self::BASE_URL . '/apps/calendar/object/abc-123/' . self::RECURRENCE_ID);

		$this->assertSame('Design review (moved)', $reference?->getTitle());
		$this->assertSame((new DateTimeImmutable('2026-03-08T14:00:00Z'))->getTimestamp(), $reference?->getRichObject()['startTimestamp']);
	}

	public function testResolveReferenceExpandsOccurrence(): void {
		$this->mockFoundObject([$this->recurringMaster()]);
		$occurrence = [
			'SUMMARY' => ['Design review', []],
			'RECURRENCE-ID' => [new DateTimeImmutable('@' . self::RECURRENCE_ID), []],
			'DTSTART' => [new DateTimeImmutable('@' . self::RECURRENCE_ID), []],
			'DTEND' => [new DateTimeImmutable('@' . (self::RECURRENCE_ID + 3600)), []],
		];
		$this->calendar->expects(self::once())
			->method('search')
			->with('', [], self::callback(fn (array $options) => $options['uid'] === 'abc-123'
				&& $options['timerange']['start']->getTimestamp() < self::RECURRENCE_ID
				&& $options['timerange']['end']->getTimestamp() > self::RECURRENCE_ID))
			->willReturn([['objects' => [$occurrence]]]);

		$reference = $this->provider->resolveReference(self::BASE_URL . '/apps/calendar/object/abc-123/' . self::RECURRENCE_ID);

		$this->assertSame(self::RECURRENCE_ID, $reference?->getRichObject()['startTimestamp']);
		$this->assertSame(self::RECURRENCE_ID + 3600, $reference?->getRichObject()['endTimestamp']);
	}

	public function testResolveReferenceFallsBackToSeriesForUnknownOccurrence(): void {
		$master = $this->recurringMaster();
		$this->mockFoundObject([$master]);
		$this->calendar->method('search')->willReturn([]);

		$reference = $this->provider->resolveReference(self::BASE_URL . '/apps/calendar/object/abc-123/' . self::RECURRENCE_ID);

		$this->assertSame($master['DTSTART'][0]->getTimestamp(), $reference?->getRichObject()['startTimestamp']);
	}

	private function recurringMaster(): array {
		return [
			'SUMMARY' => ['Design review', []],
			'DTSTART' => [new DateTimeImmutable('2026-02-13T09:00:00Z'), []],
			'DTEND' => [new DateTimeImmutable('2026-02-13T10:00:00Z'), []],
			'RRULE' => [['FREQ=WEEKLY', []]],
		];
	}

	private function mockFoundObject(array $components): void {
		$this->objectResolverService->method('findObjectByUid')
			->with('alice', 'abc-123')
			->willReturn([
				'calendar' => $this->calendar,
				'object' => ['uri' => 'abc-123.ics', 'objects' => $components],
			]);
	}

	public function testCacheIsPerUserWithinTheLink(): void {
		$referenceId = self::BASE_URL . '/apps/calendar/object/abc-123';
		$bob = $this->createProvider('bob');

		$this->assertSame($referenceId, $this->provider->getCachePrefix($referenceId));
		$this->assertSame($referenceId, $bob->getCachePrefix($referenceId));
		$this->assertSame('alice', $this->provider->getCacheKey($referenceId));
		$this->assertSame('bob', $bob->getCacheKey($referenceId));
	}
}
