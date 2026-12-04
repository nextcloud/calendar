<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2023 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
use OCA\Calendar\Db\Booking;
use OCA\Calendar\Db\BookingMapper;
use OCA\Calendar\Notification\Notifier;
use OCP\AppFramework\Db\DoesNotExistException;
use OCP\IL10N;
use OCP\IURLGenerator;
use OCP\L10N\IFactory;
use OCP\Notification\AlreadyProcessedException;
use OCP\Notification\IAction;
use OCP\Notification\INotification;
use PHPUnit\Framework\MockObject\MockObject;
use PHPUnit\Framework\TestCase;

class NotifierTest extends TestCase {
	/** @var Notifier */
	protected $notifier;
	/** @var IFactory|MockObject */
	protected $factory;
	/** @var IURLGenerator|MockObject */
	protected $url;
	/** @var IL10N|MockObject */
	protected $l;
	/** @var BookingMapper|MockObject */
	protected $bookingMapper;

	protected function setUp(): void {
		parent::setUp();

		$this->l = $this->createMock(IL10N::class);
		$this->l->expects($this->any())
			->method('t')
			->willReturnCallback(function ($string, $args) {
				return vsprintf($string, $args);
			});
		$this->factory = $this->createMock(IFactory::class);
		$this->url = $this->createMock(IURLGenerator::class);
		$this->factory->expects($this->any())
			->method('get')
			->willReturn($this->l);

		$this->bookingMapper = $this->createMock(BookingMapper::class);

		$this->notifier = new Notifier(
			$this->factory,
			$this->url,
			$this->bookingMapper,
		);
	}

	public function testPrepareWrongApp(): void {
		$this->expectException(\InvalidArgumentException::class);

		/** @var INotification|MockObject $notification */
		$notification = $this->createMock(INotification::class);
		$notification->expects($this->once())
			->method('getApp')
			->willReturn('notifications');
		$notification->expects($this->never())
			->method('getSubject');

		$this->notifier->prepare($notification, 'en');
	}

	public function testPrepareWrongSubject(): void {
		$this->expectException(\InvalidArgumentException::class);

		/** @var INotification|MockObject $notification */
		$notification = $this->createMock(INotification::class);
		$notification->expects($this->once())
			->method('getApp')
			->willReturn('calendar');
		$notification->expects($this->once())
			->method('getSubject')
			->willReturn('wrong subject');

		$this->notifier->prepare($notification, 'en');
	}

	public function testPrepare(): void {
		/** @var INotification|MockObject $notification */
		$notification = $this->createMock(INotification::class);
		$notification->setApp('calendar')
			->setUser('test')
			->setObject('booking', '123')
			->setSubject('booking_accepted',
				[
					'type' => 'highlight',
					'id' => 123,
					'name' => 'Test',
					'link' => 'link/to/calendar'
				])
			->setDateTime(new \DateTime())
			->setMessage('booking_accepted_message',
				[
					'type' => 'highlight',
					'id' => 123,
					'display_name' => 'Bob',
					'config_display_name' => 'Test',
					'link' => 'link/to/calendar',
					'email' => 'test@test.com',
					'date_time' => new \DateTime()
				]
			);
		$parameters = [
			'id' => 123,
			'type' => 'highlight',
			'name' => 'Test',
			'link' => 'link/to/calendar'
		];
		$booking = [
			'booking' => $parameters
		];
		$messageParameters = [
			'type' => 'highlight',
			'id' => 123,
			'display_name' => 'Bob',
			'config_display_name' => 'Test',
			'link' => 'link/to/calendar',
			'email' => 'test@test.com',
			'date_time' => new \DateTime()
		];
		$messageRichData = [
			'display_name' => [
				'type' => 'highlight',
				'id' => $messageParameters['id'],
				'name' => $messageParameters['display_name'],
			],
			'email' => [
				'type' => 'highlight',
				'id' => $messageParameters['id'],
				'name' => $messageParameters['email'],
			],
			'date_time' => [
				'type' => 'highlight',
				'id' => $messageParameters['id'],
				'name' => $messageParameters['date_time'],
			],
			'config_display_name' => [
				'type' => 'highlight',
				'id' => $messageParameters['id'],
				'name' => $messageParameters['config_display_name'],
			]
		];

		$this->url->expects($this->once())
			->method('linkToRouteAbsolute')
			->with('calendar.view.index')
			->willReturn('link/to/calendar');
		$notification->expects($this->once())
			->method('getApp')
			->willReturn('calendar');
		$notification->expects($this->once())
			->method('getSubject')
			->willReturn('booking_accepted');
		$notification->expects($this->once())
			->method('getSubjectParameters')
			->willReturn($parameters);
		$this->factory->expects($this->once())
			->method('get')
			->with('calendar', 'de')
			->willReturn($this->l);
		$notification->expects($this->once())
			->method('setRichSubject')
			->with('New booking {booking}', $booking);
		$notification->expects(self::once())
			->method('getMessageParameters')
			->willReturn($messageParameters);
		$notification->expects($this->once())
			->method('setRichMessage')
			->with('{display_name} ({email}) booked the appointment "{config_display_name}" on {date_time}.', $messageRichData);

		$return = $this->notifier->prepare($notification, 'de');
		$this->assertEquals($notification, $return);
	}

	private function createBookingRequestNotification(): INotification&MockObject {
		$notification = $this->createMock(INotification::class);
		$notification->method('getApp')
			->willReturn('calendar');
		$notification->method('getSubject')
			->willReturn('booking_request');
		$notification->method('getObjectId')
			->willReturn('123');
		$notification->method('getSubjectParameters')
			->willReturn(['id' => 123, 'type' => 'highlight', 'name' => 'Consultation', 'link' => 'principals/users/test']);
		$notification->method('getMessageParameters')
			->willReturn([
				'type' => 'highlight',
				'id' => 123,
				'display_name' => 'Bob',
				'config_display_name' => 'Consultation',
				'link' => 'principals/users/test',
				'email' => 'bob@test.com',
				'date_time' => 'Tomorrow at 10:00',
			]);
		return $notification;
	}

	public function testPrepareBookingRequest(): void {
		$booking = new Booking();
		$booking->setConfirmed(false);
		$this->bookingMapper->expects(self::once())
			->method('findById')
			->with(123)
			->willReturn($booking);
		$this->url->method('linkToRouteAbsolute')
			->willReturnCallback(static fn (string $route, array $params = []) => $route . (isset($params['id']) ? '/' . $params['id'] : ''));

		$notification = $this->createBookingRequestNotification();
		$notification->expects(self::once())
			->method('setRichSubject')
			->with('New booking request {booking}', self::callback(static fn (array $p) => $p['booking']['name'] === 'Consultation'));
		$notification->expects(self::once())
			->method('setRichMessage')
			->with(self::stringContains('requested the appointment'), self::callback(static fn (array $p) => $p['email']['name'] === 'bob@test.com'));

		$notification->method('createAction')
			->willReturnCallback(function () {
				$action = $this->createMock(IAction::class);
				$action->method('setLabel')->willReturnSelf();
				$action->method('setParsedLabel')->willReturnSelf();
				$action->method('setPrimary')->willReturnSelf();
				$action->method('setLink')->willReturnSelf();
				return $action;
			});
		$notification->expects(self::exactly(2))
			->method('addParsedAction')
			->willReturnSelf();

		$this->notifier->prepare($notification, 'en');
	}

	public function testPrepareBookingRequestActionLinks(): void {
		$booking = new Booking();
		$booking->setConfirmed(false);
		$this->bookingMapper->method('findById')
			->willReturn($booking);
		$this->url->method('linkToRouteAbsolute')
			->willReturnCallback(static fn (string $route, array $params = []) => $route . (isset($params['id']) ? '/' . $params['id'] : ''));

		$notification = $this->createBookingRequestNotification();
		$links = [];
		$notification->method('createAction')
			->willReturnCallback(function () use (&$links) {
				$action = $this->createMock(IAction::class);
				$action->method('setLabel')->willReturnSelf();
				$action->method('setParsedLabel')->willReturnSelf();
				$action->method('setPrimary')->willReturnSelf();
				$action->method('setLink')
					->willReturnCallback(function (string $link, string $method) use (&$links, $action) {
						$links[] = [$link, $method];
						return $action;
					});
				return $action;
			});
		$notification->method('addParsedAction')->willReturnSelf();

		$this->notifier->prepare($notification, 'en');

		self::assertSame([
			['calendar.booking.approveBooking/123', 'POST'],
			['calendar.booking.declineBooking/123', 'POST'],
		], $links);
	}

	public function testPrepareBookingRequestBookingGone(): void {
		$this->bookingMapper->method('findById')
			->willThrowException(new DoesNotExistException(''));
		$notification = $this->createBookingRequestNotification();
		$notification->expects(self::never())
			->method('addParsedAction');

		$this->expectException(AlreadyProcessedException::class);
		$this->notifier->prepare($notification, 'en');
	}

	public function testPrepareBookingRequestAlreadyApproved(): void {
		$booking = new Booking();
		$booking->setConfirmed(true);
		$this->bookingMapper->method('findById')
			->willReturn($booking);
		$notification = $this->createBookingRequestNotification();
		$notification->expects(self::never())
			->method('addParsedAction');

		$this->expectException(AlreadyProcessedException::class);
		$this->notifier->prepare($notification, 'en');
	}

	public function testPrepareProposalResponse(): void {
		/** @var INotification|MockObject $notification */
		$notification = $this->createMock(INotification::class);

		$parameters = [
			'id' => 123,
			'name' => 'Team Sync',
			'participantId' => 456,
			'participantName' => 'Alice',
		];

		$richParams = [
			'proposal' => [
				'type' => 'highlight',
				'id' => '123',
				'name' => 'Team Sync',
				'link' => 'link/to/calendar',
			],
			'participant' => [
				'type' => 'highlight',
				'id' => '456',
				'name' => 'Alice',
			],
		];

		$this->url->expects($this->once())
			->method('linkToRouteAbsolute')
			->with('calendar.view.view', ['id' => 123])
			->willReturn('link/to/calendar');
		$this->url->expects($this->once())
			->method('imagePath')
			->with('calendar', 'calendar.png')
			->willReturn('img/calendar/calendar.png');
		$this->url->expects($this->once())
			->method('getAbsoluteURL')
			->with('img/calendar/calendar.png')
			->willReturn('https://cloud.example.com/img/calendar/calendar.png');

		$notification->expects($this->once())
			->method('getApp')
			->willReturn('calendar');
		$notification->expects($this->once())
			->method('getSubject')
			->willReturn('proposal_response');
		$notification->expects($this->once())
			->method('getSubjectParameters')
			->willReturn($parameters);
		$this->factory->expects($this->once())
			->method('get')
			->with('calendar', 'fr')
			->willReturn($this->l);

		$notification->expects($this->once())
			->method('setIcon')
			->with('https://cloud.example.com/img/calendar/calendar.png')
			->willReturnSelf();
		$notification->expects($this->once())
			->method('setParsedSubject')
			->with('Alice responded to your meeting proposal "Team Sync"')
			->willReturnSelf();
		$notification->expects($this->once())
			->method('setRichSubject')
			->with('{participant} responded to your meeting proposal {proposal}', $richParams)
			->willReturnSelf();
		$notification->expects($this->once())
			->method('setLink')
			->with('link/to/calendar')
			->willReturnSelf();

		$return = $this->notifier->prepare($notification, 'fr');
		$this->assertEquals($notification, $return);
	}
}
