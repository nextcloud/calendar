<?php

declare(strict_types=1);

/**
 * SPDX-FileCopyrightText: 2025 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Calendar\Service\Proposal;

use ChristophWurst\Nextcloud\Testing\TestCase;
use OC\Calendar\Manager;
use OCA\Calendar\Db\ProposalDateEntry;
use OCA\Calendar\Db\ProposalDateMapper;
use OCA\Calendar\Db\ProposalDetailsEntry;
use OCA\Calendar\Db\ProposalMapper;
use OCA\Calendar\Db\ProposalParticipantEntry;
use OCA\Calendar\Db\ProposalParticipantMapper;
use OCA\Calendar\Db\ProposalVoteEntry;
use OCA\Calendar\Db\ProposalVoteMapper;
use OCA\Calendar\Objects\Proposal\ProposalCollection;
use OCA\Calendar\Objects\Proposal\ProposalDateCollection;
use OCA\Calendar\Objects\Proposal\ProposalDateObject;
use OCA\Calendar\Objects\Proposal\ProposalDateVote;
use OCA\Calendar\Objects\Proposal\ProposalObject;
use OCA\Calendar\Objects\Proposal\ProposalParticipantAttendance;
use OCA\Calendar\Objects\Proposal\ProposalParticipantCollection;
use OCA\Calendar\Objects\Proposal\ProposalParticipantObject;
use OCA\Calendar\Objects\Proposal\ProposalParticipantRealm;
use OCA\Calendar\Objects\Proposal\ProposalParticipantStatus;
use OCA\Calendar\Objects\Proposal\ProposalResponseDateCollection;
use OCA\Calendar\Objects\Proposal\ProposalResponseObject;
use OCA\Calendar\Objects\Proposal\ProposalVoteCollection;
use OCA\Calendar\Objects\Proposal\ProposalVoteObject;
use OCA\DAV\CalDAV\InvitationResponse\InvitationResponseServer;
use OCA\DAV\Connector\Sabre\Server as DavServer;
use OCP\Calendar\ICalendar;
use OCP\Calendar\ICreateFromString;
use OCP\Calendar\IManager;
use OCP\Config\IUserConfig;
use OCP\EventDispatcher\IEventDispatcher;
use OCP\IAppConfig;
use OCP\IL10N;
use OCP\IURLGenerator;
use OCP\IUser;
use OCP\IUserManager;
use OCP\L10N\IFactory as L10NFactory;
use OCP\Log\Audit\CriticalActionPerformedEvent;
use OCP\Mail\IEMailTemplate;
use OCP\Mail\IMailer;
use OCP\Mail\IMessage;
use OCP\Mail\Provider\IManager as IMailManager;
use OCP\Notification\IManager as INotificationManager;
use OCP\Notification\INotification;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\MockObject\MockObject;
use Psr\Log\LoggerInterface;
use Sabre\DAV\ICollection;
use Sabre\DAV\INode;
use Sabre\DAV\Tree;

class ProposalServiceTest extends TestCase {

	protected IAppConfig|MockObject $appConfig;
	protected LoggerInterface|MockObject $logger;
	protected ProposalMapper|MockObject $proposalMapper;
	protected ProposalParticipantMapper|MockObject $proposalParticipantMapper;
	protected ProposalDateMapper|MockObject $proposalDateMapper;
	protected ProposalVoteMapper|MockObject $proposalVoteMapper;
	protected IL10N|MockObject $l10n;
	protected IURLGenerator|MockObject $urlGenerator;
	protected IUserConfig|MockObject $userConfig;
	protected IUserManager|MockObject $userManager;
	protected IMailer|MockObject $systemMailManager;
	protected IMailManager|MockObject $userMailManager;
	protected IManager|MockObject $calendarManager;
	protected INotificationManager|MockObject $notificationManager;
	protected IEventDispatcher|MockObject $eventDispatcher;
	protected L10NFactory|MockObject $l10nFactory;
	protected ?IL10N $resolvedRecipientL10n = null;
	protected array $resolvedL10nArgs = [];
	protected ProposalService $service;
	protected IUser|MockObject $user;

	protected function setUp(): void {
		parent::setUp();

		$this->appConfig = $this->createMock(IAppConfig::class);
		$this->logger = $this->createMock(LoggerInterface::class);
		$this->proposalMapper = $this->createMock(ProposalMapper::class);
		$this->proposalParticipantMapper = $this->createMock(ProposalParticipantMapper::class);
		$this->proposalDateMapper = $this->createMock(ProposalDateMapper::class);
		$this->proposalVoteMapper = $this->createMock(ProposalVoteMapper::class);
		$this->l10n = $this->createMock(IL10N::class);
		$this->urlGenerator = $this->createMock(IURLGenerator::class);
		$this->userConfig = $this->createMock(IUserConfig::class);
		$this->userManager = $this->createMock(IUserManager::class);
		$this->systemMailManager = $this->createMock(IMailer::class);
		$this->userMailManager = $this->createMock(IMailManager::class);
		$this->calendarManager = $this->createMock(Manager::class);
		$this->notificationManager = $this->createMock(INotificationManager::class);
		$this->eventDispatcher = $this->createMock(IEventDispatcher::class);
		$this->l10nFactory = $this->createMock(L10NFactory::class);
		$this->l10nFactory->method('findGenericLanguage')->willReturn('en');
		$this->l10nFactory->method('findLocale')->willReturn('en');
		$this->l10nFactory->method('get')->willReturnCallback(function (string $app, string $lang, string $locale): IL10N {
			$this->resolvedL10nArgs = [$app, $lang, $locale];
			return $this->resolvedRecipientL10n ?? $this->l10n;
		});
		$this->user = $this->createMock(IUser::class);

		$this->user->method('getUID')->willReturn('testuser');
		$this->user->method('getEMailAddress')->willReturn('test@example.com');
		$this->user->method('getDisplayName')->willReturn('Test User');

		$this->service = new ProposalService(
			$this->appConfig,
			$this->logger,
			$this->proposalMapper,
			$this->proposalParticipantMapper,
			$this->proposalDateMapper,
			$this->proposalVoteMapper,
			$this->l10n,
			$this->urlGenerator,
			$this->userConfig,
			$this->userManager,
			$this->systemMailManager,
			$this->userMailManager,
			$this->calendarManager,
			$this->notificationManager,
			$this->eventDispatcher,
			$this->l10nFactory,
		);
	}

	private function expectAuditEvent(string $operation, array $parameters): void {
		$this->eventDispatcher->expects($this->once())
			->method('dispatchTyped')
			->willReturnCallback(function (CriticalActionPerformedEvent $event) use ($operation, $parameters): void {
				$this->assertSame($parameters, $event->getParameters());
				if (method_exists($event, 'getOperation')) {
					$this->assertSame($operation, $event->getOperation());
				}
			});
	}

	public function testListProposalsSuccess(): void {
		$proposalEntries = [
			$this->createProposalEntry(1, 'Test Proposal 1'),
			$this->createProposalEntry(2, 'Test Proposal 2'),
		];

		$this->proposalMapper->expects($this->once())
			->method('fetchByUserId')
			->with('testuser')
			->willReturn($proposalEntries);

		$this->proposalParticipantMapper->expects($this->once())
			->method('fetchByUserId')
			->with('testuser')
			->willReturn([]);

		$this->proposalDateMapper->expects($this->once())
			->method('fetchByUserId')
			->with('testuser')
			->willReturn([]);

		$this->proposalVoteMapper->expects($this->once())
			->method('fetchByUserId')
			->with('testuser')
			->willReturn([]);

		$result = $this->service->listProposals($this->user);

		$this->assertInstanceOf(ProposalCollection::class, $result);
		$this->assertCount(2, $result);
		$this->assertContainsOnlyInstancesOf(ProposalObject::class, $result);
	}

	public function testListProposalsEmpty(): void {
		$this->proposalMapper->expects($this->once())
			->method('fetchByUserId')
			->with('testuser')
			->willReturn([]);

		$this->proposalParticipantMapper->expects($this->once())
			->method('fetchByUserId')
			->with('testuser')
			->willReturn([]);

		$this->proposalDateMapper->expects($this->once())
			->method('fetchByUserId')
			->with('testuser')
			->willReturn([]);

		$this->proposalVoteMapper->expects($this->once())
			->method('fetchByUserId')
			->with('testuser')
			->willReturn([]);

		$result = $this->service->listProposals($this->user);

		$this->assertInstanceOf(ProposalCollection::class, $result);
		$this->assertCount(0, $result);
	}

	public function testFetchProposalSuccess(): void {
		$proposalEntry = $this->createProposalEntry(1, 'Test Proposal');

		$this->proposalMapper->expects($this->once())
			->method('fetchById')
			->with('testuser', 1)
			->willReturn($proposalEntry);

		$this->proposalParticipantMapper->expects($this->once())
			->method('fetchByProposalId')
			->with('testuser', 1)
			->willReturn([]);

		$this->proposalDateMapper->expects($this->once())
			->method('fetchByProposalId')
			->with('testuser', 1)
			->willReturn([]);

		$this->proposalVoteMapper->expects($this->once())
			->method('fetchByProposalId')
			->with('testuser', 1)
			->willReturn([]);

		$result = $this->service->fetchProposal($this->user, 1);

		$this->assertInstanceOf(ProposalObject::class, $result);
	}

	public function testFetchProposalNotFound(): void {
		$this->proposalMapper->expects($this->once())
			->method('fetchById')
			->with('testuser', 999)
			->willReturn(null);

		$this->proposalParticipantMapper->expects($this->never())
			->method('fetchByProposalId');

		$result = $this->service->fetchProposal($this->user, 999);

		$this->assertNull($result);
	}

	public function testFetchByTokenSuccess(): void {
		$participantEntry = $this->createParticipantEntry(1, 1, 'test@example.com', 'token123');
		$proposalEntry = $this->createProposalEntry(1, 'Test Proposal');

		$this->proposalParticipantMapper->expects($this->once())
			->method('fetchByToken')
			->with('token123')
			->willReturn($participantEntry);

		$this->userManager->expects($this->once())
			->method('get')
			->with('testuser')
			->willReturn($this->user);

		$this->proposalMapper->expects($this->once())
			->method('fetchById')
			->with('testuser', 1)
			->willReturn($proposalEntry);

		$this->proposalParticipantMapper->expects($this->once())
			->method('fetchByProposalId')
			->with('testuser', 1)
			->willReturn([]);

		$this->proposalDateMapper->expects($this->once())
			->method('fetchByProposalId')
			->with('testuser', 1)
			->willReturn([]);

		$this->proposalVoteMapper->expects($this->once())
			->method('fetchByProposalId')
			->with('testuser', 1)
			->willReturn([]);

		$result = $this->service->fetchByToken('token123');

		$this->assertInstanceOf(ProposalObject::class, $result);
	}

	public function testFetchByTokenNotFound(): void {
		$this->proposalParticipantMapper->expects($this->once())
			->method('fetchByToken')
			->with('invalid_token')
			->willReturn(null);

		$this->userManager->expects($this->never())
			->method('get');

		$result = $this->service->fetchByToken('invalid_token');

		$this->assertNull($result);
	}

	public function testCreateProposalSuccess(): void {
		$proposal = $this->createProposal(null, 'New Proposal'); // New proposal with null ID

		$proposalEntry = $this->createProposalEntry(1, 'New Proposal');

		$this->proposalMapper->expects($this->once())
			->method('insert')
			->willReturn($proposalEntry);

		// Mock the fetch for returning created proposal
		$this->proposalMapper->expects($this->once())
			->method('fetchById')
			->with('testuser', 1)
			->willReturn($proposalEntry);

		$this->proposalParticipantMapper->expects($this->once())
			->method('fetchByProposalId')
			->with('testuser', 1)
			->willReturn([]);

		$this->proposalDateMapper->expects($this->once())
			->method('fetchByProposalId')
			->with('testuser', 1)
			->willReturn([]);

		$this->proposalVoteMapper->expects($this->once())
			->method('fetchByProposalId')
			->with('testuser', 1)
			->willReturn([]);

		// Mock calendar manager for syncCalendarBlockers
		$calendar = $this->createMock(ICreateFromString::class);
		$calendar->expects($this->any())->method('isDeleted')->willReturn(false);
		$calendar->expects($this->any())->method('getUri')->willReturn('test-calendar-uri');
		$calendar->expects($this->any())->method('search')->willReturn([]);
		$this->calendarManager->expects($this->any())->method('getPrimaryCalendar')->willReturn($calendar);
		$this->calendarManager->expects($this->any())->method('getCalendarsForPrincipal')->willReturn([$calendar]);

		$this->expectAuditEvent('calendar.proposal.created', ['proposalId' => 1, 'ownerId' => 'testuser']);

		$result = $this->service->createProposal($this->user, $proposal);

		$this->assertInstanceOf(ProposalObject::class, $result);
	}

	public function testCreateProposalWithExistingId(): void {
		$proposal = $this->createProposal(1, 'Existing Proposal'); // Existing proposal

		$this->expectException(\InvalidArgumentException::class);
		$this->expectExceptionMessage('Proposal identifier must be null for a new proposal');

		$this->service->createProposal($this->user, $proposal);
	}

	public function testModifyProposalSuccess(): void {
		$proposal = $this->createProposal(1, 'Modified Proposal');

		$currentProposalEntry = $this->createProposalEntry(1, 'Current Proposal');
		$mutatedProposalEntry = $this->createProposalEntry(1, 'Modified Proposal');

		// Mock the current proposal fetch
		$this->proposalMapper->expects($this->exactly(2))
			->method('fetchById')
			->with('testuser', 1)
			->willReturnOnConsecutiveCalls($currentProposalEntry, $mutatedProposalEntry);

		$this->proposalParticipantMapper->expects($this->exactly(2))
			->method('fetchByProposalId')
			->with('testuser', 1)
			->willReturn([]);

		$this->proposalDateMapper->expects($this->exactly(2))
			->method('fetchByProposalId')
			->with('testuser', 1)
			->willReturn([]);

		$this->proposalVoteMapper->expects($this->exactly(2))
			->method('fetchByProposalId')
			->with('testuser', 1)
			->willReturn([]);

		$this->proposalMapper->expects($this->once())
			->method('update');

		// Mock calendar manager for syncCalendarBlockers
		$calendar = $this->createMock(ICreateFromString::class);
		$calendar->expects($this->any())->method('isDeleted')->willReturn(false);
		$calendar->expects($this->any())->method('getUri')->willReturn('test-calendar-uri');
		$calendar->expects($this->any())->method('search')->willReturn([]);
		$this->calendarManager->expects($this->any())->method('getPrimaryCalendar')->willReturn($calendar);
		$this->calendarManager->expects($this->any())->method('getCalendarsForPrincipal')->willReturn([$calendar]);

		$result = $this->service->modifyProposal($this->user, $proposal);

		$this->assertInstanceOf(ProposalObject::class, $result);
	}

	public function testModifyProposalWithNullId(): void {
		$proposal = $this->createProposal(null, 'Proposal Without ID');

		$this->expectException(\InvalidArgumentException::class);
		$this->expectExceptionMessage('Proposal identifier cannot be null for modification');

		$this->service->modifyProposal($this->user, $proposal);
	}

	public function testModifyProposalNotFound(): void {
		$proposal = $this->createProposal(999, 'Non-existent Proposal');

		$this->proposalMapper->expects($this->once())
			->method('fetchById')
			->with('testuser', 999)
			->willReturn(null);

		$this->expectException(\InvalidArgumentException::class);
		$this->expectExceptionMessage('Proposal not found for identifier: 999');

		$this->service->modifyProposal($this->user, $proposal);
	}

	public function testDestroyProposalSuccess(): void {
		$proposalEntry = $this->createProposalEntry(1, 'Test Proposal');

		$this->proposalMapper->expects($this->once())
			->method('fetchById')
			->with('testuser', 1)
			->willReturn($proposalEntry);

		$this->proposalParticipantMapper->expects($this->once())
			->method('fetchByProposalId')
			->with('testuser', 1)
			->willReturn([]);

		$this->proposalDateMapper->expects($this->once())
			->method('fetchByProposalId')
			->with('testuser', 1)
			->willReturn([]);

		$this->proposalVoteMapper->expects($this->once())
			->method('fetchByProposalId')
			->with('testuser', 1)
			->willReturn([]);

		// Expect deletion calls
		$this->proposalVoteMapper->expects($this->once())
			->method('deleteByProposalId')
			->with('testuser', 1);

		$this->proposalParticipantMapper->expects($this->once())
			->method('deleteByProposalId')
			->with('testuser', 1);

		$this->proposalDateMapper->expects($this->once())
			->method('deleteByProposalId')
			->with('testuser', 1);

		$this->proposalMapper->expects($this->once())
			->method('deleteById')
			->with('testuser', 1);

		// Mock calendar manager for syncCalendarBlockers
		$calendar = $this->createMock(ICreateFromString::class);
		$calendar->expects($this->any())->method('isDeleted')->willReturn(false);
		$calendar->expects($this->any())->method('getUri')->willReturn('test-calendar-uri');
		$calendar->expects($this->any())->method('search')->willReturn([]);
		$this->calendarManager->expects($this->any())->method('getPrimaryCalendar')->willReturn($calendar);
		$this->calendarManager->expects($this->any())->method('getCalendarsForPrincipal')->willReturn([$calendar]);

		$this->expectAuditEvent('calendar.proposal.deleted', ['proposalId' => 1, 'ownerId' => 'testuser']);

		$this->service->destroyProposal($this->user, 1);
	}

	public function testCanceledProposalEmailHasNoRespondButton(): void {
		$template = $this->createMock(IEMailTemplate::class);
		$this->arrangeDestroyWithOneExternalParticipant($template);
		$buttons = [];
		$template->method('addBodyButton')
			->willReturnCallback(function (string $text) use (&$buttons): void {
				$buttons[] = $text;
			});

		$this->service->destroyProposal($this->user, 1);

		$this->assertSame([], $buttons);
	}

	public function testCanceledProposalEmailStillIdentifiesTheMeeting(): void {
		$template = $this->createMock(IEMailTemplate::class);
		$this->arrangeDestroyWithOneExternalParticipant($template);
		$listedLabels = [];
		$template->method('addBodyListItem')
			->willReturnCallback(function (string $text, string $label) use (&$listedLabels): void {
				$listedLabels[] = $label;
			});

		$this->service->destroyProposal($this->user, 1);

		$this->assertContains('Description:', $listedLabels);
		$this->assertContains('Location:', $listedLabels);
		$this->assertContains('Duration:', $listedLabels);
		$this->assertContains('Dates:', $listedLabels);
	}

	public static function proposedAndUpdatedEmailReasons(): array {
		return [
			'proposed' => ['C'],
			'updated' => ['M'],
		];
	}

	#[DataProvider('proposedAndUpdatedEmailReasons')]
	public function testProposedOrUpdatedProposalEmailHasRespondButtonDurationAndDates(string $reason): void {
		$template = $this->createMock(IEMailTemplate::class);
		$this->arrangeDestroyWithOneExternalParticipant($template);
		$buttons = [];
		$template->method('addBodyButton')
			->willReturnCallback(function (string $text) use (&$buttons): void {
				$buttons[] = $text;
			});
		$listedLabels = [];
		$template->method('addBodyListItem')
			->willReturnCallback(function (string $text, string $label) use (&$listedLabels): void {
				$listedLabels[] = $label;
			});
		$proposal = $this->service->fetchProposal($this->user, 1);
		$participant = $proposal->getParticipants()[0];

		// Reflection: the public create and modify methods also write calendar blockers, which needs a real DAV server.
		$send = new \ReflectionMethod($this->service, 'sendEmailNotifications');
		$send->invoke($this->service, $this->user, $proposal, $participant, $reason);

		$this->assertContains('Respond', $buttons);
		$this->assertContains('Duration:', $listedLabels);
		$this->assertContains('Dates:', $listedLabels);
	}

	public function testCanceledProposalEmailFooterTellsRepliesGoToTheOrganizer(): void {
		$template = $this->createMock(IEMailTemplate::class);
		$footers = $this->captureFooters($template);
		$this->arrangeDestroyWithOneExternalParticipant($template);

		$this->service->destroyProposal($this->user, 1);

		$this->assertSame(['Replies to this email will be sent to the organizer.'], $footers->getArrayCopy());
	}

	#[DataProvider('proposedAndUpdatedEmailReasons')]
	public function testProposedOrUpdatedProposalEmailFooterTellsRepliesGoToTheOrganizer(string $reason): void {
		$template = $this->createMock(IEMailTemplate::class);
		$footers = $this->captureFooters($template);
		$this->arrangeDestroyWithOneExternalParticipant($template);
		$proposal = $this->service->fetchProposal($this->user, 1);
		$participant = $proposal->getParticipants()[0];

		// Reflection: the public create and modify methods also write calendar blockers, which needs a real DAV server.
		$send = new \ReflectionMethod($this->service, 'sendEmailNotifications');
		$send->invoke($this->service, $this->user, $proposal, $participant, $reason);

		$this->assertSame(['Replies to this email will be sent to the organizer.'], $footers->getArrayCopy());
	}

	/**
	 * @return \ArrayObject<int, string>
	 */
	private function captureFooters(IEMailTemplate|MockObject $template): \ArrayObject {
		$footers = new \ArrayObject();
		$template->method('addFooter')->willReturnCallback(function (string $text = '') use ($footers): void {
			$footers[] = $text;
		});
		return $footers;
	}

	public function testProposalEmailUsesTheRecipientAccountLanguage(): void {
		$template = $this->createMock(IEMailTemplate::class);
		$subjects = new \ArrayObject();
		$template->method('setSubject')->willReturnCallback(function (string $s) use ($subjects): void {
			$subjects[] = $s;
		});
		$template->method('renderSubject')->willReturnCallback(function () use ($subjects): string {
			return (string)$subjects[0];
		});

		// go through the mail provider path — the fallback system-mailer path
		// needs Util::getDefaultEmailAddress which requires a running server
		$this->appConfig->method('getValueBool')->willReturnCallback(
			fn (string $app, string $key, bool $default) => $key === 'mail_providers_enabled' ? true : $default
		);
		$message = $this->createMock(\OCP\Mail\Provider\IMessage::class);
		$mailService = $this->createMock(ProposalMailServiceStub::class);
		$mailService->method('initiateMessage')->willReturn($message);
		$this->userMailManager->method('findServiceByAddress')->willReturn($mailService);

		$recipient = $this->createMock(IUser::class);
		$recipient->method('getUID')->willReturn('alice');
		$this->userManager->method('getByEmail')->with('alice@example.com')->willReturn([$recipient]);
		$this->userConfig->method('getValueString')->willReturnCallback(
			fn (string $uid, string $app, string $key) => ($uid === 'alice' && $key === 'lang') ? 'de' : (($uid === 'alice' && $key === 'locale') ? 'de_DE' : '')
		);

		$germanL10n = $this->createMock(IL10N::class);
		$germanL10n->method('t')->willReturnCallback(fn (string $text, array $parameters = []): string => 'de:' . vsprintf($text, $parameters));
		$germanL10n->method('l')->willReturn('de-format');
		$this->resolvedRecipientL10n = $germanL10n;
		$this->arrangeDestroyWithOneExternalParticipant($template);

		$proposal = $this->service->fetchProposal($this->user, 1);
		$participant = $proposal->getParticipants()[0];

		$send = new \ReflectionMethod($this->service, 'sendEmailNotifications');
		$send->invoke($this->service, $this->user, $proposal, $participant, 'C');

		$this->assertSame(['calendar', 'de', 'de_DE'], $this->resolvedL10nArgs);
		$this->assertSame(['de:Test User has proposed a meeting'], $subjects->getArrayCopy());
	}

	private function arrangeDestroyWithOneExternalParticipant(IEMailTemplate|MockObject $template): void {
		$proposalEntry = $this->createProposalEntry(1, 'Test Proposal');
		$proposalEntry->setDuration(30);
		$proposalEntry->setDescription('Agenda');
		$proposalEntry->setLocation('Room 1');
		$dateEntry = new ProposalDateEntry();
		$dateEntry->setId(10);
		$dateEntry->setPid(1);
		$dateEntry->setUid('testuser');
		$dateEntry->setDate((new \DateTimeImmutable('+1 day'))->getTimestamp());
		$participantEntry = $this->createParticipantEntry(20, 1, 'alice@example.com', 'tok20');
		$participantEntry->setName('Alice');
		$participantEntry->setAttendance('R');
		$participantEntry->setStatus('P');
		$participantEntry->setRealm('E');

		$this->proposalMapper->method('fetchById')->willReturn($proposalEntry);
		$this->proposalParticipantMapper->method('fetchByProposalId')->willReturn([$participantEntry]);
		$this->proposalDateMapper->method('fetchByProposalId')->willReturn([$dateEntry]);
		$this->proposalVoteMapper->method('fetchByProposalId')->willReturn([]);

		$calendar = $this->createMock(ICreateFromString::class);
		$calendar->method('isDeleted')->willReturn(false);
		$calendar->method('getUri')->willReturn('test-calendar-uri');
		$calendar->method('search')->willReturn([]);
		$this->calendarManager->method('getPrimaryCalendar')->willReturn($calendar);
		$this->calendarManager->method('getCalendarsForPrincipal')->willReturn([$calendar]);

		$this->l10n->method('t')->willReturnCallback(
			fn (string $text, array $parameters = []): string => vsprintf($text, $parameters)
		);
		$this->l10n->method('l')->willReturn('formatted');
		$this->systemMailManager->method('createEMailTemplate')->willReturn($template);
		$this->systemMailManager->method('createMessage')->willReturn($this->createMock(IMessage::class));
	}

	public function testDestroyProposalNotFound(): void {
		$this->proposalMapper->expects($this->once())
			->method('fetchById')
			->with('testuser', 999)
			->willReturn(null);

		$this->expectException(\InvalidArgumentException::class);
		$this->expectExceptionMessage('Proposal not found');

		$this->service->destroyProposal($this->user, 999);
	}

	public function testDeleteProposalsByUser(): void {
		$this->proposalVoteMapper->expects($this->once())
			->method('deleteByUserId')
			->with('testuser');

		$this->proposalParticipantMapper->expects($this->once())
			->method('deleteByUserId')
			->with('testuser');

		$this->proposalDateMapper->expects($this->once())
			->method('deleteByUserId')
			->with('testuser');

		$this->proposalMapper->expects($this->once())
			->method('deleteByUserId')
			->with('testuser');

		$this->service->deleteProposalsByUser('testuser');
	}

	public function testStoreResponseSuccess(): void {
		$response = $this->createProposalResponse('token123');
		$participantEntry = $this->createParticipantEntry(1, 1, 'test@example.com', 'token123');
		$proposalEntry = $this->createProposalEntry(1, 'Test Proposal');

		$this->proposalParticipantMapper->expects($this->once())
			->method('fetchByToken')
			->with('token123')
			->willReturn($participantEntry);

		$this->proposalMapper->expects($this->once())
			->method('fetchById')
			->with('testuser', 1)
			->willReturn($proposalEntry);

		$this->proposalDateMapper->expects($this->once())
			->method('fetchByProposalId')
			->with('testuser', 1)
			->willReturn([]);

		$this->proposalVoteMapper->expects($this->once())
			->method('deleteByParticipantId')
			->with('testuser', 1);

		$this->proposalParticipantMapper->expects($this->once())
			->method('update')
			->with($participantEntry);

		$notification = $this->createMock(INotification::class);
		$notification->method('setApp')->willReturn($notification);
		$notification->method('setUser')->willReturn($notification);
		$notification->method('setDateTime')->willReturn($notification);
		$notification->method('setObject')->willReturn($notification);
		$notification->method('setSubject')->willReturn($notification);
		$this->notificationManager->method('createNotification')->willReturn($notification);
		$this->notificationManager->expects($this->once())
			->method('notify')
			->with($notification);

		$this->service->storeResponse($response);
	}

	public function testStoreResponseSuccessResponseNotifyDisabled(): void {
		$response = $this->createProposalResponse('token123');
		$participantEntry = $this->createParticipantEntry(1, 1, 'test@example.com', 'token123');
		$proposalEntry = $this->createProposalEntry(1, 'Test Proposal', false);

		$this->proposalParticipantMapper->expects($this->once())
			->method('fetchByToken')
			->with('token123')
			->willReturn($participantEntry);

		$this->proposalMapper->expects($this->once())
			->method('fetchById')
			->with('testuser', 1)
			->willReturn($proposalEntry);

		$this->proposalDateMapper->expects($this->once())
			->method('fetchByProposalId')
			->with('testuser', 1)
			->willReturn([]);

		$this->proposalVoteMapper->expects($this->once())
			->method('deleteByParticipantId')
			->with('testuser', 1);

		$this->proposalParticipantMapper->expects($this->once())
			->method('update')
			->with($participantEntry);

		$this->notificationManager->expects($this->never())
			->method('createNotification');
		$this->notificationManager->expects($this->never())
			->method('notify');

		$this->service->storeResponse($response);
	}

	public function testStoreResponseInvalidToken(): void {
		$response = $this->createProposalResponse('invalid_token');

		$this->proposalParticipantMapper->expects($this->once())
			->method('fetchByToken')
			->with('invalid_token')
			->willReturn(null);

		$this->expectException(\InvalidArgumentException::class);
		$this->expectExceptionMessage('Participant not found for token: invalid_token');

		$this->service->storeResponse($response);
	}

	public function testConvertProposalSuccess(): void {
		// mock objects
		// proposal entry
		$proposalEntry = $this->createProposalEntry(1, 'Convert Proposal');
		$proposalEntry->setDuration(60);
		$proposalEntry->setUuid('uuid-123');
		// date entry
		$dateEntry = new ProposalDateEntry();
		$dateEntry->setId(10);
		$dateEntry->setPid(1);
		$dateEntry->setUid('testuser');
		$dateEntry->setDate((new \DateTimeImmutable('+1 day'))->getTimestamp());
		// participant entry
		$participantEntry = new ProposalParticipantEntry();
		$participantEntry->setId(20);
		$participantEntry->setPid(1);
		$participantEntry->setUid('testuser');
		$participantEntry->setName('Alice');
		$participantEntry->setAddress('alice@example.com');
		$participantEntry->setAttendance('R');
		$participantEntry->setStatus('P');
		$participantEntry->setRealm('I');
		$participantEntry->setToken('tok20');
		// vote entry
		$voteEntry = new ProposalVoteEntry();
		$voteEntry->setId(30);
		$voteEntry->setUid('testuser');
		$voteEntry->setPid(1);
		$voteEntry->setParticipantId(20);
		$voteEntry->setDateId(10);
		$voteEntry->setVote('Y');

		// mock methods
		// user
		$this->user->method('getEMailAddress')->willReturn('organizer@example.com');
		$this->user->method('getDisplayName')->willReturn('Organizer');
		// mappers
		$this->proposalMapper->expects($this->once())
			->method('fetchById')
			->with('testuser', 1)
			->willReturn($proposalEntry);
		$this->proposalParticipantMapper->expects($this->once())
			->method('fetchByProposalId')
			->with('testuser', 1)
			->willReturn([$participantEntry]);
		$this->proposalDateMapper->expects($this->once())
			->method('fetchByProposalId')
			->with('testuser', 1)
			->willReturn([$dateEntry]);
		$this->proposalVoteMapper->expects($this->once())
			->method('fetchByProposalId')
			->with('testuser', 1)
			->willReturn([$voteEntry]);
		// calendar manager
		$calendar = $this->createMock(ICalendar::class);
		if (interface_exists(ICreateFromString::class)) {
			$calendar = $this->createMock(ICreateFromString::class);
			$calendar->method('isDeleted')->willReturn(false);
			$calendar->expects($this->once())
				->method('createFromString')
				->with($this->callback(fn ($name) => str_ends_with($name, '.ics')),
					$this->callback(fn ($data) => str_contains($data, 'SUMMARY:Convert Proposal')));
		}
		$this->calendarManager->method('getPrimaryCalendar')->with('testuser')->willReturn($calendar);

		// expectations
		$this->proposalVoteMapper->expects($this->once())
			->method('deleteByProposalId')
			->with('testuser', 1);
		$this->proposalParticipantMapper->expects($this->once())
			->method('deleteByProposalId')
			->with('testuser', 1);
		$this->proposalDateMapper->expects($this->once())
			->method('deleteByProposalId')
			->with('testuser', 1);
		$this->proposalMapper->expects($this->once())
			->method('deleteById')
			->with('testuser', 1);

		// participants are notified by the scheduling server when the meeting is created
		$this->userManager->expects($this->never())
			->method('getByEmail');
		$this->calendarManager->expects($this->never())
			->method('handleIMip');

		$this->expectAuditEvent('calendar.proposal.converted', ['proposalId' => 1, 'ownerId' => 'testuser', 'dateId' => 10]);

		// test and assertions
		$this->service->convertProposal($this->user, 1, 10, ['attendancePreset' => true]);
		$this->addToAssertionCount(1); // If we reached this point, the test is successfully completed
	}

	public function testConvertProposalReplacesCalendarBlocker(): void {
		// mock objects
		// proposal entry
		$proposalEntry = $this->createProposalEntry(1, 'Convert Proposal');
		$proposalEntry->setDuration(60);
		$proposalEntry->setUuid('uuid-123');
		// date entry
		$dateEntry = new ProposalDateEntry();
		$dateEntry->setId(10);
		$dateEntry->setPid(1);
		$dateEntry->setUid('testuser');
		$dateEntry->setDate((new \DateTimeImmutable('+1 day'))->getTimestamp());

		// mock methods
		// mappers
		$this->proposalMapper->method('fetchById')->with('testuser', 1)->willReturn($proposalEntry);
		$this->proposalParticipantMapper->method('fetchByProposalId')->willReturn([]);
		$this->proposalDateMapper->method('fetchByProposalId')->willReturn([$dateEntry]);
		$this->proposalVoteMapper->method('fetchByProposalId')->willReturn([]);
		// calendar containing the blocker
		$blockerCalendar = $this->createMock(ICalendar::class);
		$blockerCalendar->method('getUri')->willReturn('personal');
		$blockerCalendar->method('search')
			->with('', [], ['uid' => 'uuid-123'])
			->willReturn([['uri' => 'blocker.ics']]);
		$this->calendarManager->method('getCalendarsForPrincipal')
			->with('principals/users/testuser')
			->willReturn([$blockerCalendar]);
		// dav tree resolving the blocker event
		$calls = [];
		$blockerEvent = $this->createMock(INode::class);
		$blockerEvent->method('getName')->willReturn('blocker.ics');
		$blockerEvent->expects($this->once())
			->method('delete')
			->willReturnCallback(function () use (&$calls): void {
				$calls[] = 'delete';
			});
		$calendarNode = $this->createMock(ICollection::class);
		$calendarNode->method('getChild')->with('blocker.ics')->willReturn($blockerEvent);
		$calendarHome = $this->createMock(ICollection::class);
		$calendarHome->method('getChild')->with('personal')->willReturn($calendarNode);
		$tree = $this->createMock(Tree::class);
		$tree->method('getNodeForPath')->with('/calendars/testuser')->willReturn($calendarHome);
		$davServer = $this->createMock(DavServer::class);
		$davServer->tree = $tree;
		$invitationResponseServer = $this->createMock(InvitationResponseServer::class);
		$invitationResponseServer->method('getServer')->willReturn($davServer);
		// primary calendar receiving the meeting
		$primaryCalendar = $this->createMock(ICreateFromString::class);
		$primaryCalendar->method('isDeleted')->willReturn(false);
		$primaryCalendar->expects($this->once())
			->method('createFromString')
			->with(
				$this->callback(fn ($name) => str_ends_with($name, '.ics')),
				$this->callback(fn ($data) => str_contains($data, 'UID:uuid-123') && str_contains($data, 'SUMMARY:Convert Proposal'))
			)
			->willReturnCallback(function () use (&$calls): void {
				$calls[] = 'create';
			});
		$this->calendarManager->method('getPrimaryCalendar')->with('testuser')->willReturn($primaryCalendar);

		// expectations
		$this->calendarManager->expects($this->never())
			->method('handleIMip');

		// test and assertions
		$service = $this->getMockBuilder(ProposalService::class)
			->setConstructorArgs([
				$this->appConfig,
				$this->logger,
				$this->proposalMapper,
				$this->proposalParticipantMapper,
				$this->proposalDateMapper,
				$this->proposalVoteMapper,
				$this->l10n,
				$this->urlGenerator,
				$this->userConfig,
				$this->userManager,
				$this->systemMailManager,
				$this->userMailManager,
				$this->calendarManager,
				$this->notificationManager,
				$this->eventDispatcher,
				$this->l10nFactory,
			])
			->onlyMethods(['getInvitationResponseServer'])
			->getMock();
		$service->method('getInvitationResponseServer')->willReturn($invitationResponseServer);
		$service->convertProposal($this->user, 1, 10);

		// the blocker must be removed before the meeting with the same UID is created
		$this->assertSame(['delete', 'create'], $calls);
	}

	public function testConvertProposalDateNotFound(): void {
		// mock objects
		// proposal entry
		$proposalEntry = $this->createProposalEntry(1, 'Convert Proposal');

		// mock methods
		// mappers
		$this->proposalMapper->expects($this->once())
			->method('fetchById')
			->with('testuser', 1)
			->willReturn($proposalEntry);
		$this->proposalParticipantMapper->expects($this->once())
			->method('fetchByProposalId')
			->with('testuser', 1)
			->willReturn([]);
		$this->proposalDateMapper->expects($this->once())
			->method('fetchByProposalId')
			->with('testuser', 1)
			->willReturn([]);
		$this->proposalVoteMapper->expects($this->once())
			->method('fetchByProposalId')
			->with('testuser', 1)
			->willReturn([]);

		// test and assertions
		$this->expectException(\InvalidArgumentException::class);
		$this->expectExceptionMessage('Date not found for proposal');
		$this->service->convertProposal($this->user, 1, 999);
	}

	public function testConvertProposalCalendarNotFound(): void {
		// mock objects
		// proposal entry
		$proposalEntry = $this->createProposalEntry(1, 'Convert Proposal');
		$proposalEntry->setDuration(30);
		// date entry
		$dateEntry = new ProposalDateEntry();
		$dateEntry->setId(10);
		$dateEntry->setPid(1);
		$dateEntry->setUid('testuser');
		$dateEntry->setDate((new \DateTimeImmutable('+1 day'))->getTimestamp());

		// mock methods
		// mappers
		$this->proposalMapper->expects($this->once())
			->method('fetchById')
			->with('testuser', 1)
			->willReturn($proposalEntry);
		$this->proposalParticipantMapper->expects($this->once())
			->method('fetchByProposalId')
			->with('testuser', 1)
			->willReturn([]);
		$this->proposalDateMapper->expects($this->once())
			->method('fetchByProposalId')
			->with('testuser', 1)
			->willReturn([$dateEntry]);
		$this->proposalVoteMapper->expects($this->once())
			->method('fetchByProposalId')
			->with('testuser', 1)
			->willReturn([]);

		// mock methods
		// calendar manager
		$this->calendarManager->expects($this->once())
			->method('getPrimaryCalendar')
			->with('testuser')
			->willReturn(null);
		$this->calendarManager->expects($this->once())
			->method('getCalendarsForPrincipal')
			->with('principals/users/testuser')
			->willReturn([]);

		// test and assertions
		$this->expectException(\RuntimeException::class);
		$this->expectExceptionMessage('Could not find a useable calendar');
		$this->service->convertProposal($this->user, 1, 10);
	}

	public function testConvertProposalAttendeeAttendanceMapping(): void {
		// mock objects
		// date object
		$dateObj = new ProposalDateObject();
		$dateObj->setId(10);
		$dateObj->setDate(new \DateTimeImmutable('+1 day'));
		// participant object
		$participantObj = new ProposalParticipantObject();
		$participantObj->setId(20);
		$participantObj->setName('Alice');
		$participantObj->setAddress('alice@example.com');
		$participantObj->setAttendance(ProposalParticipantAttendance::Required);
		$participantObj->setStatus(ProposalParticipantStatus::Pending);
		$participantObj->setRealm(ProposalParticipantRealm::Internal);
		// votes collection
		$votes = new ProposalVoteCollection();
		$voteYes = new ProposalVoteObject();
		$voteYes->setDateId(10);
		$voteYes->setParticipantId(20);
		$voteYes->setVote(ProposalDateVote::Yes);
		$votes->append($voteYes);

		// test and assertions
		// Test mapping with YES vote
		$this->assertSame('ACCEPTED', $this->service->convertProposalAttendeeAttendance($dateObj, $participantObj, $votes));
		// test mapping with NO vote
		$voteYes->setVote(ProposalDateVote::No);
		$this->assertSame('DECLINED', $this->service->convertProposalAttendeeAttendance($dateObj, $participantObj, $votes));
		// test mapping with MAYBE vote
		$voteYes->setVote(ProposalDateVote::Maybe);
		$this->assertSame('TENTATIVE', $this->service->convertProposalAttendeeAttendance($dateObj, $participantObj, $votes));
		// test mapping with no vote
		$votes = new ProposalVoteCollection();
		$this->assertSame('NEEDS-ACTION', $this->service->convertProposalAttendeeAttendance($dateObj, $participantObj, $votes));
	}

	/**
	 * @return array<string, array{0: string}>
	 */
	public static function proposedAndUpdatedReasonsForTitleLine(): array {
		return [
			'proposed' => ['C'],
			'updated' => ['M'],
		];
	}

	// Reflection (via captureEmailBodyListItems): the public create and modify methods also write calendar blockers, which needs a real DAV server.
	#[DataProvider('proposedAndUpdatedReasonsForTitleLine')]
	public function testProposedOrUpdatedMeetingEmailStartsWithTheMeetingTitle(string $reason): void {
		$proposal = $this->createProposalWithOneExternalParticipant('Quarterly planning');

		$items = $this->captureEmailBodyListItems($proposal, $reason);

		$this->assertSame(['Title:', 'Quarterly planning'], $items[0]);
	}

	public function testCanceledMeetingEmailStartsWithTheMeetingTitle(): void {
		$template = $this->createMock(IEMailTemplate::class);
		$this->arrangeDestroyWithOneExternalParticipant($template);
		$items = [];
		$template->method('addBodyListItem')
			->willReturnCallback(function (string $text, string $label) use (&$items): void {
				$items[] = [$label, $text];
			});

		$this->service->destroyProposal($this->user, 1);

		$this->assertSame(['Title:', 'Test Proposal'], $items[0]);
	}

	public function testMeetingEmailKeepsTheOtherDetailsAfterTheTitle(): void {
		$proposal = $this->createProposalWithOneExternalParticipant('Quarterly planning');

		$items = $this->captureEmailBodyListItems($proposal, 'C');

		$this->assertSame(['Title:', 'Description:', 'Location:', 'Duration:', 'Dates:'], array_column($items, 0));
	}

	public function testMeetingEmailWithoutATitleHasNoTitleLine(): void {
		$proposal = $this->createProposalWithOneExternalParticipant(null);

		$items = $this->captureEmailBodyListItems($proposal, 'C');

		$this->assertNotContains('Title:', array_column($items, 0));
	}

	public function testMeetingEmailWithAnEmptyTitleHasNoTitleLine(): void {
		$proposal = $this->createProposalWithOneExternalParticipant('');

		$items = $this->captureEmailBodyListItems($proposal, 'C');

		$this->assertNotContains('Title:', array_column($items, 0));
	}

	/**
	 * @return list<array{0: string, 1: string}> the [label, text] pairs added to the body of the email sent to the participant
	 */
	private function captureEmailBodyListItems(ProposalObject $proposal, string $reason): array {
		$items = [];
		$template = $this->createMock(IEMailTemplate::class);
		$template->method('addBodyListItem')->willReturnCallback(
			function (string $text, string $title = '') use (&$items): void {
				$items[] = [$title, $text];
			}
		);
		$this->systemMailManager->method('createEMailTemplate')->willReturn($template);
		$this->l10n->method('t')->willReturnCallback(fn (string $text, array $parameters = []) => vsprintf($text, $parameters));

		$generateNotifications = new \ReflectionMethod($this->service, 'generateNotifications');
		$generateNotifications->invoke($this->service, $this->user, $proposal, $reason);

		return $items;
	}

	private function createProposalWithOneExternalParticipant(?string $title): ProposalObject {
		$participant = new ProposalParticipantObject();
		$participant->setId(20);
		$participant->setName('Alice');
		$participant->setAddress('alice@example.com');
		$participant->setAttendance(ProposalParticipantAttendance::Required);
		$participant->setStatus(ProposalParticipantStatus::Pending);
		$participant->setRealm(ProposalParticipantRealm::External);
		$participant->setToken('token20');
		$participants = new ProposalParticipantCollection();
		$participants->append($participant);

		$date = new ProposalDateObject();
		$date->setId(10);
		$date->setDate(new \DateTimeImmutable('+1 day'));
		$dates = new ProposalDateCollection();
		$dates->append($date);

		$proposal = $this->createProposal(1, $title);
		$proposal->setDuration(60);
		$proposal->setParticipants($participants);
		$proposal->setDates($dates);
		return $proposal;
	}

	private function createProposalEntry(int $id, string $title, bool $responseNotify = true): ProposalDetailsEntry {
		$entry = new ProposalDetailsEntry();
		$entry->setId($id);
		$entry->setTitle($title);
		$entry->setUid('testuser');
		$entry->setResponseNotify($responseNotify);
		return $entry;
	}

	private function createParticipantEntry(int $id, int $pid, string $address, string $token): ProposalParticipantEntry {
		$entry = new ProposalParticipantEntry();
		$entry->setId($id);
		$entry->setPid($pid);
		$entry->setAddress($address);
		$entry->setToken($token);
		$entry->setUid('testuser');
		return $entry;
	}

	private function createProposal(?int $id = null, ?string $title = 'Test Proposal'): ProposalObject {
		$proposal = new ProposalObject();
		$proposal->setId($id);
		$proposal->setTitle($title);
		$proposal->setUid('testuser');
		$proposal->setDescription('Test Description');
		$proposal->setLocation('Test Location');
		$proposal->setDuration(3600); // 1 hour
		return $proposal;
	}

	private function createProposalResponse(string $token = 'token123'): ProposalResponseObject {
		$response = new ProposalResponseObject();
		$response->setToken($token);
		$response->setDates(new ProposalResponseDateCollection());
		return $response;
	}
}

interface ProposalMailServiceStub extends \OCP\Mail\Provider\IService, \OCP\Mail\Provider\IMessageSend {
}
