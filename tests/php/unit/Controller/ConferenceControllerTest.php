<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Calendar\Controller;

use ChristophWurst\Nextcloud\Testing\TestCase;
use NCU\Calendar\Conference\Conference;
use NCU\Calendar\Conference\ConferenceDetails;
use NCU\Calendar\Conference\ConferenceFeature;
use NCU\Calendar\Conference\ConferenceLink;
use NCU\Calendar\Conference\Exceptions\ConferenceException;
use NCU\Calendar\Conference\IConferenceProvider;
use OCA\Calendar\Service\ConferenceService;
use OCP\AppFramework\Http;
use OCP\IRequest;
use OCP\IUser;
use OCP\IUserSession;
use PHPUnit\Framework\MockObject\MockObject;

class ConferenceControllerTest extends TestCase {
	private IUser&MockObject $user;
	private IConferenceProvider&MockObject $provider;
	private ConferenceController $controller;

	protected function setUp(): void {
		parent::setUp();

		if (!interface_exists(IConferenceProvider::class)) {
			$this->markTestSkipped('Conference providers need Nextcloud 36');
		}

		$this->user = $this->createMock(IUser::class);
		$userSession = $this->createMock(IUserSession::class);
		$userSession->method('getUser')->willReturn($this->user);
		$this->provider = $this->createMock(IConferenceProvider::class);
		$this->provider->method('getId')->willReturn('cms');
		$this->provider->method('getName')->willReturn('Cisco Meeting Server');
		$conferenceService = $this->createMock(ConferenceService::class);
		$conferenceService->method('getProviders')->with($this->user)->willReturn(['cms' => $this->provider]);

		$this->controller = new ConferenceController($this->createMock(IRequest::class), $userSession, $conferenceService);
	}

	public function testProviders(): void {
		$this->assertSame([['id' => 'cms', 'name' => 'Cisco Meeting Server']], $this->controller->providers()->getData());
	}

	public function testCreateWithUnknownProvider(): void {
		$this->provider->expects($this->never())->method('createConference');

		$this->assertSame(Http::STATUS_NOT_FOUND, $this->controller->create('talk', 'Weekly sync')->getStatus());
	}

	public function testCreate(): void {
		$this->provider->expects($this->once())
			->method('createConference')
			->with($this->user, $this->callback(fn (ConferenceDetails $details): bool
				=> $details->title === 'Weekly sync'
				&& $details->start?->getTimestamp() === 1800000000
				&& $details->end === null))
			->willReturn(new Conference('a1b2', [
				new ConferenceLink('https://join.example.com/meeting/123', 'Cisco Meeting Server', [ConferenceFeature::AUDIO, ConferenceFeature::VIDEO]),
			]));

		$response = $this->controller->create('cms', 'Weekly sync', 1800000000);

		$this->assertSame([
			'providerId' => 'cms',
			'id' => 'a1b2',
			'links' => [[
				'uri' => 'https://join.example.com/meeting/123',
				'label' => 'Cisco Meeting Server',
				'features' => ['AUDIO', 'VIDEO'],
			]],
		], $response->getData());
	}

	public function testCreateReturnsTheProviderHint(): void {
		$this->provider->method('createConference')->willThrowException(new ConferenceException('401', 'No account'));

		$response = $this->controller->create('cms', 'Weekly sync');

		$this->assertSame(Http::STATUS_BAD_GATEWAY, $response->getStatus());
		$this->assertSame(['error' => 'No account'], $response->getData());
	}
}
