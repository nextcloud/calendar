<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Calendar\Tests\Unit\AuditLog;

use ChristophWurst\Nextcloud\Testing\TestCase;
use OCA\Calendar\AuditLog\Operation;
use OCP\Log\Audit\CriticalActionPerformedEvent;

class OperationTest extends TestCase {
	public function testOperationIdsMatchServerFormat(): void {
		foreach (Operation::cases() as $operation) {
			$this->assertMatchesRegularExpression('/^[a-z][a-z0-9_]*\.[a-z][a-z0-9_]*\.[a-z][a-z0-9_]*$/', $operation->value);
			$this->assertStringStartsWith('calendar.', $operation->value);
		}
	}

	public function testEventCarriesMessageParametersAndOperation(): void {
		$event = Operation::ProposalCreated->event('Meeting proposal %s of user %s was created', ['proposalId' => 1, 'ownerId' => 'alice']);

		$this->assertInstanceOf(CriticalActionPerformedEvent::class, $event);
		$this->assertSame('Meeting proposal %s of user %s was created', $event->getLogMessage());
		$this->assertSame(['proposalId' => 1, 'ownerId' => 'alice'], $event->getParameters());
		$this->assertFalse($event->getObfuscateParameters());
		$this->assertOperation(Operation::ProposalCreated, $event);
	}

	public function testNullParameterBecomesEmptyString(): void {
		$event = Operation::ProposalDeleted->event('Meeting proposal %s of user %s was deleted', ['proposalId' => null, 'ownerId' => 'alice']);

		$this->assertSame(['proposalId' => '', 'ownerId' => 'alice'], $event->getParameters());
	}

	private function assertOperation(Operation $operation, CriticalActionPerformedEvent $event): void {
		if (method_exists($event, 'getOperation')) {
			$this->assertSame($operation->value, $event->getOperation());
		}
	}
}
