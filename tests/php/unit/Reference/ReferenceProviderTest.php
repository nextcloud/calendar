<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Calendar\Reference;

use ChristophWurst\Nextcloud\Testing\TestCase;
use OCP\IL10N;
use OCP\IURLGenerator;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\MockObject\MockObject;

class ReferenceProviderTest extends TestCase {
	private IURLGenerator&MockObject $urlGenerator;
	private ReferenceProvider $provider;

	protected function setUp(): void {
		parent::setUp();

		$this->urlGenerator = $this->createMock(IURLGenerator::class);
		$this->urlGenerator->method('getAbsoluteURL')
			->willReturnCallback(static fn (string $url): string => 'https://nextcloud.example.com' . $url);
		$this->urlGenerator->method('getWebroot')
			->willReturn('');

		$this->provider = new ReferenceProvider(
			$this->createMock(IL10N::class),
			$this->urlGenerator,
		);
	}

	public static function privateLinkProvider(): array {
		return [
			'owned calendar' => ['https://nextcloud.example.com/remote.php/dav/calendars/admin/personal/', '/remote.php/dav/calendars/admin/personal/'],
			'shared calendar' => ['https://nextcloud.example.com/remote.php/dav/calendars/bob/personal_shared_by_admin/', '/remote.php/dav/calendars/bob/personal_shared_by_admin/'],
			'encoded user id' => ['https://nextcloud.example.com/remote.php/dav/calendars/jane%40example.com/team/', '/remote.php/dav/calendars/jane%40example.com/team/'],
			'user id with dot' => ['https://nextcloud.example.com/remote.php/dav/calendars/jane.doe/personal/', '/remote.php/dav/calendars/jane.doe/personal/'],
		];
	}

	#[DataProvider('privateLinkProvider')]
	public function testResolvePrivateLink(string $link, string $expectedUrl): void {
		$reference = $this->provider->resolveReference($link);

		$this->assertNotNull($reference);
		$this->assertSame('calendar_widget', $reference->getRichObjectType());
		$this->assertSame($expectedUrl, $reference->getRichObject()['url']);
		$this->assertFalse($reference->getRichObject()['isPublic']);
	}

	public static function nonMatchingLinkProvider(): array {
		return [
			'calendar home' => ['https://nextcloud.example.com/remote.php/dav/calendars/admin/'],
			'calendar object' => ['https://nextcloud.example.com/remote.php/dav/calendars/admin/personal/event.ics'],
			'query string' => ['https://nextcloud.example.com/remote.php/dav/calendars/admin/personal?x=1/'],
			'other host' => ['https://other.example.com/remote.php/dav/calendars/admin/personal/'],
		];
	}

	#[DataProvider('nonMatchingLinkProvider')]
	public function testDoesNotMatchOtherLinks(string $link): void {
		$matches = $this->provider->matchReference($link);

		$this->assertFalse($matches);
	}
}
