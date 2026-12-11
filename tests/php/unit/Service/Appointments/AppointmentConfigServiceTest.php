<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2021 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Calendar\Tests\Unit\Service\Appointments;

use ChristophWurst\Nextcloud\Testing\ServiceMockObject;
use ChristophWurst\Nextcloud\Testing\TestCase;
use OCA\Calendar\Db\AppointmentConfig;
use OCA\Calendar\Service\Appointments\AppointmentConfigService;
use OCP\IUser;
use OCP\Log\Audit\CriticalActionPerformedEvent;

class AppointmentConfigServiceTest extends TestCase {
	/** @var ServiceMockObject */
	private $serviceMock;

	/** @var AppointmentConfigService */
	private $service;

	protected function setUp(): void {
		parent::setUp();

		$this->serviceMock = $this->createServiceMock(AppointmentConfigService::class);
		$this->service = $this->serviceMock->getService();
	}

	public function testDeleteByUser(): void {
		$user = $this->createMock(IUser::class);
		$user->method('getUid')->willReturn('user123');
		$this->serviceMock->getParameter('mapper')
			->expects(self::once())
			->method('deleteByUserId')
			->with('user123');

		$this->service->deleteByUser($user);
	}

	public function testCreateLogsAuditEvent(): void {
		$this->serviceMock->getParameter('mapper')
			->method('insert')
			->willReturnCallback(static function (AppointmentConfig $config): AppointmentConfig {
				$config->setId(42);
				return $config;
			});
		$this->expectAuditEvent('calendar.appointment_config.created', [
			'appointmentConfigId' => 42,
			'userId' => 'alice',
			'visibility' => AppointmentConfig::VISIBILITY_PUBLIC,
			'targetCalendarUri' => 'personal',
		]);

		$this->service->create('Name', 'Description', null, AppointmentConfig::VISIBILITY_PUBLIC, 'alice', 'personal', [], 900, 900, 0, 0, 0, null);
	}

	public function testUpdateLogsAuditEvent(): void {
		$config = new AppointmentConfig();
		$config->setId(42);
		$config->setUserId('alice');
		$config->setVisibility(AppointmentConfig::VISIBILITY_PUBLIC);
		$config->setTargetCalendarUri('personal');
		$this->serviceMock->getParameter('mapper')
			->method('update')
			->willReturn($config);
		$this->expectAuditEvent('calendar.appointment_config.updated', [
			'appointmentConfigId' => 42,
			'userId' => 'alice',
			'visibility' => AppointmentConfig::VISIBILITY_PUBLIC,
			'targetCalendarUri' => 'personal',
		]);

		$this->service->update($config);
	}

	public function testDeleteLogsAuditEvent(): void {
		$this->serviceMock->getParameter('mapper')
			->method('deleteById')
			->with(42, 'alice')
			->willReturn(1);
		$this->expectAuditEvent('calendar.appointment_config.deleted', [
			'appointmentConfigId' => 42,
			'userId' => 'alice',
		]);

		$this->service->delete(42, 'alice');
	}

	public function testDeleteOfUnknownConfigLogsNothing(): void {
		$this->serviceMock->getParameter('mapper')
			->method('deleteById')
			->willReturn(0);
		$this->serviceMock->getParameter('eventDispatcher')
			->expects(self::never())
			->method('dispatchTyped');

		$this->service->delete(42, 'alice');
	}

	private function expectAuditEvent(string $operation, array $parameters): void {
		$this->serviceMock->getParameter('eventDispatcher')
			->expects(self::once())
			->method('dispatchTyped')
			->willReturnCallback(function (CriticalActionPerformedEvent $event) use ($operation, $parameters): void {
				$this->assertSame($parameters, $event->getParameters());
				if (method_exists($event, 'getOperation')) {
					$this->assertSame($operation, $event->getOperation());
				}
			});
	}
}
