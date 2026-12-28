<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Calendar\Objects\Proposal;

use ChristophWurst\Nextcloud\Testing\TestCase;
use PHPUnit\Framework\Attributes\TestWith;

class ProposalParticipantObjectTest extends TestCase {

	#[TestWith(['de-DE'])]
	#[TestWith([null])]
	public function testLanguageIsStoredAndReturnedToTheOrganizer(?string $language): void {
		$participant = (new ProposalParticipantObject())->fromJson($this->participantJson(['language' => $language]));

		$stored = new ProposalParticipantObject();
		$stored->fromStore($participant->toStore());

		$this->assertSame($language, $stored->getLanguage());
		$this->assertSame($language, $stored->toJson('private')['language']);
	}

	public function testLanguageIsOptional(): void {
		$participant = (new ProposalParticipantObject())->fromJson($this->participantJson());

		$this->assertNull($participant->getLanguage());
	}

	public function testLanguageIsNotPublic(): void {
		$participant = (new ProposalParticipantObject())->fromJson($this->participantJson(['language' => 'de']));

		$this->assertArrayNotHasKey('language', $participant->toJson('public'));
	}

	private function participantJson(array $data = []): array {
		return [
			'@type' => 'MeetingProposalParticipant',
			'id' => 1,
			'name' => 'Alice',
			'address' => 'alice@example.com',
			'attendance' => 'R',
			'status' => 'P',
			'realm' => 'E',
			...$data,
		];
	}

}
