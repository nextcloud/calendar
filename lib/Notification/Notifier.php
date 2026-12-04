<?php

declare(strict_types=1);
/**
 * SPDX-FileCopyrightText: 2023 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Calendar\Notification;

use OCA\Calendar\AppInfo\Application;
use OCA\Calendar\Db\BookingMapper;
use OCP\AppFramework\Db\DoesNotExistException;
use OCP\IURLGenerator;
use OCP\L10N\IFactory;
use OCP\Notification\AlreadyProcessedException;
use OCP\Notification\INotification;
use OCP\Notification\INotifier;
use OCP\Notification\UnknownNotificationException;

class Notifier implements INotifier {

	public function __construct(
		private IFactory $factory,
		private IURLGenerator $url,
		private BookingMapper $bookingMapper,
	) {
	}
	#[\Override]
	public function getID(): string {
		return Application::APP_ID;
	}
	/**
	 * Human-readable name describing the notifier
	 * @return string
	 */
	#[\Override]
	public function getName(): string {
		return $this->factory->get(Application::APP_ID)->t('Calendar');
	}
	#[\Override]
	public function prepare(INotification $notification, string $languageCode): INotification {
		if ($notification->getApp() !== Application::APP_ID) {
			// Not my app => throw
			throw new UnknownNotificationException();
		}
		// Read the language from the notification
		$l = $this->factory->get(Application::APP_ID, $languageCode);
		switch ($notification->getSubject()) {
			// Deal with known subjects
			case 'booking_accepted':
				$parameters = $notification->getSubjectParameters();
				$notification->setRichSubject($l->t('New booking {booking}'), [
					'booking' => [
						'id' => $parameters['id'],
						'type' => $parameters['type'],
						'name' => $parameters['name'],
						'link' => $this->url->linkToRouteAbsolute('calendar.view.index')
					]
				]);
				$messageParameters = $notification->getMessageParameters();
				$notification->setRichMessage($l->t('{display_name} ({email}) booked the appointment "{config_display_name}" on {date_time}.'), [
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
				]);
				break;
			case 'booking_request':
				$bookingId = (int)$notification->getObjectId();
				try {
					$booking = $this->bookingMapper->findById($bookingId);
				} catch (DoesNotExistException $e) {
					throw new AlreadyProcessedException();
				}
				if ($booking->isConfirmed()) {
					throw new AlreadyProcessedException();
				}

				$parameters = $notification->getSubjectParameters();
				$messageParameters = $notification->getMessageParameters();
				$link = $this->url->linkToRouteAbsolute('calendar.view.index');
				$notification->setParsedSubject($l->t('New booking request %s', [$parameters['name']]));
				$notification->setRichSubject($l->t('New booking request {booking}'), [
					'booking' => [
						'id' => (string)$parameters['id'],
						'type' => $parameters['type'],
						'name' => $parameters['name'],
						'link' => $link,
					]
				]);
				$notification->setRichMessage($l->t('{display_name} ({email}) requested the appointment "{config_display_name}" on {date_time}. Please approve or decline the request.'), [
					'display_name' => [
						'type' => 'highlight',
						'id' => (string)$messageParameters['id'],
						'name' => $messageParameters['display_name'],
					],
					'email' => [
						'type' => 'highlight',
						'id' => (string)$messageParameters['id'],
						'name' => $messageParameters['email'],
					],
					'date_time' => [
						'type' => 'highlight',
						'id' => (string)$messageParameters['id'],
						'name' => $messageParameters['date_time'],
					],
					'config_display_name' => [
						'type' => 'highlight',
						'id' => (string)$messageParameters['id'],
						'name' => $messageParameters['config_display_name'],
					]
				]);
				$notification->setLink($link);

				$approve = $notification->createAction();
				$approve->setLabel('approve')
					->setParsedLabel($l->t('Approve'))
					->setLink($this->url->linkToRouteAbsolute('calendar.booking.approveBooking', ['id' => $bookingId]), 'POST')
					->setPrimary(true);
				$notification->addParsedAction($approve);

				$decline = $notification->createAction();
				$decline->setLabel('decline')
					->setParsedLabel($l->t('Decline'))
					->setLink($this->url->linkToRouteAbsolute('calendar.booking.declineBooking', ['id' => $bookingId]), 'POST')
					->setPrimary(false);
				$notification->addParsedAction($decline);
				break;
			case 'proposal_response':
				$parameters = $notification->getSubjectParameters();
				$link = $this->url->linkToRouteAbsolute('calendar.view.view', [
					'id' => $parameters['id'],
				]);
				$richParams = [
					'proposal' => [
						'type' => 'highlight',
						'id' => (string)$parameters['id'],
						'name' => (string)$parameters['name'],
						'link' => $link,
					],
					'participant' => [
						'type' => 'highlight',
						'id' => (string)$parameters['participantId'],
						'name' => (string)$parameters['participantName'],
					],
				];
				$notification->setIcon($this->url->getAbsoluteURL($this->url->imagePath('calendar', 'calendar.png')));
				$notification->setParsedSubject(
					$l->t('%1$s responded to your meeting proposal "%2$s"', [(string)$parameters['participantName'], (string)$parameters['name']])
				);
				$notification->setRichSubject($l->t('{participant} responded to your meeting proposal {proposal}'), $richParams);
				$notification->setLink($link);
				break;
			default:
				throw  new UnknownNotificationException();
		}
		return $notification;
	}
}
