<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2021 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Calendar\Profile;

use OCA\Calendar\AppInfo\Application;
use OCA\Calendar\Db\AppointmentConfig;
use OCA\Calendar\Service\Appointments\AppointmentConfigService;
use OCP\IConfig;
use OCP\IL10N;
use OCP\IURLGenerator;
use OCP\IUser;
use OCP\IUserSession;
use OCP\Profile\ILinkAction;
use function count;

class AppointmentsAction implements ILinkAction {
	/** @var IUser|null */
	private $targetUser;

	/** @var AppointmentConfig[] */
	private $configs = [];

	public function __construct(
		private IL10N $l10n,
		private IUserSession $userSession,
		private AppointmentConfigService $configService,
		private IURLGenerator $urlGenerator,
		private IConfig $config,
	) {
	}

	#[\Override]
	public function preload(IUser $targetUser): void {
		$this->targetUser = $targetUser;

		if ($this->config->getAppValue(Application::APP_ID, 'disableAppointments', 'no') === 'yes') {
			$this->configs = [];
			return;
		}

		$this->configs = $this->configService->getAllAppointmentConfigurations(
			$targetUser->getUID(),
			AppointmentConfig::VISIBILITY_PUBLIC
		);
	}

	#[\Override]
	public function getAppId(): string {
		return Application::APP_ID;
	}

	#[\Override]
	public function getId(): string {
		return 'appointments';
	}

	#[\Override]
	public function getDisplayId(): string {
		return $this->l10n->t('Appointments');
	}

	#[\Override]
	public function getTitle(): string {
		if (count($this->configs) === 1) {
			return $this->l10n->t('Schedule appointment "%s"', [
				'name' => $this->configs[0]->getName(),
			]);
		}

		return $this->l10n->t('Schedule an appointment');
	}

	#[\Override]
	public function getPriority(): int {
		return 50;
	}

	#[\Override]
	public function getIcon(): string {
		return $this->urlGenerator->getAbsoluteURL($this->urlGenerator->imagePath('core', 'places/calendar.svg'));
	}

	#[\Override]
	public function getTarget(): ?string {
		if ($this->configs === []) {
			return null;
		}

		// Directly link to this one appointment
		if (count($this->configs) === 1) {
			return $this->urlGenerator->linkToRouteAbsolute(
				'calendar.appointment.show',
				['token' => $this->configs[0]->getToken()]
			);
		}

		// Link to the overview page
		return $this->urlGenerator->linkToRouteAbsolute(
			'calendar.appointment.index',
			['userId' => $this->targetUser->getUID()]
		);
	}
}
