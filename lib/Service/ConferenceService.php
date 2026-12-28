<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Calendar\Service;

use NCU\Calendar\OnlineMeeting\IOnlineMeetingProvider;
use NCU\Calendar\OnlineMeeting\IOnlineMeetingProviderRegistry;
use OCP\IUser;
use Psr\Container\ContainerInterface;
use Psr\Log\LoggerInterface;
use Throwable;

class ConferenceService {
	public function __construct(
		private ContainerInterface $container,
		private LoggerInterface $logger,
	) {
	}

	/**
	 * @return array<string, IOnlineMeetingProvider> keyed by provider id
	 */
	public function getProviders(IUser $user): array {
		// The registry only exists on Nextcloud 36 and later
		if (!interface_exists(IOnlineMeetingProviderRegistry::class)) {
			return [];
		}

		/** @var IOnlineMeetingProviderRegistry $registry */
		$registry = $this->container->get(IOnlineMeetingProviderRegistry::class);
		return array_filter($registry->getProviders(), function (IOnlineMeetingProvider $provider) use ($user): bool {
			try {
				return $provider->isAvailableForUser($user);
			} catch (Throwable $e) {
				$this->logger->error('Could not check if conference provider ' . $provider->getId() . ' is available', ['exception' => $e]);
				return false;
			}
		});
	}
}
