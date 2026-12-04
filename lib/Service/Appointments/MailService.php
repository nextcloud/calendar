<?php

declare(strict_types=1);
/**
 * SPDX-FileCopyrightText: 2021 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Calendar\Service\Appointments;

use Exception;
use OCA\Calendar\Db\AppointmentConfig;
use OCA\Calendar\Db\Booking;
use OCA\Calendar\Exception\ServiceException;
use OCP\Defaults;
use OCP\IConfig;
use OCP\IDateTimeFormatter;
use OCP\IL10N;
use OCP\IURLGenerator;
use OCP\IUserManager;
use OCP\L10N\IFactory;
use OCP\Mail\IEMailTemplate;
use OCP\Mail\IMailer;
use OCP\Mail\IMessage;
use OCP\Notification\IManager;
use OCP\Util;
use Psr\Log\LoggerInterface;
use Sabre\VObject\ParseException;
use Sabre\VObject\Reader;
use function htmlspecialchars;
use function implode;

class MailService {

	public function __construct(
		private IMailer $mailer,
		private IUserManager $userManager,
		private IL10N $l10n,
		private Defaults $defaults,
		private LoggerInterface $logger,
		private IURLGenerator $urlGenerator,
		private IDateTimeFormatter $dateFormatter,
		private IFactory $lFactory,
		private IManager $notificationManager,
		private IConfig $userConfig,
	) {
	}

	/**
	 * @param Booking $booking
	 * @param AppointmentConfig $config
	 * @throws ServiceException
	 */
	public function sendBookingInformationEmail(Booking $booking, AppointmentConfig $config, string $calendar): void {
		$user = $this->userManager->get($config->getUserId());

		if ($user === null) {
			throw new ServiceException('Could not find organizer');
		}

		$fromEmail = $user->getEMailAddress();
		if ($fromEmail === null) {
			throw new ServiceException('Organizer has no email set');
		}
		$fromName = $user->getDisplayName();

		$sys = $this->getSysEmail();
		$message = $this->mailer->createMessage()
			->setFrom([$sys => $fromName])
			->setTo([$booking->getEmail() => $booking->getDisplayName()])
			->setReplyTo([$fromEmail => $fromName]);

		$l10n = $this->getAttendeeL10n($calendar);

		$template = $this->mailer->createEMailTemplate('calendar.confirmAppointment');
		$template->addHeader();

		// Subject
		$subject = $l10n->t('Your appointment "%1$s" with %2$s has been accepted', [$config->getName(), $user->getDisplayName()]);
		$template->setSubject($subject);

		// Heading
		$summary = $l10n->t('Dear %s, your booking has been accepted.', [$booking->getDisplayName()]);
		$template->addHeading($summary);

		$template->addBodyListItem($user->getDisplayName(), $l10n->t('Appointment with:'));
		if (!empty($config->getDescription())) {
			$template->addBodyListItem($config->getDescription(), $l10n->t('Description:'));
		}

		// Create Booking overview
		$this->addBulletList($template, $l10n, $booking, $config, false);

		$bodyText = $l10n->t('If you wish to cancel the appointment after all, please contact your organizer by replying to this email or by visiting their profile page.');
		$template->addBodyText($bodyText);

		$template->addFooter();

		$attachment = $this->mailer->createAttachment($calendar, 'appointment.ics', 'text/calendar');
		$message->attach($attachment);
		$message->useTemplate($template);

		$this->send($message);
	}

	/**
	 * @param string|null $calendar the declined appointment as iCalendar data, used to determine the attendee's language
	 * @throws ServiceException
	 */
	public function sendBookingDeclinedEmail(Booking $booking, AppointmentConfig $config, ?string $calendar): void {
		$user = $this->userManager->get($config->getUserId());

		if ($user === null) {
			throw new ServiceException('Could not find organizer');
		}

		$fromEmail = $user->getEMailAddress();
		if ($fromEmail === null) {
			throw new ServiceException('Organizer has no email set');
		}
		$fromName = $user->getDisplayName();

		$sys = $this->getSysEmail();
		$message = $this->mailer->createMessage()
			->setFrom([$sys => $fromName])
			->setTo([$booking->getEmail() => $booking->getDisplayName()])
			->setReplyTo([$fromEmail => $fromName]);

		$l10n = $this->getAttendeeL10n($calendar);

		$template = $this->mailer->createEMailTemplate('calendar.declineAppointment');
		$template->addHeader();

		$template->setSubject($l10n->t('Your appointment "%1$s" with %2$s has been declined', [$config->getName(), $user->getDisplayName()]));
		$template->addHeading($l10n->t('Dear %s, unfortunately your booking has been declined.', [$booking->getDisplayName()]));

		$template->addBodyListItem($user->getDisplayName(), $l10n->t('Appointment with:'));
		$this->addBulletList($template, $l10n, $booking, $config, false);

		$template->addBodyButton(
			$l10n->t('Book another slot'),
			$this->urlGenerator->linkToRouteAbsolute('calendar.appointment.show', ['token' => $config->getToken()])
		);

		$template->addFooter();
		$message->useTemplate($template);

		$this->send($message);
	}

	/**
	 * @throws ServiceException
	 */
	private function send(IMessage $message): void {
		try {
			$failed = $this->mailer->send($message);
			if (count($failed) > 0) {
				$this->logger->warning('Mail delivery failed for some recipients.', ['app' => 'calendar-appointments']);
				foreach ($failed as $fail) {
					$this->logger->debug('Failed to deliver email to ' . $fail, ['app' => 'calendar-appointments']);
				}
				throw new ServiceException('Could not send mail for recipient(s) ' . implode(', ', $failed));
			}
		} catch (Exception $ex) {
			$this->logger->error($ex->getMessage(), ['exception' => $ex, 'app' => 'calendar-appointments']);
			throw new ServiceException('Could not send mail: ' . $ex->getMessage(), $ex->getCode(), $ex);
		}
	}

	private function addBulletList(IEMailTemplate $template,
		IL10N $l10n,
		Booking $booking,
		AppointmentConfig $config,
		bool $recipient): void {
		$template->addBodyListItem($booking->getDisplayName(), $l10n->t('Appointment for:'));

		// determine timezone depending on who is getting the message (Requestee/Requester)
		$tzid = ($recipient) ? $config->getAvailabilityAsArray()['timezoneId'] : $booking->getTimezone();
		$dtstart = new \DateTime('now', new \DateTimeZone($booking->getTimezone())); // generate DateTime with booking time zone
		$dtstart->setTimestamp($booking->getStart()); // set booking time stamp

		$l = $this->lFactory->findGenericLanguage();
		$relativeTimezone = new \DateTimeZone($tzid);
		$relativeDateTime = $this->dateFormatter->formatDateTimeRelativeDay(
			$dtstart,
			'long',
			'short',
			$relativeTimezone,
			$this->lFactory->get('calendar', $l)
		);

		$timestring = $relativeDateTime . ' (' . $relativeTimezone->getName() . ')';

		$template->addBodyListItem($timestring, $l10n->t('Date:'));

		if ($booking->getTalkUrl() !== null) {
			$template->addBodyListItem(
				'<a href="' . htmlspecialchars($booking->getTalkUrl()) . '">' . $booking->getTalkUrl() . '</a>',
				$l10n->t('Where:'),
				'',
				$booking->getTalkUrl(),
			);
		} elseif (!empty($config->getLocation())) {
			$template->addBodyListItem($config->getLocation(), $l10n->t('Where:'));
		}

		if (!empty($booking->getDescription())) {
			$template->addBodyListItem($booking->getDescription(), $l10n->t('Comment:'));
		}
	}

	/**
	 * @return string
	 */
	private function getSysEmail(): string {
		$instanceName = $this->defaults->getName();
		return Util::getDefaultEmailAddress('appointments-noreply');
	}

	/**
	 * Get the translations for the attendee's language, as recorded on the ATTENDEE of the appointment
	 */
	private function getAttendeeL10n(?string $calendar): IL10N {
		if ($calendar === null) {
			return $this->l10n;
		}
		try {
			$vCalendar = Reader::read($calendar);
		} catch (ParseException $e) {
			return $this->l10n;
		}
		$attendee = $vCalendar->VEVENT?->ATTENDEE;
		if ($attendee === null || !isset($attendee['LANGUAGE'])) {
			return $this->l10n;
		}
		return $this->lFactory->get('calendar', $attendee['LANGUAGE']->getValue());
	}

	public function sendOrganizerBookingRequestNotification(Booking $booking, AppointmentConfig $config): void {
		$tzid = $config->getAvailabilityAsArray()['timezoneId']; // extract time zone from appointment configuration
		$dtstart = new \DateTime('now', new \DateTimeZone($booking->getTimezone())); // generate DateTime with booking time zone
		$dtstart->setTimestamp($booking->getStart()); // set booking time stamp

		$relativeDateTime = $this->dateFormatter->formatDateTimeRelativeDay(
			$dtstart,
			'long',
			'short',
			new \DateTimeZone($tzid),
			$this->lFactory->get('calendar')
		);

		$notification = $this->notificationManager->createNotification();
		$notification
			->setApp('calendar')
			->setUser($config->getUserId())
			->setObject('booking', (string)$booking->getId())
			->setSubject('booking_request',
				[
					'type' => 'highlight',
					'id' => $booking->getId(),
					'name' => $config->getName(),
					'link' => $config->getPrincipalUri()
				])
			->setDateTime(new \DateTime())
			->setMessage('booking_request_message',
				[
					'type' => 'highlight',
					'id' => $booking->getId(),
					'display_name' => $booking->getDisplayName(),
					'config_display_name' => $config->getName(),
					'link' => $config->getPrincipalUri(),
					'email' => $booking->getEmail(),
					'date_time' => $relativeDateTime
				]
			);
		$this->notificationManager->notify($notification);
	}

	public function dismissOrganizerBookingRequestNotification(Booking $booking, AppointmentConfig $config): void {
		$notification = $this->notificationManager->createNotification();
		$notification
			->setApp('calendar')
			->setUser($config->getUserId())
			->setObject('booking', (string)$booking->getId());
		$this->notificationManager->markProcessed($notification);
	}
}
