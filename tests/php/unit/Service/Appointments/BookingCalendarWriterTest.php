<?php

declare(strict_types=1);
/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Calendar\Tests\Unit\Service\Appointments;

use ChristophWurst\Nextcloud\Testing\TestCase;
use OCA\Calendar\Db\AppointmentConfig;
use OCA\Calendar\Db\Booking;
use OCA\Calendar\Exception\ClientException;
use OCA\Calendar\Service\Appointments\BookingCalendarWriter;
use OCA\Calendar\Service\Appointments\TimezoneGenerator;
use OCP\AppFramework\Http;
use OCP\Calendar\ICreateFromString;
use OCP\Calendar\IManager;
use OCP\IConfig;
use OCP\IL10N;
use OCP\IUser;
use OCP\IUserManager;
use OCP\L10N\IFactory;
use PHPUnit\Framework\MockObject\MockObject;
use Sabre\DAV\ICollection;
use Sabre\DAV\IFile;
use Sabre\VObject\Reader;

class BookingCalendarWriterTest extends TestCase {
	private IConfig&MockObject $config;
	private IManager&MockObject $manager;
	private IUserManager&MockObject $userManager;
	private IFactory&MockObject $l10nFactory;
	private TimezoneGenerator&MockObject $timezoneGenerator;
	private ICollection&MockObject $calendarNode;
	private BookingCalendarWriter&MockObject $writer;

	protected function setUp(): void {
		parent::setUp();

		$this->config = $this->createMock(IConfig::class);
		$this->config->method('getUserValue')
			->willReturnArgument(3);
		$this->manager = $this->createMock(IManager::class);
		$this->userManager = $this->createMock(IUserManager::class);
		$this->userManager->method('get')
			->willReturn($this->createConfiguredMock(IUser::class, [
				'getUID' => 'organizer',
				'getEMailAddress' => 'organizer@test.com',
				'getDisplayName' => 'Organizer',
			]));
		$l10n = $this->createMock(IL10N::class);
		$l10n->method('t')
			->willReturnArgument(0);
		$this->l10nFactory = $this->createMock(IFactory::class);
		$this->l10nFactory->method('get')
			->willReturn($l10n);
		$this->l10nFactory->method('findLanguage')
			->willReturn('de');
		$this->timezoneGenerator = $this->createMock(TimezoneGenerator::class);
		$this->calendarNode = $this->createMock(ICollection::class);

		$this->writer = $this->getMockBuilder(BookingCalendarWriter::class)
			->setConstructorArgs([
				$this->config,
				$this->manager,
				$this->userManager,
				$this->l10nFactory,
				$this->timezoneGenerator,
			])
			->onlyMethods(['findCalendarNode'])
			->getMock();
		$this->writer->method('findCalendarNode')
			->willReturn($this->calendarNode);
	}

	private function createConfig(): AppointmentConfig {
		$config = new AppointmentConfig();
		$config->setId(1);
		$config->setUserId('organizer');
		$config->setTargetCalendarUri('personal');
		$config->setToken('config-token');
		$config->setName('Consultation');
		$config->setLength(3600);
		$config->setPreparationDuration(900);
		$config->setFollowupDuration(0);
		return $config;
	}

	private function createBooking(): Booking {
		$booking = new Booking();
		$booking->setId(9);
		$booking->setToken('tok');
		$booking->setDisplayName('Attendee');
		$booking->setEmail('attendee@test.com');
		$booking->setStart(1891378800);
		$booking->setEnd(1891382400);
		$booking->setTimezone('Europe/Vienna');
		$booking->setConfirmed(false);
		return $booking;
	}

	private function tentativeEvent(string $extra = ''): string {
		return "BEGIN:VCALENDAR\r\nVERSION:2.0\r\nBEGIN:VEVENT\r\nUID:1\r\nDTSTART:20291205T100000Z\r\n"
			. "STATUS:TENTATIVE\r\n" . $extra . "END:VEVENT\r\nEND:VCALENDAR\r\n";
	}

	/**
	 * @param array<string, IFile&MockObject> $objects
	 */
	private function mockCalendarObjects(array $objects): void {
		$this->calendarNode->method('childExists')
			->willReturnCallback(static fn (string $name) => isset($objects[$name]));
		$this->calendarNode->method('getChild')
			->willReturnCallback(static fn (string $name) => $objects[$name]);
	}

	private function mockFile(string $data, ?string &$written = null): IFile&MockObject {
		$file = $this->createMock(IFile::class);
		$file->method('get')
			->willReturn($data);
		$file->method('put')
			->willReturnCallback(static function (string $newData) use (&$written) {
				$written = $newData;
				return null;
			});
		return $file;
	}

	public function testWritePendingBookingAsTentativeWithPredictableNames(): void {
		$calendar = $this->createMock(ICreateFromString::class);
		$this->manager->method('getCalendarsForPrincipal')
			->willReturn([$calendar]);
		$written = [];
		$calendar->expects(self::exactly(2))
			->method('createFromStringMinimal')
			->willReturnCallback(static function (string $name, string $data) use (&$written): void {
				$written[$name] = Reader::read($data);
			});

		$this->writer->write($this->createConfig(), $this->createBooking());

		self::assertSame(['appointment-tok.ics', 'appointment-tok-preparation.ics'], array_keys($written));
		self::assertSame('TENTATIVE', $written['appointment-tok.ics']->VEVENT->STATUS->getValue());
		self::assertSame('TENTATIVE', $written['appointment-tok-preparation.ics']->VEVENT->STATUS->getValue());
		self::assertSame('de', $written['appointment-tok.ics']->VEVENT->ATTENDEE['LANGUAGE']->getValue());
	}

	public function testWriteConfirmedBooking(): void {
		$calendar = $this->createMock(ICreateFromString::class);
		$this->manager->method('getCalendarsForPrincipal')
			->willReturn([$calendar]);
		$booking = $this->createBooking();
		$booking->setConfirmed(true);
		$config = $this->createConfig();
		$config->setPreparationDuration(0);

		$ics = $this->writer->write($config, $booking);

		self::assertSame('CONFIRMED', Reader::read($ics)->VEVENT->STATUS->getValue());
	}

	public function testConfirm(): void {
		$appointmentData = null;
		$preparationData = null;
		$this->mockCalendarObjects([
			'appointment-tok.ics' => $this->mockFile($this->tentativeEvent(), $appointmentData),
			'appointment-tok-preparation.ics' => $this->mockFile($this->tentativeEvent(), $preparationData),
		]);
		$booking = $this->createBooking();
		$booking->setTalkUrl('https://cloud.example/call/abc');

		$ics = $this->writer->confirm($this->createConfig(), $booking);

		$appointment = Reader::read($appointmentData);
		self::assertSame('CONFIRMED', $appointment->VEVENT->STATUS->getValue());
		self::assertSame('https://cloud.example/call/abc', $appointment->VEVENT->LOCATION->getValue());
		self::assertSame('CONFIRMED', Reader::read($preparationData)->VEVENT->STATUS->getValue());
		self::assertSame($appointmentData, $ics);
	}

	public function testConfirmKeepsLocationWithoutTalkRoom(): void {
		$appointmentData = null;
		$this->mockCalendarObjects([
			'appointment-tok.ics' => $this->mockFile($this->tentativeEvent("LOCATION:Office\r\n"), $appointmentData),
		]);

		$this->writer->confirm($this->createConfig(), $this->createBooking());

		self::assertSame('Office', Reader::read($appointmentData)->VEVENT->LOCATION->getValue());
	}

	public function testConfirmAppointmentEventDeleted(): void {
		$this->mockCalendarObjects([]);

		try {
			$this->writer->confirm($this->createConfig(), $this->createBooking());
			self::fail('Expected a ClientException');
		} catch (ClientException $e) {
			self::assertSame(Http::STATUS_CONFLICT, $e->getHttpCode());
		}
	}

	public function testDelete(): void {
		$appointment = $this->mockFile($this->tentativeEvent());
		$appointment->expects(self::once())
			->method('delete');
		$followup = $this->mockFile($this->tentativeEvent());
		$followup->expects(self::once())
			->method('delete');
		$this->mockCalendarObjects([
			'appointment-tok.ics' => $appointment,
			'appointment-tok-followup.ics' => $followup,
		]);

		$data = $this->writer->delete($this->createConfig(), $this->createBooking());

		self::assertSame($this->tentativeEvent(), $data);
	}

	public function testDeleteWhenEventsAreGone(): void {
		$this->mockCalendarObjects([]);

		self::assertNull($this->writer->delete($this->createConfig(), $this->createBooking()));
	}
}
