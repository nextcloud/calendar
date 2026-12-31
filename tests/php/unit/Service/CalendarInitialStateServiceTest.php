<?php

declare(strict_types=1);
/**
 * SPDX-FileCopyrightText: 2024 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Calendar\Service;

use ChristophWurst\Nextcloud\Testing\TestCase;
use NCU\Calendar\OnlineMeeting\IExistingMeetingProvider;
use NCU\Calendar\OnlineMeeting\IMeetingPresetProvider;
use NCU\Calendar\OnlineMeeting\IOnlineMeetingProvider;
use NCU\Calendar\OnlineMeeting\MeetingPreset;
use NCU\Calendar\OnlineMeeting\MeetingVisibility;
use OC\App\CompareVersion;
use OCA\Calendar\Db\AppointmentConfig;
use OCA\Calendar\Service\Appointments\AppointmentConfigService;
use OCA\NotifyPush\Queue\IQueue;
use OCP\App\IAppManager;
use OCP\AppFramework\Services\IInitialState;
use OCP\Calendar\Resource\IBackend as IResourceBackend;
use OCP\Calendar\Resource\IManager as IResourceManager;
use OCP\Calendar\Room\IBackend as IRoomBackend;
use OCP\Calendar\Room\IManager as IRoomManager;
use OCP\IAppConfig;
use OCP\IConfig;
use OCP\IGroupManager;
use OCP\IUser;
use OCP\IUserManager;
use PHPUnit\Framework\MockObject\MockObject;

class CalendarInitialStateServiceTest extends TestCase {

	/** @var string */
	private $appName;

	/** @var IAppManager|MockObject */
	private $appManager;

	/** @var IConfig|MockObject */
	private $config;

	/** @var AppointmentConfigService|MockObject */
	private $appointmentContfigService;

	/** @var IInitialState|MockObject */
	private $initialStateService;

	/** @var string */
	private $userId;

	/** @var CalendarInitialStateService */
	private $service;

	/** @var CompareVersion|MockObject */
	private $compareVersion;

	private IAppConfig&MockObject $appConfig;
	private IResourceManager&MockObject $resourceManager;
	private IRoomManager&MockObject $roomManager;

	/** @var (IQueue&MockObject)|null */
	private $queue = null;

	private IGroupManager&MockObject $groupManager;
	private IUserManager&MockObject $userManager;
	private ConferenceService&MockObject $conferenceService;

	protected function setUp(): void {
		$this->appName = 'calendar';
		$this->appManager = $this->createMock(IAppManager::class);
		$this->config = $this->createMock(IConfig::class);
		$this->appConfig = $this->createMock(IAppConfig::class);
		$this->appointmentContfigService = $this->createMock(AppointmentConfigService::class);
		$this->initialStateService = $this->createMock(IInitialState::class);
		$this->compareVersion = $this->createMock(CompareVersion::class);
		$this->userId = 'user123';
		$this->resourceManager = $this->createMock(IResourceManager::class);
		$this->roomManager = $this->createMock(IRoomManager::class);

		if (interface_exists(IQueue::class)) {
			$this->queue = $this->createMock(IQueue::class);
		}
		$this->groupManager = $this->createMock(IGroupManager::class);
		$this->userManager = $this->createMock(IUserManager::class);
		$this->conferenceService = $this->createMock(ConferenceService::class);

		$user = $this->createMock(IUser::class);
		$this->userManager->method('get')
			->willReturn($user);
		$this->groupManager->method('getUserGroupIds')
			->with($user)
			->willReturn([]);
	}

	public function testRun(): void {
		$this->service = new CalendarInitialStateService(
			$this->appName,
			$this->initialStateService,
			$this->appManager,
			$this->config,
			$this->appConfig,
			$this->appointmentContfigService,
			$this->compareVersion,
			$this->userId,
			$this->resourceManager,
			$this->roomManager,
			$this->queue,
			$this->groupManager,
			$this->userManager,
			$this->conferenceService,
		);
		$this->config->expects(self::exactly(18))
			->method('getAppValue')
			->willReturnMap([
				['calendar', 'eventLimit', 'yes', 'defaultEventLimit'],
				['calendar', 'currentView', 'dayGridMonth', 'defaultCurrentView'],
				['calendar', 'showWeekends', 'yes', 'defaultShowWeekends'],
				['calendar', 'showWeekNr', 'no', 'defaultShowWeekNr'],
				['calendar', 'skipPopover', 'no', 'defaultSkipPopover'],
				['calendar', 'timezone', 'automatic', 'defaultTimezone'],
				['calendar', 'slotDuration', '00:30:00', 'defaultSlotDuration'],
				['calendar', 'showTasks', 'yes', 'defaultShowTasks'],
				['calendar', 'tasksSidebar', 'yes', 'defaultTasksSidebar'],
				['calendar', 'installed_version', '', '1.0.0'],
				['calendar', 'hideEventExport', 'no', 'yes'],
				['calendar', 'disableAppointments', 'no', 'no'],
				['calendar', 'forceEventAlarmType', '', 'forceEventAlarmType'],
				['dav', 'allow_calendar_link_subscriptions', 'yes', 'no'],
				['calendar', 'showResources', 'yes', 'yes'],
				['calendar', 'publicCalendars', ''],
				['spreed', 'start_conversations', '[]', '[]'],
				['spreed', 'allowed_groups', '[]', '[]'],
			]);
		$this->config->expects(self::exactly(15))
			->method('getUserValue')
			->willReturnMap([
				['user123', 'calendar', 'eventLimit', 'defaultEventLimit', 'yes'],
				['user123', 'calendar', 'firstRun', 'yes', 'yes'],
				['user123', 'calendar', 'currentView', 'defaultCurrentView', 'timeGridWeek'],
				['user123', 'calendar', 'showWeekends', 'defaultShowWeekends', 'yes'],
				['user123', 'calendar', 'showWeekNr', 'defaultShowWeekNr', 'yes'],
				['user123', 'calendar', 'skipPopover', 'defaultSkipPopover', 'yes'],
				['user123', 'calendar', 'timezone', 'defaultTimezone', 'Europe/Berlin'],
				['user123', 'dav', 'attachmentsFolder', '/Calendar', '/Calendar'],
				['user123', 'calendar', 'slotDuration', 'defaultSlotDuration', '00:15:00'],
				['user123', 'calendar', 'defaultReminderPartDay', 'none', '-900'],
				['user123', 'calendar', 'defaultReminderFullDay', 'none', '32400'],
				['user123', 'calendar', 'showTasks', 'defaultShowTasks', 'yes'],
				['user123', 'calendar', 'showCompletedTasks', 'yes', 'no'],
				['user123', 'calendar', 'showDeclined', 'yes', 'yes'],
				['user123', 'calendar', 'tasksSidebar', 'defaultTasksSidebar', 'yes'],
			]);
		$this->appConfig->expects(self::exactly(2))
			->method('getValueBool')
			->willReturnMap([
				['dav', 'enableCalendarFederation', true, false, true],
				['files_sharing', 'outgoing_server2server_share_enabled', true, false, true],
			]);
		$this->appManager->expects(self::exactly(3))
			->method('isEnabledForUser')
			->willReturnMap([
				['spreed', null, true],
				['tasks', null, true],
				['circles', null, false],
			]);
		$this->appManager->expects(self::exactly(2))
			->method('getAppVersion')
			->willReturnMap([
				['spreed', true, '12.0.0'],
				['circles', true, '22.0.0'],
			]);
		$this->appointmentContfigService->expects(self::once())
			->method('getAllAppointmentConfigurations')
			->with($this->userId)
			->willReturn([new AppointmentConfig()]);
		$this->resourceManager->expects(self::once())
			->method('getBackends')
			->willReturn([$this->createMock(IResourceBackend::class)]);
		$this->roomManager->expects(self::never())
			->method('getBackends');
		$this->initialStateService->expects(self::exactly(30))
			->method('provideInitialState')
			->willReturnMap([
				['app_version', '1.0.0'],
				['event_limit', true],
				['first_run', true],
				['initial_view', 'timeGridWeek'],
				['show_weekends', true],
				['show_week_numbers', true],
				['skip_popover', true],
				['talk_enabled', true],
				['talk_api_version', 'v4'],
				['timezone', 'Europe/Berlin'],
				['attachments_folder', '/Calendar'],
				['slot_duration', '00:15:00'],
				['default_reminder_part_day', '-900'],
				['default_reminder_full_day', '32400'],
				['show_tasks', false],
				['show_completed_tasks', false],
				['show_declined', true],
				['tasks_sidebar', true],
				['tasks_enabled', true],
				['hide_event_export', true],
				['force_event_alarm_type', null],
				['appointmentConfigs', [new AppointmentConfig()]],
				['disable_appointments', false],
				['can_subscribe_link', false],
				['show_resources', true],
				['isCirclesEnabled', false],
				['publicCalendars', null],
				['calendar_federation_enabled', true],
				['resource_booking_enabled', true],
				['has_notify_push', $this->queue !== null],
			]);

		$this->service->run();
	}

	public function testConferenceProviders(): void {
		if (!interface_exists(IOnlineMeetingProvider::class)) {
			$this->markTestSkipped('OnlineMeeting providers need Nextcloud 36');
		}

		$this->service = new CalendarInitialStateService(
			$this->appName,
			$this->initialStateService,
			$this->appManager,
			$this->config,
			$this->appConfig,
			$this->appointmentContfigService,
			$this->compareVersion,
			$this->userId,
			$this->resourceManager,
			$this->roomManager,
			$this->queue,
			$this->groupManager,
			$this->userManager,
			$this->conferenceService,
		);
		$this->config->method('getAppValue')->willReturnArgument(2);
		$this->config->method('getUserValue')->willReturnArgument(3);
		$provider = $this->createMock(IOnlineMeetingProvider::class);
		$provider->method('getId')->willReturn('cms');
		$provider->method('getName')->willReturn('Cisco Meeting Server');
		$provider->method('getIconUrl')->willReturn('https://cloud.example.com/icon.svg');
		$meetingProvider = $this->createMock(IExistingMeetingProvider::class);
		$meetingProvider->method('getId')->willReturn('meet');
		$meetingProvider->method('getName')->willReturn('Meet');
		$meetingProvider->method('getIconUrl')->willReturn('');
		$presetProvider = $this->createMock(IMeetingPresetProvider::class);
		$presetProvider->method('getId')->willReturn('zoom');
		$presetProvider->method('getName')->willReturn('Zoom');
		$presetProvider->method('getIconUrl')->willReturn('');
		$presetProvider->method('getPresets')->willReturn([new MeetingPreset('meeting', 'Meeting'), new MeetingPreset('webinar', 'Webinar', 'Only hosts present', MeetingVisibility::PRIVATE)]);
		$this->conferenceService->method('getProviders')->willReturn(['cms' => $provider, 'meet' => $meetingProvider, 'zoom' => $presetProvider]);
		$closure = null;
		$this->initialStateService->expects(self::once())
			->method('provideLazyInitialState')
			->with('conference_providers', self::isInstanceOf(\Closure::class))
			->willReturnCallback(function (string $key, \Closure $c) use (&$closure): void {
				$closure = $c;
			});

		$this->service->runForEditor();

		self::assertSame([
			['id' => 'cms', 'name' => 'Cisco Meeting Server', 'iconUrl' => 'https://cloud.example.com/icon.svg', 'hasExistingMeetings' => false, 'presets' => []],
			['id' => 'meet', 'name' => 'Meet', 'iconUrl' => '', 'hasExistingMeetings' => true, 'presets' => []],
			['id' => 'zoom', 'name' => 'Zoom', 'iconUrl' => '', 'hasExistingMeetings' => false, 'presets' => [
				['id' => 'meeting', 'name' => 'Meeting', 'description' => '', 'visibility' => null],
				['id' => 'webinar', 'name' => 'Webinar', 'description' => 'Only hosts present', 'visibility' => 'private'],
			]],
		], $closure());
	}

	public function testRunAnonymously(): void {
		$this->service = new CalendarInitialStateService(
			$this->appName,
			$this->initialStateService,
			$this->appManager,
			$this->config,
			$this->appConfig,
			$this->appointmentContfigService,
			$this->compareVersion,
			null,
			$this->resourceManager,
			$this->roomManager,
			$this->queue,
			$this->groupManager,
			$this->userManager,
			$this->conferenceService,
		);
		$this->config->expects(self::exactly(16))
			->method('getAppValue')
			->willReturnMap([
				['calendar', 'eventLimit', 'yes', 'defaultEventLimit'],
				['calendar', 'currentView', 'dayGridMonth', 'defaultCurrentView'],
				['calendar', 'showWeekends', 'yes', 'defaultShowWeekends'],
				['calendar', 'showWeekNr', 'no', 'defaultShowWeekNr'],
				['calendar', 'skipPopover', 'no', 'defaultSkipPopover'],
				['calendar', 'timezone', 'automatic', 'defaultTimezone'],
				['calendar', 'slotDuration', '00:30:00', 'defaultSlotDuration'],
				['calendar', 'showTasks', 'yes', 'defaultShowTasks'],
				['calendar', 'tasksSidebar', 'yes', 'defaulttasksSidebar'],
				['calendar', 'installed_version', '', '1.0.0'],
				['calendar', 'hideEventExport', 'no', 'yes'],
				['calendar', 'disableAppointments', 'no', 'no'],
				['calendar', 'forceEventAlarmType', '', 'forceEventAlarmType'],
				['dav', 'allow_calendar_link_subscriptions', 'yes', 'no'],
				['calendar', 'showResources', 'yes', 'yes'],
				['calendar', 'publicCalendars', ''],
			]);
		$this->appConfig->expects(self::exactly(2))
			->method('getValueBool')
			->willReturnMap([
				['dav', 'enableCalendarFederation', true, false, false],
				['files_sharing', 'outgoing_server2server_share_enabled', true, false, false],
			]);
		$this->config->expects(self::exactly(15))
			->method('getUserValue')
			->willReturnMap([
				[null, 'calendar', 'eventLimit', 'defaultEventLimit', 'yes'],
				[null, 'calendar', 'firstRun', 'yes', 'yes'],
				[null, 'calendar', 'currentView', 'defaultCurrentView', 'timeGridWeek'],
				[null, 'calendar', 'showWeekends', 'defaultShowWeekends', 'yes'],
				[null, 'calendar', 'showWeekNr', 'defaultShowWeekNr', 'yes'],
				[null, 'calendar', 'skipPopover', 'defaultSkipPopover', 'yes'],
				[null, 'calendar', 'timezone', 'defaultTimezone', 'Europe/Berlin'],
				[null, 'dav', 'attachmentsFolder', '/Calendar', '/Calendar'],
				[null, 'calendar', 'slotDuration', 'defaultSlotDuration', '00:15:00'],
				[null, 'calendar', 'defaultReminderPartDay', 'none', '-900'],
				[null, 'calendar', 'defaultReminderFullDay', 'none', '32400'],
				[null, 'calendar', 'showTasks', 'defaultShowTasks', '00:15:00'],
				[null, 'calendar', 'showCompletedTasks', 'yes', 'yes'],
				[null, 'calendar', 'tasksSidebar', 'defaultTasksSidebar', 'yes'],
			]);
		$this->appManager->expects(self::exactly(2))
			->method('isEnabledForUser')
			->willReturnMap([
				['tasks', null, true],
				['circles', null, false],
			]);
		$this->appManager->expects(self::exactly(2))
			->method('getAppVersion')
			->willReturnMap([
				['spreed', true, '12.0.0'],
				['circles', true, '22.0.0'],
			]);
		$this->resourceManager->expects(self::once())
			->method('getBackends')
			->willReturn([]);
		$this->roomManager->expects(self::once())
			->method('getBackends')
			->willReturn([]);
		$this->initialStateService->expects(self::exactly(29))
			->method('provideInitialState')
			->willReturnMap([
				['app_version', '1.0.0'],
				['event_limit', true],
				['first_run', true],
				['initial_view', 'timeGridWeek'],
				['show_weekends', true],
				['show_week_numbers', true],
				['skip_popover', true],
				['talk_enabled', false],
				['talk_api_version', 'v4'],
				['timezone', 'Europe/Berlin'],
				['attachments_folder', '/Calendar'],
				['slot_duration', '00:15:00'],
				['default_reminder_part_day', '-900'],
				['default_reminder_full_day', '32400'],
				['show_tasks', false],
				['show_completed_tasks', true],
				['show_declined', false],
				['tasks_sidebar', false],
				['tasks_enabled', true],
				['hide_event_export', true],
				['force_event_alarm_type', null],
				['disable_appointments', false],
				['can_subscribe_link', false],
				['show_resources', true],
				['isCirclesEnabled', false],
				['publicCalendars', null],
				['calendar_federation_enabled', false],
				['resource_booking_enabled', false],
				['has_notify_push', $this->queue !== null],
			]);

		$this->service->run();
	}

	/**
	 * @dataProvider viewFixDataProvider
	 *
	 * @param string $savedView
	 * @param string $expectedView
	 */
	public function testIndexViewFix(string $savedView, string $expectedView): void {
		$this->service = new CalendarInitialStateService(
			$this->appName,
			$this->initialStateService,
			$this->appManager,
			$this->config,
			$this->appConfig,
			$this->appointmentContfigService,
			$this->compareVersion,
			$this->userId,
			$this->resourceManager,
			$this->roomManager,
			$this->queue,
			$this->groupManager,
			$this->userManager,
			$this->conferenceService,
		);
		$this->config->expects(self::exactly(18))
			->method('getAppValue')
			->willReturnMap([
				['calendar', 'eventLimit', 'yes', 'defaultEventLimit'],
				['calendar', 'currentView', 'dayGridMonth', 'defaultCurrentView'],
				['calendar', 'showWeekends', 'yes', 'defaultShowWeekends'],
				['calendar', 'showWeekNr', 'no', 'defaultShowWeekNr'],
				['calendar', 'skipPopover', 'no', 'defaultSkipPopover'],
				['calendar', 'timezone', 'automatic', 'defaultTimezone'],
				['calendar', 'slotDuration', '00:30:00', 'defaultSlotDuration'],
				['calendar', 'showTasks', 'yes', 'defaultShowTasks'],
				['calendar', 'tasksSidebar', 'yes', 'defaulttasksSidebar'],
				['calendar', 'installed_version', '', '1.0.0'],
				['calendar', 'hideEventExport', 'no', 'yes'],
				['calendar', 'disableAppointments', 'no', 'no'],
				['calendar', 'forceEventAlarmType', '', 'forceEventAlarmType'],
				['dav', 'allow_calendar_link_subscriptions', 'yes', 'no'],
				['calendar', 'showResources', 'yes', 'yes'],
				['calendar', 'publicCalendars', ''],
				['spreed', 'start_conversations', '[]', '[]'],
				['spreed', 'allowed_groups', '[]', '[]'],
			]);
		$this->config->expects(self::exactly(15))
			->method('getUserValue')
			->willReturnMap([
				['user123', 'calendar', 'eventLimit', 'defaultEventLimit', 'yes'],
				['user123', 'calendar', 'firstRun', 'yes', 'yes'],
				['user123', 'calendar', 'currentView', 'defaultCurrentView', $savedView],
				['user123', 'calendar', 'showWeekends', 'defaultShowWeekends', 'yes'],
				['user123', 'calendar', 'showWeekNr', 'defaultShowWeekNr', 'yes'],
				['user123', 'calendar', 'skipPopover', 'defaultSkipPopover', 'yes'],
				['user123', 'calendar', 'timezone', 'defaultTimezone', 'Europe/Berlin'],
				['user123', 'dav', 'attachmentsFolder', '/Calendar', '/Calendar'],
				['user123', 'calendar', 'slotDuration', 'defaultSlotDuration', '00:15:00'],
				['user123', 'calendar', 'defaultReminderPartDay', 'none', '-900'],
				['user123', 'calendar', 'defaultReminderFullDay', 'none', '32400'],
				['user123', 'calendar', 'showTasks', 'defaultShowTasks', 'yes'],
				['user123', 'calendar', 'showCompletedTasks', 'yes', 'yes'],
				['user123', 'calendar', 'showDeclined', 'yes', 'yes'],
				['user123', 'calendar', 'tasksSidebar', 'defaultTasksSidebar', 'yes'],
			]);
		$this->appConfig->expects(self::exactly(2))
			->method('getValueBool')
			->willReturnMap([
				['dav', 'enableCalendarFederation', true, false, true],
				['files_sharing', 'outgoing_server2server_share_enabled', true, false, true],
			]);
		$this->appManager->expects(self::exactly(3))
			->method('isEnabledForUser')
			->willReturnMap([
				['spreed', null, false],
				['tasks', null, false],
				['circles', null, false],
			]);
		$this->appManager->expects(self::exactly(2))
			->method('getAppVersion')
			->willReturnMap([
				['spreed', true, '11.3.0'],
				['circles', true, '22.0.0'],
			]);
		$this->appointmentContfigService->expects(self::once())
			->method('getAllAppointmentConfigurations')
			->with($this->userId)
			->willReturn([new AppointmentConfig()]);
		$this->resourceManager->expects(self::once())
			->method('getBackends')
			->willReturn([]);
		$this->roomManager->expects(self::once())
			->method('getBackends')
			->willReturn([$this->createMock(IRoomBackend::class)]);
		$this->initialStateService->expects(self::exactly(30))
			->method('provideInitialState')
			->willReturnMap([
				['app_version', '1.0.0'],
				['event_limit', true],
				['first_run', true],
				['initial_view', $expectedView],
				['show_weekends', true],
				['show_week_numbers', true],
				['skip_popover', true],
				['talk_enabled', false],
				['talk_api_version', 'v1'],
				['timezone', 'Europe/Berlin'],
				['attachments_folder', '/Calendar'],
				['slot_duration', '00:15:00'],
				['default_reminder_part_day', '-900'],
				['default_reminder_full_day', '32400'],
				['show_tasks', false],
				['show_completed_tasks', true],
				['show_declined', true],
				['tasks_sidebar', false],
				['tasks_enabled', false],
				['hide_event_export', true],
				['force_event_alarm_type', null],
				['appointmentConfigs', [new AppointmentConfig()]],
				['disable_appointments', false],
				['can_subscribe_link', false],
				['show_resources', true],
				['isCirclesEnabled', false],
				['publicCalendars', null],
				['calendar_federation_enabled', true],
				['resource_booking_enabled', true],
				['has_notify_push', $this->queue !== null],
			]);

		$this->service->run();

	}

	/**
	 * @return array
	 */
	public function viewFixDataProvider(): array {
		return [
			['agendaDay', 'timeGridDay'],
			['timeGridDay', 'timeGridDay'],
			['agendaWeek', 'timeGridWeek'],
			['timeGridWeek', 'timeGridWeek'],
			['month', 'dayGridMonth'],
			['dayGridMonth', 'dayGridMonth'],
		];
	}
}
