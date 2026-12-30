<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Calendar\Reference;

use ChristophWurst\Nextcloud\Testing\TestCase;
use OCA\Calendar\Service\CalendarResolverService;
use OCP\Calendar\ICalendar;
use OCP\Calendar\ICalendarIsShared;
use OCP\Calendar\ICreateFromString;
use OCP\Calendar\IManager;
use OCP\IL10N;
use OCP\IURLGenerator;
use OCP\IUserManager;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\Attributes\TestWith;
use PHPUnit\Framework\MockObject\MockObject;

interface SharingAwareCalendar extends ICreateFromString, ICalendarIsShared {
}

class ReferenceProviderTest extends TestCase {
	private const CALENDAR_LINK = 'https://nextcloud.example.com/apps/calendar/calendar/1';
	private const PRIVATE_LINK = 'https://nextcloud.example.com/remote.php/dav/calendars/alice/team/';

	private IL10N&MockObject $l10n;
	private IURLGenerator&MockObject $urlGenerator;
	private IManager&MockObject $calendarManager;
	private IUserManager&MockObject $userManager;
	/** @var array<string, ICalendar[]> */
	private array $calendarsByPrincipal = [];
	private string $language = 'de';

	protected function setUp(): void {
		parent::setUp();

		$this->l10n = $this->createMock(IL10N::class);
		$this->l10n->method('t')
			->willReturnArgument(0);
		$this->l10n->method('getLanguageCode')
			->willReturnCallback(fn (): string => $this->language);

		$this->urlGenerator = $this->createMock(IURLGenerator::class);
		$this->urlGenerator->method('getAbsoluteURL')
			->willReturnCallback(static fn (string $url): string => 'https://nextcloud.example.com' . $url);
		$this->urlGenerator->method('getWebroot')
			->willReturn('');

		$this->calendarManager = $this->createMock(IManager::class);
		$this->calendarManager->method('getCalendarsForPrincipal')
			->willReturnCallback(fn (string $principalUri): array => $this->calendarsByPrincipal[$principalUri]
				?? throw new \RuntimeException('Principal not found'));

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

	private function createCalendar(string $key, string $uri, bool $isShared, ?string $displayName = null, bool $isDeleted = false): SharingAwareCalendar&MockObject {
		$calendar = $this->createMock(SharingAwareCalendar::class);
		$calendar->method('getKey')->willReturn($key);
		$calendar->method('getUri')->willReturn($uri);
		$calendar->method('isShared')->willReturn($isShared);
		$calendar->method('getDisplayName')->willReturn($displayName);
		$calendar->method('isDeleted')->willReturn($isDeleted);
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
			$this->l10n,
			$this->urlGenerator,
			$this->userManager,
			new CalendarResolverService($this->calendarManager, $this->urlGenerator),
			$userId,
		);
	}

	public static function calendarLinkData(): array {
		return [
			'calendar link' => [self::CALENDAR_LINK, 'Team Marketing', 'Team Marketing'],
			'calendar link with index.php' => ['https://nextcloud.example.com/index.php/apps/calendar/calendar/1', 'Team Marketing', 'Team Marketing'],
			'calendar without name' => [self::CALENDAR_LINK, null, 'team_shared_by_alice'],
			'CalDAV link' => [self::PRIVATE_LINK, 'Team Marketing', 'Team Marketing'],
		];
	}

	#[DataProvider('calendarLinkData')]
	public function testResolveCalendarLink(string $link, ?string $displayName, string $title): void {
		$this->calendarsByPrincipal['principals/users/bob'] = [$this->createCalendar('1', 'team_shared_by_alice', true, $displayName)];

		$reference = $this->createProvider('bob')->resolveReference($link);

		$this->assertNotNull($reference);
		$this->assertTrue($reference->getAccessible());
		$this->assertSame($title, $reference->getTitle());
		$this->assertSame('calendar_widget', $reference->getRichObjectType());
		$this->assertSame([
			'title' => $title,
			'isPublic' => false,
			'url' => '/remote.php/dav/calendars/bob/team_shared_by_alice/',
		], $reference->getRichObject());
	}

	#[TestWith(['jane@example.com'])]
	#[TestWith([null])]
	public function testResolveCalendarLinkWithoutAccess(?string $userId): void {
		$provider = $this->createProvider($userId);

		$reference = $provider->resolveReference(self::CALENDAR_LINK);

		$this->assertNotNull($reference);
		$this->assertFalse($reference->getAccessible());
		$this->assertSame('Calendar', $reference->getTitle());
		$this->assertSame('Calendar not available', $reference->getDescription());
		$this->assertSame(['isPublic' => false], $reference->getRichObject());
	}

	public function testCalendarLinkIsResolvedAnewWhenItsCalendarChanges(): void {
		$team = $this->createCalendar('1', 'team_shared_by_alice', true, 'Team');

		$unshared = $this->getCalendarLinkCacheKey('bob');
		$shared = $this->getCalendarLinkCacheKey('bob', $team);
		$unchanged = $this->getCalendarLinkCacheKey('bob', $team);
		$renamed = $this->getCalendarLinkCacheKey('bob', $this->createCalendar('1', 'team_shared_by_alice', true, 'Marketing'));
		$ofOwner = $this->getCalendarLinkCacheKey('alice', $this->createCalendar('1', 'team', false, 'Team'));

		$this->assertSame($shared, $unchanged);
		$this->assertCount(4, array_unique([$unshared, $shared, $renamed, $ofOwner]));
	}

	public function testCalendarLinkIsCachedPerUserAndLanguage(): void {
		$linkWithoutAccess = 'https://nextcloud.example.com/apps/calendar/calendar/99';

		$keys = [
			$this->createProvider('bob')->getCacheKey($linkWithoutAccess),
			$this->createProvider('alice')->getCacheKey($linkWithoutAccess),
			$this->createProvider(null)->getCacheKey($linkWithoutAccess),
		];
		$this->language = 'fr';
		$keys[] = $this->createProvider('bob')->getCacheKey($linkWithoutAccess);

		$this->assertCount(4, array_unique($keys));
	}

	private function getCalendarLinkCacheKey(string $userId, ICalendar ...$calendars): ?string {
		$this->calendarsByPrincipal['principals/users/' . $userId] = $calendars;
		return $this->createProvider($userId)->getCacheKey(self::CALENDAR_LINK);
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
		$this->assertSame($expectedUrl !== null, $reference->getAccessible());
		$this->assertSame($expectedUrl, $reference->getRichObject()['url'] ?? null);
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

		$this->assertFalse($reference->getAccessible());
	}

	public function testResolvePrivateLinkTreatsCalendarsWithoutSharingInformationAsShared(): void {
		$this->calendarsByPrincipal['principals/users/carol'] = [$this->createCalendarOfType(ICalendar::class, '4', 'other')];
		$this->calendarsByPrincipal['principals/users/bob'][] = $this->createCalendarOfType(ICalendar::class, '4', 'other_shared_by_carol');
		$provider = $this->createProvider('bob');

		$reference = $provider->resolveReference('https://nextcloud.example.com/remote.php/dav/calendars/carol/other/');

		$this->assertFalse($reference->getAccessible());
	}

	public function testResolvePrivateLinkToDeletedCalendar(): void {
		$this->calendarsByPrincipal['principals/users/alice'] = [$this->createCalendar('1', 'team', false, isDeleted: true)];

		$reference = $this->createProvider('alice')->resolveReference(self::PRIVATE_LINK);

		$this->assertNotNull($reference);
		$this->assertFalse($reference->getAccessible());
	}

	public function testCacheIsPerUserWithinTheLink(): void {
		$linkWithoutAccess = 'https://nextcloud.example.com/remote.php/dav/calendars/alice/unknown/';
		$alice = $this->createProvider('alice');
		$bob = $this->createProvider('bob');

		$this->assertSame($linkWithoutAccess, $alice->getCachePrefix($linkWithoutAccess));
		$this->assertSame($linkWithoutAccess, $bob->getCachePrefix($linkWithoutAccess));
		$this->assertNotSame($alice->getCacheKey($linkWithoutAccess), $bob->getCacheKey($linkWithoutAccess));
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
			'calendar link without id' => ['https://nextcloud.example.com/apps/calendar/calendar/'],
			'calendar link with name' => ['https://nextcloud.example.com/apps/calendar/calendar/personal'],
			'calendar link with more path' => ['https://nextcloud.example.com/apps/calendar/calendar/1/edit'],
		];
	}

	#[DataProvider('nonMatchingLinkProvider')]
	public function testDoesNotMatchOtherLinks(string $link): void {
		$matches = $this->createProvider('bob')->matchReference($link);

		$this->assertFalse($matches);
	}
}
