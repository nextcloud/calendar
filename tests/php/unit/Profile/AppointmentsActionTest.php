<?php

declare(strict_types=1);
/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Calendar\Profile;

use ChristophWurst\Nextcloud\Testing\TestCase;
use OCA\Calendar\Db\AppointmentConfig;
use OCA\Calendar\Service\Appointments\AppointmentConfigService;
use OCP\IConfig;
use OCP\IL10N;
use OCP\IURLGenerator;
use OCP\IUser;
use OCP\IUserSession;
use PHPUnit\Framework\MockObject\MockObject;

class AppointmentsActionTest extends TestCase {
	/** @var IL10N|MockObject */
	private $l10n;

	/** @var IUserSession|MockObject */
	private $userSession;

	/** @var AppointmentConfigService|MockObject */
	private $configService;

	/** @var IURLGenerator|MockObject */
	private $urlGenerator;

	/** @var IConfig|MockObject */
	private $config;

	/** @var AppointmentsAction */
	private $action;

	protected function setUp(): void {
		parent::setUp();

		$this->l10n = $this->createMock(IL10N::class);
		$this->userSession = $this->createMock(IUserSession::class);
		$this->configService = $this->createMock(AppointmentConfigService::class);
		$this->urlGenerator = $this->createMock(IURLGenerator::class);
		$this->config = $this->createMock(IConfig::class);
		$this->action = new AppointmentsAction(
			$this->l10n,
			$this->userSession,
			$this->configService,
			$this->urlGenerator,
			$this->config,
		);
	}

	public function testTargetHiddenWhenAppointmentsAreDisabled(): void {
		$user = $this->createMock(IUser::class);
		$this->config->expects($this->once())
			->method('getAppValue')
			->with('calendar', 'disableAppointments', 'no')
			->willReturn('yes');
		$this->configService->expects($this->never())
			->method('getAllAppointmentConfigurations');

		$this->action->preload($user);

		self::assertNull($this->action->getTarget());
	}

	public function testTargetNullWithoutPublicAppointments(): void {
		$user = $this->createConfiguredMock(IUser::class, ['getUID' => 'user']);
		$this->config->expects($this->once())
			->method('getAppValue')
			->with('calendar', 'disableAppointments', 'no')
			->willReturn('no');
		$this->configService->expects($this->once())
			->method('getAllAppointmentConfigurations')
			->with('user', AppointmentConfig::VISIBILITY_PUBLIC)
			->willReturn([]);

		$this->action->preload($user);

		self::assertNull($this->action->getTarget());
	}

	public function testTargetLinksSinglePublicAppointment(): void {
		$user = $this->createConfiguredMock(IUser::class, ['getUID' => 'user']);
		$appointment = new AppointmentConfig();
		$appointment->setToken('token');
		$this->config->expects($this->once())
			->method('getAppValue')
			->with('calendar', 'disableAppointments', 'no')
			->willReturn('no');
		$this->configService->expects($this->once())
			->method('getAllAppointmentConfigurations')
			->with('user', AppointmentConfig::VISIBILITY_PUBLIC)
			->willReturn([$appointment]);
		$this->urlGenerator->expects($this->once())
			->method('linkToRouteAbsolute')
			->with('calendar.appointment.show', ['token' => 'token'])
			->willReturn('https://example.test/appointment/token');

		$this->action->preload($user);

		self::assertSame('https://example.test/appointment/token', $this->action->getTarget());
	}

	public function testTargetLinksOverviewForMultiplePublicAppointments(): void {
		$user = $this->createConfiguredMock(IUser::class, ['getUID' => 'user']);
		$this->config->expects($this->once())
			->method('getAppValue')
			->with('calendar', 'disableAppointments', 'no')
			->willReturn('no');
		$this->configService->expects($this->once())
			->method('getAllAppointmentConfigurations')
			->with('user', AppointmentConfig::VISIBILITY_PUBLIC)
			->willReturn([new AppointmentConfig(), new AppointmentConfig()]);
		$this->urlGenerator->expects($this->once())
			->method('linkToRouteAbsolute')
			->with('calendar.appointment.index', ['userId' => 'user'])
			->willReturn('https://example.test/appointments/user');

		$this->action->preload($user);

		self::assertSame('https://example.test/appointments/user', $this->action->getTarget());
	}
}
