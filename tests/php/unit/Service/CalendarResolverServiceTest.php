<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Calendar\Tests\Unit\Service;

use ChristophWurst\Nextcloud\Testing\TestCase;
use OCA\Calendar\Service\CalendarResolverService;
use OCP\Calendar\ICalendar;
use OCP\Calendar\ICreateFromString;
use OCP\Calendar\IManager;
use OCP\IURLGenerator;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\MockObject\MockObject;

class CalendarResolverServiceTest extends TestCase {
	private IManager&MockObject $calendarManager;
	private IURLGenerator&MockObject $urlGenerator;
	private CalendarResolverService $service;

	protected function setUp(): void {
		parent::setUp();

		$this->calendarManager = $this->createMock(IManager::class);
		$this->urlGenerator = $this->createMock(IURLGenerator::class);
		$this->service = new CalendarResolverService(
			$this->calendarManager,
			$this->urlGenerator,
		);
	}

	private function createLocalCalendar(string $key, string $uri = 'personal', bool $deleted = false): ICreateFromString&MockObject {
		$calendar = $this->createMock(ICreateFromString::class);
		$calendar->method('getKey')->willReturn($key);
		$calendar->method('getUri')->willReturn($uri);
		$calendar->method('isDeleted')->willReturn($deleted);
		return $calendar;
	}

	private function createSubscription(string $key): ICalendar&MockObject {
		$calendar = $this->createMock(ICalendar::class);
		$calendar->method('getKey')->willReturn($key);
		$calendar->method('isDeleted')->willReturn(false);
		return $calendar;
	}

	public function testFindAll(): void {
		$personal = $this->createLocalCalendar('1');
		$deleted = $this->createLocalCalendar('3', 'old', true);
		$subscription = $this->createSubscription('4');
		$this->calendarManager->method('getCalendarsForPrincipal')
			->with('principals/users/alice')
			->willReturn([$personal, $deleted, $subscription]);

		$calendars = $this->service->findAll('alice');

		$this->assertSame([$personal, $subscription], $calendars);
	}

	public function testFindAllLocal(): void {
		$personal = $this->createLocalCalendar('1');
		$shared = $this->createLocalCalendar('2', 'team_shared_by_bob');
		$deleted = $this->createLocalCalendar('3', 'old', true);
		$subscription = $this->createSubscription('4');
		$this->calendarManager->method('getCalendarsForPrincipal')
			->with('principals/users/alice')
			->willReturn([$personal, $deleted, $subscription, $shared]);

		$calendars = $this->service->findAllLocal('alice');

		$this->assertSame([$personal, $shared], $calendars);
	}

	public function testFindAllLoadsCalendarsOnce(): void {
		$personal = $this->createLocalCalendar('1');
		$this->calendarManager->expects(self::once())
			->method('getCalendarsForPrincipal')
			->with('principals/users/alice')
			->willReturn([$personal]);

		$this->service->findAll('alice');
		$calendar = $this->service->findById('alice', 1);

		$this->assertSame($personal, $calendar);
	}

	public function testFindById(): void {
		$personal = $this->createLocalCalendar('1');
		$shared = $this->createLocalCalendar('2', 'team_shared_by_bob');
		$this->calendarManager->method('getCalendarsForPrincipal')
			->willReturn([$personal, $shared]);

		$calendar = $this->service->findById('alice', 2);

		$this->assertSame($shared, $calendar);
	}

	public static function findByIdNotFoundData(): array {
		return [
			'no access' => ['1', true, false],
			'subscription with the same key' => ['2', false, false],
			'deleted calendar' => ['2', true, true],
		];
	}

	#[DataProvider('findByIdNotFoundData')]
	public function testFindByIdNotFound(string $key, bool $local, bool $deleted): void {
		$calendar = $local ? $this->createLocalCalendar($key, 'personal', $deleted) : $this->createSubscription($key);
		$this->calendarManager->method('getCalendarsForPrincipal')
			->willReturn([$calendar]);

		$found = $this->service->findById('alice', 2);

		$this->assertNull($found);
	}

	public static function getDavUrlData(): array {
		return [
			'own calendar' => ['', 'alice', 'personal', '/remote.php/dav/calendars/alice/personal/'],
			'subfolder' => ['/nc', 'alice', 'personal', '/nc/remote.php/dav/calendars/alice/personal/'],
			'special characters' => ['', 'alice/../bob@corp.test', '../büro 1', '/remote.php/dav/calendars/alice%2F..%2Fbob%40corp.test/..%2Fb%C3%BCro%201/'],
		];
	}

	#[DataProvider('getDavUrlData')]
	public function testGetDavUrl(string $webroot, string $userId, string $uri, string $expected): void {
		$this->urlGenerator->method('getWebroot')->willReturn($webroot);

		$url = $this->service->getDavUrl($userId, $uri);

		$this->assertSame($expected, $url);
	}

	public function testGetLink(): void {
		$this->urlGenerator->expects(self::once())
			->method('linkToRouteAbsolute')
			->with('calendar.calendar.index', ['calendarId' => '7'])
			->willReturn('https://cloud.test/apps/calendar/calendar/7');

		$link = $this->service->getLink($this->createLocalCalendar('7'));

		$this->assertSame('https://cloud.test/apps/calendar/calendar/7', $link);
	}
}
