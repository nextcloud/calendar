<?php

declare(strict_types=1);
/**
 * SPDX-FileCopyrightText: 2021 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Calendar\Service\Appointments;

use DateTimeImmutable;
use OCA\Calendar\AppInfo\Application;
use OCA\Calendar\Db\AppointmentConfig;
use OCA\Calendar\Db\Booking;
use OCA\Calendar\Exception\ClientException;
use OCA\DAV\CalDAV\InvitationResponse\InvitationResponseServer;
use OCP\AppFramework\Http;
use OCP\Calendar\Exceptions\CalendarException;
use OCP\Calendar\ICreateFromString;
use OCP\Calendar\IManager;
use OCP\IConfig;
use OCP\IL10N;
use OCP\IUser;
use OCP\IUserManager;
use OCP\L10N\IFactory as L10NFactory;
use RuntimeException;
use Sabre\DAV\ICollection;
use Sabre\DAV\IFile;
use Sabre\VObject\Component\VAlarm;
use Sabre\VObject\Component\VCalendar;
use Sabre\VObject\Component\VEvent;
use Sabre\VObject\Reader;
use function abs;

class BookingCalendarWriter {
	private const OBJECT_APPOINTMENT = '';
	private const OBJECT_PREPARATION = '-preparation';
	private const OBJECT_FOLLOWUP = '-followup';

	private IL10N $l10n;

	public function __construct(
		private readonly IConfig $config,
		private readonly IManager $manager,
		private readonly IUserManager $userManager,
		private readonly L10NFactory $l10nFactory,
		private readonly TimezoneGenerator $timezoneGenerator,
	) {
	}

	private function secondsToIso8601Duration(int $secs): string {
		$day = 24 * 60 * 60;
		$hour = 60 * 60;
		$minute = 60;
		if ($secs % $day === 0) {
			return 'PT' . (int)($secs / $day) . 'S';
		}
		if ($secs % $hour === 0) {
			return 'PT' . (int)($secs / $hour) . 'H';
		}
		if ($secs % $minute === 0) {
			return 'PT' . (int)($secs / $minute) . 'M';
		}
		return 'PT' . $secs . 'S';
	}

	/**
	 * @param AppointmentConfig $config
	 * @param Booking $booking
	 *
	 * @return string
	 * @throws RuntimeException
	 */
	public function write(AppointmentConfig $config, Booking $booking) : string {
		$calendar = current($this->manager->getCalendarsForPrincipal($config->getPrincipalUri(), [$config->getTargetCalendarUri()]));
		if (!($calendar instanceof ICreateFromString)) {
			throw new RuntimeException('Could not find a writable calendar for this principal');
		}
		$user = $this->userManager->get($config->getUserId());
		if ($user === null) {
			throw new RuntimeException('Organizer not registered user for this instance');
		}

		$userLanguage = $this->config->getUserValue($user->getUID(), 'core', 'lang', null);
		$this->l10n = $this->l10nFactory->get('calendar', $userLanguage);

		$vAppointmentObject = $this->generateAppointment($user, $config, $booking);
		try {
			$calendar->createFromStringMinimal($this->buildObjectName($booking, self::OBJECT_APPOINTMENT), $vAppointmentObject->serialize());
		} catch (CalendarException $e) {
			throw new RuntimeException('Could not write event  for appointment config id ' . $config->getId() . ' to calendar: ' . $e->getMessage(), 0, $e);
		}

		if ($config->getPreparationDuration() !== 0) {
			$vPreAppointmentObject = $this->generatePreAppointment($config, $vAppointmentObject);
			try {
				$calendar->createFromStringMinimal($this->buildObjectName($booking, self::OBJECT_PREPARATION), $vPreAppointmentObject->serialize());
			} catch (CalendarException $e) {
				throw new RuntimeException('Could not write event for appointment config id ' . $config->getId() . ' to calendar: ' . $e->getMessage(), 0, $e);
			}
		}

		if ($config->getFollowupDuration() !== 0) {
			$vPostAppointmentObject = $this->generatePostAppointment($config, $vAppointmentObject);
			try {
				$calendar->createFromStringMinimal($this->buildObjectName($booking, self::OBJECT_FOLLOWUP), $vPostAppointmentObject->serialize());
			} catch (CalendarException $e) {
				throw new RuntimeException('Could not write event for appointment config id ' . $config->getId() . ' to calendar: ' . $e->getMessage(), 0, $e);
			}
		}

		return $vAppointmentObject->serialize();
	}

	/**
	 * Mark the calendar events of a pending booking as confirmed and add the Talk link, if any
	 *
	 * @return string the confirmed appointment as iCalendar data
	 * @throws ClientException if the appointment event does not exist any more
	 * @throws RuntimeException
	 */
	public function confirm(AppointmentConfig $config, Booking $booking): string {
		$calendar = $this->findCalendarNode($config);

		$appointment = $this->findCalendarObject($calendar, $this->buildObjectName($booking, self::OBJECT_APPOINTMENT));
		if ($appointment === null) {
			throw new ClientException('Calendar event for booking ' . $booking->getId() . ' does not exist', 0, null, Http::STATUS_CONFLICT);
		}

		try {
			$vAppointmentObject = Reader::read($appointment->get());
			$vAppointmentObject->VEVENT->STATUS = 'CONFIRMED';
			if (!empty($booking->getTalkUrl())) {
				$vAppointmentObject->VEVENT->LOCATION = $booking->getTalkUrl();
			}
			$appointment->put($vAppointmentObject->serialize());

			foreach ([self::OBJECT_PREPARATION, self::OBJECT_FOLLOWUP] as $type) {
				$object = $this->findCalendarObject($calendar, $this->buildObjectName($booking, $type));
				if ($object === null) {
					continue;
				}
				$vObject = Reader::read($object->get());
				$vObject->VEVENT->STATUS = 'CONFIRMED';
				$object->put($vObject->serialize());
			}
		} catch (\Exception $e) {
			throw new RuntimeException('Could not confirm calendar events for booking ' . $booking->getId() . ': ' . $e->getMessage(), 0, $e);
		}

		return $vAppointmentObject->serialize();
	}

	/**
	 * Delete the calendar events of a booking. Events that do not exist any more are skipped.
	 *
	 * @return string|null the deleted appointment as iCalendar data, or null if it did not exist
	 * @throws RuntimeException
	 */
	public function delete(AppointmentConfig $config, Booking $booking): ?string {
		$calendar = $this->findCalendarNode($config);
		$appointmentData = null;

		try {
			foreach ([self::OBJECT_APPOINTMENT, self::OBJECT_PREPARATION, self::OBJECT_FOLLOWUP] as $type) {
				$object = $this->findCalendarObject($calendar, $this->buildObjectName($booking, $type));
				if ($object === null) {
					continue;
				}
				if ($type === self::OBJECT_APPOINTMENT) {
					$appointmentData = (string)$object->get();
				}
				$object->delete();
			}
		} catch (\Exception $e) {
			throw new RuntimeException('Could not delete calendar events for booking ' . $booking->getId() . ': ' . $e->getMessage(), 0, $e);
		}

		return $appointmentData;
	}

	public function generateAppointment(IUser $user, AppointmentConfig $config, Booking $booking): VCalendar {
		$timezone = $booking->getTimezone();
		if (empty($timezone)) {
			throw new RuntimeException('Invalid timezone for booking');
		}
		$start = (new DateTimeImmutable())->setTimestamp($booking->getStart())->setTimezone(new \DateTimeZone($timezone));
		$end = (clone $start)->setTimestamp($start->getTimestamp() + $config->getLength());

		// construct the envelope
		$vCalendar = new VCalendar(['CALSCALE' => 'GREGORIAN', 'VERSION' => '2.0']);
		$vTimezone = $this->timezoneGenerator->generateVTimezone($booking->getTimezone(), $start->getTimestamp(), $end->getTimestamp());
		if ($vTimezone) {
			$vCalendar->add($vTimezone);
		}

		// construct the event
		/** @var VEvent $vEvent */
		$vEvent = $vCalendar->add('VEVENT');
		$vEvent->add('DTSTART', $start);
		$vEvent->add('DTEND', $end);
		$vEvent->add('STATUS', $booking->isConfirmed() ? 'CONFIRMED' : 'TENTATIVE');
		$vEvent->add('X-NC-APPOINTMENT', $config->getToken());

		if (!empty($booking->getDisplayName())) {
			$vEvent->add('SUMMARY', $booking->getDisplayName() . ' - ' . $config->getName());
		} else {
			$vEvent->add('SUMMARY', $config->getName());
		}

		if (!empty($booking->getDescription()) && !empty($config->getDescription())) {
			$vEvent->add('DESCRIPTION',
				$this->l10n->t('Requestor Comments:') . PHP_EOL
				. $booking->getDescription() . PHP_EOL . PHP_EOL
				. $this->l10n->t('Appointment Description:') . PHP_EOL
				. $config->getDescription()
			);
		} elseif (!empty($booking->getDescription())) {
			$vEvent->add('DESCRIPTION',
				$this->l10n->t('Requestor Comments:') . PHP_EOL
				. $booking->getDescription()
			);
		} elseif (!empty($config->getDescription())) {
			$vEvent->add('DESCRIPTION',
				$this->l10n->t('Appointment Description:') . PHP_EOL
				. $config->getDescription()
			);
		}

		if (!empty($booking->getTalkUrl())) {
			$vEvent->add('LOCATION', $booking->getTalkUrl());
		} elseif (!empty($config->getLocation())) {
			$vEvent->add('LOCATION', $config->getLocation());
		}

		$vEvent->add(
			'ORGANIZER',
			'mailto:' . $user->getEMailAddress(),
			[
				'CN' => $user->getDisplayName(),
				'CUTYPE' => 'INDIVIDUAL',
				'PARTSTAT' => 'ACCEPTED'
			]
		);

		$vEvent->add('ATTENDEE',
			'mailto:' . $booking->getEmail(),
			[
				'CN' => $booking->getDisplayName(),
				'CUTYPE' => 'INDIVIDUAL',
				'RSVP' => 'TRUE',
				'ROLE' => 'REQ-PARTICIPANT',
				'PARTSTAT' => 'ACCEPTED',
				// Read by IMipService::setL10nFromAttendee for iTip update/cancel emails.
				'LANGUAGE' => $this->l10nFactory->findLanguage(),
			]
		);

		$defaultReminder = $this->config->getUserValue(
			$config->getUserId(),
			Application::APP_ID,
			'defaultReminderPartDay',
			'none'
		);
		if ($defaultReminder !== 'none') {
			/** @var VAlarm $alarm */
			$alarm = $vCalendar->createComponent('VALARM');
			$alarm->add('TRIGGER', '-' . $this->secondsToIso8601Duration(abs((int)$defaultReminder)), ['RELATED' => 'START']);
			$alarm->add('ACTION', 'DISPLAY');
			$vEvent->add($alarm);
		}

		return $vCalendar;
	}

	public function generatePreAppointment(AppointmentConfig $config, VCalendar $vAppointmentObject): VCalendar {
		$anchorDate = $vAppointmentObject->VEVENT->DTSTART->getDateTime();
		$vCalendar = new VCalendar([
			'CALSCALE' => 'GREGORIAN',
			'VERSION' => '2.0',
			'VEVENT' => [
				'DTSTART' => (clone $anchorDate)->modify('-' . $config->getPreparationDuration() . ' seconds'),
				'DTEND' => $anchorDate,
				'STATUS' => $vAppointmentObject->VEVENT->STATUS->getValue(),
				'SUMMARY' => $this->l10n->t('Prepare for %s', [$config->getName()]),
				'DESCRIPTION' => $config->getDescription(),
				'RELATED-TO' => $vAppointmentObject->VEVENT->UID->getValue(),
				'RELTYPE' => 'PARENT',
				'X-NC-PRE-APPOINTMENT' => $config->getToken(),
			]
		]);
		if ($vAppointmentObject->VTIMEZONE) {
			$vCalendar->add(clone $vAppointmentObject->VTIMEZONE);
		}
		return $vCalendar;
	}

	public function generatePostAppointment(AppointmentConfig $config, VCalendar $vAppointmentObject): VCalendar {
		$anchorDate = $vAppointmentObject->VEVENT->DTEND->getDateTime();
		$vCalendar = new VCalendar([
			'CALSCALE' => 'GREGORIAN',
			'VERSION' => '2.0',
			'VEVENT' => [
				'DTSTART' => $anchorDate,
				'DTEND' => (clone $anchorDate)->modify('+' . $config->getFollowupDuration() . ' seconds'),
				'STATUS' => $vAppointmentObject->VEVENT->STATUS->getValue(),
				'SUMMARY' => $this->l10n->t('Follow up for %s', [$config->getName()]),
				'RELATED-TO' => $vAppointmentObject->VEVENT->UID->getValue(),
				'RELTYPE' => 'PARENT',
				'X-NC-POST-APPOINTMENT' => $config->getToken()
			]
		]);
		if ($vAppointmentObject->VTIMEZONE) {
			$vCalendar->add(clone $vAppointmentObject->VTIMEZONE);
		}
		return $vCalendar;
	}

	/**
	 * Find the appointment's target calendar in the DAV tree, which allows
	 * updating and deleting objects without sending scheduling messages
	 *
	 * @throws RuntimeException
	 */
	protected function findCalendarNode(AppointmentConfig $config): ICollection {
		$server = new InvitationResponseServer(false);
		try {
			$node = $server->getServer()->tree->getNodeForPath('calendars/' . $config->getUserId() . '/' . $config->getTargetCalendarUri());
		} catch (\Exception $e) {
			throw new RuntimeException('Could not find the target calendar for appointment config id ' . $config->getId(), 0, $e);
		}
		if (!($node instanceof ICollection)) {
			throw new RuntimeException('Target calendar for appointment config id ' . $config->getId() . ' is not a calendar');
		}
		return $node;
	}

	private function findCalendarObject(ICollection $calendar, string $name): ?IFile {
		if (!$calendar->childExists($name)) {
			return null;
		}
		$object = $calendar->getChild($name);
		return $object instanceof IFile ? $object : null;
	}

	private function buildObjectName(Booking $booking, string $type): string {
		return 'appointment-' . $booking->getToken() . $type . '.ics';
	}
}
