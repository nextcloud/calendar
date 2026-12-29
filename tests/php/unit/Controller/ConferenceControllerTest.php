<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Calendar\Controller;

use ChristophWurst\Nextcloud\Testing\TestCase;
use NCU\Calendar\OnlineMeeting\Exceptions\OnlineMeetingException;
use NCU\Calendar\OnlineMeeting\ExistingMeeting;
use NCU\Calendar\OnlineMeeting\IExistingMeetingProvider;
use NCU\Calendar\OnlineMeeting\IMeetingPresetProvider;
use NCU\Calendar\OnlineMeeting\IOnlineMeetingProvider;
use NCU\Calendar\OnlineMeeting\JoinLink;
use NCU\Calendar\OnlineMeeting\MeetingDetails;
use NCU\Calendar\OnlineMeeting\MeetingFeature;
use NCU\Calendar\OnlineMeeting\MeetingPreset;
use NCU\Calendar\OnlineMeeting\OnlineMeeting;
use OCA\Calendar\Service\ConferenceService;
use OCP\AppFramework\Http;
use OCP\IRequest;
use OCP\IUser;
use OCP\IUserSession;
use PHPUnit\Framework\MockObject\MockObject;

class ConferenceControllerTest extends TestCase {
	private IUser&MockObject $user;
	private IOnlineMeetingProvider&MockObject $provider;
	private IExistingMeetingProvider&MockObject $meetingProvider;
	private IMeetingPresetProvider&MockObject $presetProvider;
	private ConferenceController $controller;

	protected function setUp(): void {
		parent::setUp();

		if (!interface_exists(IOnlineMeetingProvider::class)) {
			$this->markTestSkipped('OnlineMeeting providers need Nextcloud 36');
		}

		$this->user = $this->createMock(IUser::class);
		$userSession = $this->createMock(IUserSession::class);
		$userSession->method('getUser')->willReturn($this->user);
		$this->provider = $this->createMock(IOnlineMeetingProvider::class);
		$this->provider->method('getId')->willReturn('cms');
		$this->meetingProvider = $this->createMock(IExistingMeetingProvider::class);
		$this->meetingProvider->method('getId')->willReturn('meet');
		$conferenceService = $this->createMock(ConferenceService::class);
		$this->presetProvider = $this->createMock(IMeetingPresetProvider::class);
		$this->presetProvider->method('getId')->willReturn('zoom');
		$this->presetProvider->method('getPresets')->with($this->user)->willReturn([new MeetingPreset('meeting', 'Meeting'), new MeetingPreset('webinar', 'Webinar')]);
		$conferenceService->method('getProviders')->with($this->user)->willReturn(['cms' => $this->provider, 'meet' => $this->meetingProvider, 'zoom' => $this->presetProvider]);

		$this->controller = new ConferenceController($this->createMock(IRequest::class), $userSession, $conferenceService);
	}

	public function testCreateWithUnknownProvider(): void {
		$this->provider->expects($this->never())->method('createMeeting');

		$this->assertSame(Http::STATUS_NOT_FOUND, $this->controller->create('talk', 'Weekly sync')->getStatus());
	}

	public function testCreate(): void {
		$this->provider->expects($this->once())
			->method('createMeeting')
			->with($this->user, $this->callback(fn (MeetingDetails $details): bool
				=> $details->title === 'Weekly sync'
				&& $details->start?->getTimestamp() === 1800000000
				&& $details->end === null))
			->willReturn(new OnlineMeeting('a1b2', [
				new JoinLink('https://join.example.com/meeting/123', 'Cisco Meeting Server', [MeetingFeature::AUDIO, MeetingFeature::VIDEO]),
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

	public function testCreateWithPreset(): void {
		$this->presetProvider->expects($this->once())
			->method('createMeeting')
			->with($this->user, $this->callback(fn (MeetingDetails $details): bool => $details->preset === 'webinar'))
			->willReturn(new OnlineMeeting('a1b2', [new JoinLink('https://zoom.example.com/j/1')]));

		$this->assertSame(Http::STATUS_OK, $this->controller->create('zoom', 'Town hall', preset: 'webinar')->getStatus());
	}

	public function testCreateRefusesUnknownPreset(): void {
		$this->presetProvider->expects($this->never())->method('createMeeting');
		$this->provider->expects($this->never())->method('createMeeting');

		$this->assertSame(Http::STATUS_BAD_REQUEST, $this->controller->create('zoom', 'Town hall', preset: 'classified')->getStatus());
		$this->assertSame(Http::STATUS_BAD_REQUEST, $this->controller->create('cms', 'Town hall', preset: 'webinar')->getStatus());
	}

	public function testCreateReturnsTheProviderHint(): void {
		$this->provider->method('createMeeting')->willThrowException(new OnlineMeetingException('401', 'No account'));

		$response = $this->controller->create('cms', 'Weekly sync');

		$this->assertSame(Http::STATUS_BAD_GATEWAY, $response->getStatus());
		$this->assertSame(['error' => 'No account'], $response->getData());
	}

	public function testMeetingsNeedAnExistingMeetingProvider(): void {
		$this->assertSame(Http::STATUS_NOT_FOUND, $this->controller->meetings('cms')->getStatus());
		$this->assertSame(Http::STATUS_NOT_FOUND, $this->controller->link('cms', 'a1b2')->getStatus());
	}

	public function testMeetings(): void {
		$this->meetingProvider->method('getMeetings')->with($this->user)->willReturn([new ExistingMeeting('a1b2', 'Weekly sync')]);

		$this->assertSame([['id' => 'a1b2', 'name' => 'Weekly sync']], $this->controller->meetings('meet')->getData());
	}

	public function testMeetingsReturnTheProviderHint(): void {
		$this->meetingProvider->method('getMeetings')->willThrowException(new OnlineMeetingException('500', 'Try later'));

		$response = $this->controller->meetings('meet');

		$this->assertSame(Http::STATUS_BAD_GATEWAY, $response->getStatus());
		$this->assertSame(['error' => 'Try later'], $response->getData());
	}

	public function testLink(): void {
		$this->meetingProvider->expects($this->once())
			->method('getMeeting')
			->with($this->user, 'a1b2')
			->willReturn(new OnlineMeeting('a1b2', [
				new JoinLink('https://meet.example.com/abc', 'Meet', [MeetingFeature::VIDEO]),
			]));

		$this->assertSame([
			'providerId' => 'meet',
			'id' => 'a1b2',
			'links' => [['uri' => 'https://meet.example.com/abc', 'label' => 'Meet', 'features' => ['VIDEO']]],
		], $this->controller->link('meet', 'a1b2')->getData());
	}

	public function testLinkReturnsTheProviderHint(): void {
		$this->meetingProvider->method('getMeeting')->willThrowException(new OnlineMeetingException('404', 'Gone'));

		$response = $this->controller->link('meet', 'a1b2');

		$this->assertSame(Http::STATUS_BAD_GATEWAY, $response->getStatus());
		$this->assertSame(['error' => 'Gone'], $response->getData());
	}
}
