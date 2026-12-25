<?php

declare(strict_types=1);
/**
 * SPDX-FileCopyrightText: 2021 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Calendar\Controller;

use ChristophWurst\Nextcloud\Testing\TestCase;
use DateTimeImmutable;
use DateTimeZone;
use OCA\Calendar\Db\AppointmentConfig;
use OCA\Calendar\Exception\ClientException;
use OCA\Calendar\Exception\ServiceException;
use OCA\Calendar\Service\Appointments\AppointmentConfigService;
use OCP\Calendar\ICalendarQuery;
use OCP\IRequest;
use OCP\IUser;
use PHPUnit\Framework\MockObject\MockObject;
use Psr\Log\LoggerInterface;

class AppointmentConfigControllerTest extends TestCase {
	/** @var IRequest|MockObject */
	private $request;

	/** @var AppointmentConfigService|MockObject */
	private $service;

	/** @var MockObject|LoggerInterface */
	private $logger;

	/** @var AppointmentConfigController */
	private $controller;

	/** @var IUser|MockObject */
	private $user;

	/** @var array */
	private $availability;

	protected function setUp(): void {
		parent::setUp();

		if (!interface_exists(ICalendarQuery::class)) {
			self::markTestIncomplete();
		}

		$this->request = $this->createMock(IRequest::class);
		$this->service = $this->createMock(AppointmentConfigService::class);
		$this->logger = $this->createMock(LoggerInterface::class);
		$this->controller = new AppointmentConfigController(
			$this->request,
			$this->service,
			$this->logger,
			'testuser'
		);

		$this->user = $this->createConfiguredMock(IUser::class, [
			'getUID' => 'testuser'
		]);
		$this->availability = [
			'timezoneId' => 'Europe/Berlin',
			'slots' => [
				'MO' => [],
				'TU' => [],
				'WE' => [],
				'TH' => [],
				'FR' => [],
				'SA' => [],
				'SU' => [],
			]
		];
	}

	public function testIndex(): void {
		$appointments = [new AppointmentConfig()];

		$this->service->expects(self::once())
			->method('getAllAppointmentConfigurations')
			->with($this->user->getUID())
			->willReturn($appointments);

		$this->controller->index();
	}

	public function testIndexException(): void {
		$this->service->expects(self::once())
			->method('getAllAppointmentConfigurations')
			->with($this->user->getUID())
			->willThrowException(new ServiceException());

		$this->controller->index();
	}

	public function testShow(): void {
		$appointment = new AppointmentConfig();
		$id = 1;

		$this->service->expects(self::once())
			->method('findByIdAndUser')
			->with($id, $this->user->getUID())
			->willReturn($appointment);
		$response = $this->controller->show($id);

		self::assertEquals(200, $response->getStatus());
	}

	public function testShowException(): void {
		$id = 1;

		$this->service->expects(self::once())
			->method('findByIdAndUser')
			->with($id, $this->user->getUID())
			->willThrowException(new ClientException());

		$response = $this->controller->show($id);

		self::assertEquals(400, $response->getStatus());
	}

	public function testCreateEmptyAvailability(): void {
		$appointment = new AppointmentConfig();
		$appointment->setName('Test');
		$appointment->setDescription('Test');
		$appointment->setLocation('Test');
		$appointment->setVisibility('PUBLIC');
		$appointment->setTargetCalendarUri('test');
		$appointment->setLength(5 * 60);
		$appointment->setIncrement(5 * 60);

		$this->service->expects(self::never())
			->method('create');

		$response = $this->controller->create(
			'Test',
			'Test',
			'Test',
			'PUBLIC',
			'test',
			[],
			5 * 60,
			5 * 60
		);

		self::assertEquals(422, $response->getStatus());
	}

	public function testCreateWithInvalidAvailabilityTimezone(): void {
		$availability = $this->availability;
		$availability['timezoneId'] = 'Invalid/Timezone';

		$this->service->expects(self::never())
			->method('create');

		$response = $this->controller->create(
			'Test',
			'Test',
			'Test',
			'PUBLIC',
			'test',
			$availability,
			5 * 60,
			5 * 60
		);

		self::assertEquals(422, $response->getStatus());
	}

	public function testCreateWithInvalidAvailabilitySlot(): void {
		$availability = $this->availability;
		$availability['slots']['MO'][] = ['start' => '10:00', 'end' => '11:00'];

		$this->service->expects(self::never())
			->method('create');

		$response = $this->controller->create(
			'Test',
			'Test',
			'Test',
			'PUBLIC',
			'test',
			$availability,
			5 * 60,
			5 * 60
		);

		self::assertEquals(422, $response->getStatus());
	}

	/**
	 * @dataProvider slotsOrderedByTimeOfDayProvider
	 */
	public function testUpdateWithSlotOrderedByTimeOfDay(string $timeZone, array $slot): void {
		$availability = $this->availability;
		$availability['timezoneId'] = $timeZone;
		$availability['slots']['TU'][] = $slot;
		$appointment = new AppointmentConfig();

		$this->service->expects(self::once())
			->method('findByIdAndUser')
			->willReturn($appointment);
		$this->service->expects(self::once())
			->method('update')
			->with($appointment)
			->willReturn($appointment);

		$response = $this->controller->update(1, 'Test', 'Test', 'Test', 'PUBLIC', 'test', $availability, 5 * 60, 5 * 60);

		self::assertEquals(200, $response->getStatus());
	}

	public static function slotsOrderedByTimeOfDayProvider(): array {
		return [
			// As stored by the reporter of https://github.com/nextcloud/calendar/issues/9510
			'end dated 1970' => ['Europe/Berlin', ['start' => 1717398000, 'end' => 79200]],
			'start dated after end' => ['Europe/Berlin', self::slot('Europe/Berlin', '2025-04-05 09:00', '2024-06-03 17:00')],
			// Berlin was UTC+1 in summer 1970 and is UTC+2 in summer 2024
			'end dated before daylight saving' => ['Europe/Berlin', self::slot('Europe/Berlin', '2024-06-03 09:00', '1970-06-01 09:30')],
			'ordered in the schedule time zone only' => ['Europe/Berlin', self::slot('Europe/Berlin', '2024-06-03 00:30', '2024-06-03 01:30')],
		];
	}

	/**
	 * @dataProvider slotsNotOrderedByTimeOfDayProvider
	 */
	public function testCreateWithSlotNotOrderedByTimeOfDay(string $timeZone, array $slot): void {
		$availability = $this->availability;
		$availability['timezoneId'] = $timeZone;
		$availability['slots']['TU'][] = $slot;

		$this->service->expects(self::never())
			->method('create');

		$response = $this->controller->create('Test', 'Test', 'Test', 'PUBLIC', 'test', $availability, 5 * 60, 5 * 60);

		self::assertEquals(422, $response->getStatus());
	}

	public static function slotsNotOrderedByTimeOfDayProvider(): array {
		return [
			'inverted' => ['Europe/Berlin', self::slot('Europe/Berlin', '2024-06-03 17:00', '2024-06-03 09:00')],
			'overnight' => ['Europe/Berlin', self::slot('Europe/Berlin', '2024-06-03 22:00', '2024-06-04 02:00')],
			'ends at midnight' => ['Europe/Berlin', self::slot('Europe/Berlin', '2024-06-03 18:00', '2024-06-04 00:00')],
			'empty across days' => ['Europe/Berlin', self::slot('Europe/Berlin', '2024-06-03 09:00', '2024-06-04 09:00')],
			'empty across daylight saving' => ['Europe/Berlin', self::slot('Europe/Berlin', '1970-06-01 09:00', '2024-06-03 09:00')],
			'ordered in UTC only' => ['Europe/Berlin', self::slot('UTC', '2024-06-03 21:30', '2024-06-03 22:30')],
		];
	}

	private static function slot(string $timeZone, string $start, string $end): array {
		$tz = new DateTimeZone($timeZone);
		return [
			'start' => (new DateTimeImmutable($start, $tz))->getTimestamp(),
			'end' => (new DateTimeImmutable($end, $tz))->getTimestamp(),
		];
	}

	public function testCreateWithInvalidAvailabilityDay(): void {
		$availability = $this->availability;
		$availability['slots']['MO'] = 'invalid';

		$this->service->expects(self::never())
			->method('create');

		$response = $this->controller->create(
			'Test',
			'Test',
			'Test',
			'PUBLIC',
			'test',
			$availability,
			5 * 60,
			5 * 60
		);

		self::assertEquals(422, $response->getStatus());
	}

	/**
	 * @dataProvider invalidConfigValuesProvider
	 */
	public function testCreateWithInvalidConfigValues(array $values): void {
		$this->service->expects(self::never())
			->method('create');

		$response = $this->controller->create(
			'Test',
			'Test',
			'Test',
			'PUBLIC',
			'test',
			$this->availability,
			...$values,
		);

		self::assertEquals(422, $response->getStatus());
	}

	public static function invalidConfigValuesProvider(): array {
		return [
			'negative preparation duration' => [[5 * 60, 5 * 60, -1, 0, 0, null, null, null, null, null]],
			'negative follow-up duration' => [[5 * 60, 5 * 60, 0, -1, 0, null, null, null, null, null]],
			'negative buffer' => [[5 * 60, 5 * 60, 0, 0, -1, null, null, null, null, null]],
			'zero daily maximum' => [[5 * 60, 5 * 60, 0, 0, 0, 0, null, null, null, null]],
			'zero future limit' => [[5 * 60, 5 * 60, 0, 0, 0, null, null, null, null, 0]],
			'end before start' => [[5 * 60, 5 * 60, 0, 0, 0, null, null, 2, 1, null]],
		];
	}

	public function testCreate(): void {
		$appointment = new AppointmentConfig();
		$appointment->setName('Test');
		$appointment->setDescription('Test');
		$appointment->setLocation('Test');
		$appointment->setVisibility('PUBLIC');
		$appointment->setTargetCalendarUri('test');
		$appointment->setLength(5 * 60);
		$appointment->setAvailabilityAsArray($this->availability);
		$appointment->setIncrement(5 * 60);

		$this->service->expects(self::once())
			->method('create')
			->with('Test', 'Test', 'Test', 'PUBLIC', $this->user->getUID(), 'test', $this->availability, 5 * 60, 5 * 60, 0, 0, 0, null, null, null)
			->willReturn($appointment);

		$response = $this->controller->create(
			'Test',
			'Test',
			'Test',
			'PUBLIC',
			'test',
			$this->availability,
			5 * 60,
			5 * 60
		);

		self::assertEquals(200, $response->getStatus());
	}

	public function testCreateException(): void {
		$appointment = new AppointmentConfig();
		$appointment->setName('Test');
		$appointment->setDescription('Test');
		$appointment->setLocation('Test');
		$appointment->setVisibility('PUBLIC');
		$appointment->setTargetCalendarUri('test');
		$appointment->setAvailabilityAsArray($this->availability);
		$appointment->setLength(5 * 60);
		$appointment->setIncrement(5 * 60);

		$this->service->expects(self::once())
			->method('create')
			->with('Test', 'Test', 'Test', 'PUBLIC', $this->user->getUID(), 'test', $this->availability, 5 * 60, 5 * 60, 0, 0, 0, null, null, null)
			->willThrowException(new ServiceException());

		$response = $this->controller->create(
			'Test',
			'Test',
			'Test',
			'PUBLIC',
			'test',
			$this->availability,
			5 * 60,
			5 * 60
		);

		self::assertEquals(500, $response->getStatus());
	}

	public function testUpdate(): void {
		$appointment = new AppointmentConfig();
		$appointment->setId(1);
		$appointment->setName('Test');
		$appointment->setDescription('Test');
		$appointment->setLocation('Test');
		$appointment->setVisibility('PUBLIC');
		$appointment->setTargetCalendarUri('test');
		$appointment->setLength(5 * 60);
		$appointment->setIncrement(5 * 60);
		$appointment->setAvailabilityAsArray($this->availability);

		$this->service->expects(self::once())
			->method('findByIdAndUser')
			->with($appointment->getId(), $this->user->getUID())
			->willReturn($appointment);

		$this->service->expects(self::once())
			->method('update')
			->with($appointment)
			->willReturn($appointment);

		$response = $this->controller->update(
			1,
			'Test',
			'Test',
			'Test',
			'PUBLIC',
			'test',
			$this->availability,
			5 * 60,
			5 * 60
		);

		self::assertEquals(200, $response->getStatus());
	}

	public function testUpdateWithInvalidIncrement(): void {
		$this->service->expects(self::never())
			->method('findByIdAndUser');
		$this->service->expects(self::never())
			->method('update');

		$response = $this->controller->update(
			1,
			'Test',
			'Test',
			'Test',
			'PUBLIC',
			'test',
			$this->availability,
			5 * 60,
			0
		);

		self::assertEquals(422, $response->getStatus());
	}

	public function testUpdateNotFound(): void {
		$appointment = new AppointmentConfig();
		$appointment->setId(1);
		$appointment->setName('Test');
		$appointment->setDescription('Test');
		$appointment->setLocation('Test');
		$appointment->setVisibility('PUBLIC');
		$appointment->setTargetCalendarUri('test');
		$appointment->setLength(5 * 60);
		$appointment->setIncrement(5 * 60);
		$appointment->setAvailabilityAsArray($this->availability);

		$this->service->expects(self::once())
			->method('findByIdAndUser')
			->willThrowException(new ClientException());

		$response = $this->controller->update(
			1,
			'Test',
			'Test',
			'Test',
			'PUBLIC',
			'test',
			$this->availability,
			5 * 60,
			5 * 60
		);

		self::assertEquals(404, $response->getStatus());
	}

	public function testUpdateDBException(): void {
		$appointment = new AppointmentConfig();
		$appointment->setId(1);
		$appointment->setName('Test');
		$appointment->setDescription('Test');
		$appointment->setLocation('Test');
		$appointment->setVisibility('PUBLIC');
		$appointment->setTargetCalendarUri('test');
		$appointment->setLength(5 * 60);
		$appointment->setIncrement(5 * 60);
		$appointment->setAvailabilityAsArray($this->availability);

		$this->service->expects(self::once())
			->method('update')
			->willThrowException(new ServiceException());

		$response = $this->controller->update(
			1,
			'Test',
			'Test',
			'Test',
			'PUBLIC',
			'test',
			$this->availability,
			5 * 60,
			5 * 60
		);

		self::assertEquals(500, $response->getStatus());
	}
}
