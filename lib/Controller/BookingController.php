<?php

declare(strict_types=1);
/**
 * SPDX-FileCopyrightText: 2021 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Calendar\Controller;

use DateTime;
use DateTimeZone;
use InvalidArgumentException;
use OCA\Calendar\Exception\ClientException;
use OCA\Calendar\Exception\NoSlotFoundException;
use OCA\Calendar\Exception\ServiceException;
use OCA\Calendar\Http\JsonResponse;
use OCA\Calendar\Service\Appointments\AppointmentConfigService;
use OCA\Calendar\Service\Appointments\BookingGuard;
use OCA\Calendar\Service\Appointments\BookingService;
use OCP\AppFramework\Controller;
use OCP\AppFramework\Http;
use OCP\AppFramework\Http\Attribute\AnonRateLimit;
use OCP\AppFramework\Http\Attribute\NoAdminRequired;
use OCP\AppFramework\Http\Attribute\UserRateLimit;
use OCP\AppFramework\Utility\ITimeFactory;
use OCP\DB\Exception as DbException;
use OCP\IConfig;
use OCP\IRequest;
use OCP\Mail\IMailer;
use OCP\Security\RateLimiting\IRateLimitExceededException;
use Psr\Log\LoggerInterface;

class BookingController extends Controller {
	public const DISPLAY_NAME_MAX_LENGTH = 128;
	public const EMAIL_MAX_LENGTH = 255;
	public const DESCRIPTION_MAX_LENGTH = 2000;

	public function __construct(
		string $appName,
		IRequest $request,
		private ITimeFactory $timeFactory,
		private BookingService $bookingService,
		private AppointmentConfigService $appointmentConfigService,
		private BookingGuard $bookingGuard,
		private LoggerInterface $logger,
		private IMailer $mailer,
		private IConfig $systemConfig,
		private ?string $userId,
	) {
		parent::__construct($appName, $request);
	}

	/**
	 * @NoAdminRequired
	 * @PublicPage
	 *
	 * @param string $appointmentConfigToken
	 * @param int $startTime UNIX time stamp for the start time in UTC
	 * @param string $timeZone
	 *
	 * @return JsonResponse
	 */
	public function getBookableSlots(
		string $appointmentConfigToken,
		string $dateSelected,
		string $timeZone,
	): JsonResponse {
		try {
			$tz = new DateTimeZone($timeZone);
		} catch (\Exception $e) {
			$this->logger->error('Timezone invalid', ['exception' => $e]);
			return JsonResponse::fail('Invalid timezone', Http::STATUS_UNPROCESSABLE_ENTITY);
		}
		try {
			// Convert selected date to requesters selected timezone adjusted start and end of day in epoch
			$startTimeInTz = (new DateTime($dateSelected, $tz))
				->getTimestamp();
			$endTimeInTz = (new DateTime($dateSelected, $tz))
				->modify('+1 day')
				->getTimestamp();
		} catch (\Exception $e) {
			$this->logger->error('Date invalid', ['exception' => $e]);
			return JsonResponse::fail('Invalid date', Http::STATUS_UNPROCESSABLE_ENTITY);
		}

		if ($startTimeInTz > $endTimeInTz) {
			$this->logger->warning('Invalid time range - end time ' . $endTimeInTz . ' before start time ' . $startTimeInTz);
			return JsonResponse::fail('Invalid time range', Http::STATUS_UNPROCESSABLE_ENTITY);
		}
		// rate limit this to only allow ranges between 0 and 7 days
		if (ceil(($endTimeInTz - $startTimeInTz) / 86400) > 7) {
			$this->logger->warning('Date range too large for start ' . $startTimeInTz . ' end ' . $endTimeInTz);
			return JsonResponse::fail('Date Range too large.', Http::STATUS_UNPROCESSABLE_ENTITY);
		}
		$now = $this->timeFactory->getTime();
		if ($now > $endTimeInTz) {
			$this->logger->warning('Slot time must be in the future - now ' . $now . ' end ' . $endTimeInTz);
			return JsonResponse::fail('Slot time range must be in the future', Http::STATUS_UNPROCESSABLE_ENTITY);
		}

		try {
			$config = $this->appointmentConfigService->findByToken($appointmentConfigToken);
		} catch (ServiceException $e) {
			$this->logger->error('No appointment config found for ' . $appointmentConfigToken, ['exception' => $e]);
			return JsonResponse::fail(null, Http::STATUS_NOT_FOUND);
		}

		return JsonResponse::success(
			$this->bookingService->getAvailableSlots($config, $startTimeInTz, $endTimeInTz)
		);
	}

	/**
	 * @NoAdminRequired
	 * @PublicPage
	 *
	 * @param string $appointmentConfigToken
	 * @param int $start
	 * @param int $end
	 * @param string $displayName
	 * @param string $email
	 * @param string $description
	 * @param string $timeZone
	 * @return JsonResponse
	 *
	 * @AnonRateThrottle(limit=10, period=1200)
	 * @UserRateThrottle(limit=10, period=300)
	 */
	#[AnonRateLimit(limit: 10, period: 1200)]
	#[UserRateLimit(limit: 10, period: 300)]
	public function bookSlot(
		string $appointmentConfigToken,
		int $start,
		int $end,
		string $displayName,
		string $email,
		string $description,
		string $timeZone,
		string $guardToken = '',
		string $website = '',
	): JsonResponse {
		if ($website !== '') {
			$this->logger->info('Rejected booking for config token ' . $appointmentConfigToken . ' because the honeypot field was filled');
			return JsonResponse::fail('Invalid booking', Http::STATUS_UNPROCESSABLE_ENTITY);
		}

		if (!$this->bookingGuard->isValid($appointmentConfigToken, $guardToken)) {
			$this->logger->info('Rejected booking for config token ' . $appointmentConfigToken . ' because of an invalid guard token');
			return JsonResponse::fail('Invalid guard token', Http::STATUS_UNPROCESSABLE_ENTITY);
		}

		$displayName = trim($displayName);
		if ($displayName === ''
			|| mb_strlen($displayName) > self::DISPLAY_NAME_MAX_LENGTH
			|| preg_match('/(:\/\/|www\.)/i', $displayName) === 1) {
			return JsonResponse::fail('Invalid name', Http::STATUS_UNPROCESSABLE_ENTITY);
		}

		if (mb_strlen($email) > self::EMAIL_MAX_LENGTH || !$this->mailer->validateMailAddress($email)) {
			return JsonResponse::fail('Invalid email address', Http::STATUS_UNPROCESSABLE_ENTITY);
		}

		if (mb_strlen($description) > self::DESCRIPTION_MAX_LENGTH) {
			return JsonResponse::fail('Description too long', Http::STATUS_UNPROCESSABLE_ENTITY);
		}

		if ($start > $end) {
			return JsonResponse::fail('Invalid time range', Http::STATUS_UNPROCESSABLE_ENTITY);
		}

		try {
			$config = $this->appointmentConfigService->findByToken($appointmentConfigToken);
		} catch (ServiceException $e) {
			$this->logger->error('No appointment config found for token ' . $appointmentConfigToken, ['exception' => $e]);
			return JsonResponse::fail(null, Http::STATUS_NOT_FOUND);
		}
		try {
			$this->bookingService->book($config, $start, $end, $timeZone, $displayName, $email, $description);
		} catch (IRateLimitExceededException $e) {
			$this->logger->warning('Booking rate limit reached for config token ' . $appointmentConfigToken, ['exception' => $e]);
			return JsonResponse::fail(null, Http::STATUS_TOO_MANY_REQUESTS);
		} catch (NoSlotFoundException $e) {
			$this->logger->warning('No slot available for start: ' . $start . ', end: ' . $end . ', config token: ' . $appointmentConfigToken, ['exception' => $e]);
			return JsonResponse::fail(null, Http::STATUS_NOT_FOUND);
		} catch (ClientException $e) {
			$this->logger->warning($e->getMessage(), ['exception' => $e]);
			return JsonResponse::fail(null, $e->getHttpCode() ?? Http::STATUS_UNPROCESSABLE_ENTITY);
		} catch (InvalidArgumentException $e) {
			$this->logger->warning($e->getMessage(), ['exception' => $e]);
			return JsonResponse::fail(null, Http::STATUS_UNPROCESSABLE_ENTITY);
		} catch (ServiceException $e) {
			$this->logger->error($e->getMessage(), ['exception' => $e]);

			if ($this->systemConfig->getSystemValue('debug', false)) {
				return JsonResponse::errorFromThrowable($e, $e->getHttpCode() ?? Http::STATUS_INTERNAL_SERVER_ERROR,
					['debug' => true,]
				);
			}

			return JsonResponse::error(
				'Server error',
				$e->getHttpCode() ?? Http::STATUS_INTERNAL_SERVER_ERROR
			);
		}

		return JsonResponse::success();
	}

	/**
	 * Approve a pending booking of one of the current user's appointment configs
	 */
	#[NoAdminRequired]
	public function approveBooking(int $id): JsonResponse {
		return $this->handleBookingDecision($id, true);
	}

	/**
	 * Decline a pending booking of one of the current user's appointment configs
	 */
	#[NoAdminRequired]
	public function declineBooking(int $id): JsonResponse {
		return $this->handleBookingDecision($id, false);
	}

	private function handleBookingDecision(int $id, bool $approve): JsonResponse {
		if ($this->userId === null) {
			return JsonResponse::fail(null, Http::STATUS_UNAUTHORIZED);
		}

		try {
			$booking = $this->bookingService->findById($id);
			// Throws if the booking's config does not belong to the current user
			$config = $this->appointmentConfigService->findByIdAndUser($booking->getApptConfigId(), $this->userId);
		} catch (ClientException $e) {
			$this->logger->info($e->getMessage(), ['exception' => $e]);
			return JsonResponse::fail(null, Http::STATUS_NOT_FOUND);
		}

		try {
			if ($approve) {
				$this->bookingService->approve($booking, $config);
			} else {
				$this->bookingService->decline($booking, $config);
			}
		} catch (ClientException $e) {
			$this->logger->warning($e->getMessage(), ['exception' => $e]);
			return JsonResponse::fail(null, $e->getHttpCode() ?? Http::STATUS_UNPROCESSABLE_ENTITY);
		} catch (ServiceException|DbException $e) {
			$this->logger->error($e->getMessage(), ['exception' => $e]);
			return JsonResponse::error('Server error', Http::STATUS_INTERNAL_SERVER_ERROR);
		}

		return JsonResponse::success();
	}
}
