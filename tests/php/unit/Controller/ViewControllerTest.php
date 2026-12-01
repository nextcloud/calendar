<?php

declare(strict_types=1);
/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

namespace OCA\Calendar\Controller;

use ChristophWurst\Nextcloud\Testing\TestCase;
use OCA\Calendar\Service\CalendarInitialStateService;
use OCA\Calendar\Service\EventEditorIntegrationService;
use OCA\Viewer\Event\LoadViewer;
use OCP\App\IAppManager;
use OCP\EventDispatcher\IEventDispatcher;
use OCP\IConfig;
use OCP\IRequest;
use PHPUnit\Framework\MockObject\MockObject;

class ViewControllerTest extends TestCase {
	/** @var string */
	private $appName;

	/** @var IRequest|MockObject */
	private $request;

	/** @var IConfig|MockObject */
	private $config;

	/** @var CalendarInitialStateService|MockObject */
	private $calendarInitialStateService;

	/** @var EventEditorIntegrationService|MockObject */
	private $eventEditorIntegrationService;

	/** @var IAppManager|MockObject */
	private $appManager;

	/** @var IEventDispatcher|MockObject */
	private $eventDispatcher;

	/** @var ViewController */
	private $controller;

	protected function setUp(): void {
		$this->appName = 'calendar';
		$this->request = $this->createMock(IRequest::class);
		$this->config = $this->createMock(IConfig::class);
		$this->calendarInitialStateService = $this->createMock(CalendarInitialStateService::class);
		$this->eventEditorIntegrationService = $this->createMock(EventEditorIntegrationService::class);
		$this->appManager = $this->createMock(IAppManager::class);
		$this->eventDispatcher = $this->createMock(IEventDispatcher::class);

		$this->controller = new ViewController(
			$this->appName,
			$this->request,
			$this->config,
			$this->calendarInitialStateService,
			$this->eventEditorIntegrationService,
			$this->appManager,
			$this->eventDispatcher,
		);
	}

	public function testIndexDispatchesBeforeEventEditorLoadedEvent(): void {
		$this->eventEditorIntegrationService->expects(self::once())
			->method('dispatchBeforeLoadedEvent');

		$this->controller->index();
	}

	public function testViewDispatchesBeforeEventEditorLoadedEvent(): void {
		$this->eventEditorIntegrationService->expects(self::once())
			->method('dispatchBeforeLoadedEvent');

		$this->controller->view('1');
	}

	public function testIndexLoadsViewerForPhotos(): void {
		if (!class_exists(LoadViewer::class)) {
			$this->markTestSkipped('The Viewer app is not available');
		}
		$this->appManager->method('isEnabledForUser')->with('photos')->willReturn(true);
		$this->eventDispatcher->expects(self::once())
			->method('dispatchTyped')
			->with(self::isInstanceOf(LoadViewer::class));

		$this->controller->index();
	}

	public function testIndexDoesNotLoadViewerWithoutPhotos(): void {
		$this->appManager->method('isEnabledForUser')->with('photos')->willReturn(false);
		$this->eventDispatcher->expects(self::never())
			->method('dispatchTyped');

		$this->controller->index();
	}
}
