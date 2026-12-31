<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Calendar\Service;

use ChristophWurst\Nextcloud\Testing\TestCase;
use NCU\Calendar\OnlineMeeting\IOnlineMeetingProvider;
use NCU\Calendar\OnlineMeeting\IOnlineMeetingProviderRegistry;
use OCP\IUser;
use Psr\Container\ContainerInterface;
use Psr\Log\LoggerInterface;

class ConferenceServiceTest extends TestCase {
	protected function setUp(): void {
		parent::setUp();

		if (!interface_exists(IOnlineMeetingProviderRegistry::class)) {
			$this->markTestSkipped('OnlineMeeting providers need Nextcloud 36');
		}
	}

	public function testOnlyReturnsProvidersAvailableToTheUser(): void {
		$user = $this->createMock(IUser::class);
		$available = $this->createMock(IOnlineMeetingProvider::class);
		$available->method('isAvailableForUser')->with($user)->willReturn(true);
		$unavailable = $this->createMock(IOnlineMeetingProvider::class);
		$unavailable->method('isAvailableForUser')->with($user)->willReturn(false);
		$broken = $this->createMock(IOnlineMeetingProvider::class);
		$broken->method('isAvailableForUser')->willThrowException(new \RuntimeException('Boom'));
		$registry = $this->createMock(IOnlineMeetingProviderRegistry::class);
		$registry->method('getProviders')->willReturn(['cms' => $available, 'other' => $unavailable, 'broken' => $broken]);
		$container = $this->createMock(ContainerInterface::class);
		$container->method('get')->with(IOnlineMeetingProviderRegistry::class)->willReturn($registry);

		$this->assertSame(['cms' => $available], (new ConferenceService($container, $this->createMock(LoggerInterface::class)))->getProviders($user));
	}
}
