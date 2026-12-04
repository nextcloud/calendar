<?php

declare(strict_types=1);
/**
 * SPDX-FileCopyrightText: 2021 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Calendar\Controller;

use ChristophWurst\Nextcloud\Testing\TestCase;
use DateTime;
use InvalidArgumentException;
use OCA\Calendar\Db\AppointmentConfig;
use OCA\Calendar\Db\Booking;
use OCA\Calendar\Exception\ClientException;
use OCA\Calendar\Exception\NoSlotFoundException;
use OCA\Calendar\Exception\ServiceException;
use OCA\Calendar\Http\JsonResponse;
use OCA\Calendar\Service\Appointments\AppointmentConfigService;
use OCA\Calendar\Service\Appointments\BookingGuard;
use OCA\Calendar\Service\Appointments\BookingService;
use OCP\AppFramework\Http;
use OCP\AppFramework\Utility\ITimeFactory;
use OCP\Calendar\ICalendarQuery;
use OCP\Contacts\IManager;
use OCP\IConfig;
use OCP\IRequest;
use OCP\IUser;
use OCP\Mail\IMailer;
use OCP\Security\RateLimiting\IRateLimitExceededException;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\MockObject\MockObject;
use Psr\Log\LoggerInterface;

class BookingControllerTest extends TestCase {
	/** @var string */
	protected $appName;

	/** @var IRequest|MockObject */
	protected $request;

	/** @var IManager|MockObject */
	protected $manager;

	/** @var IUser|MockObject */
	protected $user;

	/** @var AppointmentConfigService|MockObject */
	protected $service;

	/** @var BookingController */
	protected $controller;

	/** @var ITimeFactory|MockObject */
	private $time;

	/** @var BookingService|MockObject */
	private $bookingService;

	/** @var AppointmentConfigService|MockObject */
	private $apptService;

	/** @var BookingGuard|MockObject */
	private $bookingGuard;

	/** @var mixed|MockObject|LoggerInterface */
	private $logger;

	/** @var IMailer|MockObject */
	private $mailer;

	/** @var IConfig|MockObject */
	private $systemConfig;

	protected function setUp():void {
		parent::setUp();

		if (!interface_exists(ICalendarQuery::class)) {
			self::markTestIncomplete();
		}

		$this->appName = 'calendar';
		$this->request = $this->createMock(IRequest::class);
		$this->time = $this->createMock(ITimeFactory::class);
		$this->bookingService = $this->createMock(BookingService::class);
		$this->apptService = $this->createMock(AppointmentConfigService::class);
		$this->bookingGuard = $this->createMock(BookingGuard::class);
		$this->logger = $this->createMock(LoggerInterface::class);
		$this->mailer = $this->createMock(IMailer::class);
		$this->systemConfig = $this->createMock(IConfig::class);
		$this->controller = $this->createController('organizer');
	}

	private function createController(?string $userId): BookingController {
		return new BookingController(
			$this->appName,
			$this->request,
			$this->time,
			$this->bookingService,
			$this->apptService,
			$this->bookingGuard,
			$this->logger,
			$this->mailer,
			$this->systemConfig,
			$userId,
		);
	}

	public function testGetBookableSlots(): void {
		$currentDate = (new DateTime('2024-6-30'))->getTimestamp();
		$selectedDate = '2024-7-1';
		$selectedTz = 'Europe/Berlin';
		//selected date start and end epoch in selected time zone
		$sDT = (new DateTime('2024-6-30 22:00:00'))->getTimestamp();
		$eDT = (new DateTime('2024-7-1 22:00:00'))->getTimestamp();

		$apptConfg = new AppointmentConfig();
		$apptConfg->setId(1);
		$apptConfg->setToken('abc123');
		$this->time->expects(self::once())
			->method('getTime')
			->willReturn($currentDate);
		$this->apptService->expects(self::once())
			->method('findByToken')
			->with($apptConfg->getToken())
			->willReturn($apptConfg);
		$this->bookingService->expects(self::once())
			->method('getAvailableSlots')
			->with($apptConfg, $sDT, $eDT);

		$this->controller->getBookableSlots($apptConfg->getToken(), $selectedDate, $selectedTz);
	}

	public function testGetBookableSlotsDatesInPast(): void {
		$currentDate = (new DateTime('2024-7-2'))->getTimestamp();
		$selectedDate = '2024-7-1';
		$apptConfg = new AppointmentConfig();
		$apptConfg->setId(1);
		$apptConfg->setToken('abc123');
		$this->time->expects(self::once())
			->method('getTime')
			->willReturn($currentDate);
		$this->apptService->expects(self::never())
			->method('findByToken')
			->with($apptConfg->getToken());
		$this->bookingService->expects(self::never())
			->method('getAvailableSlots');
		$this->logger->expects(self::once())
			->method('warning');

		$this->controller->getBookableSlots($apptConfg->getToken(), $selectedDate, 'Europe/Berlin');
	}

	public function testGetBookableSlotsInvalidTimezone(): void {
		$selectedDate = '2024-7-1';
		$apptConfg = new AppointmentConfig();
		$apptConfg->setId(1);
		$apptConfg->setToken('abc123');
		$this->time->expects(self::never())
			->method('getTime');
		$this->apptService->expects(self::never())
			->method('findByToken')
			->with($apptConfg->getToken());
		$this->bookingService->expects(self::never())
			->method('getAvailableSlots');
		$this->logger->expects(self::once())
			->method('error')
			->with('Timezone invalid');

		$response = $this->controller->getBookableSlots($apptConfg->getToken(), $selectedDate, 'Hook/Neverland');

		self::assertInstanceOf(JsonResponse::class, $response);
		self::assertSame(Http::STATUS_UNPROCESSABLE_ENTITY, $response->getStatus());
		self::assertSame(['status' => 'fail', 'data' => 'Invalid timezone'], $response->getData());
	}

	public function testGetBookableSlotsInvalidDate(): void {
		$this->time->expects(self::never())
			->method('getTime');
		$this->apptService->expects(self::never())
			->method('findByToken');
		$this->bookingService->expects(self::never())
			->method('getAvailableSlots');
		$this->logger->expects(self::once())
			->method('error')
			->with('Date invalid');

		$response = $this->controller->getBookableSlots('abc123', 'not-a-date', 'Europe/Berlin');

		self::assertInstanceOf(JsonResponse::class, $response);
		self::assertSame(Http::STATUS_UNPROCESSABLE_ENTITY, $response->getStatus());
		self::assertSame(['status' => 'fail', 'data' => 'Invalid date'], $response->getData());
	}

	public function testGetBookableSlotsTimezoneIdentical(): void {
		$currentDate = (new DateTime('2024-6-30'))->getTimestamp();
		$selectedDate = '2024-7-1';
		$selectedTz = 'America/Toronto';
		//selected date start and end epoch in selected time zone
		$sDT = (new DateTime('2024-7-1 04:00:00'))->getTimestamp();
		$eDT = (new DateTime('2024-7-2 04:00:00'))->getTimestamp();

		$apptConfg = new AppointmentConfig();
		$apptConfg->setId(1);
		$apptConfg->setToken('abc123');
		$this->time->expects(self::once())
			->method('getTime')
			->willReturn($currentDate);
		$this->apptService->expects(self::once())
			->method('findByToken')
			->with($apptConfg->getToken())
			->willReturn($apptConfg);
		$this->bookingService->expects(self::once())
			->method('getAvailableSlots')
			->with($apptConfg, $sDT, $eDT);

		$this->controller->getBookableSlots($apptConfg->getToken(), $selectedDate, $selectedTz);
	}

	public function testGetBookableSlotsTimezoneMinus10(): void {
		$currentDate = (new DateTime('2024-6-30'))->getTimestamp();
		$selectedDate = '2024-7-1';
		$timezone = 'Pacific/Pago_Pago';
		//selected date start and end epoch in selected time zone
		$sDT = (new DateTime('2024-7-1 11:00:00'))->getTimestamp();
		$eDT = (new DateTime('2024-7-2 11:00:00'))->getTimestamp();

		$apptConfg = new AppointmentConfig();
		$apptConfg->setId(1);
		$apptConfg->setToken('abc123');
		$this->time->expects(self::once())
			->method('getTime')
			->willReturn($currentDate);
		$this->apptService->expects(self::once())
			->method('findByToken')
			->with($apptConfg->getToken())
			->willReturn($apptConfg);
		$this->bookingService->expects(self::once())
			->method('getAvailableSlots')
			->with($apptConfg, $sDT, $eDT);

		$this->controller->getBookableSlots($apptConfg->getToken(), $selectedDate, $timezone);
	}

	public function testGetBookableSlotsTimezonePlus10(): void {
		$currentDate = (new DateTime('2024-6-30'))->getTimestamp();
		$selectedDate = '2024-7-1';
		$timezone = 'Australia/Sydney';
		//selected date start and end epoch in selected time zone
		$sDT = (new DateTime('2024-6-30 14:00:00'))->getTimestamp();
		$eDT = (new DateTime('2024-7-1 14:00:00'))->getTimestamp();

		$apptConfg = new AppointmentConfig();
		$apptConfg->setId(1);
		$apptConfg->setToken('abc123');
		$this->time->expects(self::once())
			->method('getTime')
			->willReturn($currentDate);
		$this->apptService->expects(self::once())
			->method('findByToken')
			->with($apptConfg->getToken())
			->willReturn($apptConfg);
		$this->bookingService->expects(self::once())
			->method('getAvailableSlots')
			->with($apptConfg, $sDT, $eDT);

		$this->controller->getBookableSlots($apptConfg->getToken(), $selectedDate, $timezone);
	}

	public function testGetBookableSlotsTimezonePlus14(): void {
		$currentDate = (new DateTime('2024-6-30'))->getTimestamp();
		$selectedDate = '2024-7-1';
		$timezone = 'Pacific/Kiritimati';
		//selected date start and end epoch in selected time zone
		$sDT = (new DateTime('2024-6-30 10:00:00'))->getTimestamp();
		$eDT = (new DateTime('2024-7-1 10:00:00'))->getTimestamp();

		$apptConfg = new AppointmentConfig();
		$apptConfg->setId(1);
		$apptConfg->setToken('abc123');
		$this->time->expects(self::once())
			->method('getTime')
			->willReturn($currentDate);
		$this->apptService->expects(self::once())
			->method('findByToken')
			->with($apptConfg->getToken())
			->willReturn($apptConfg);
		$this->bookingService->expects(self::once())
			->method('getAvailableSlots')
			->with($apptConfg, $sDT, $eDT);

		$this->controller->getBookableSlots($apptConfg->getToken(), $selectedDate, $timezone);
	}

	private function expectValidForm(): void {
		$this->bookingGuard->method('isValid')
			->with('abc123', 'guard-token')
			->willReturn(true);
	}

	private function expectValidEmail(string $email): void {
		$this->mailer->expects(self::once())
			->method('validateMailAddress')
			->with($email)
			->willReturn(true);
	}

	public function testBook(): void {
		$email = 'penny@stardewvalley.edu';
		$config = new AppointmentConfig();
		$this->expectValidForm();
		$this->expectValidEmail($email);
		$this->apptService->expects(self::once())
			->method('findByToken')
			->willReturn($config);
		$this->bookingService->expects(self::once())
			->method('book')
			->with($config, 1, 1, 'Hook/Neverland', 'Test', $email, 'Test')
			->willReturn(new Booking());

		$response = $this->controller->bookSlot('abc123', 1, 1, ' Test ', $email, 'Test', 'Hook/Neverland', 'guard-token');

		self::assertSame(Http::STATUS_OK, $response->getStatus());
	}

	public function testBookHoneypotFilled(): void {
		$this->bookingGuard->expects(self::never())
			->method('isValid');
		$this->bookingService->expects(self::never())
			->method('book');

		$response = $this->controller->bookSlot('abc123', 1, 1, 'Test', 'penny@stardewvalley.edu', 'Test', 'Europe/Berlin', 'guard-token', 'https://spam.example');

		self::assertSame(Http::STATUS_UNPROCESSABLE_ENTITY, $response->getStatus());
	}

	public function testBookInvalidGuardToken(): void {
		$this->bookingGuard->expects(self::once())
			->method('isValid')
			->with('abc123', 'forged')
			->willReturn(false);
		$this->apptService->expects(self::never())
			->method('findByToken');
		$this->bookingService->expects(self::never())
			->method('book');

		$response = $this->controller->bookSlot('abc123', 1, 1, 'Test', 'penny@stardewvalley.edu', 'Test', 'Europe/Berlin', 'forged');

		self::assertSame(Http::STATUS_UNPROCESSABLE_ENTITY, $response->getStatus());
	}

	public static function invalidDisplayNameProvider(): array {
		return [
			'empty' => ['   '],
			'too long' => [str_repeat('a', BookingController::DISPLAY_NAME_MAX_LENGTH + 1)],
			'url with scheme' => ['Visit https://spam.example'],
			'url without scheme' => ['www.spam.example'],
		];
	}

	#[DataProvider('invalidDisplayNameProvider')]
	public function testBookInvalidDisplayName(string $displayName): void {
		$this->expectValidForm();
		$this->bookingService->expects(self::never())
			->method('book');

		$response = $this->controller->bookSlot('abc123', 1, 1, $displayName, 'penny@stardewvalley.edu', 'Test', 'Europe/Berlin', 'guard-token');

		self::assertSame(Http::STATUS_UNPROCESSABLE_ENTITY, $response->getStatus());
	}

	public function testBookDisplayNameAtMaxLength(): void {
		$displayName = str_repeat('ä', BookingController::DISPLAY_NAME_MAX_LENGTH);
		$this->expectValidForm();
		$this->expectValidEmail('penny@stardewvalley.edu');
		$this->apptService->method('findByToken')
			->willReturn(new AppointmentConfig());
		$this->bookingService->expects(self::once())
			->method('book');

		$response = $this->controller->bookSlot('abc123', 1, 1, $displayName, 'penny@stardewvalley.edu', 'Test', 'Europe/Berlin', 'guard-token');

		self::assertSame(Http::STATUS_OK, $response->getStatus());
	}

	public function testBookEmailTooLong(): void {
		$this->expectValidForm();
		$this->bookingService->expects(self::never())
			->method('book');

		$email = str_repeat('a', BookingController::EMAIL_MAX_LENGTH) . '@example.com';
		$response = $this->controller->bookSlot('abc123', 1, 1, 'Test', $email, 'Test', 'Europe/Berlin', 'guard-token');

		self::assertSame(Http::STATUS_UNPROCESSABLE_ENTITY, $response->getStatus());
	}

	public function testBookDescriptionTooLong(): void {
		$this->expectValidForm();
		$this->expectValidEmail('penny@stardewvalley.edu');
		$this->bookingService->expects(self::never())
			->method('book');

		$description = str_repeat('a', BookingController::DESCRIPTION_MAX_LENGTH + 1);
		$response = $this->controller->bookSlot('abc123', 1, 1, 'Test', 'penny@stardewvalley.edu', $description, 'Europe/Berlin', 'guard-token');

		self::assertSame(Http::STATUS_UNPROCESSABLE_ENTITY, $response->getStatus());
	}

	public function testBookConfigRateLimited(): void {
		$this->expectValidForm();
		$this->expectValidEmail('penny@stardewvalley.edu');
		$this->apptService->method('findByToken')
			->willReturn(new AppointmentConfig());
		$this->bookingService->expects(self::once())
			->method('book')
			->willThrowException($this->createMock(IRateLimitExceededException::class));

		$response = $this->controller->bookSlot('abc123', 1, 1, 'Test', 'penny@stardewvalley.edu', 'Test', 'Europe/Berlin', 'guard-token');

		self::assertSame(Http::STATUS_TOO_MANY_REQUESTS, $response->getStatus());
	}

	public function testBookTooManyBookingsForEmail(): void {
		$this->expectValidForm();
		$this->expectValidEmail('penny@stardewvalley.edu');
		$this->apptService->method('findByToken')
			->willReturn(new AppointmentConfig());
		$this->bookingService->expects(self::once())
			->method('book')
			->willThrowException(new ClientException('Too many', 0, null, Http::STATUS_TOO_MANY_REQUESTS));

		$response = $this->controller->bookSlot('abc123', 1, 1, 'Test', 'penny@stardewvalley.edu', 'Test', 'Europe/Berlin', 'guard-token');

		self::assertSame(Http::STATUS_TOO_MANY_REQUESTS, $response->getStatus());
	}

	public function testBookInvalidTimeZone(): void {
		$email = 'penny@stardewvalley.edu';
		$config = new AppointmentConfig();
		$this->expectValidForm();
		$this->expectValidEmail($email);
		$this->apptService->expects(self::once())
			->method('findByToken')
			->willReturn($config);
		$this->bookingService->expects(self::once())
			->method('book')
			->with($config, 1, 1, 'Hook/Neverland', 'Test', $email, 'Test')
			->willThrowException(new InvalidArgumentException());

		$response = $this->controller->bookSlot('abc123', 1, 1, 'Test', $email, 'Test', 'Hook/Neverland', 'guard-token');

		self::assertSame(Http::STATUS_UNPROCESSABLE_ENTITY, $response->getStatus());
	}

	public function testBookInvalidSlot(): void {
		$email = 'penny@stardewvalley.edu';
		$config = new AppointmentConfig();
		$this->expectValidForm();
		$this->expectValidEmail($email);
		$this->apptService->expects(self::once())
			->method('findByToken')
			->willReturn($config);
		$this->bookingService->expects(self::once())
			->method('book')
			->with($config, 1, 1, 'Europe/Berlin', 'Test', $email, 'Test')
			->willThrowException(new NoSlotFoundException());

		$response = $this->controller->bookSlot('abc123', 1, 1, 'Test', $email, 'Test', 'Europe/Berlin', 'guard-token');

		self::assertSame(Http::STATUS_NOT_FOUND, $response->getStatus());
	}

	public function testBookInvalidBooking(): void {
		$email = 'penny@stardewvalley.edu';
		$config = new AppointmentConfig();
		$this->expectValidForm();
		$this->expectValidEmail($email);
		$this->apptService->expects(self::once())
			->method('findByToken')
			->willReturn($config);
		$this->bookingService->expects(self::once())
			->method('book')
			->with($config, 1, 1, 'Europe/Berlin', 'Test', $email, 'Test')
			->willThrowException(new ServiceException());
		$this->systemConfig->expects(self::once())
			->method('getSystemValue')
			->with('debug')
			->willReturn(false);

		$response = $this->controller->bookSlot('abc123', 1, 1, 'Test', $email, 'Test', 'Europe/Berlin', 'guard-token');

		self::assertSame(Http::STATUS_INTERNAL_SERVER_ERROR, $response->getStatus());
	}

	public function testBookInvalidId(): void {
		$email = 'penny@stardewvalley.edu';
		$this->expectValidForm();
		$this->expectValidEmail($email);
		$this->apptService->expects(self::once())
			->method('findByToken')
			->willThrowException(new ServiceException());
		$this->bookingService->expects(self::never())
			->method('book');

		$response = $this->controller->bookSlot('abc123', 1, 1, 'Test', $email, 'Test', 'Europe/Berlin', 'guard-token');

		self::assertSame(Http::STATUS_NOT_FOUND, $response->getStatus());
	}

	public function testBookInvalidEmail(): void {
		$email = 'testing-abcdef';
		$this->expectValidForm();
		$this->mailer->expects(self::once())
			->method('validateMailAddress')
			->with($email)
			->willReturn(false);
		$this->apptService->expects(self::never())
			->method('findByToken');
		$this->bookingService->expects(self::never())
			->method('book');

		$response = $this->controller->bookSlot('abc123', 1, 1, 'Test', $email, 'Test', 'Europe/Berlin', 'guard-token');

		self::assertSame(Http::STATUS_UNPROCESSABLE_ENTITY, $response->getStatus());
	}

	public function testApproveBooking(): void {
		$booking = new Booking();
		$booking->setApptConfigId(7);
		$config = new AppointmentConfig();
		$this->bookingService->expects(self::once())
			->method('findById')
			->with(42)
			->willReturn($booking);
		$this->apptService->expects(self::once())
			->method('findByIdAndUser')
			->with(7, 'organizer')
			->willReturn($config);
		$this->bookingService->expects(self::once())
			->method('approve')
			->with($booking, $config);
		$this->bookingService->expects(self::never())
			->method('decline');

		$response = $this->controller->approveBooking(42);

		self::assertSame(Http::STATUS_OK, $response->getStatus());
	}

	public function testDeclineBooking(): void {
		$booking = new Booking();
		$booking->setApptConfigId(7);
		$config = new AppointmentConfig();
		$this->bookingService->method('findById')
			->willReturn($booking);
		$this->apptService->method('findByIdAndUser')
			->with(7, 'organizer')
			->willReturn($config);
		$this->bookingService->expects(self::once())
			->method('decline')
			->with($booking, $config);
		$this->bookingService->expects(self::never())
			->method('approve');

		$response = $this->controller->declineBooking(42);

		self::assertSame(Http::STATUS_OK, $response->getStatus());
	}

	public function testApproveBookingNotLoggedIn(): void {
		$this->bookingService->expects(self::never())
			->method('findById');
		$this->bookingService->expects(self::never())
			->method('approve');

		$response = $this->createController(null)->approveBooking(42);

		self::assertSame(Http::STATUS_UNAUTHORIZED, $response->getStatus());
	}

	public function testApproveBookingNotFound(): void {
		$this->bookingService->method('findById')
			->willThrowException(new ClientException('not found', 0, null, Http::STATUS_NOT_FOUND));
		$this->bookingService->expects(self::never())
			->method('approve');

		$response = $this->controller->approveBooking(42);

		self::assertSame(Http::STATUS_NOT_FOUND, $response->getStatus());
	}

	public function testDeclineBookingOfOtherUser(): void {
		$booking = new Booking();
		$booking->setApptConfigId(7);
		$this->bookingService->method('findById')
			->willReturn($booking);
		$this->apptService->expects(self::once())
			->method('findByIdAndUser')
			->with(7, 'organizer')
			->willThrowException(new ClientException('not found', 0, null, Http::STATUS_NOT_FOUND));
		$this->bookingService->expects(self::never())
			->method('decline');

		$response = $this->controller->declineBooking(42);

		self::assertSame(Http::STATUS_NOT_FOUND, $response->getStatus());
	}

	public function testDeclineBookingAlreadyApproved(): void {
		$booking = new Booking();
		$booking->setApptConfigId(7);
		$this->bookingService->method('findById')
			->willReturn($booking);
		$this->apptService->method('findByIdAndUser')
			->willReturn(new AppointmentConfig());
		$this->bookingService->method('decline')
			->willThrowException(new ClientException('approved', 0, null, Http::STATUS_CONFLICT));

		$response = $this->controller->declineBooking(42);

		self::assertSame(Http::STATUS_CONFLICT, $response->getStatus());
	}

	public function testApproveBookingServiceError(): void {
		$booking = new Booking();
		$booking->setApptConfigId(7);
		$this->bookingService->method('findById')
			->willReturn($booking);
		$this->apptService->method('findByIdAndUser')
			->willReturn(new AppointmentConfig());
		$this->bookingService->method('approve')
			->willThrowException(new ServiceException('calendar broken'));

		$response = $this->controller->approveBooking(42);

		self::assertSame(Http::STATUS_INTERNAL_SERVER_ERROR, $response->getStatus());
	}
}
