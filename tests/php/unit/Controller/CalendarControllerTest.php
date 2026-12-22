<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Calendar\Tests\Unit\Controller;

use ChristophWurst\Nextcloud\Testing\TestCase;
use OCA\Calendar\Controller\CalendarController;
use OCA\Calendar\Service\CalendarResolverService;
use OCP\AppFramework\Http;
use OCP\Calendar\ICalendar;
use OCP\IRequest;
use OCP\IURLGenerator;
use PHPUnit\Framework\MockObject\MockObject;

class CalendarControllerTest extends TestCase {
	private CalendarResolverService&MockObject $calendarResolver;
	private IURLGenerator&MockObject $urlGenerator;
	private CalendarController $controller;

	protected function setUp(): void {
		parent::setUp();

		$this->calendarResolver = $this->createMock(CalendarResolverService::class);
		$this->urlGenerator = $this->createMock(IURLGenerator::class);
		$this->controller = $this->createController('alice');
	}

	private function createController(?string $userId): CalendarController {
		return new CalendarController(
			'calendar',
			$this->createMock(IRequest::class),
			$this->calendarResolver,
			$this->urlGenerator,
			$userId,
		);
	}

	public function testIndex(): void {
		$this->urlGenerator->expects(self::once())
			->method('linkToRoute')
			->with('calendar.view.index')
			->willReturn('/apps/calendar/');

		$response = $this->controller->index();

		$this->assertSame('/apps/calendar/', $response->getRedirectURL());
	}

	public function testListCalendarLinks(): void {
		$personal = $this->createMock(ICalendar::class);
		$personal->method('getUri')->willReturn('personal');
		$shared = $this->createMock(ICalendar::class);
		$shared->method('getUri')->willReturn('team_shared_by_bob');
		$this->calendarResolver->expects(self::once())
			->method('findAllLocal')
			->with('alice')
			->willReturn([$personal, $shared]);
		$this->calendarResolver->method('getDavUrl')
			->willReturnMap([
				['alice', 'personal', '/remote.php/dav/calendars/alice/personal/'],
				['alice', 'team_shared_by_bob', '/remote.php/dav/calendars/alice/team_shared_by_bob/'],
			]);
		$this->calendarResolver->method('getLink')
			->willReturnMap([
				[$personal, 'https://cloud.test/apps/calendar/calendar/1'],
				[$shared, 'https://cloud.test/apps/calendar/calendar/2'],
			]);

		$response = $this->controller->listCalendarLinks();

		$this->assertSame(Http::STATUS_OK, $response->getStatus());
		$this->assertSame([
			['url' => '/remote.php/dav/calendars/alice/personal/', 'link' => 'https://cloud.test/apps/calendar/calendar/1'],
			['url' => '/remote.php/dav/calendars/alice/team_shared_by_bob/', 'link' => 'https://cloud.test/apps/calendar/calendar/2'],
		], $response->getData());
	}

	public function testListCalendarLinksWithoutUser(): void {
		$this->calendarResolver->expects(self::never())
			->method('findAllLocal');

		$response = $this->createController(null)->listCalendarLinks();

		$this->assertSame(Http::STATUS_UNAUTHORIZED, $response->getStatus());
		$this->assertSame([], $response->getData());
	}
}
