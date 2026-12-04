<?php

declare(strict_types=1);
/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Calendar\Service\Appointments;

use OCP\AppFramework\Utility\ITimeFactory;
use OCP\Security\ICrypto;
use function bin2hex;
use function explode;
use function hash_equals;

class BookingGuard {
	public const MIN_FILL_TIME = 5;
	public const MAX_AGE = 900;

	public function __construct(
		private ICrypto $crypto,
		private ITimeFactory $timeFactory,
	) {
	}

	public function issue(string $appointmentConfigToken): string {
		$issuedAt = (string)$this->timeFactory->getTime();
		return $issuedAt . '.' . $this->sign($appointmentConfigToken, $issuedAt);
	}

	public function isValid(string $appointmentConfigToken, string $guardToken): bool {
		$parts = explode('.', $guardToken, 2);
		if (count($parts) !== 2 || !ctype_digit($parts[0])) {
			return false;
		}
		[$issuedAt, $signature] = $parts;

		if (!hash_equals($this->sign($appointmentConfigToken, $issuedAt), $signature)) {
			return false;
		}

		$elapsed = $this->timeFactory->getTime() - (int)$issuedAt;
		return $elapsed >= self::MIN_FILL_TIME && $elapsed <= self::MAX_AGE;
	}

	private function sign(string $appointmentConfigToken, string $issuedAt): string {
		return bin2hex($this->crypto->calculateHMAC('calendar-appointment-booking:' . $appointmentConfigToken . ':' . $issuedAt));
	}
}
