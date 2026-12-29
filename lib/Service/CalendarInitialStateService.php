<?php

declare(strict_types=1);
/**
 * SPDX-FileCopyrightText: 2024 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Calendar\Service;

use NCU\Calendar\OnlineMeeting\IExistingMeetingProvider;
use NCU\Calendar\OnlineMeeting\IMeetingPresetProvider;
use NCU\Calendar\OnlineMeeting\IOnlineMeetingProvider;
use NCU\Calendar\OnlineMeeting\MeetingPreset;
use OC\App\CompareVersion;
use OCA\Calendar\Service\Appointments\AppointmentConfigService;
use OCA\NotifyPush\Queue\IQueue;
use OCP\App\IAppManager;
use OCP\AppFramework\Services\IInitialState;
use OCP\Calendar\Resource\IManager as IResourceManager;
use OCP\Calendar\Room\IManager as IRoomManager;
use OCP\IAppConfig;
use OCP\IConfig;
use OCP\IGroupManager;
use OCP\IUserManager;
use function in_array;

class CalendarInitialStateService {

	private bool $editorStateProvided = false;

	public function __construct(
		private string $appName,
		private IInitialState $initialStateService,
		private IAppManager $appManager,
		private IConfig $config,
		private IAppConfig $appConfig,
		private AppointmentConfigService $appointmentConfigService,
		private CompareVersion $compareVersion,
		private ?string $userId,
		private IResourceManager $resourceManager,
		private IRoomManager $roomManager,
		private ?IQueue $queue,
		private IGroupManager $groupManager,
		private IUserManager $userManager,
		private ConferenceService $conferenceService,
	) {
	}

	public function run(): void {
		$this->runForEditor();

		$defaultEventLimit = $this->config->getAppValue($this->appName, 'eventLimit', 'yes');
		$defaultInitialView = $this->config->getAppValue($this->appName, 'currentView', 'dayGridMonth');
		$defaultShowWeekends = $this->config->getAppValue($this->appName, 'showWeekends', 'yes');
		$defaultWeekNumbers = $this->config->getAppValue($this->appName, 'showWeekNr', 'no');
		$defaultSkipPopover = $this->config->getAppValue($this->appName, 'skipPopover', 'no');
		$defaultSlotDuration = $this->config->getAppValue($this->appName, 'slotDuration', '00:30:00');
		$defaultShowTasks = $this->config->getAppValue($this->appName, 'showTasks', 'yes');
		$defaultTasksSidebar = $this->config->getAppValue($this->appName, 'tasksSidebar', 'yes');

		$eventLimit = $this->config->getUserValue($this->userId, $this->appName, 'eventLimit', $defaultEventLimit) === 'yes';
		$firstRun = $this->config->getUserValue($this->userId, $this->appName, 'firstRun', 'yes') === 'yes';
		$initialView = $this->getView($this->config->getUserValue($this->userId, $this->appName, 'currentView', $defaultInitialView));
		$showWeekends = $this->config->getUserValue($this->userId, $this->appName, 'showWeekends', $defaultShowWeekends) === 'yes';
		$showWeekNumbers = $this->config->getUserValue($this->userId, $this->appName, 'showWeekNr', $defaultWeekNumbers) === 'yes';
		$skipPopover = $this->config->getUserValue($this->userId, $this->appName, 'skipPopover', $defaultSkipPopover) === 'yes';
		$slotDuration = $this->config->getUserValue($this->userId, $this->appName, 'slotDuration', $defaultSlotDuration);
		$showTasks = $this->config->getUserValue($this->userId, $this->appName, 'showTasks', $defaultShowTasks) === 'yes';
		$showCompletedTasks = $this->config->getUserValue($this->userId, $this->appName, 'showCompletedTasks', 'yes') === 'yes';
		$showDeclined = $this->config->getUserValue($this->userId, $this->appName, 'showDeclined', 'yes') === 'yes';
		$tasksSidebar = $this->config->getUserValue($this->userId, $this->appName, 'tasksSidebar', $defaultTasksSidebar) === 'yes';
		$disableAppointments = $this->config->getAppValue($this->appName, 'disableAppointments', 'no') === 'yes';
		$canSubscribeLink = $this->config->getAppValue('dav', 'allow_calendar_link_subscriptions', 'yes') === 'yes';
		$publicCalendars = $this->config->getAppValue($this->appName, 'publicCalendars', '');

		$tasksEnabled = $this->appManager->isEnabledForUser('tasks');

		$calendarFederationEnabled = $this->appConfig->getValueBool(
			'dav',
			'enableCalendarFederation',
			true,
		);
		$remoteSharesEnabled = $this->appConfig->getValueBool(
			'files_sharing',
			'outgoing_server2server_share_enabled',
			true,
		);

		$this->initialStateService->provideInitialState('event_limit', $eventLimit);
		$this->initialStateService->provideInitialState('first_run', $firstRun);
		$this->initialStateService->provideInitialState('initial_view', $initialView);
		$this->initialStateService->provideInitialState('show_weekends', $showWeekends);
		$this->initialStateService->provideInitialState('show_week_numbers', $showWeekNumbers);
		$this->initialStateService->provideInitialState('skip_popover', $skipPopover);
		$this->initialStateService->provideInitialState('slot_duration', $slotDuration);
		$this->initialStateService->provideInitialState('show_tasks', $showTasks);
		$this->initialStateService->provideInitialState('show_completed_tasks', $showCompletedTasks);
		$this->initialStateService->provideInitialState('show_declined', $showDeclined);
		$this->initialStateService->provideInitialState('tasks_sidebar', $tasksSidebar);
		$this->initialStateService->provideInitialState('tasks_enabled', $tasksEnabled);
		if (!is_null($this->userId)) {
			$this->initialStateService->provideInitialState('appointmentConfigs', $this->appointmentConfigService->getAllAppointmentConfigurations($this->userId));
		}
		$this->initialStateService->provideInitialState('disable_appointments', $disableAppointments);
		$this->initialStateService->provideInitialState('can_subscribe_link', $canSubscribeLink);
		$this->initialStateService->provideInitialState('publicCalendars', $publicCalendars);
		$this->initialStateService->provideInitialState(
			'calendar_federation_enabled',
			$calendarFederationEnabled && $remoteSharesEnabled,
		);
		$this->initialStateService->provideInitialState('has_notify_push', $this->queue !== null);
	}

	/**
	 * Provide the state required by the event editor.
	 *
	 * This is the subset of {@see self::run()} needed on pages that do not render
	 * the calendar itself, but can spawn the editor - like the new event dialog of
	 * the app menu, which is available in every app.
	 */
	public function runForEditor(): void {
		if ($this->editorStateProvided) {
			return;
		}
		$this->editorStateProvided = true;

		$defaultTimezone = $this->config->getAppValue($this->appName, 'timezone', 'automatic');

		$appVersion = $this->config->getAppValue($this->appName, 'installed_version', '');
		$timezone = $this->config->getUserValue($this->userId, $this->appName, 'timezone', $defaultTimezone);
		$attachmentsFolder = $this->config->getUserValue($this->userId, 'dav', 'attachmentsFolder', '/Calendar');
		$defaultReminderPartDay = $this->config->getUserValue($this->userId, $this->appName, 'defaultReminderPartDay', 'none');
		$defaultReminderFullDay = $this->config->getUserValue($this->userId, $this->appName, 'defaultReminderFullDay', 'none');
		$hideEventExport = $this->config->getAppValue($this->appName, 'hideEventExport', 'no') === 'yes';
		$showResources = $this->config->getAppValue($this->appName, 'showResources', 'yes') === 'yes';
		$forceEventAlarmType = $this->config->getAppValue($this->appName, 'forceEventAlarmType', '');
		if (!in_array($forceEventAlarmType, ['DISPLAY', 'EMAIL'], true)) {
			$forceEventAlarmType = false;
		}

		$talkApiVersion = version_compare($this->appManager->getAppVersion('spreed'), '12.0.0', '>=') ? 'v4' : 'v1';

		$circleVersion = $this->appManager->getAppVersion('circles');
		$isCirclesEnabled = $this->appManager->isEnabledForUser('circles') === true;
		// if circles is not installed, we use 0.0.0
		$isCircleVersionCompatible = $this->compareVersion->isCompatible($circleVersion ? $circleVersion : '0.0.0', '22');

		$enableResourceBooking = !empty($this->resourceManager->getBackends())
			|| !empty($this->roomManager->getBackends());

		$this->initialStateService->provideInitialState('app_version', $appVersion);
		$this->initialStateService->provideInitialState('timezone', $timezone);
		$this->initialStateService->provideInitialState('attachments_folder', $attachmentsFolder);
		$this->initialStateService->provideInitialState('default_reminder_part_day', $defaultReminderPartDay);
		$this->initialStateService->provideInitialState('default_reminder_full_day', $defaultReminderFullDay);
		$this->initialStateService->provideInitialState('hide_event_export', $hideEventExport);
		$this->initialStateService->provideInitialState('show_resources', $showResources);
		$this->initialStateService->provideInitialState('force_event_alarm_type', $forceEventAlarmType);
		$this->initialStateService->provideInitialState('talk_enabled', $this->isTalkEnabledForUser());
		$this->initialStateService->provideInitialState('talk_api_version', $talkApiVersion);
		$this->initialStateService->provideLazyInitialState('conference_providers', $this->getConferenceProviders(...));
		$this->initialStateService->provideInitialState('isCirclesEnabled', $isCirclesEnabled && $isCircleVersionCompatible);
		$this->initialStateService->provideInitialState(
			'resource_booking_enabled',
			$enableResourceBooking,
		);
	}

	/**
	 * Makes sure we don't use the old views anymore
	 *
	 * @param string $view
	 * @return string
	 */
	private function getView(string $view): string {
		switch ($view) {
			case 'agendaDay':
				return 'timeGridDay';
			case 'agendaWeek':
				return 'timeGridWeek';
			case 'month':
				return 'dayGridMonth';
			default:
				return $view;
		}
	}

	/**
	 * @return list<array{id: string, name: string, iconUrl: string, hasExistingMeetings: bool, presets: list<array{id: string, name: string, description: string, visibility: ?string}>}>
	 */
	private function getConferenceProviders(): array {
		$user = $this->userId === null ? null : $this->userManager->get($this->userId);
		if ($user === null) {
			return [];
		}

		return array_values(array_map(static fn (IOnlineMeetingProvider $provider): array => [
			'id' => $provider->getId(),
			'name' => $provider->getName(),
			'iconUrl' => $provider->getIconUrl(),
			'hasExistingMeetings' => $provider instanceof IExistingMeetingProvider,
			'presets' => $provider instanceof IMeetingPresetProvider ? array_map(static fn (MeetingPreset $preset): array => [
				'id' => $preset->id,
				'name' => $preset->name,
				'description' => $preset->description,
				'visibility' => $preset->visibility?->value,
			], $provider->getPresets($user)) : [],
		], $this->conferenceService->getProviders($user)));
	}

	private function isTalkEnabledForUser(): bool {
		$userId = $this->userId;
		if ($userId === null) {
			return false;
		}

		$talkEnabled = $this->appManager->isEnabledForUser('spreed');
		$user = $this->userManager->get($userId);

		if ($user === null) {
			return false;
		}

		$userGroups = $this->groupManager->getUserGroupIds($user);

		//groups allowed to start a conversation
		$startConversation = $this->config->getAppValue('spreed', 'start_conversations', '[]');
		$startConversation = json_decode($startConversation, true);
		$startConversation = is_array($startConversation) ? $startConversation : [];

		$canStartConversation = empty($startConversation) || !empty(array_intersect($startConversation, $userGroups));

		//groups allowed to use talk
		$allowedGroups = $this->config->getAppValue('spreed', 'allowed_groups', '[]');
		$allowedGroups = json_decode($allowedGroups, true);
		$allowedGroups = is_array($allowedGroups) ? $allowedGroups : [];

		$canUseTalk = empty($allowedGroups) || !empty(array_intersect($allowedGroups, $userGroups));

		return $talkEnabled && $canStartConversation && $canUseTalk;
	}

}
