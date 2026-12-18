<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Calendar\Controller;

use NCU\Calendar\Conference\ConferenceDetails;
use NCU\Calendar\Conference\ConferenceLink;
use NCU\Calendar\Conference\Exceptions\ConferenceException;
use NCU\Calendar\Conference\IConferenceProvider;
use OCA\Calendar\AppInfo\Application;
use OCA\Calendar\Service\ConferenceService;
use OCP\AppFramework\ApiController;
use OCP\AppFramework\Http;
use OCP\AppFramework\Http\Attribute\ApiRoute;
use OCP\AppFramework\Http\Attribute\NoAdminRequired;
use OCP\AppFramework\Http\Attribute\UserRateLimit;
use OCP\AppFramework\Http\JSONResponse;
use OCP\IRequest;
use OCP\IUserSession;

class ConferenceController extends ApiController {
	public function __construct(
		IRequest $request,
		private IUserSession $userSession,
		private ConferenceService $conferenceService,
	) {
		parent::__construct(Application::APP_ID, $request);
	}

	/**
	 * List the conference providers available to the current user
	 */
	#[ApiRoute(verb: 'GET', url: '/conference/providers', root: '/calendar')]
	#[NoAdminRequired]
	public function providers(): JSONResponse {
		$user = $this->userSession->getUser();
		$providers = $user === null ? [] : $this->conferenceService->getProviders($user);
		return new JSONResponse(array_values(array_map(static fn (IConferenceProvider $provider): array => [
			'id' => $provider->getId(),
			'name' => $provider->getName(),
		], $providers)));
	}

	/**
	 * Create a conference at the given provider
	 *
	 * @param string $providerId The provider id
	 * @param string $title The event title
	 * @param int|null $start The event start as Unix timestamp
	 * @param int|null $end The event end as Unix timestamp
	 */
	#[ApiRoute(verb: 'POST', url: '/conference/create', root: '/calendar')]
	#[NoAdminRequired]
	#[UserRateLimit(limit: 10, period: 60)]
	public function create(string $providerId, string $title, ?int $start = null, ?int $end = null): JSONResponse {
		$user = $this->userSession->getUser();
		$provider = $user === null ? null : ($this->conferenceService->getProviders($user)[$providerId] ?? null);
		if ($provider === null) {
			return new JSONResponse(['error' => 'Unknown conference provider'], Http::STATUS_NOT_FOUND);
		}

		try {
			$conference = $provider->createConference($user, new ConferenceDetails(
				$title,
				$start === null ? null : new \DateTimeImmutable('@' . $start),
				$end === null ? null : new \DateTimeImmutable('@' . $end),
			));
		} catch (ConferenceException $e) {
			return new JSONResponse(['error' => $e->getHint()], Http::STATUS_BAD_GATEWAY);
		}

		return new JSONResponse([
			'providerId' => $provider->getId(),
			'id' => $conference->id,
			'links' => array_map(static fn (ConferenceLink $link): array => [
				'uri' => $link->uri,
				'label' => $link->label,
				'features' => array_map(static fn ($feature): string => $feature->value, $link->features),
			], $conference->links),
		]);
	}
}
