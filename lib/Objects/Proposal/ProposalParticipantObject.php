<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2025 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Calendar\Objects\Proposal;

use OCA\Calendar\Db\ProposalParticipantEntry;

class ProposalParticipantObject {

	private ?int $id = null;
	private ?string $name = null;
	private ?string $address = null;
	private ?string $language = null;
	private ?string $token = null;
	private ProposalParticipantAttendance $attendance;
	private ProposalParticipantStatus $status;
	private ProposalParticipantRealm $realm;

	public function toJson(string $context): array {
		$data = [
			'@type' => 'MeetingProposalParticipant',
			'id' => $this->id,
			'name' => $this->name,
			'status' => $this->status->value,
			'attendance' => $this->attendance->value,
		];
		if ($context === 'private') {
			$data['address'] = $this->address;
			$data['language'] = $this->language;
			$data['realm'] = $this->realm->value;
			$data['token'] = $this->token;
		}
		return $data;
	}

	public function fromJson(array $data): self {
		if (isset($data['@type']) && $data['@type'] !== 'MeetingProposalParticipant') {
			throw new \InvalidArgumentException('Invalid type for Proposal Participant Object');
		}

		foreach ($data as $key => $value) {
			if (property_exists($this, $key)) {
				if ($key === 'attendance' && is_string($value)) {
					$this->attendance = ProposalParticipantAttendance::from($value);
				} elseif ($key === 'status' && is_string($value)) {
					$this->status = ProposalParticipantStatus::from($value);
				} elseif ($key === 'realm' && is_string($value)) {
					$this->realm = ProposalParticipantRealm::from($value);
				} else {
					$this->{$key} = $value;
				}
			}
		}
		return $this;
	}

	public function toStore(): ProposalParticipantEntry {
		$entry = new ProposalParticipantEntry();
		$entry->setId($this->id);
		$entry->setName($this->name);
		$entry->setAddress($this->address);
		$entry->setLanguage($this->language);
		$entry->setAttendance($this->attendance->value);
		$entry->setStatus($this->status->value);
		$entry->setRealm($this->realm->value);
		$entry->setToken($this->token);
		return $entry;
	}

	public function fromStore(ProposalParticipantEntry $entry): void {
		$this->id = $entry->getId();
		$this->name = $entry->getName();
		$this->address = $entry->getAddress();
		$this->language = $entry->getLanguage();
		$this->attendance = $entry->getAttendance() ? ProposalParticipantAttendance::from($entry->getAttendance()) : ProposalParticipantAttendance::Required;
		$this->status = $entry->getStatus() ? ProposalParticipantStatus::from($entry->getStatus()) : ProposalParticipantStatus::Pending;
		$this->realm = $entry->getRealm() ? ProposalParticipantRealm::from($entry->getRealm()) : ProposalParticipantRealm::Internal;
		$this->token = $entry->getToken();
	}

	public function getId(): ?int {
		return $this->id;
	}

	public function setId(?int $value): void {
		$this->id = $value;
	}

	public function getName(): ?string {
		return $this->name;
	}

	public function setName(string $value): void {
		$this->name = $value;
	}

	public function getAddress(): ?string {
		return $this->address;
	}

	public function setAddress(string $value): void {
		$this->address = $value;
	}

	public function getLanguage(): ?string {
		return $this->language;
	}

	public function setLanguage(?string $value): void {
		$this->language = $value;
	}

	public function getAttendance(): ProposalParticipantAttendance {
		return $this->attendance;
	}

	public function setAttendance(ProposalParticipantAttendance $value): void {
		$this->attendance = $value;
	}

	public function getStatus(): ProposalParticipantStatus {
		return $this->status;
	}

	public function setStatus(ProposalParticipantStatus $value): void {
		$this->status = $value;
	}

	public function getRealm(): ProposalParticipantRealm {
		return $this->realm;
	}

	public function setRealm(ProposalParticipantRealm $value): void {
		$this->realm = $value;
	}

	public function getToken(): ?string {
		return $this->token;
	}

	public function setToken(string $value): void {
		$this->token = $value;
	}

}
