<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Calendar\Reference;

use ChristophWurst\Nextcloud\Testing\TestCase;
use OCP\Calendar\ICalendar;
use OCP\Calendar\ICalendarIsShared;
use OCP\Calendar\ICreateFromString;
use OCP\Calendar\IManager;
use OCP\IL10N;
use OCP\IURLGenerator;
use OCP\IUserManager;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\MockObject\MockObject;

interface SharingAwareCalendar extends ICalendar, ICalendarIsShared {
}

class ReferenceProviderTest extends TestCase {
	private IURLGenerator&MockObject $urlGenerator;
	private IManager&MockObject $calendarManager;
	private IUserManager&MockObject $userManager;
	/** @var array<string, ICalendar[]> */
	private array $calendarsByPrincipal = [];

	protected function setUp(): void {
		parent::setUp();

		$this->urlGenerator = $this->createMock(IURLGenerator::class);
		$this->urlGenerator->method('getAbsoluteURL')
			->willReturnCallback(static fn (string $url): string => 'https://nextcloud.example.com' . $url);
		$this->urlGenerator->method('getWebroot')
			->willReturn('');

		$this->calendarManager = $this->createMock(IManager::class);
		$this->calendarManager->method('getCalendarsForPrincipal')
			->willReturnCallback(function (string $principalUri, array $calendarUris = []): array {
				if (!isset($this->calendarsByPrincipal[$principalUri])) {
					throw new \RuntimeException('Principal not found');
				}
				return array_values(array_filter(
					$this->calendarsByPrincipal[$principalUri],
					static fn (ICalendar $calendar): bool => $calendarUris === [] || in_array($calendar->getUri(), $calendarUris, true),
				));
			});

		$this->userManager = $this->createMock(IUserManager::class);
		$this->userManager->method('userExists')
			->willReturnCallback(fn (string $userId): bool => isset($this->calendarsByPrincipal['principals/users/' . $userId]));

		$this->calendarsByPrincipal = [
			'principals/users/alice' => [$this->createCalendar('1', 'team', false)],
			'principals/users/user1' => [$this->createCalendar('2', 'team_shared_by_alice', false)],
			'principals/users/user2' => [$this->createCalendar('1', 'team_shared_by_alice', true)],
			'principals/users/bob' => [
				$this->createCalendar('1', 'team_shared_by_alice', true),
				$this->createCalendar('2', 'team_shared_by_alice_shared_by_user1', true),
			],
			'principals/users/jane@example.com' => [$this->createCalendar('3', 'personal', false)],
		];
	}

	private function createCalendar(string $key, string $uri, bool $isShared): SharingAwareCalendar&MockObject {
		$calendar = $this->createMock(SharingAwareCalendar::class);
		$calendar->method('getKey')->willReturn($key);
		$calendar->method('getUri')->willReturn($uri);
		$calendar->method('isShared')->willReturn($isShared);
		return $calendar;
	}

	private function createCalendarOfType(string $class, string $key, string $uri): ICalendar&MockObject {
		$calendar = $this->createMock($class);
		$calendar->method('getKey')->willReturn($key);
		$calendar->method('getUri')->willReturn($uri);
		return $calendar;
	}

	private function createProvider(?string $userId): ReferenceProvider {
		return new ReferenceProvider(
			$this->createMock(IL10N::class),
			$this->urlGenerator,
			$this->calendarManager,
			$this->userManager,
			$userId,
		);
	}

	public static function privateLinkProvider(): array {
		return [
			'own calendar' => ['alice', 'alice/team', '/remote.php/dav/calendars/alice/team/'],
			'link of the owner' => ['bob', 'alice/team', '/remote.php/dav/calendars/bob/team_shared_by_alice/'],
			'link of a sharee' => ['alice', 'bob/team_shared_by_alice', '/remote.php/dav/calendars/alice/team/'],
			'own link of a sharee' => ['bob', 'bob/team_shared_by_alice', '/remote.php/dav/calendars/bob/team_shared_by_alice/'],
			'link of another sharee' => ['bob', 'user2/team_shared_by_alice', null],
			'uri that looks like a shared calendar' => ['bob', 'user1/team_shared_by_alice', '/remote.php/dav/calendars/bob/team_shared_by_alice_shared_by_user1/'],
			'no access to the calendar' => ['alice', 'user1/team_shared_by_alice', null],
			'encoded user id' => ['jane@example.com', 'jane%40example.com/personal', '/remote.php/dav/calendars/jane%40example.com/personal/'],
			'unknown calendar' => ['bob', 'alice/unknown', null],
			'unknown user' => ['bob', 'nobody/personal', null],
			'not logged in' => [null, 'alice/team', null],
		];
	}

	#[DataProvider('privateLinkProvider')]
	public function testResolvePrivateLink(?string $userId, string $path, ?string $expectedUrl): void {
		$provider = $this->createProvider($userId);

		$reference = $provider->resolveReference('https://nextcloud.example.com/remote.php/dav/calendars/' . $path . '/');

		$this->assertNotNull($reference);
		$this->assertSame('calendar_widget', $reference->getRichObjectType());
		$this->assertSame($expectedUrl, $reference->getRichObject()['url']);
		$this->assertFalse($reference->getRichObject()['isPublic']);
	}

	public function testResolvePublicLinkWithView(): void {
		$link = 'https://nextcloud.example.com/apps/calendar/p/abc123/dayGridMonth/now';

		$reference = $this->createProvider(null)->resolveReference($link);

		$this->assertNotNull($reference);
		$this->assertSame('calendar_widget', $reference->getRichObjectType());
		$this->assertSame('abc123', $reference->getRichObject()['token']);
		$this->assertSame('/remote.php/dav/public-calendars/abc123/', $reference->getRichObject()['url']);
		$this->assertTrue($reference->getRichObject()['isPublic']);
	}

	public function testResolvePrivateLinkIgnoresOtherCalendarTypesWithTheSameKey(): void {
		$this->calendarsByPrincipal['principals/users/carol'] = [$this->createCalendarOfType(ICreateFromString::class, '1', 'remote')];
		$provider = $this->createProvider('bob');

		$reference = $provider->resolveReference('https://nextcloud.example.com/remote.php/dav/calendars/carol/remote/');

		$this->assertNull($reference->getRichObject()['url']);
	}

	public function testResolvePrivateLinkTreatsCalendarsWithoutSharingInformationAsShared(): void {
		$this->calendarsByPrincipal['principals/users/carol'] = [$this->createCalendarOfType(ICalendar::class, '4', 'other')];
		$this->calendarsByPrincipal['principals/users/bob'][] = $this->createCalendarOfType(ICalendar::class, '4', 'other_shared_by_carol');
		$provider = $this->createProvider('bob');

		$reference = $provider->resolveReference('https://nextcloud.example.com/remote.php/dav/calendars/carol/other/');

		$this->assertNull($reference->getRichObject()['url']);
	}

	public function testCacheIsPerUserWithinTheLink(): void {
		$referenceId = 'https://nextcloud.example.com/remote.php/dav/calendars/alice/team/';
		$alice = $this->createProvider('alice');
		$bob = $this->createProvider('bob');

		$this->assertSame($referenceId, $alice->getCachePrefix($referenceId));
		$this->assertSame($referenceId, $bob->getCachePrefix($referenceId));
		$this->assertSame('alice', $alice->getCacheKey($referenceId));
		$this->assertSame('bob', $bob->getCacheKey($referenceId));
	}

	public static function matchingLinkProvider(): array {
		return [
			'calendar' => ['https://nextcloud.example.com/remote.php/dav/calendars/admin/personal/'],
			'shared calendar' => ['https://nextcloud.example.com/remote.php/dav/calendars/bob/personal_shared_by_admin/'],
			'encoded user id' => ['https://nextcloud.example.com/remote.php/dav/calendars/jane%40example.com/team/'],
			'user id with dots' => ['https://nextcloud.example.com/remote.php/dav/calendars/jane.doe/.../'],
			'public link' => ['https://nextcloud.example.com/apps/calendar/p/abc123'],
			'public link with index.php' => ['https://nextcloud.example.com/index.php/apps/calendar/p/abc123'],
			'public link with a view' => ['https://nextcloud.example.com/apps/calendar/p/abc123/dayGridMonth/now'],
			'public link with a view and index.php' => ['https://nextcloud.example.com/index.php/apps/calendar/p/abc123/dayGridMonth/now'],
			'public link with a view and a date' => ['https://nextcloud.example.com/apps/calendar/p/abc123/timeGridWeek/2026-12-22'],
			'public link with a view and a query string' => ['https://nextcloud.example.com/apps/calendar/p/abc123/listMonth/now?show=year'],
		];
	}

	#[DataProvider('matchingLinkProvider')]
	public function testMatchesCalendarLinks(string $link): void {
		$matches = $this->createProvider('bob')->matchReference($link);

		$this->assertTrue($matches);
	}

	public static function nonMatchingLinkProvider(): array {
		return [
			'event of a public calendar' => ['https://nextcloud.example.com/apps/calendar/p/abc123/dayGridMonth/now/view/popover/ZXZlbnQ=/1798000000'],
			'public link with several calendars' => ['https://nextcloud.example.com/apps/calendar/p/abc123-def456/dayGridMonth/now'],
			'public link on another host' => ['https://other.example.com/apps/calendar/p/abc123/dayGridMonth/now'],
			'calendar home' => ['https://nextcloud.example.com/remote.php/dav/calendars/admin/'],
			'calendar object' => ['https://nextcloud.example.com/remote.php/dav/calendars/admin/personal/event.ics'],
			'query string' => ['https://nextcloud.example.com/remote.php/dav/calendars/admin/personal?x=1/'],
			'fragment' => ['https://nextcloud.example.com/remote.php/dav/calendars/admin/personal#x/'],
			'other host' => ['https://other.example.com/remote.php/dav/calendars/admin/personal/'],
			'dot segment' => ['https://nextcloud.example.com/remote.php/dav/calendars/admin/./'],
			'double dot segment' => ['https://nextcloud.example.com/remote.php/dav/calendars/../admin/'],
			'encoded dot segment' => ['https://nextcloud.example.com/remote.php/dav/calendars/admin/%2e/'],
			'encoded double dot segment' => ['https://nextcloud.example.com/remote.php/dav/calendars/%2E%2e/admin/'],
			'partly encoded double dot segment' => ['https://nextcloud.example.com/remote.php/dav/calendars/admin/.%2E/'],
			'backslash' => ['https://nextcloud.example.com/remote.php/dav/calendars/admin\\..\\..\\/personal/'],
		];
	}

	#[DataProvider('nonMatchingLinkProvider')]
	public function testDoesNotMatchOtherLinks(string $link): void {
		$matches = $this->createProvider('bob')->matchReference($link);

		$this->assertFalse($matches);
	}
}
