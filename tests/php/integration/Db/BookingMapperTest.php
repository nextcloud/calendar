<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2019 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Calendar\Tests\Integration\Db;

use ChristophWurst\Nextcloud\Testing\DatabaseTransaction;
use ChristophWurst\Nextcloud\Testing\TestCase;
use OCA\Calendar\Db\Booking;
use OCA\Calendar\Db\BookingMapper;
use OCP\AppFramework\Db\DoesNotExistException;
use OCP\AppFramework\Utility\ITimeFactory;
use OCP\IDBConnection;
use OCP\Server;

class BookingMapperTest extends TestCase {
	use DatabaseTransaction;

	/** @var IDBConnection */
	private $db;

	/** @var ITimeFactory */
	private $time;

	/** @var BookingMapper */
	private $mapper;

	protected function setUp(): void {
		parent::setUp();

		$this->db = Server::get(IDBConnection::class);
		$this->time = $this->createConfiguredMock(ITimeFactory::class, [
			'getTime' => 1635721200
		]);
		$this->mapper = new BookingMapper(
			$this->db,
			$this->time
		);

		$qb = $this->db->getQueryBuilder();

		$delete = $qb->delete($this->mapper->getTableName());
		$delete->executeStatement();
	}

	public function testFindById(): void {
		$booking = $this->mapper->insert($this->createBooking('tokenById', 'test@test.com', 1635724800));

		$found = $this->mapper->findById($booking->getId());

		$this->assertEquals('tokenById', $found->getToken());
	}

	public function testFindByIdNotFound(): void {
		$this->expectException(DoesNotExistException::class);
		$this->mapper->findById(-1);
	}

	public function testTallyByEmail(): void {
		// upcoming, matching email in a different case
		$this->mapper->insert($this->createBooking('upcoming1', 'Test@Test.com', 1635724800));
		$this->mapper->insert($this->createBooking('upcoming2', 'test@test.com', 1635728400));
		// already ended
		$this->mapper->insert($this->createBooking('ended', 'test@test.com', 1635717600));
		// other email
		$this->mapper->insert($this->createBooking('other', 'other@test.com', 1635724800));
		// other appointment config
		$otherConfig = $this->createBooking('otherConfig', 'test@test.com', 1635724800);
		$otherConfig->setApptConfigId(2);
		$this->mapper->insert($otherConfig);

		$this->assertEquals(2, $this->mapper->tallyByEmail(1, 'TEST@test.com'));
	}

	public function testDeleteOutdated(): void {
		$ended = $this->mapper->insert($this->createBooking('ended', 'test@test.com', 1635717600));
		$upcoming = $this->mapper->insert($this->createBooking('upcoming', 'test@test.com', 1635724800));

		$row = $this->mapper->deleteOutdated();

		$this->assertEquals(1, $row);
		$this->assertEquals('upcoming', $this->mapper->findById($upcoming->getId())->getToken());
		$this->expectException(DoesNotExistException::class);
		$this->mapper->findById($ended->getId());
	}

	private function createBooking(string $token, string $email, int $end): Booking {
		$booking = new Booking();
		$booking->setApptConfigId(1);
		$booking->setCreatedAt($this->time->getTime());
		$booking->setToken($token);
		$booking->setDisplayName('Test');
		$booking->setStart($end - 3600);
		$booking->setEnd($end);
		$booking->setEmail($email);
		$booking->setTimezone('Europe/Berlin');
		return $booking;
	}
}
