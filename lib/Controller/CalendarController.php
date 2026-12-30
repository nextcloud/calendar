<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Calendar\Controller;

use OCA\Calendar\Service\CalendarResolverService;
use OCP\AppFramework\Controller;
use OCP\AppFramework\Http;
use OCP\AppFramework\Http\Attribute\FrontpageRoute;
use OCP\AppFramework\Http\Attribute\NoAdminRequired;
use OCP\AppFramework\Http\Attribute\NoCSRFRequired;
use OCP\AppFramework\Http\JSONResponse;
use OCP\AppFramework\Http\RedirectResponse;
use OCP\IRequest;
use OCP\IURLGenerator;

class CalendarController extends Controller {

	public function __construct(
		string $appName,
		IRequest $request,
		private CalendarResolverService $calendarResolver,
		private IURLGenerator $urlGenerator,
		private ?string $userId,
	) {
		parent::__construct($appName, $request);
	}

	/**
	 * Open the calendar app for the link of a calendar, without selecting the calendar. The calendar itself is only shown where the link is embedded.
	 */
	#[NoAdminRequired]
	#[NoCSRFRequired]
	#[FrontpageRoute(verb: 'GET', url: '/calendar/{calendarId}', requirements: ['calendarId' => '\d+'])]
	public function index(): RedirectResponse {
		return new RedirectResponse($this->urlGenerator->linkToRoute('calendar.view.index'));
	}

	/**
	 * List the CalDAV URL and the link of each calendar of the current user. Calendars that can't be linked, like subscriptions, are left out.
	 */
	#[NoAdminRequired]
	#[FrontpageRoute(verb: 'GET', url: '/v1/calendars/links')]
	public function listCalendarLinks(): JSONResponse {
		if ($this->userId === null) {
			return new JSONResponse([], Http::STATUS_UNAUTHORIZED);
		}

		$links = [];
		foreach ($this->calendarResolver->findAllLocal($this->userId) as $calendar) {
			$links[] = [
				'url' => $this->calendarResolver->getDavUrl($this->userId, $calendar->getUri()),
				'link' => $this->calendarResolver->getLink($calendar),
			];
		}

		return new JSONResponse($links);
	}
}
