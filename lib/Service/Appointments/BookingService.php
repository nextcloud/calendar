<?php

declare(strict_types=1);
/**
 * SPDX-FileCopyrightText: 2021 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Calendar\Service\Appointments;

use DateTimeZone;
use InvalidArgumentException;
use OCA\Calendar\Db\AppointmentConfig;
use OCA\Calendar\Db\Booking;
use OCA\Calendar\Db\BookingMapper;
use OCA\Calendar\Events\BeforeAppointmentBookedEvent;
use OCA\Calendar\Exception\ClientException;
use OCA\Calendar\Exception\NoSlotFoundException;
use OCA\Calendar\Exception\ServiceException;
use OCP\AppFramework\Db\DoesNotExistException;
use OCP\AppFramework\Http;
use OCP\DB\Exception as DbException;
use OCP\EventDispatcher\IEventDispatcher;
use OCP\IUser;
use OCP\IUserManager;
use OCP\Security\ISecureRandom;
use OCP\Security\RateLimiting\ILimiter;
use OCP\Security\RateLimiting\IRateLimitExceededException;
use Psr\Log\LoggerInterface;
use RuntimeException;
use function count;

class BookingService {
	public const CONFIG_RATE_LIMIT = 10;
	public const CONFIG_RATE_PERIOD = 3600;
	public const MAX_TALLY_PER_EMAIL = 3;

	public function __construct(
		private AvailabilityGenerator $availabilityGenerator,
		private SlotExtrapolator $extrapolator,
		private DailyLimitFilter $dailyLimitFilter,
		private EventConflictFilter $eventConflictFilter,
		private BookingMapper $bookingMapper,
		private BookingCalendarWriter $calendarWriter,
		private ISecureRandom $random,
		private MailService $mailService,
		private IEventDispatcher $eventDispatcher,
		private LoggerInterface $logger,
		private ILimiter $limiter,
		private IUserManager $userManager,
	) {
	}

	/**
	 * Request a booking: the slot is reserved with a tentative event in the
	 * organizer's calendar and the organizer is asked to approve it
	 *
	 * @throws ServiceException|DbException|ClientException|InvalidArgumentException|IRateLimitExceededException
	 */
	public function book(AppointmentConfig $config, int $start, int $end, string $timeZone, string $displayName, string $email, ?string $description = null): Booking {
		$organizer = $this->userManager->get($config->getUserId());
		if ($organizer === null) {
			throw new ServiceException('Could not find organizer');
		}
		$this->limiter->registerUserRequest(
			'calendar-appointment-booking-' . $config->getId(),
			self::CONFIG_RATE_LIMIT,
			self::CONFIG_RATE_PERIOD,
			$organizer,
		);

		if ($this->bookingMapper->tallyByEmail($config->getId(), $email) >= self::MAX_TALLY_PER_EMAIL) {
			throw new ClientException('Too many upcoming bookings for this email address', 0, null, Http::STATUS_TOO_MANY_REQUESTS);
		}

		$availableSlots = $this->getAvailableSlots($config, $start, $end);
		$selectedSlot = $this->findMatchingSlot(
			$availableSlots,
			$start,
			$end,
		);

		if ($selectedSlot === null) {
			throw new NoSlotFoundException('Could not find slot for booking');
		}

		try {
			$tz = new DateTimeZone($timeZone);
		} catch (\Exception $e) {
			throw new InvalidArgumentException('Could not make sense of the timezone', previous: $e);
		}

		$booking = new Booking();
		$booking->setApptConfigId($config->getId());
		$booking->setCreatedAt(time());
		$booking->setToken($this->random->generate(32, ISecureRandom::CHAR_ALPHANUMERIC));
		$booking->setDisplayName($displayName);
		$booking->setDescription($description);
		$booking->setEmail($email);
		$booking->setStart($selectedSlot->getStart());
		$booking->setEnd($selectedSlot->getEnd());
		$booking->setTimezone($tz->getName());
		$booking->setConfirmed(false);
		try {
			$this->bookingMapper->insert($booking);
		} catch (DbException $e) {
			throw new ServiceException('Could not create booking', 0, $e);
		}

		try {
			$this->calendarWriter->write($config, $booking);
		} catch (RuntimeException $e) {
			try {
				$this->calendarWriter->delete($config, $booking);
			} catch (RuntimeException $deleteException) {
				$this->logger->warning('Could not remove partially written appointment of booking ' . $booking->getId(), ['exception' => $deleteException, 'app' => 'calendar-appointments']);
			}
			$this->bookingMapper->delete($booking);
			throw new ServiceException('Could not write tentative appointment to calendar', 0, $e);
		}

		try {
			$this->mailService->sendOrganizerBookingRequestNotification($booking, $config);
		} catch (InvalidArgumentException $e) {
			$this->logger->warning('Could not notify the organizer about booking request ' . $booking->getId(), ['exception' => $e, 'app' => 'calendar-appointments']);
		}

		return $booking;
	}

	/**
	 * Approve a pending booking: confirm the calendar events and inform the attendee
	 *
	 * @throws ClientException|ServiceException|DbException
	 */
	public function approve(Booking $booking, AppointmentConfig $config): Booking {
		if ($booking->isConfirmed()) {
			return $booking;
		}

		// TODO: inject broker here and remove indirection
		$this->eventDispatcher->dispatchTyped(
			new BeforeAppointmentBookedEvent(
				$booking,
				$config,
			)
		);

		try {
			$calendar = $this->calendarWriter->confirm($config, $booking);
		} catch (RuntimeException $e) {
			throw new ServiceException('Could not confirm appointment in calendar', 0, $e);
		}
		$booking->setConfirmed(true);
		$this->bookingMapper->update($booking);

		$this->mailService->dismissOrganizerBookingRequestNotification($booking, $config);

		try {
			$this->mailService->sendBookingInformationEmail($booking, $config, $calendar);
		} catch (ServiceException $e) {
			$this->logger->info('Could not send booking email after approval to ' . $booking->getEmail(), ['exception' => $e, 'app' => 'calendar-appointments']);
		}

		return $booking;
	}

	/**
	 * Decline a pending booking: remove its tentative calendar events and inform the attendee
	 *
	 * @throws ClientException|ServiceException|DbException
	 */
	public function decline(Booking $booking, AppointmentConfig $config): void {
		if ($booking->isConfirmed()) {
			throw new ClientException('Booking ' . $booking->getId() . ' has already been approved', 0, null, Http::STATUS_CONFLICT);
		}

		try {
			$calendar = $this->calendarWriter->delete($config, $booking);
		} catch (RuntimeException $e) {
			throw new ServiceException('Could not remove tentative appointment from calendar', 0, $e);
		}
		$this->bookingMapper->delete($booking);

		$this->mailService->dismissOrganizerBookingRequestNotification($booking, $config);

		try {
			$this->mailService->sendBookingDeclinedEmail($booking, $config, $calendar);
		} catch (ServiceException $e) {
			$this->logger->info('Could not send booking declined email to ' . $booking->getEmail(), ['exception' => $e, 'app' => 'calendar-appointments']);
		}
	}

	/**
	 * @return Interval[]
	 */
	public function getAvailableSlots(AppointmentConfig $config, int $startTime, int $endTime): array {
		if ($config->getFutureLimit() !== null) {
			/** @var int $maxEndTime */
			$maxEndTime = time() + $config->getFutureLimit();
			$this->logger->debug('Maximum end time: ' . $maxEndTime, ['app' => 'calendar-appointments']);
			if ($startTime > $maxEndTime) {
				$this->logger->debug('Start time is higher than maximum end time. Start time: ' . $startTime, ['app' => 'calendar-appointments']);
				return [];
			}
			if ($endTime > $maxEndTime) {
				$this->logger->debug('End time is higher than maximum end time. Setting end time to maximum end time. End time: ' . $endTime, ['app' => 'calendar-appointments']);
				$endTime = $maxEndTime;
			}
		}

		// 1. Build intervals at which slots may be booked
		$availabilityIntervals = $this->availabilityGenerator->generate($config, $startTime, $endTime);
		// 2. Generate all possible slots
		$allPossibleSlots = $this->extrapolator->extrapolate($config, $availabilityIntervals);
		// 3. Filter out the daily limits
		$filteredByDailyLimit = $this->dailyLimitFilter->filter($config, $allPossibleSlots);
		// 4. Filter out booking conflicts
		$available = $this->eventConflictFilter->filter($config, $filteredByDailyLimit);

		$this->logger->debug('Appointment config ' . $config->getToken() . ' has {availabilityIntervals} intervals that result in {allPossibleSlots} possible slots. {filteredByDailyLimit} slots remain after the daily limit. {available} available slots remain after conflict checking.', [
			'availabilityIntervals' => count($availabilityIntervals),
			'allPossibleSlots' => count($allPossibleSlots),
			'filteredByDailyLimit' => count($filteredByDailyLimit),
			'available' => count($available),
			'app' => 'calendar-appointments',
		]);

		return $available;
	}

	/**
	 * Find the slot within $slots whose bounds exactly match $start and $end.
	 *
	 * @param Interval[] $slots
	 */
	private function findMatchingSlot(array $slots, int $start, int $end): ?Interval {
		foreach ($slots as $slot) {
			if ($slot->getStart() === $start && $slot->getEnd() === $end) {
				return $slot;
			}
		}

		return null;
	}

	/**
	 * @throws ClientException
	 */
	public function findById(int $id): Booking {
		try {
			return $this->bookingMapper->findById($id);
		} catch (DoesNotExistException $e) {
			throw new ClientException(
				"Booking $id does not exist",
				0,
				$e,
				Http::STATUS_NOT_FOUND
			);
		}
	}

	public function deleteByUser(IUser $user): void {
		$this->bookingMapper->deleteByUserId($user->getUID());
	}

	/**
	 * @throws DbException
	 */
	public function deleteOutdated(): int {
		return $this->bookingMapper->deleteOutdated();
	}
}
