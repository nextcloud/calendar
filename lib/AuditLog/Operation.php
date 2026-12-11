<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Calendar\AuditLog;

use OCP\Log\Audit\CriticalActionPerformedEvent;

enum Operation: string {
	case AppointmentConfigCreated = 'calendar.appointment_config.created';
	case AppointmentConfigUpdated = 'calendar.appointment_config.updated';
	case AppointmentConfigDeleted = 'calendar.appointment_config.deleted';
	case PublicLinkSent = 'calendar.public_link.sent';
	case ProposalCreated = 'calendar.proposal.created';
	case ProposalDeleted = 'calendar.proposal.deleted';
	case ProposalConverted = 'calendar.proposal.converted';

	/**
	 * Builds the audit event; the operation is attached on servers whose event supports it (Nextcloud 36+).
	 * Null parameters are logged as empty strings, as admin_audit drops entries with null parameters.
	 *
	 * @param array<string, string|int|null> $parameters named scalar parameters
	 */
	public function event(string $message, array $parameters = []): CriticalActionPerformedEvent {
		$parameters = array_map(static fn (string|int|null $value): string|int => $value ?? '', $parameters);
		$arguments = [$message, $parameters, false];
		if (method_exists(CriticalActionPerformedEvent::class, 'getOperation')) {
			$arguments[] = $this->value;
		}
		return new CriticalActionPerformedEvent(...$arguments);
	}
}
