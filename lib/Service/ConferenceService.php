<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Calendar\Service;

use NCU\Calendar\Conference\IConferenceProvider;
use NCU\Calendar\Conference\IConferenceProviderRegistry;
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
	 * @return array<string, IConferenceProvider> keyed by provider id
	 */
	public function getProviders(IUser $user): array {
		// The registry only exists on Nextcloud 36 and later
		if (!interface_exists(IConferenceProviderRegistry::class)) {
			return [];
		}

		/** @var IConferenceProviderRegistry $registry */
		$registry = $this->container->get(IConferenceProviderRegistry::class);
		return array_filter($registry->getProviders(), function (IConferenceProvider $provider) use ($user): bool {
			try {
				return $provider->isAvailableForUser($user);
			} catch (Throwable $e) {
				$this->logger->error('Could not check if conference provider ' . $provider->getId() . ' is available', ['exception' => $e]);
				return false;
			}
		});
	}
}
