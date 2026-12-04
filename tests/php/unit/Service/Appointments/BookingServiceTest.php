<?php

declare(strict_types=1);
/**
 * SPDX-FileCopyrightText: 2021 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Calendar\Tests\Unit\Service\Appointments;

use ChristophWurst\Nextcloud\Testing\TestCase;
use InvalidArgumentException;
use OCA\Calendar\Db\AppointmentConfig;
use OCA\Calendar\Db\Booking;
use OCA\Calendar\Db\BookingMapper;
use OCA\Calendar\Events\BeforeAppointmentBookedEvent;
use OCA\Calendar\Exception\ClientException;
use OCA\Calendar\Exception\NoSlotFoundException;
use OCA\Calendar\Exception\ServiceException;
use OCA\Calendar\Service\Appointments\AvailabilityGenerator;
use OCA\Calendar\Service\Appointments\BookingCalendarWriter;
use OCA\Calendar\Service\Appointments\BookingService;
use OCA\Calendar\Service\Appointments\DailyLimitFilter;
use OCA\Calendar\Service\Appointments\EventConflictFilter;
use OCA\Calendar\Service\Appointments\Interval;
use OCA\Calendar\Service\Appointments\MailService;
use OCA\Calendar\Service\Appointments\SlotExtrapolator;
use OCP\AppFramework\Db\DoesNotExistException;
use OCP\AppFramework\Http;
use OCP\Calendar\ICalendarQuery;
use OCP\EventDispatcher\IEventDispatcher;
use OCP\IUser;
use OCP\IUserManager;
use OCP\Security\ISecureRandom;
use OCP\Security\RateLimiting\ILimiter;
use OCP\Security\RateLimiting\IRateLimitExceededException;
use PHPUnit\Framework\MockObject\MockObject;
use Psr\Log\LoggerInterface;
use RuntimeException;

class BookingServiceTest extends TestCase {
	/** @var AvailabilityGenerator|MockObject */
	private $availabilityGenerator;

	/** @var SlotExtrapolator|MockObject */
	private $extrapolator;

	/** @var DailyLimitFilter|MockObject */
	private $dailyLimitFilter;

	/** @var EventConflictFilter|MockObject */
	private $eventConflictFilter;

	/** @var BookingCalendarWriter|MockObject */
	private $bookingCalendarWriter;

	/** @var BookingMapper|MockObject */
	private $bookingMapper;

	/** @var ISecureRandom|MockObject */
	private $random;

	/** @var MailService|MockObject */
	private $mailService;

	/** @var IEventDispatcher|MockObject */
	private $eventDispatcher;

	/** @var MockObject|LoggerInterface */
	private $logger;

	/** @var ILimiter|MockObject */
	private $limiter;

	/** @var IUserManager|MockObject */
	private $userManager;

	/** @var IUser|MockObject */
	private $organizer;

	/** @var BookingService */
	private $service;

	protected function setUp(): void {
		parent::setUp();

		if (!interface_exists(ICalendarQuery::class)) {
			self::markTestIncomplete();
		}

		$this->availabilityGenerator = $this->createMock(AvailabilityGenerator::class);
		$this->extrapolator = $this->createMock(SlotExtrapolator::class);
		$this->dailyLimitFilter = $this->createMock(DailyLimitFilter::class);
		$this->eventConflictFilter = $this->createMock(EventConflictFilter::class);
		$this->bookingMapper = $this->createMock(BookingMapper::class);
		$this->bookingCalendarWriter = $this->createMock(BookingCalendarWriter::class);
		$this->random = $this->createMock(ISecureRandom::class);
		$this->mailService = $this->createMock(MailService::class);
		$this->eventDispatcher = $this->createMock(IEventDispatcher::class);
		$this->logger = $this->createMock(LoggerInterface::class);
		$this->limiter = $this->createMock(ILimiter::class);
		$this->organizer = $this->createMock(IUser::class);
		$this->userManager = $this->createMock(IUserManager::class);
		$this->userManager->method('get')
			->willReturnCallback(fn (?string $uid) => $uid === 'organizer' ? $this->organizer : null);

		$this->service = new BookingService(
			$this->availabilityGenerator,
			$this->extrapolator,
			$this->dailyLimitFilter,
			$this->eventConflictFilter,
			$this->bookingMapper,
			$this->bookingCalendarWriter,
			$this->random,
			$this->mailService,
			$this->eventDispatcher,
			$this->logger,
			$this->limiter,
			$this->userManager,
		);
	}

	private function createConfig(): AppointmentConfig {
		$config = new AppointmentConfig();
		$config->setId(5);
		$config->setUserId('organizer');
		return $config;
	}

	private function createPendingBooking(): Booking {
		$booking = new Booking();
		$booking->setId(9);
		$booking->setStart(1891378800);
		$booking->setEnd(1891382400);
		$booking->setTimezone('Europe/Vienna');
		$booking->setDisplayName('Test');
		$booking->setEmail('anna@banana.com');
		$booking->setConfirmed(false);
		return $booking;
	}

	/**
	 * @param Interval[] $intervals
	 */
	private function mockAvailableSlots(array $intervals): void {
		$this->availabilityGenerator->method('generate')
			->willReturn($intervals);
		$this->extrapolator->method('extrapolate')
			->willReturnArgument(1);
		$this->dailyLimitFilter->method('filter')
			->willReturnArgument(1);
		$this->eventConflictFilter->method('filter')
			->willReturnArgument(1);
	}

	public function testGetAvailableSlots(): void {
		$config = new AppointmentConfig();

		$this->availabilityGenerator->expects(self::once())
			->method('generate');
		$this->extrapolator->expects(self::once())
			->method('extrapolate');
		$this->dailyLimitFilter->expects(self::once())
			->method('filter');
		$this->eventConflictFilter->expects(self::once())
			->method('filter');

		$slots = $this->service->getAvailableSlots($config, 0, 100);
		self::assertEmpty($slots);
	}

	public function testBookInvalid(): void {
		$this->expectException(ClientException::class);
		$this->service->book($this->createConfig(), 0, 0, 'sjf', 'Test', 'test@test.com', 'Test');
	}

	public function testBookInvalidTimestamp(): void {
		$intervals = [];
		$this->availabilityGenerator->expects(self::once())
			->method('generate')
			->willReturn($intervals);
		$this->extrapolator->expects(self::once())
			->method('extrapolate')
			->willReturnArgument(1);
		$this->dailyLimitFilter->expects(self::once())
			->method('filter')
			->willReturnArgument(1);
		$this->eventConflictFilter->expects(self::once())
			->method('filter')
			->willReturnArgument(1);
		$this->random->expects(self::never())
			->method('generate');

		$this->expectException(ClientException::class);
		$this->service->book($this->createConfig(), 4054546654, 44545454, 'Europe/Vienna', 'Test', 'test@test.com', 'Test');
	}

	public function testBookInvalidTimezone(): void {
		$intervals = [
			new Interval(1891378800, 1891382400),
			new Interval(1891382400, 1891386000),
			new Interval(1891386000, 1891389600)
		];
		$this->availabilityGenerator->expects(self::once())
			->method('generate')
			->willReturn($intervals);
		$this->extrapolator->expects(self::once())
			->method('extrapolate')
			->willReturnArgument(1);
		$this->dailyLimitFilter->expects(self::once())
			->method('filter')
			->willReturnArgument(1);
		$this->eventConflictFilter->expects(self::once())
			->method('filter')
			->willReturnArgument(1);
		$this->random->expects(self::never())
			->method('generate');

		$this->expectExceptionObject(new InvalidArgumentException('Could not make sense of the timezone'));
		$this->service->book($this->createConfig(), 1891378800, 1891382400, 'Nighttime/DAYTIME!', 'Test', 'test@test.com', 'Test');
	}

	public function testBook(): void {
		$this->mockAvailableSlots([
			new Interval(1891378800, 1891382400),
			new Interval(1891382400, 1891386000),
		]);
		$config = $this->createConfig();
		$this->limiter->expects(self::once())
			->method('registerUserRequest')
			->with('calendar-appointment-booking-5', BookingService::CONFIG_RATE_LIMIT, BookingService::CONFIG_RATE_PERIOD, $this->organizer);
		$this->bookingMapper->expects(self::once())
			->method('tallyByEmail')
			->with(5, 'test@test.com')
			->willReturn(BookingService::MAX_TALLY_PER_EMAIL - 1);
		$this->random->expects(self::once())
			->method('generate')
			->with(32, ISecureRandom::CHAR_ALPHANUMERIC)
			->willReturn('abc');
		$this->bookingMapper->expects(self::once())
			->method('insert');
		$this->bookingCalendarWriter->expects(self::once())
			->method('write')
			->with($config, self::callback(static fn (Booking $booking) => $booking->isConfirmed() === false
				&& $booking->getStart() === 1891382400
				&& $booking->getToken() === 'abc'));
		$this->mailService->expects(self::once())
			->method('sendOrganizerBookingRequestNotification');
		$this->mailService->expects(self::never())
			->method('sendBookingInformationEmail');
		$this->eventDispatcher->expects(self::never())
			->method('dispatchTyped');

		$booking = $this->service->book($config, 1891382400, 1891386000, 'Europe/Berlin', 'Test', 'test@test.com');

		self::assertFalse($booking->isConfirmed());
	}

	public function testBookRateLimited(): void {
		$this->limiter->expects(self::once())
			->method('registerUserRequest')
			->willThrowException($this->createMock(IRateLimitExceededException::class));
		$this->bookingMapper->expects(self::never())
			->method('insert');
		$this->bookingCalendarWriter->expects(self::never())
			->method('write');

		$this->expectException(IRateLimitExceededException::class);
		$this->service->book($this->createConfig(), 1891382400, 1891386000, 'Europe/Berlin', 'Test', 'test@test.com');
	}

	public function testBookTooManyUpcomingBookingsForEmail(): void {
		$this->bookingMapper->expects(self::once())
			->method('tallyByEmail')
			->with(5, 'test@test.com')
			->willReturn(BookingService::MAX_TALLY_PER_EMAIL);
		$this->availabilityGenerator->expects(self::never())
			->method('generate');
		$this->bookingMapper->expects(self::never())
			->method('insert');

		try {
			$this->service->book($this->createConfig(), 1891382400, 1891386000, 'Europe/Berlin', 'Test', 'test@test.com');
			self::fail('Expected a ClientException');
		} catch (ClientException $e) {
			self::assertSame(Http::STATUS_TOO_MANY_REQUESTS, $e->getHttpCode());
		}
	}

	public function testBookOrganizerMissing(): void {
		$config = $this->createConfig();
		$config->setUserId('deleted');
		$this->limiter->expects(self::never())
			->method('registerUserRequest');
		$this->bookingMapper->expects(self::never())
			->method('insert');

		$this->expectException(ServiceException::class);
		$this->service->book($config, 1891382400, 1891386000, 'Europe/Berlin', 'Test', 'test@test.com');
	}

	public function testBookCalendarWriteFails(): void {
		$this->mockAvailableSlots([new Interval(1891382400, 1891386000)]);
		$this->random->method('generate')
			->willReturn('abc');
		$this->bookingMapper->expects(self::once())
			->method('insert');
		$this->bookingCalendarWriter->expects(self::once())
			->method('write')
			->willThrowException(new RuntimeException('no calendar'));
		$this->bookingCalendarWriter->expects(self::once())
			->method('delete');
		$this->bookingMapper->expects(self::once())
			->method('delete');
		$this->mailService->expects(self::never())
			->method('sendOrganizerBookingRequestNotification');

		$this->expectException(ServiceException::class);
		$this->service->book($this->createConfig(), 1891382400, 1891386000, 'Europe/Berlin', 'Test', 'test@test.com');
	}

	public function testBookNotificationFailureKeepsBooking(): void {
		$this->mockAvailableSlots([new Interval(1891382400, 1891386000)]);
		$this->random->method('generate')
			->willReturn('abc');
		$this->bookingCalendarWriter->expects(self::once())
			->method('write');
		$this->mailService->expects(self::once())
			->method('sendOrganizerBookingRequestNotification')
			->willThrowException(new InvalidArgumentException('broken notifier'));
		$this->bookingMapper->expects(self::never())
			->method('delete');

		$booking = $this->service->book($this->createConfig(), 1891382400, 1891386000, 'Europe/Berlin', 'Test', 'test@test.com');

		self::assertSame('abc', $booking->getToken());
	}

	public function testBookSlotMismatch(): void {
		// Attacker-supplied range that only overlaps a real slot instead of matching one exactly.
		$start = 1891378800;
		$end = 1891389600;
		$intervals = [
			new Interval(1891382400, 1891386000),
		];

		$this->availabilityGenerator->expects(self::once())
			->method('generate')
			->willReturn($intervals);
		$this->extrapolator->expects(self::once())
			->method('extrapolate')
			->willReturnArgument(1);
		$this->dailyLimitFilter->expects(self::once())
			->method('filter')
			->willReturnArgument(1);
		$this->eventConflictFilter->expects(self::once())
			->method('filter')
			->willReturnArgument(1);
		$this->bookingMapper->expects(self::never())
			->method('insert');

		$this->expectException(NoSlotFoundException::class);
		$this->service->book($this->createConfig(), $start, $end, 'Europe/Berlin', 'Test', 'test@test.com');
	}

	public function testApprove(): void {
		$booking = $this->createPendingBooking();
		$config = $this->createConfig();

		$this->eventDispatcher->expects(self::once())
			->method('dispatchTyped')
			->with(self::isInstanceOf(BeforeAppointmentBookedEvent::class));
		$this->bookingCalendarWriter->expects(self::once())
			->method('confirm')
			->with($config, $booking)
			->willReturn('ics');
		$this->bookingMapper->expects(self::once())
			->method('update')
			->with(self::callback(static fn (Booking $b) => $b->isConfirmed() === true));
		$this->mailService->expects(self::once())
			->method('dismissOrganizerBookingRequestNotification')
			->with($booking, $config);
		$this->mailService->expects(self::once())
			->method('sendBookingInformationEmail')
			->with($booking, $config, 'ics');

		$result = $this->service->approve($booking, $config);

		self::assertTrue($result->isConfirmed());
	}

	public function testApproveAlreadyApproved(): void {
		$booking = $this->createPendingBooking();
		$booking->setConfirmed(true);

		$this->eventDispatcher->expects(self::never())
			->method('dispatchTyped');
		$this->bookingCalendarWriter->expects(self::never())
			->method('confirm');
		$this->mailService->expects(self::never())
			->method('sendBookingInformationEmail');

		$this->service->approve($booking, $this->createConfig());
	}

	public function testApproveCalendarEventMissing(): void {
		$booking = $this->createPendingBooking();
		$this->bookingCalendarWriter->expects(self::once())
			->method('confirm')
			->willThrowException(new ClientException('gone', 0, null, Http::STATUS_CONFLICT));
		$this->bookingMapper->expects(self::never())
			->method('update');
		$this->mailService->expects(self::never())
			->method('sendBookingInformationEmail');

		$this->expectException(ClientException::class);
		$this->service->approve($booking, $this->createConfig());
	}

	public function testApproveCalendarError(): void {
		$booking = $this->createPendingBooking();
		$this->bookingCalendarWriter->expects(self::once())
			->method('confirm')
			->willThrowException(new RuntimeException('dav broken'));
		$this->bookingMapper->expects(self::never())
			->method('update');

		$this->expectException(ServiceException::class);
		$this->service->approve($booking, $this->createConfig());
	}

	public function testApproveMailFailureStillApproves(): void {
		$booking = $this->createPendingBooking();
		$this->bookingCalendarWriter->method('confirm')
			->willReturn('ics');
		$this->bookingMapper->expects(self::once())
			->method('update');
		$this->mailService->method('sendBookingInformationEmail')
			->willThrowException(new ServiceException('smtp down'));

		$result = $this->service->approve($booking, $this->createConfig());

		self::assertTrue($result->isConfirmed());
	}

	public function testDecline(): void {
		$booking = $this->createPendingBooking();
		$config = $this->createConfig();

		$this->bookingCalendarWriter->expects(self::once())
			->method('delete')
			->with($config, $booking)
			->willReturn('ics');
		$this->bookingMapper->expects(self::once())
			->method('delete')
			->with($booking);
		$this->mailService->expects(self::once())
			->method('dismissOrganizerBookingRequestNotification')
			->with($booking, $config);
		$this->mailService->expects(self::once())
			->method('sendBookingDeclinedEmail')
			->with($booking, $config, 'ics');
		$this->eventDispatcher->expects(self::never())
			->method('dispatchTyped');

		$this->service->decline($booking, $config);
	}

	public function testDeclineAlreadyApproved(): void {
		$booking = $this->createPendingBooking();
		$booking->setConfirmed(true);

		$this->bookingCalendarWriter->expects(self::never())
			->method('delete');
		$this->bookingMapper->expects(self::never())
			->method('delete');

		try {
			$this->service->decline($booking, $this->createConfig());
			self::fail('Expected a ClientException');
		} catch (ClientException $e) {
			self::assertSame(Http::STATUS_CONFLICT, $e->getHttpCode());
		}
	}

	public function testDeclineCalendarError(): void {
		$booking = $this->createPendingBooking();
		$this->bookingCalendarWriter->expects(self::once())
			->method('delete')
			->willThrowException(new RuntimeException('dav broken'));
		$this->bookingMapper->expects(self::never())
			->method('delete');
		$this->mailService->expects(self::never())
			->method('sendBookingDeclinedEmail');

		$this->expectException(ServiceException::class);
		$this->service->decline($booking, $this->createConfig());
	}

	public function testFindById(): void {
		$booking = new Booking();
		$this->bookingMapper->expects(self::once())
			->method('findById')
			->with(9)
			->willReturn($booking);

		self::assertSame($booking, $this->service->findById(9));
	}

	public function testFindByIdNotFound(): void {
		$this->bookingMapper->expects(self::once())
			->method('findById')
			->willThrowException(new DoesNotExistException(''));

		try {
			$this->service->findById(9);
			self::fail('Expected a ClientException');
		} catch (ClientException $e) {
			self::assertSame(Http::STATUS_NOT_FOUND, $e->getHttpCode());
		}
	}

	public function testDeleteByUser(): void {
		$user = $this->createMock(IUser::class);
		$user->method('getUid')->willReturn('user123');
		$this->bookingMapper->expects(self::once())
			->method('deleteByUserId')
			->with('user123');

		$this->service->deleteByUser($user);
	}

	public function testDeleteOutdated(): void {
		$this->bookingMapper->expects(self::once())
			->method('deleteOutdated')
			->willReturn(1);

		$this->service->deleteOutdated();
	}
}
