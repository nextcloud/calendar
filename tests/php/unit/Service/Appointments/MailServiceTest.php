<?php

declare(strict_types=1);
/**
 * SPDX-FileCopyrightText: 2021 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Calendar\Tests\Unit\Service\Appointments;

use ChristophWurst\Nextcloud\Testing\TestCase;
use OC\URLGenerator;
use OCA\Calendar\Db\AppointmentConfig;
use OCA\Calendar\Db\Booking;
use OCA\Calendar\Exception\ServiceException;
use OCA\Calendar\Service\Appointments\MailService;
use OCP\Calendar\ICalendarQuery;
use OCP\Defaults;
use OCP\IConfig;
use OCP\IDateTimeFormatter;
use OCP\IL10N;
use OCP\IUser;
use OCP\IUserManager;
use OCP\L10N\IFactory;
use OCP\Mail\IEMailTemplate;
use OCP\Mail\IMailer;
use OCP\Mail\IMessage;
use OCP\Notification\IManager;
use OCP\Notification\INotification;
use PHPUnit\Framework\MockObject\MockObject;
use Psr\Log\LoggerInterface;

class MailServiceTest extends TestCase {
	/** @var mixed|IUserManager|MockObject */
	private $userManager;

	/** @var mixed|IMailer|MockObject */
	private $mailer;

	/** @var mixed|IL10N|MockObject */
	private $l10n;

	/** @var mixed|Defaults|MockObject */
	private $defaults;

	/** @var mixed|MockObject|LoggerInterface */
	private $logger;

	/** @var mixed|URLGenerator|MockObject */
	private $urlGenerator;

	/** @var mixed|IDateTimeFormatter|MockObject */
	private $dateFormatter;

	/** @var mixed|IFactory|MockObject */
	private $lFactory;

	/** @var IManager|MockObject */
	private $notificationManager;

	/** @var MailService */
	private $mailService;
	private IConfig|MockObject $userConfig;

	protected function setUp(): void {
		parent::setUp();

		if (!interface_exists(ICalendarQuery::class)) {
			self::markTestIncomplete();
		}

		$this->userManager = $this->createMock(IUserManager::class);
		$this->mailer = $this->createMock(IMailer::class);
		$this->l10n = $this->createMock(IL10N::class);
		$this->defaults = $this->createMock(Defaults::class);
		$this->logger = $this->createMock(LoggerInterface::class);
		$this->urlGenerator = $this->createMock(URLGenerator::class);
		$this->dateFormatter = $this->createMock(IDateTimeFormatter::class);
		$this->lFactory = $this->createMock(IFactory::class);
		$this->notificationManager = $this->createMock(IManager::class);
		$this->userConfig = $this->createMock(IConfig::class);
		$this->mailService = new MailService(
			$this->mailer,
			$this->userManager,
			$this->l10n,
			$this->defaults,
			$this->logger,
			$this->urlGenerator,
			$this->dateFormatter,
			$this->lFactory,
			$this->notificationManager,
			$this->userConfig
		);
	}

	public function testSendBookingInformationEmail(): void {
		$booking = new Booking();
		$booking->setEmail('test@test.com');
		$booking->setDisplayName('Test');
		$booking->setStart(time());
		$booking->setTimezone('Europe/Berlin');
		$booking->setDescription('Test');
		$config = new AppointmentConfig();
		$config->setUserId('test');
		$config->setLocation('Test');
		$config->setAvailabilityAsArray(
			[
				'timezoneId' => 'Europe/Berlin',
				'slots' => [
					'MO' => [['start' => 1713153660, 'end' => 1713239940]],
					'TU' => [['start' => 1713153660, 'end' => 1713239940]],
					'WE' => [['start' => 1713153660, 'end' => 1713239940]],
					'TH' => [['start' => 1713153660, 'end' => 1713239940]],
					'FR' => [['start' => 1713153660, 'end' => 1713239940]],
					'SA' => [['start' => 1713153660, 'end' => 1713239940]],
					'SU' => [['start' => 1713153660, 'end' => 1713239940]]
				]
			]
		);
		$this->userManager->expects(self::once())
			->method('get')
			->willReturn($this->createConfiguredMock(IUser::class, [
				'getEmailAddress' => 'test@test.com',
				'getDisplayName' => 'Test Test'
			]));
		$mailMessage = $this->createMock(IMessage::class);
		$this->mailer->expects(self::once())
			->method('createMessage')
			->willReturn($mailMessage);
		$mailMessage->expects(self::once())
			->method('setFrom')
			->willReturn($mailMessage);
		$mailMessage->expects(self::once())
			->method('setTo')
			->willReturn($mailMessage);
		$mailMessage->expects(self::once())
			->method('setReplyTo')
			->willReturn($mailMessage);
		$mailMessage->expects(self::once())
			->method('useTemplate')
			->willReturn($mailMessage);
		$emailTemplate = $this->createMock(IEMailTemplate::class);
		$this->mailer->expects(self::once())
			->method('createEmailTemplate')
			->willReturn($emailTemplate);
		$emailTemplate->expects(self::once())
			->method('addHeader');
		$emailTemplate->expects(self::once())
			->method('setSubject');
		$emailTemplate->expects(self::once())
			->method('addHeading');
		$emailTemplate->expects(self::exactly(5))
			->method('addBodyListItem');
		$emailTemplate->expects(self::once())
			->method('addBodyText');
		$emailTemplate->expects(self::once())
			->method('addFooter');
		$this->mailer->expects(self::once())
			->method('createEmailTemplate');
		$this->mailer->expects(self::once())
			->method('createAttachment');
		$this->l10n->expects(self::exactly(8))
			->method('t');
		$this->lFactory->expects(self::once())
			->method('findGenericLanguage')
			->willReturn('en');
		$this->lFactory->expects(self::once())
			->method('get');
		$this->dateFormatter->expects(self::once())
			->method('formatDateTimeRelativeDay')
			->willReturn('Test');
		$this->mailer->expects(self::once())
			->method('send')
			->willReturn([]);
		$this->logger->expects(self::never())
			->method('warning');
		$this->logger->expects(self::never())
			->method('debug');

		$this->mailService->sendBookingInformationEmail($booking, $config, 'abc');
	}

	public function testSendBookingInformationEmailFailed(): void {
		$booking = new Booking();
		$booking->setEmail('test@test.com');
		$booking->setDisplayName('Test');
		$booking->setStart(time());
		$booking->setTimezone('Europe/Berlin');
		$booking->setDescription('Test');
		$config = new AppointmentConfig();
		$config->setUserId('test');
		$config->setLocation('Test');
		$this->userManager->expects(self::once())
			->method('get')
			->willReturn($this->createConfiguredMock(IUser::class, [
				'getEmailAddress' => 'test@test.com',
				'getDisplayName' => 'Test Test'
			]));
		$mailMessage = $this->createMock(IMessage::class);
		$this->mailer->expects(self::once())
			->method('createMessage')
			->willReturn($mailMessage);
		$mailMessage->expects(self::once())
			->method('setFrom')
			->willReturn($mailMessage);
		$mailMessage->expects(self::once())
			->method('setTo')
			->willReturn($mailMessage);
		$mailMessage->expects(self::once())
			->method('setReplyTo')
			->willReturn($mailMessage);
		$mailMessage->expects(self::once())
			->method('useTemplate')
			->willReturn($mailMessage);
		$emailTemplate = $this->createMock(IEMailTemplate::class);
		$this->mailer->expects(self::once())
			->method('createEmailTemplate')
			->willReturn($emailTemplate);
		$emailTemplate->expects(self::once())
			->method('addHeader');
		$emailTemplate->expects(self::once())
			->method('setSubject');
		$emailTemplate->expects(self::once())
			->method('addHeading');
		$emailTemplate->expects(self::exactly(5))
			->method('addBodyListItem');
		$emailTemplate->expects(self::once())
			->method('addBodyText');
		$emailTemplate->expects(self::once())
			->method('addFooter');
		$this->mailer->expects(self::once())
			->method('createEmailTemplate');
		$this->mailer->expects(self::once())
			->method('createAttachment');
		$this->l10n->expects(self::exactly(8))
			->method('t');
		$this->lFactory->expects(self::once())
			->method('findGenericLanguage')
			->willReturn('en');
		$this->lFactory->expects(self::once())
			->method('get');
		$this->dateFormatter->expects(self::once())
			->method('formatDateTimeRelativeDay')
			->willReturn('Test');
		$this->mailer->expects(self::once())
			->method('send')
			->willReturn(['test@test.com']);
		$this->logger->expects(self::once())
			->method('warning');
		$this->logger->expects(self::once())
			->method('debug');
		$this->expectException(ServiceException::class);

		$this->mailService->sendBookingInformationEmail($booking, $config, 'abc');
	}

	public function testSendBookingInformationOrganizerNotFound(): void {
		$booking = new Booking();
		$config = new AppointmentConfig();
		$config->setUserId('test');
		$this->userManager->expects(self::once())
			->method('get')
			->willReturn(null);
		$this->expectException(ServiceException::class);

		$this->mailService->sendBookingInformationEmail($booking, $config, 'abc');
	}

	public function testSendOrganizerBookingNotification(): void {
		$booking = new Booking();
		$booking->setEmail('test@test.com');
		$booking->setDisplayName('Test');
		$booking->setStart(time());
		$booking->setTimezone('Europe/Berlin');
		$booking->setDescription('Test');
		$config = new AppointmentConfig();
		$config->setUserId('test');
		$config->setLocation('Test');
		$config->setAvailabilityAsArray(
			[
				'timezoneId' => 'Europe/Berlin',
				'slots' => [
					'MO' => [['start' => 1713153660, 'end' => 1713239940]],
					'TU' => [['start' => 1713153660, 'end' => 1713239940]],
					'WE' => [['start' => 1713153660, 'end' => 1713239940]],
					'TH' => [['start' => 1713153660, 'end' => 1713239940]],
					'FR' => [['start' => 1713153660, 'end' => 1713239940]],
					'SA' => [['start' => 1713153660, 'end' => 1713239940]],
					'SU' => [['start' => 1713153660, 'end' => 1713239940]]
				]
			]
		);
		$notification = $this->createMock(INotification::class);

		$this->lFactory->expects(self::once())
			->method('get')
			->willReturn($this->createMock(IL10N::class));
		$this->dateFormatter->expects(self::once())
			->method('formatDateTimeRelativeDay');
		$this->notificationManager->expects(self::once())
			->method('createNotification')
			->willReturn($notification);
		$notification->expects(self::once())
			->method('setApp')
			->willReturn($notification);
		$notification->expects(self::once())
			->method('setUser')
			->with($config->getUserId())
			->willReturn($notification);
		$notification->expects(self::once())
			->method('setObject')
			->willReturn($notification);
		$notification->expects(self::once())
			->method('setSubject')
			->with('booking_request', self::anything())
			->willReturn($notification);
		$notification->expects(self::once())
			->method('setDateTime')
			->willReturn($notification);
		$notification->expects(self::once())
			->method('setMessage')
			->willReturn($notification);
		$this->notificationManager->expects(self::once())
			->method('notify')
			->with($notification);

		$this->mailService->sendOrganizerBookingRequestNotification($booking, $config);
	}

	public function testDismissOrganizerBookingRequestNotification(): void {
		$booking = new Booking();
		$booking->setId(9);
		$config = new AppointmentConfig();
		$config->setUserId('organizer');
		$notification = $this->createMock(INotification::class);
		$this->notificationManager->expects(self::once())
			->method('createNotification')
			->willReturn($notification);
		$notification->expects(self::once())
			->method('setApp')
			->with('calendar')
			->willReturn($notification);
		$notification->expects(self::once())
			->method('setUser')
			->with('organizer')
			->willReturn($notification);
		$notification->expects(self::once())
			->method('setObject')
			->with('booking', '9')
			->willReturn($notification);
		$this->notificationManager->expects(self::once())
			->method('markProcessed')
			->with($notification);

		$this->mailService->dismissOrganizerBookingRequestNotification($booking, $config);
	}

	private function createMailBooking(): Booking {
		$booking = new Booking();
		$booking->setEmail('attendee@test.com');
		$booking->setDisplayName('Attendee');
		$booking->setStart(time());
		$booking->setTimezone('Europe/Berlin');
		return $booking;
	}

	private function createMailConfig(): AppointmentConfig {
		$config = new AppointmentConfig();
		$config->setUserId('organizer');
		$config->setName('Consultation');
		$config->setToken('config-token');
		return $config;
	}

	private function mockMessage(): IMessage&MockObject {
		$this->userManager->method('get')
			->willReturn($this->createConfiguredMock(IUser::class, [
				'getEmailAddress' => 'organizer@test.com',
				'getDisplayName' => 'Organizer',
			]));
		$message = $this->createMock(IMessage::class);
		$message->method('setFrom')->willReturnSelf();
		$message->method('setTo')->willReturnSelf();
		$message->method('setReplyTo')->willReturnSelf();
		$this->mailer->method('createMessage')
			->willReturn($message);
		return $message;
	}

	public function testSendBookingInformationEmailUsesAttendeeLanguage(): void {
		$this->mockMessage();
		$this->mailer->method('createEMailTemplate')
			->willReturn($this->createMock(IEMailTemplate::class));
		$this->mailer->method('send')
			->willReturn([]);
		$this->lFactory->method('findGenericLanguage')
			->willReturn('en');
		$germanL10n = $this->createMock(IL10N::class);
		$germanL10n->expects(self::atLeastOnce())
			->method('t')
			->willReturnArgument(0);
		$this->lFactory->method('get')
			->willReturnCallback(fn (string $app, ?string $lang) => $lang === 'de' ? $germanL10n : $this->createMock(IL10N::class));
		$this->l10n->expects(self::never())
			->method('t');

		$calendar = "BEGIN:VCALENDAR\r\nVERSION:2.0\r\nBEGIN:VEVENT\r\nUID:1\r\nDTSTART:20300101T100000Z\r\n"
			. "ATTENDEE;LANGUAGE=de;CN=Attendee:mailto:attendee@test.com\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n";
		$this->mailService->sendBookingInformationEmail($this->createMailBooking(), $this->createMailConfig(), $calendar);
	}

	public function testSendBookingDeclinedEmail(): void {
		$message = $this->mockMessage();
		$message->expects(self::once())
			->method('setTo')
			->with(['attendee@test.com' => 'Attendee'])
			->willReturnSelf();
		$message->expects(self::never())
			->method('attach');
		$template = $this->createMock(IEMailTemplate::class);
		$this->mailer->expects(self::once())
			->method('createEMailTemplate')
			->with('calendar.declineAppointment')
			->willReturn($template);
		$this->l10n->method('t')
			->willReturnCallback(static fn (string $text, array $params = []) => vsprintf($text, $params));
		$this->lFactory->method('findGenericLanguage')
			->willReturn('en');
		$this->lFactory->method('get')
			->willReturn($this->createMock(IL10N::class));
		$template->expects(self::once())
			->method('setSubject')
			->with('Your appointment "Consultation" with Organizer has been declined');
		$this->urlGenerator->expects(self::once())
			->method('linkToRouteAbsolute')
			->with('calendar.appointment.show', ['token' => 'config-token'])
			->willReturn('https://cloud.example/apps/calendar/appointment/config-token');
		$template->expects(self::once())
			->method('addBodyButton')
			->with('Book another slot', 'https://cloud.example/apps/calendar/appointment/config-token');
		$this->mailer->expects(self::once())
			->method('send')
			->with($message)
			->willReturn([]);

		$this->mailService->sendBookingDeclinedEmail($this->createMailBooking(), $this->createMailConfig(), null);
	}

	public function testSendBookingDeclinedEmailFailed(): void {
		$this->mockMessage();
		$this->mailer->method('createEMailTemplate')
			->willReturn($this->createMock(IEMailTemplate::class));
		$this->lFactory->method('findGenericLanguage')
			->willReturn('en');
		$this->lFactory->method('get')
			->willReturn($this->createMock(IL10N::class));
		$this->mailer->method('send')
			->willReturn(['attendee@test.com']);

		$this->expectException(ServiceException::class);
		$this->mailService->sendBookingDeclinedEmail($this->createMailBooking(), $this->createMailConfig(), null);
	}
}
