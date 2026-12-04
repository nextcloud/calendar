<?php

declare(strict_types=1);
/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Calendar\Tests\Unit\Service\Appointments;

use ChristophWurst\Nextcloud\Testing\TestCase;
use OCA\Calendar\Service\Appointments\BookingGuard;
use OCP\AppFramework\Utility\ITimeFactory;
use OCP\Security\ICrypto;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\MockObject\MockObject;

class BookingGuardTest extends TestCase {
	private ICrypto&MockObject $crypto;
	private ITimeFactory&MockObject $timeFactory;
	private BookingGuard $guard;

	protected function setUp(): void {
		parent::setUp();

		$this->crypto = $this->createMock(ICrypto::class);
		$this->crypto->method('calculateHMAC')
			->willReturnCallback(static fn (string $message) => hash_hmac('sha512', $message, 'secret', true));
		$this->timeFactory = $this->createMock(ITimeFactory::class);
		$this->guard = new BookingGuard($this->crypto, $this->timeFactory);
	}

	private function issueAt(int $time, string $configToken = 'config'): string {
		$this->timeFactory->method('getTime')
			->willReturnOnConsecutiveCalls($time, $time + BookingGuard::MIN_FILL_TIME);
		return $this->guard->issue($configToken);
	}

	public function testValidAfterMinimumFillTime(): void {
		$token = $this->issueAt(1000);

		self::assertTrue($this->guard->isValid('config', $token));
	}

	public function testRejectsSubmissionThatIsTooFast(): void {
		$this->timeFactory->method('getTime')
			->willReturnOnConsecutiveCalls(1000, 1000 + BookingGuard::MIN_FILL_TIME - 1);
		$token = $this->guard->issue('config');

		self::assertFalse($this->guard->isValid('config', $token));
	}

	public function testRejectsExpiredToken(): void {
		$this->timeFactory->method('getTime')
			->willReturnOnConsecutiveCalls(1000, 1000 + BookingGuard::MAX_AGE + 1);
		$token = $this->guard->issue('config');

		self::assertFalse($this->guard->isValid('config', $token));
	}

	public function testRejectsTokenOfOtherAppointmentConfig(): void {
		$token = $this->issueAt(1000, 'other-config');

		self::assertFalse($this->guard->isValid('config', $token));
	}

	public function testRejectsTamperedTimestamp(): void {
		$token = $this->issueAt(1000);
		[, $signature] = explode('.', $token, 2);

		self::assertFalse($this->guard->isValid('config', '900.' . $signature));
	}

	public static function malformedTokenProvider(): array {
		return [
			'empty' => [''],
			'no signature' => ['1000'],
			'non numeric time' => ['abc.def'],
		];
	}

	#[DataProvider('malformedTokenProvider')]
	public function testRejectsMalformedToken(string $token): void {
		$this->timeFactory->method('getTime')
			->willReturn(5000);

		self::assertFalse($this->guard->isValid('config', $token));
	}
}
