<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Calendar\Tests\Unit\Controller;

use ChristophWurst\Nextcloud\Testing\TestCase;
use OCA\Calendar\Controller\CalendarController;
use OCP\IRequest;
use OCP\IURLGenerator;

class CalendarControllerTest extends TestCase {
	public function testIndex(): void {
		$urlGenerator = $this->createMock(IURLGenerator::class);
		$urlGenerator->expects(self::once())
			->method('linkToRoute')
			->with('calendar.view.index')
			->willReturn('/apps/calendar/');
		$controller = new CalendarController('calendar', $this->createMock(IRequest::class), $urlGenerator);

		$response = $controller->index();

		$this->assertSame('/apps/calendar/', $response->getRedirectURL());
	}
}
