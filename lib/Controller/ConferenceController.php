<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Calendar\Controller;

use NCU\Calendar\Conference\Conference;
use NCU\Calendar\Conference\ConferenceDetails;
use NCU\Calendar\Conference\ConferenceLink;
use NCU\Calendar\Conference\ConferenceRoom;
use NCU\Calendar\Conference\Exceptions\ConferenceException;
use NCU\Calendar\Conference\IConferenceProvider;
use NCU\Calendar\Conference\IConferenceRoomProvider;
use OCA\Calendar\AppInfo\Application;
use OCA\Calendar\Service\ConferenceService;
use OCP\AppFramework\ApiController;
use OCP\AppFramework\Http;
use OCP\AppFramework\Http\Attribute\ApiRoute;
use OCP\AppFramework\Http\Attribute\NoAdminRequired;
use OCP\AppFramework\Http\Attribute\UserRateLimit;
use OCP\AppFramework\Http\JSONResponse;
use OCP\IRequest;
use OCP\IUser;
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
	 * Create a conference at the given provider
	 *
	 * @param string $providerId The provider id
	 * @param string $title The event title
	 * @param int|null $start The event start as Unix timestamp
	 * @param int|null $end The event end as Unix timestamp
	 */
	#[ApiRoute(verb: 'POST', url: '/conference/create', root: '/calendar')]
	#[NoAdminRequired]
	#[UserRateLimit(limit: 20, period: 3600)]
	public function create(string $providerId, string $title, ?int $start = null, ?int $end = null): JSONResponse {
		$user = $this->userSession->getUser();
		$provider = $this->provider($user, $providerId);
		if ($user === null || $provider === null) {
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

		return $this->conferenceResponse($provider, $conference);
	}

	/**
	 * List the user's existing conferences at the given provider
	 *
	 * @param string $providerId The provider id
	 */
	#[ApiRoute(verb: 'GET', url: '/conference/rooms', root: '/calendar')]
	#[NoAdminRequired]
	public function rooms(string $providerId): JSONResponse {
		$user = $this->userSession->getUser();
		$provider = $this->provider($user, $providerId);
		if ($user === null || !($provider instanceof IConferenceRoomProvider)) {
			return new JSONResponse(['error' => 'Unknown conference provider'], Http::STATUS_NOT_FOUND);
		}

		try {
			$rooms = $provider->getRooms($user);
		} catch (ConferenceException $e) {
			return new JSONResponse(['error' => $e->getHint()], Http::STATUS_BAD_GATEWAY);
		}

		return new JSONResponse(array_map(static fn (ConferenceRoom $room): array => [
			'id' => $room->id,
			'name' => $room->name,
		], $rooms));
	}

	/**
	 * Get the links of one of the user's existing conferences
	 *
	 * @param string $providerId The provider id
	 * @param string $roomId The conference id from the room list
	 */
	#[ApiRoute(verb: 'POST', url: '/conference/link', root: '/calendar')]
	#[NoAdminRequired]
	public function link(string $providerId, string $roomId): JSONResponse {
		$user = $this->userSession->getUser();
		$provider = $this->provider($user, $providerId);
		if ($user === null || !($provider instanceof IConferenceRoomProvider)) {
			return new JSONResponse(['error' => 'Unknown conference provider'], Http::STATUS_NOT_FOUND);
		}

		try {
			$conference = $provider->getConference($user, $roomId);
		} catch (ConferenceException $e) {
			return new JSONResponse(['error' => $e->getHint()], Http::STATUS_BAD_GATEWAY);
		}

		return $this->conferenceResponse($provider, $conference);
	}

	private function provider(?IUser $user, string $providerId): ?IConferenceProvider {
		return $user === null ? null : ($this->conferenceService->getProviders($user)[$providerId] ?? null);
	}

	private function conferenceResponse(IConferenceProvider $provider, Conference $conference): JSONResponse {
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
