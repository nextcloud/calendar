<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Calendar\Controller;

use NCU\Calendar\OnlineMeeting\Exceptions\OnlineMeetingException;
use NCU\Calendar\OnlineMeeting\ExistingMeeting;
use NCU\Calendar\OnlineMeeting\IExistingMeetingProvider;
use NCU\Calendar\OnlineMeeting\IMeetingPresetProvider;
use NCU\Calendar\OnlineMeeting\IOnlineMeetingProvider;
use NCU\Calendar\OnlineMeeting\JoinLink;
use NCU\Calendar\OnlineMeeting\MeetingDetails;
use NCU\Calendar\OnlineMeeting\MeetingPreset;
use NCU\Calendar\OnlineMeeting\OnlineMeeting;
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
	 * @param string|null $preset One of the provider's presets, null for its default
	 */
	#[ApiRoute(verb: 'POST', url: '/conference/create', root: '/calendar')]
	#[NoAdminRequired]
	#[UserRateLimit(limit: 20, period: 3600)]
	public function create(string $providerId, string $title, ?int $start = null, ?int $end = null, ?string $preset = null): JSONResponse {
		$user = $this->userSession->getUser();
		$provider = $this->provider($user, $providerId);
		if ($user === null || $provider === null) {
			return new JSONResponse(['error' => 'Unknown conference provider'], Http::STATUS_NOT_FOUND);
		}
		if ($preset !== null && !($provider instanceof IMeetingPresetProvider
			&& in_array($preset, array_map(static fn (MeetingPreset $p): string => $p->id, $provider->getPresets($user)), true))) {
			return new JSONResponse(['error' => 'Unknown preset'], Http::STATUS_BAD_REQUEST);
		}

		try {
			$conference = $provider->createMeeting($user, new MeetingDetails(
				$title,
				$start === null ? null : new \DateTimeImmutable('@' . $start),
				$end === null ? null : new \DateTimeImmutable('@' . $end),
				$preset,
			));
		} catch (OnlineMeetingException $e) {
			return new JSONResponse(['error' => $e->getHint()], Http::STATUS_BAD_GATEWAY);
		}

		return $this->conferenceResponse($provider, $conference);
	}

	/**
	 * List the user's existing meetings at the given provider
	 *
	 * @param string $providerId The provider id
	 */
	#[ApiRoute(verb: 'GET', url: '/conference/meetings', root: '/calendar')]
	#[NoAdminRequired]
	public function meetings(string $providerId): JSONResponse {
		$user = $this->userSession->getUser();
		$provider = $this->provider($user, $providerId);
		if ($user === null || !($provider instanceof IExistingMeetingProvider)) {
			return new JSONResponse(['error' => 'Unknown conference provider'], Http::STATUS_NOT_FOUND);
		}

		try {
			$meetings = $provider->getMeetings($user);
		} catch (OnlineMeetingException $e) {
			return new JSONResponse(['error' => $e->getHint()], Http::STATUS_BAD_GATEWAY);
		}

		return new JSONResponse(array_map(static fn (ExistingMeeting $meeting): array => [
			'id' => $meeting->id,
			'name' => $meeting->name,
		], $meetings));
	}

	/**
	 * Get the links of one of the user's existing meetings
	 *
	 * @param string $providerId The provider id
	 * @param string $meetingId The meeting id from the meeting list
	 */
	#[ApiRoute(verb: 'POST', url: '/conference/link', root: '/calendar')]
	#[NoAdminRequired]
	public function link(string $providerId, string $meetingId): JSONResponse {
		$user = $this->userSession->getUser();
		$provider = $this->provider($user, $providerId);
		if ($user === null || !($provider instanceof IExistingMeetingProvider)) {
			return new JSONResponse(['error' => 'Unknown conference provider'], Http::STATUS_NOT_FOUND);
		}

		try {
			$conference = $provider->getMeeting($user, $meetingId);
		} catch (OnlineMeetingException $e) {
			return new JSONResponse(['error' => $e->getHint()], Http::STATUS_BAD_GATEWAY);
		}

		return $this->conferenceResponse($provider, $conference);
	}

	private function provider(?IUser $user, string $providerId): ?IOnlineMeetingProvider {
		return $user === null ? null : ($this->conferenceService->getProviders($user)[$providerId] ?? null);
	}

	private function conferenceResponse(IOnlineMeetingProvider $provider, OnlineMeeting $conference): JSONResponse {
		return new JSONResponse([
			'providerId' => $provider->getId(),
			'id' => $conference->id,
			'links' => array_map(static fn (JoinLink $link): array => [
				'uri' => $link->uri,
				'label' => $link->label,
				'features' => array_map(static fn ($feature): string => $feature->value, $link->features),
			], $conference->links),
		]);
	}
}
