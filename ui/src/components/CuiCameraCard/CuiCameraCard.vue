<template>
  <div :style="{ viewTransitionName: morphTarget ? 'camera-morph' : undefined }" :data-camera-morph="morphTarget || undefined">
    <Card class="cui-card" :pt="cardPt">
      <template #content>
        <Button
          v-if="backButton"
          class="cui-card-top-start dark-mode absolute top-[10px] left-4 z-10 bg-black/20 hover:bg-black/40 active:bg-black/60"
          rounded
          text
          severity="contrast"
          @click="leaveCamera"
        >
          <template #icon>
            <i-iconamoon:arrow-left-2-light class="w-6 h-6" />
          </template>
        </Button>

        <div
          id="video-container"
          ref="playerContainerRef"
          class="bg-black flex items-center justify-center relative min-w-0"
          :class="{
            'detection-detected': showDetectionIndicator,
            'edit-mode': shortcutsEditMode,
            'native-pip': pipActive,
            'overflow-visible': isZoomingIn,
            'overflow-hidden': !isZoomingIn,
            'resizable-mode': growsWithZoom,
            'zoom-animated': zoomAnimating,
            'zoom-full-bleed': zoomedIn || zoomAnimating,
            'controls-on-top': controlsOnTop && showControl,
            'min-h-0': fillsCard,
            'touch-none': swipeBackEnabled,
            'swipe-closing': swipeCloseStyle,
          }"
          :style="[
            videoContainerStyle,
            swipeCloseStyle,
            {
              '--cam-ar-w': arParsed.w,
              '--cam-ar-h': arParsed.h,
              '--cam-zoom': zoomValue,
              '--cam-covered': `${fullscreenCovered}px`,
              '--cam-bleed-top': `${fullscreenBleed.top}px`,
              '--cam-bleed-right': `${fullscreenBleed.right}px`,
              '--cam-bleed-bottom': `${fullscreenBleed.bottom}px`,
              '--cam-bleed-left': `${fullscreenBleed.left}px`,
            },
          ]"
          @click="resumeStream"
          @pointerup.self="onBarsTap"
        >
          <TransitionGroup name="fade">
            <div v-if="cameraDisabled && !nvrPlaybackVisible" key="disabled" class="absolute inset-0 bg-black flex items-center justify-center z-8 pointer-events-none">
              <CuiMediaNotice :title="$t('cameras.state.disabled')" :hint="$t('cameras.state.disabled_hint')" :compact="!fullNotice">
                <template #icon><i-fluent:video-off-32-filled /></template>
              </CuiMediaNotice>
            </div>

            <div
              v-else-if="liveForbidden && !nvrPlaybackVisible"
              key="forbidden"
              class="absolute inset-0 bg-black flex items-center justify-center z-5 pointer-events-none"
            >
              <CuiMediaNotice :title="$t('live.error.live_forbidden')" :hint="$t('live.error.live_forbidden_hint')" :compact="!fullNotice">
                <template #icon><i-mdi:lock-outline /></template>
              </CuiMediaNotice>
            </div>

            <div v-else-if="isPrivate && !nvrPlaybackVisible" key="privacy" class="absolute inset-0 bg-black flex items-center justify-center z-5 pointer-events-none">
              <CuiMediaNotice :title="privacyText" :hint="$t('quick_actions.privacy.hint')" :compact="!fullNotice">
                <template #icon><i-mdi:eye-off /></template>
                <Button
                  v-if="can('privacy:write', cameraId)"
                  severity="secondary"
                  size="small"
                  class="dark-mode pointer-events-auto mt-2"
                  :label="$t('quick_actions.privacy.turn_off')"
                  :loading="privacySwitching"
                  @click.stop="setPrivacy(cameraName, false)"
                />
              </CuiMediaNotice>
            </div>

            <div
              v-if="liveResting && !liveBlocked && !snapshotInterval"
              key="sleep"
              class="absolute inset-0 bg-black/80 flex items-center justify-center z-7 pointer-events-none"
            >
              <CuiMediaNotice :title="$t('live.error.paused')" :hint="$t('live.error.paused_hint')" :compact="!fullNotice">
                <template #icon><i-solar:moon-sleep-bold /></template>
              </CuiMediaNotice>
            </div>

            <div
              v-if="showCenterSpinner && !liveResting && !liveBlocked && !isPip"
              key="loading"
              class="absolute inset-0 flex flex-col items-center justify-center z-6 pointer-events-none"
            >
              <ProgressSpinner class="w-[30px] h-[30px] m-0" :class="nvrPlaybackVisible ? 'nvr-spinner' : ''" stroke-width="5" />
              <span v-if="reconnecting && !nvrPlaybackVisible && isFullPlayer" class="mt-3 text-white text-sm text-shadow">{{ $t('live.error.reconnecting') }}</span>
            </div>

            <div v-if="infoText && !inStandby && !liveBlocked" key="info" class="absolute w-full flex justify-center z-6 mt-4 pointer-events-none">
              <span class="camera-card-info-box">{{ infoText }}</span>
            </div>

            <div
              v-if="ptzControlsShown && ptzSensor"
              key="ptz"
              class="absolute top-0 left-0 right-0 z-7 pointer-events-none transition-[bottom] duration-200"
              :style="{ bottom: showControl ? '48px' : '0px' }"
            >
              <CuiPTZControl :sensor="ptzSensor" />
            </div>
          </TransitionGroup>

          <CuiPipCover v-if="isPip" :compact="!fullNotice" />

          <Teleport :to="timelineHost" :disabled="!timelineHost">
            <Transition name="fade">
              <div
                v-show="timelineVisible"
                :id="timelineContainerId"
                class="timeline-container pointer-events-none *:pointer-events-auto absolute top-0 left-0 right-0 z-5"
                :class="{ 'timeline-over-video': cameraStream.isFullscreen.value }"
                :style="timelineContainerStyle"
              >
                <CuiTimeline
                  v-if="embeddedTimelineShown"
                  ref="embeddedTimelineRef"
                  :camera-ids="embeddedTimelineCameraIds"
                  :initial-timestamp="embeddedTimelineStart"
                  type="horizontal"
                  flat-card
                  transparent
                  :dark-mode="cameraStream.isFullscreen.value"
                  :segment="find?.segment.value"
                  :views="embeddedTimelineViews"
                  :find-count="find?.count.value"
                  :only-events="find?.keys.value"
                  :locks="embeddedLocks"
                  :hide-overlay="cameraStream.isFullscreen.value"
                  :md-breakpoint="mdBreakpoint"
                  class="absolute bottom-0 left-0 w-full h-[200px] max-h-full"
                  card-class="h-full"
                  @scrolling="timelineScroll"
                  @update:segment="setFindSegment"
                >
                  <template #find="{ layout }">
                    <CuiFindObjectView :layout @open="openEmbeddedMatch" @show-all="openSimilarSearch" />
                  </template>
                </CuiTimeline>
              </div>
            </Transition>
          </Teleport>

          <TransitionGroup
            tag="div"
            name="overlay-actions"
            class="cui-card-top-start absolute top-[10px] h-8 z-9 flex items-center gap-1 pointer-events-none"
            :class="besideBackButton ? 'left-16' : 'left-4'"
            @before-leave="(el: Element) => holdLeaving(el, 'left')"
          >
            <div
              v-for="chip in detectionIconChips"
              :key="chip.kind"
              class="rounded-full flex items-center justify-center"
              :class="isFullPlayer ? 'w-7 h-7' : 'w-6 h-6'"
              :style="{ background: 'color-mix(in srgb, var(--primary-500) 90%, transparent)' }"
            >
              <component :is="chip.icon" class="text-white" :class="isFullPlayer ? 'w-4 h-4' : 'w-3.5 h-3.5'" />
            </div>

            <div
              v-if="followingText"
              key="following"
              class="rounded-full flex items-center justify-center gap-1.5 bg-black/50 text-white"
              :class="isFullPlayer ? 'h-7 px-2.5' : 'w-6 h-6'"
            >
              <i-mdi:crosshairs-gps class="shrink-0" :class="isFullPlayer ? 'w-4 h-4' : 'w-3.5 h-3.5'" />
              <span v-if="isFullPlayer" class="text-xs font-medium whitespace-nowrap">{{ followingText }}</span>
            </div>
          </TransitionGroup>

          <TransitionGroup
            tag="div"
            name="overlay-actions"
            class="cui-card-top-end absolute top-[10px] right-4 z-9 flex items-center gap-2"
            @before-leave="(el: Element) => holdLeaving(el, 'right')"
          >
            <div v-if="showPtzToolbar" key="ptz" class="flex items-center gap-1 rounded-full bg-black/40 p-1">
              <Button
                v-if="hasPtzHome"
                v-tooltip.bottom="{ value: t('live.ptz.go_home') }"
                class="dark-mode cui-icon-lg hover:bg-black/40 active:bg-black/60"
                rounded
                text
                severity="contrast"
                :disabled="isLoading"
                @click="goToPtzHome"
              >
                <template #icon>
                  <i-material-symbols:home-rounded width="100%" height="100%" />
                </template>
              </Button>

              <Button
                v-if="hasPtzPresets"
                v-tooltip.bottom="{ value: t('live.ptz.presets') }"
                class="dark-mode cui-icon-lg hover:bg-black/40 active:bg-black/60"
                rounded
                text
                severity="contrast"
                :disabled="isLoading"
                @click="toggleOverlay('ptzPreset', () => ptzPresetMenuRef?.toggleMenu($event))"
              >
                <template #icon>
                  <i-material-symbols:bookmarks-rounded width="100%" height="100%" />
                </template>
              </Button>

              <Button
                v-tooltip.bottom="{ value: t('live.ptz.title') }"
                class="dark-mode cui-icon-lg hover:bg-black/40 active:bg-black/60"
                :class="{ 'bg-black/60': ptzState }"
                rounded
                text
                severity="contrast"
                :disabled="isLoading || timelineState"
                @click="togglePtz"
              >
                <template #icon>
                  <i-grommet-icons:pan width="100%" height="100%" />
                </template>
              </Button>
            </div>

            <i-mdi:alert-circle-outline
              v-if="showCornerInfo && liveStreamFailed"
              key="live-failed"
              v-tooltip.bottom="{ value: liveFailedTooltip }"
              class="w-5 h-5 shrink-0 text-red-500 drop-shadow-md"
            />

            <i-material-symbols:info-outline
              v-if="showCornerInfo && degradedTooltip"
              key="degraded"
              v-tooltip.bottom="{ value: degradedTooltip }"
              class="w-5 h-5 shrink-0 drop-shadow-md"
              :class="degraded?.reason === 'connection' ? 'text-white/80' : 'text-red-500/70'"
            />

            <i-mdi:cloud-arrow-right-outline
              v-if="streamPathIcon === 'relay'"
              key="relay"
              v-tooltip.bottom="{ value: t('live.player.relay_connected') }"
              class="w-5 h-5 shrink-0 text-white/80 drop-shadow-md"
            />
            <i-material-symbols:info-outline
              v-else-if="streamPathIcon === 'relay-off'"
              key="relay-off"
              v-tooltip.bottom="{ value: t('live.player.relay_suggestion') }"
              class="w-5 h-5 shrink-0 text-white/80 drop-shadow-md"
            />
          </TransitionGroup>

          <Transition
            enter-active-class="transition-opacity duration-300 ease-out"
            enter-from-class="opacity-0"
            leave-active-class="transition-opacity duration-200 ease-in"
            leave-to-class="opacity-0"
          >
            <div v-if="showDescription && eventDescription" class="ai-description-overlay">
              <i-tabler:sparkles class="w-4 h-4 text-white/90 shrink-0 mt-0.5" />
              <div class="min-w-0">
                <p class="text-sm font-semibold text-white">{{ eventDescription.title }}</p>
                <p class="text-xs text-white/85 mt-1">{{ eventDescription.description }}</p>
              </div>
            </div>
          </Transition>

          <CuiCameraZoomable
            ref="arBoxRef"
            :state="zoomState"
            data-native-pip-keep
            :disabled="ownZoom || (expandableCard && !isExpanded) || !isHoveredZoom || liveResting || gridSearchActive || pictureBlocked"
            :enable-control-button="false"
            :dbl-click-enabled="false"
            :min-zoom="1"
            :max-zoom="effectiveMaxZoom"
            :selector="ownZoom ? 'disabled' : `[data-zoomable-content='${randomId}']`"
            zoom-origin="pointer"
            class="ar-box flex items-center justify-center"
            :style="arStyle"
            :class="{ 'zoom-constraining': isConstraining, 'touch-none': ownZoom }"
            @panned="onZoomPan"
            @zoom="onZoomPan"
            @pointerdown.capture="rememberPointer"
            @pointerup.self="onBarsTap"
            @dblclick="onDoubleClickZoom"
            @touchstart="onContentTouchStart"
            @touchmove="onContentTouchMove"
            @touchend="onContentTouchEnd"
            @mousedown="onContentMouseDown"
            @wheel="onContentWheel"
          >
            <div ref="videoBoxRef" :data-zoomable-content="randomId" class="relative h-full min-w-0" :style="videoWrapperStyle">
              <div class="absolute inset-0 pointer-events-none" :class="showPtz || timelineOverVideo ? 'z-3' : 'z-7'">
                <CuiShortcuts
                  v-if="!liveResting && !liveBlocked && shortcutsAvailable"
                  :camera-name
                  :visible="shortcutsVisible"
                  :editing="shortcutsEditMode"
                  :interaction-locked="zoomValue > 1"
                />

                <Button
                  v-if="
                    shortcutsVisible &&
                    (!shortcutsEditMode || cameraStream.isFullscreen.value) &&
                    shortcutsAvailable &&
                    !isSharedAccount() &&
                    !gridSearchActive &&
                    !timelineOverVideo &&
                    !showPtz &&
                    !liveResting &&
                    !liveBlocked
                  "
                  v-tooltip.bottom="{ value: shortcutsEditMode ? t('live.shortcut.finish_editing') : t('live.shortcut.edit') }"
                  class="cui-card-top-start dark-mode pointer-events-auto absolute top-[10px] bg-black/20 hover:bg-black/40 active:bg-black/60"
                  :class="besideBackButton ? 'left-16' : 'left-4'"
                  rounded
                  text
                  severity="contrast"
                  @click="shortcutsEditMode ? exitShortcutsEditMode() : enterShortcutsEditMode()"
                >
                  <template #icon>
                    <i-lucide:check v-if="shortcutsEditMode" class="w-5 h-5" />
                    <i-lucide:pencil v-else class="w-5 h-5" />
                  </template>
                </Button>
              </div>

              <div class="absolute inset-0 z-3 pointer-events-none">
                <CuiBBoxPlayground
                  v-if="boundingBoxOverlay && !inStandby && !nvrPlaybackVisible && !liveBlocked && !frozen"
                  ref="detectionCanvasRef"
                  :classes="bboxClasses"
                />

                <CuiPolygon
                  v-if="zoneState && !liveResting && !liveBlocked"
                  :camera-zones
                  :camera-lines
                  :motion-zones="cameraMotionZones"
                  :alert-zones="cameraAlertZones"
                  :autotrack-zones="cameraAutotrackZones"
                  show-labels
                />

                <CuiPolygon v-if="privacyOverlay && cameraPrivacyZones.length && !liveResting" :camera-zones="[]" :privacy-zones="cameraPrivacyZones" />

                <CuiGridSearch
                  v-if="gridSearch?.active.value && !liveBlocked"
                  :model-value="gridSearch.regions.value"
                  @update:model-value="
                    (v) => {
                      if (gridSearch) gridSearch.regions.value = v;
                    }
                  "
                />

                <CuiHeatmap v-if="heatmapEnabled && camera && !liveBlocked" :camera-id="camera._id" />

                <CuiSimilarPicker
                  v-if="frozen && camera"
                  :camera
                  :frame="still"
                  :point="stillPoint"
                  still
                  continuable
                  @pick="pickFrozen"
                  @continue="releaseFrozen(true)"
                />

                <div v-if="findUnavailable" class="find-unavailable">
                  <span class="find-unavailable-pill">
                    <i-tabler:zoom-cancel class="w-4 h-4 shrink-0" />
                    <span class="truncate">{{ $t('search.picture.no_object_detection') }}</span>
                  </span>
                </div>
              </div>

              <div v-if="playbackNotice" class="absolute inset-0 z-3 bg-black pointer-events-none overflow-hidden">
                <div v-if="liveCamera && !liveBlocked" class="w-full h-full blur-xs">
                  <CuiCameraSnapshot :camera="liveCamera" :show-loading-screen="false" :image-style="{ objectFit: 'fill' }" />
                </div>
                <div class="absolute inset-0 flex items-center justify-center bg-black/60">
                  <CuiMediaNotice :title="$t(playbackNotice.title)" :hint="$t(playbackNotice.hint)" :compact="!fullNotice">
                    <template #icon><component :is="playbackNotice.icon" /></template>
                  </CuiMediaNotice>
                </div>
              </div>

              <CuiCameraSnapshot
                v-if="liveCamera && !liveBlocked"
                key="snapshot"
                ref="snapshotRef"
                :camera="liveCamera"
                :refresh-every="liveResting ? snapshotInterval : undefined"
                :show-loading-screen="false"
                class="absolute inset-0 cursor-[inherit] z-0"
                :image-style="{ objectFit: 'fill' }"
                :class="{
                  'cursor-pointer': cardIsTappable && !picksPoint,
                  'cursor-crosshair': picksPoint,
                  'pointer-events-none': !cardIsTappable && !canFind,
                }"
                @pointerdown="onCardPointerDown"
                @pointermove="onCardPointerMove"
                @pointerup="onCardPointerUp"
                @pointercancel="onCardPointerUp"
                @contextmenu="onCardContextMenu"
                @click="onCardClick"
              />

              <div
                :ref="
                  (el) => {
                    if (el) cameraStream.containerElement.value = el as HTMLElement;
                  }
                "
                :data-player-id="randomId"
                class="w-full h-full cursor-[inherit] relative z-1"
                :class="{
                  'cursor-pointer': cardIsTappable && !picksPoint,
                  'cursor-crosshair': picksPoint,
                }"
                @pointerdown="onCardPointerDown"
                @pointermove="onCardPointerMove"
                @pointerup="onCardPointerUp"
                @pointercancel="onCardPointerUp"
                @contextmenu="onCardContextMenu"
                @click="onCardClick"
              />

              <div v-if="aimPoint" :key="`${aimPoint.x}:${aimPoint.y}`" class="aim-ring" :style="aimRingStyle" @animationend="aimPoint = undefined" />
            </div>
          </CuiCameraZoomable>

          <div
            v-if="(!liveResting || snapshotInterval) && (showCameraName || liveIndicatorOverlay)"
            class="camera-name-line absolute top-0 w-full p-4 flex items-center gap-2 pointer-events-none"
            :class="liveBlocked ? 'z-9' : 'z-6'"
          >
            <div
              v-if="liveIndicatorOverlay"
              class="w-[10px] h-[10px] rounded-full shadow-md shrink-0"
              :class="pictureBlocked ? 'bg-gray-500' : nvrPlaybackVisible ? 'bg-sky-500' : streamFinishedLoading ? 'bg-red-500' : 'bg-gray-500'"
            />
            <span v-if="showCameraName" class="text-sm font-semibold p-2 bg-black/60 rounded-xl text-white truncate max-w-[60%]">{{ cameraName }}</span>
          </div>

          <Transition name="fade-2">
            <div
              v-if="showControl"
              class="control-bar absolute inset-x-0 z-6 dark-mode pointer-events-none"
              :class="{ 'control-bar-tiny': isTinyPlayer, 'control-bar-top cui-top-line': controlsOnTop }"
            >
              <div class="control-bar-gradient" />
              <div class="relative flex items-center gap-1 px-3 pb-3 pt-8">
                <div class="flex items-center gap-0.5 pointer-events-auto">
                  <Button
                    v-if="controlRewindButton && controlBarLayout.rewind.inline"
                    :disabled="!nvr"
                    fluid
                    text
                    severity="contrast"
                    class="control-bar-btn"
                    @click="toggleRewind"
                  >
                    <template #icon>
                      <i-mdi:rewind-30 class="w-[18px] h-[18px]" />
                    </template>
                  </Button>

                  <Button v-if="controlPlayPauseButton" :disabled="isLoading" fluid text severity="contrast" class="control-bar-btn" @click="togglePlay">
                    <template #icon>
                      <i-basil:play-solid v-if="!showPlayPauseIcon" class="w-[18px] h-[18px]" />
                      <i-basil:pause-solid v-else class="w-[18px] h-[18px]" />
                    </template>
                  </Button>

                  <Button
                    v-if="controlFastForwardButton && controlBarLayout.fastForward.inline"
                    :disabled="nvrMode === 'idle'"
                    fluid
                    text
                    severity="contrast"
                    class="control-bar-btn"
                    @click="toggleFastForward"
                  >
                    <template #icon>
                      <i-mdi:fast-forward-30 class="w-[18px] h-[18px]" />
                    </template>
                  </Button>

                  <Button
                    v-if="controlBarLayout.speed.inline"
                    :disabled="nvrMode === 'idle'"
                    fluid
                    text
                    severity="contrast"
                    class="control-bar-btn"
                    style="font-size: 12px; font-weight: 600"
                    @click="toggleOverlay('speed', () => speedPopoverRef?.toggle($event))"
                  >
                    <template #icon>
                      <span>{{ nvr?.speed.value ?? 1 }}×</span>
                    </template>
                  </Button>
                </div>

                <div class="flex-1" />

                <div class="flex items-center gap-0.5 pointer-events-auto">
                  <Button
                    v-if="canFind && controlBarLayout.search.inline"
                    v-tooltip.top="{ value: $t('search.picture.find_object') }"
                    fluid
                    text
                    severity="contrast"
                    class="control-bar-btn"
                    :class="{ '!text-primary': findViewOpen }"
                    @click="toggleFindView"
                  >
                    <template #icon>
                      <i-tabler:zoom-scan class="w-[18px] h-[18px]" />
                    </template>
                  </Button>

                  <Button
                    v-if="controlSpeakerButton && controlBarLayout.speaker.inline"
                    :disabled="!streamHasSound || isLoading"
                    fluid
                    text
                    severity="contrast"
                    class="control-bar-btn"
                    @click="toggleMute()"
                  >
                    <template #icon>
                      <i-heroicons:speaker-wave-16-solid v-if="speakerOn" class="w-[18px] h-[18px]" />
                      <i-heroicons:speaker-x-mark-16-solid v-else class="w-[18px] h-[18px]" />
                    </template>
                  </Button>

                  <Button
                    v-if="canTalk && controlBarLayout.microphone.inline"
                    :disabled="micButtonDisabled"
                    fluid
                    text
                    severity="contrast"
                    class="control-bar-btn"
                    @click="toggleMicrophone(undefined, true)"
                  >
                    <template #icon>
                      <i-mage:microphone-fill v-if="micActive" class="w-[18px] h-[18px]" />
                      <i-mage:microphone-mute-fill v-else class="w-[18px] h-[18px]" />
                    </template>
                  </Button>

                  <Button
                    v-if="controlPipButton && controlBarLayout.pip.inline"
                    :disabled="!pipAvailable"
                    fluid
                    text
                    severity="contrast"
                    class="control-bar-btn"
                    @click="togglePictureInPicture"
                  >
                    <template #icon>
                      <i-fluent:picture-in-picture-16-regular v-if="!isPip" class="w-[18px] h-[18px]" />
                      <i-fluent:picture-in-picture-16-filled v-else class="w-[18px] h-[18px]" />
                    </template>
                  </Button>

                  <Button
                    v-if="showExpandButton && controlBarLayout.expand.inline"
                    v-tooltip.top="{ value: isExpanded ? $t('live.player.shrink') : $t('live.player.expand') }"
                    fluid
                    text
                    severity="contrast"
                    class="control-bar-btn"
                    @click="toggleExpand"
                  >
                    <template #icon>
                      <i-eva:collapse-outline v-if="isExpanded" class="w-[18px] h-[18px]" />
                      <i-eva:expand-outline v-else class="w-[18px] h-[18px]" />
                    </template>
                  </Button>

                  <Button
                    v-if="hasMoreMenuItems || showFullscreenMenu"
                    fluid
                    text
                    severity="contrast"
                    class="control-bar-btn"
                    :class="{ '!text-primary': fullscreenMenuActive }"
                    @click="toggleOverlay('more', () => morePopoverRef?.toggle($event))"
                  >
                    <template #icon>
                      <i-lucide:more-vertical class="w-[18px] h-[18px]" />
                    </template>
                  </Button>

                  <Button v-if="controlFsButton" :disabled="isLoading" fluid text severity="contrast" class="control-bar-btn" @click="toggleFs">
                    <template #icon>
                      <i-mingcute:fullscreen-fill v-if="!cameraStream.isFullscreen.value" class="w-[18px] h-[18px]" />
                      <i-mingcute:fullscreen-exit-fill v-else class="w-[18px] h-[18px]" />
                    </template>
                  </Button>

                  <Button
                    v-if="showOpenCameraButton"
                    v-tooltip.top="{ value: $t('cameras.page.open') }"
                    fluid
                    text
                    severity="contrast"
                    class="control-bar-btn"
                    @click="openCamera"
                  >
                    <template #icon>
                      <i-fluent:open-32-filled class="w-[18px] h-[18px]" />
                    </template>
                  </Button>
                </div>
              </div>

              <Popover
                v-if="mountedOverlays.speed"
                ref="speedPopoverRef"
                class="more-menu-popover dark-mode"
                :append-to="popoverAppendTarget"
                @show="controlBarPopoverOpen = true"
                @hide="controlBarPopoverOpen = false"
              >
                <div class="flex flex-col min-w-[60px]">
                  <button
                    v-for="opt in speedOptions"
                    :key="opt"
                    class="more-menu-item justify-center"
                    :class="{ 'more-menu-item-active': (nvr?.speed.value ?? 1) === opt }"
                    @click="
                      nvr?.setSpeed(opt);
                      speedPopoverRef?.hide();
                    "
                  >
                    {{ opt }}×
                  </button>
                </div>
              </Popover>

              <Popover
                v-if="mountedOverlays.more"
                ref="morePopoverRef"
                class="more-menu-popover dark-mode"
                :append-to="popoverAppendTarget"
                @show="morePopoverOpen = true"
                @hide="morePopoverOpen = false"
              >
                <div class="flex flex-col">
                  <button
                    v-if="canFind && controlBarLayout.search.inMenu"
                    class="more-menu-item"
                    :class="{ 'more-menu-item-active': findViewOpen }"
                    @click="
                      toggleFindView();
                      morePopoverRef?.hide();
                    "
                  >
                    <i-tabler:zoom-scan class="w-[18px] h-[18px] shrink-0" />
                    <span>{{ $t('search.picture.find_object') }}</span>
                  </button>

                  <button
                    v-if="controlRewindButton && controlBarLayout.rewind.inMenu"
                    :disabled="!nvr"
                    class="more-menu-item"
                    @click="
                      toggleRewind();
                      morePopoverRef?.hide();
                    "
                  >
                    <i-mdi:rewind-30 class="w-[18px] h-[18px] shrink-0" />
                    <span>{{ $t('live.player.rewind') }}</span>
                  </button>

                  <button
                    v-if="controlFastForwardButton && controlBarLayout.fastForward.inMenu"
                    :disabled="nvrMode === 'idle'"
                    class="more-menu-item"
                    @click="
                      toggleFastForward();
                      morePopoverRef?.hide();
                    "
                  >
                    <i-mdi:fast-forward-30 class="w-[18px] h-[18px] shrink-0" />
                    <span>{{ $t('live.player.fast_forward') }}</span>
                  </button>

                  <button v-if="controlBarLayout.speed.inMenu" :disabled="nvrMode === 'idle'" class="more-menu-item" @click="openSpeedFromMore($event)">
                    <i-mdi:speedometer class="w-[18px] h-[18px] shrink-0" />
                    <span>{{ $t('live.player.speed', { speed: nvr?.speed.value ?? 1 }) }}</span>
                  </button>

                  <button
                    v-if="controlSpeakerButton && controlBarLayout.speaker.inMenu"
                    :disabled="!streamHasSound || isLoading"
                    class="more-menu-item"
                    @click="
                      toggleMute();
                      morePopoverRef?.hide();
                    "
                  >
                    <i-heroicons:speaker-wave-16-solid v-if="speakerOn" class="w-[18px] h-[18px] shrink-0" />
                    <i-heroicons:speaker-x-mark-16-solid v-else class="w-[18px] h-[18px] shrink-0" />
                    <span>{{ speakerOn ? $t('common.action.mute') : $t('common.action.unmute') }}</span>
                  </button>

                  <button
                    v-if="showExpandButton && controlBarLayout.expand.inMenu"
                    class="more-menu-item"
                    @click="
                      toggleExpand();
                      morePopoverRef?.hide();
                    "
                  >
                    <i-eva:collapse-outline v-if="isExpanded" class="w-[18px] h-[18px] shrink-0" />
                    <i-eva:expand-outline v-else class="w-[18px] h-[18px] shrink-0" />
                    <span>{{ isExpanded ? $t('live.player.shrink') : $t('live.player.expand') }}</span>
                  </button>

                  <button
                    v-if="canTalk && controlBarLayout.microphone.inMenu"
                    :disabled="micButtonDisabled"
                    class="more-menu-item"
                    @click="
                      toggleMicrophone(undefined, true);
                      morePopoverRef?.hide();
                    "
                  >
                    <i-mage:microphone-fill v-if="micActive" class="w-[18px] h-[18px] shrink-0" />
                    <i-mage:microphone-mute-fill v-else class="w-[18px] h-[18px] shrink-0" />
                    <span>{{ $t('live.player.two_way_audio') }}</span>
                  </button>

                  <button
                    v-if="controlPipButton && controlBarLayout.pip.inMenu"
                    :disabled="!pipAvailable"
                    class="more-menu-item"
                    @click="
                      togglePictureInPicture();
                      morePopoverRef?.hide();
                    "
                  >
                    <i-fluent:picture-in-picture-16-regular v-if="!isPip" class="w-[18px] h-[18px] shrink-0" />
                    <i-fluent:picture-in-picture-16-filled v-else class="w-[18px] h-[18px] shrink-0" />
                    <span>{{ isPip ? $t('live.player.hide_pip') : $t('live.player.show_pip') }}</span>
                  </button>

                  <template v-if="showFullscreenMenu">
                    <div v-if="hasMoreMenuItems" class="more-menu-divider" />
                    <label v-for="item in fullscreenMenuItems" :key="item.key" class="more-menu-item" :class="{ 'more-menu-item--disabled': item.disabled }">
                      <component :is="item.icon" class="w-[18px] h-[18px] shrink-0" />
                      <span class="mr-auto">{{ item.label }}</span>
                      <ToggleSwitch :model-value="item.toggleState" :disabled="item.disabled" @update:model-value="item.onClick?.()" />
                    </label>
                    <button v-if="routerLink" class="more-menu-item" @click="openCamera">
                      <i-fluent:open-32-filled class="w-[18px] h-[18px] shrink-0" />
                      <span>{{ $t('cameras.page.open') }}</span>
                    </button>
                  </template>
                </div>
              </Popover>
            </div>
          </Transition>

          <Transition name="fade-2">
            <div v-if="zoomedIn" class="zoom-minimap" :class="{ 'zoom-minimap-raised': showControl && !controlsOnTop, 'zoom-minimap-centered': showPtz }">
              <CuiCameraMinimapViewport class="zoom-minimap-viewport" :viewport-style="zoomMinimapStyle" />
            </div>
          </Transition>
        </div>

        <div ref="timelineDockRef" class="timeline-dock" :style="{ height: timelineDocked ? `${HORIZONTAL_TIMELINE_HEIGHT}px` : '0px' }" />

        <div
          v-if="toolbar"
          :class="[
            'relative w-full min-h-[60px] h-[60px] camera-toolbar-background border-t-[1px] border-color flex items-center justify-between py-2 px-4 gap-1 z-10',
            toolbarClass,
            { 'pointer-events-none opacity-50': gridSearchActive },
          ]"
          :style="[toolbarStyle]"
        >
          <div
            v-if="growsWithZoom"
            class="absolute left-0 right-0 top-0.5 h-5 flex items-center justify-center cursor-ns-resize touch-none z-20"
            @mousedown="onResizeStart"
            @touchstart.passive="onResizeTouchStart"
          >
            <div class="w-9 h-1 rounded-full bg-surface-400/50" />
          </div>
          <div class="flex items-center gap-2 min-w-0">
            <ProgressSpinner v-if="streamIsLoading" stroke-width="5" class="w-[10px] h-[10px] shrink-0" :class="nvrPlaybackVisible ? 'nvr-spinner' : ''" />
            <div
              v-else
              class="w-[10px] h-[10px] rounded-full shrink-0"
              :class="pictureBlocked ? 'bg-gray-500' : nvrPlaybackVisible ? 'bg-sky-500' : 'bg-primary-500'"
            ></div>
            <span class="text-base font-semibold truncate">{{ cameraName }}</span>
            <i-fluent:video-off-32-filled v-if="cameraDisabled" v-tooltip.top="{ value: $t('cameras.state.disabled') }" class="w-4 h-4 text-red-400 shrink-0" />
            <i-mdi:eye-off v-else-if="isPrivate" v-tooltip.top="{ value: privacyText }" class="w-4 h-4 text-violet-400 shrink-0" />
            <i-solar:moon-sleep-bold v-else-if="isSnoozed" v-tooltip.top="{ value: $t('quick_actions.snooze.status') }" class="w-4 h-4 text-amber-400 shrink-0" />
          </div>

          <div class="ml-auto"></div>

          <template v-if="!liveBlocked">
            <Button
              v-if="toolbarPipToggleButton"
              v-tooltip.top="{ value: $t('live.player.toggle_pip') }"
              fluid
              text
              severity="contrast"
              class="cui-icon-lg not-hover:text-surface-400 flipped-h"
              :class="{ active: toolbarPipToggleActive }"
              @click="emit('togglePip')"
            >
              <template #icon>
                <i-mdi:picture-in-picture-bottom-right width="100%" height="100%" />
              </template>
            </Button>

            <Button
              v-if="toolbarShortcutsButton"
              v-tooltip.top="{ value: shortcutsEditMode ? $t('live.shortcut.finish_editing') : $t('live.shortcut.title') }"
              fluid
              text
              :severity="shortcutsEditMode ? 'danger' : 'contrast'"
              class="cui-icon-lg"
              :class="{ 'not-hover:text-surface-400': !shortcutsEditMode, active: shortcutsVisible && !shortcutsEditMode }"
              @click="shortcutsEditMode ? exitShortcutsEditMode() : toggleShortcuts()"
            >
              <template #icon>
                <i-lucide:check v-if="shortcutsEditMode" width="100%" height="100%" />
                <i-lucide:layout-grid v-else-if="!shortcutsVisible" width="100%" height="100%" />
                <i-lucide:layout-grid v-else width="100%" height="100%" />
              </template>
            </Button>
          </template>

          <Button
            v-if="toolbarTimelineButton && canTimeline"
            v-tooltip.top="{ value: timelineState ? $t('live.player.hide_timeline') : $t('live.player.show_timeline') }"
            :disabled="showPtz"
            fluid
            text
            severity="contrast"
            class="cui-icon-lg not-hover:text-surface-400"
            :class="{ active: timelineState }"
            @click="toggleTimeline"
          >
            <template #icon>
              <i-mingcute:timeline-line v-if="!timelineState" width="100%" height="100%" />
              <i-mingcute:timeline-fill v-else width="100%" height="100%" />
            </template>
          </Button>

          <Button
            v-if="toolbarAskButton && !liveBlocked && can('assistant:write')"
            v-tooltip.top="{ value: $t('assistant.chat.ask') }"
            fluid
            text
            severity="contrast"
            class="cui-icon-lg not-hover:text-surface-400"
            @click="askAssistant"
          >
            <template #icon>
              <i-tabler:sparkles width="100%" height="100%" />
            </template>
          </Button>

          <Button
            v-if="castTargets.length && can('cast:write') && !liveForbidden"
            v-tooltip.top="{ value: $t('live.player.cast') }"
            fluid
            text
            severity="contrast"
            class="cui-icon-lg not-hover:text-surface-400"
            @click="toggleOverlay('cast', () => castMenuRef?.toggleMenu($event))"
          >
            <template #icon>
              <i-mdi:cast width="100%" height="100%" />
            </template>
          </Button>

          <Button
            v-if="!liveBlocked"
            v-tooltip.top="{ value: $t('live.player.layers') }"
            fluid
            text
            severity="contrast"
            class="cui-icon-lg"
            :class="layerMenuActive ? '!text-primary' : 'not-hover:text-surface-400'"
            @click="toggleOverlay('layers', () => layerMenuRef?.toggleMenu($event))"
          >
            <template #icon>
              <i-tabler:stack-2 width="100%" height="100%" />
            </template>
          </Button>

          <Button
            v-if="actionMenuItems.length"
            v-tooltip.top="{ value: $t('common.action.more') }"
            fluid
            text
            severity="contrast"
            class="cui-icon-lg not-hover:text-surface-400"
            @click="toggleOverlay('actions', () => actionMenuRef?.toggleMenu($event))"
          >
            <template #icon>
              <i-lucide:more-vertical width="100%" height="100%" />
            </template>
          </Button>

          <Button
            v-if="toolbarSettingsButton && canOpenSettings(cameraId)"
            v-tooltip.top="{ value: $t('common.section.settings') }"
            fluid
            text
            severity="contrast"
            class="cui-icon-lg not-hover:text-surface-400"
            :class="{ active: drawer.isOpen.value }"
            @click="drawer.open({ cameraName })"
          >
            <template #icon>
              <i-mdi:cog-outline v-if="!drawer.isOpen.value" width="100%" height="100%" />
              <i-mdi:cog v-else width="100%" height="100%" />
            </template>
          </Button>
        </div>
      </template>
    </Card>

    <CuiMenu v-if="mountedOverlays.layers" ref="layerMenuRef" :items="layerMenuItems"></CuiMenu>
    <CuiMenu v-if="mountedOverlays.actions" ref="actionMenuRef" :items="actionMenuItems"></CuiMenu>

    <CuiMenu v-if="mountedOverlays.cast" ref="castMenuRef" :items="castMenuItems"></CuiMenu>

    <CuiMenu
      v-if="mountedOverlays.ptzPreset"
      ref="ptzPresetMenuRef"
      :sheet="false"
      :items="ptzPresetMenuItems"
      @show="controlBarPopoverOpen = true"
      @hide="controlBarPopoverOpen = false"
      :popover="appendedMenuPopover"
    ></CuiMenu>
  </div>
</template>

<script setup lang="ts">
import {
  useCameraActivity,
  useCameraStream,
  useClassifierSensors,
  useFaceSensor,
  useLicensePlateSensor,
  useMotionSensor,
  useObjectSensor,
  useTopmostFullscreenElement,
} from '@camera.ui/browser';
import { mergeWith } from '@camera.ui/common/utils';
import { NvrPlaybackKey, NvrPlaybackMapKey, playheadUs, useRecordingLocks } from '@camera.ui/nvr';
import { createSourceName } from '@shared/types';
import ShortcutsIcon from '~icons/lucide/layout-grid';
import PipSourceIcon from '~icons/mdi/picture-in-picture-bottom-right';
import TimelineFillIcon from '~icons/mingcute/timeline-fill';
import TimelineIcon from '~icons/mingcute/timeline-line';

import { CamerasQuery } from '@/api/routes/cameras.js';
import { castFn } from '@/api/routes/cast.js';
import { asyncComponent } from '@/common/asyncComponent.js';
import { playerFrame } from '@/common/cameraOptions.js';
import { usePrivacyActive, usePrivacyLabel, usePrivacySwitch } from '@/common/cameraPrivacy.js';
import { formatMoment } from '@/common/format.js';
import { hapticImpact } from '@/common/haptics.js';
import { nativePip } from '@/common/pipService.js';
import { randomLetter } from '@/common/utils.js';
import { FindObjectKey } from '@/components/CuiFindObjectView/types.js';
import { GridSearchKey } from '@/components/CuiGridSearch/types.js';
import { refusedNotice } from '@/components/CuiMediaNotice/refused.js';
import { MEDIA_NOTICE_FULL_WIDTH, PLAYBACK_NOTICES } from '@/components/CuiMediaNotice/types.js';
import { useCameraPtz } from '@/components/CuiPTZControl/useCameraPtz.js';
import { resolveEventIcons } from '@/utils/eventIcons.js';
import { frozenReaction } from '@/utils/frozenPicture.js';
import { createLongPress } from '@/utils/longPress.js';
import { maskPrivacyZones } from '@/utils/privacyMask.js';
import { CAMERA_CARD_DEFAULTS, CONTROL_BAR_PRIORITY } from './types.js';
import { useCameraMicrophone } from './useCameraMicrophone.js';
import { useStreamPathInfo } from './useStreamPathInfo.js';

import type { PipContent } from '@/common/pipService.js';
import type CuiBBoxPlayground from '@/components/CuiBBoxPlayground/CuiBBoxPlayground.vue';
import type { RecordOnRequestProps } from '@/components/CuiDialog/templates/RecordOnRequest/types.js';
import type { ShareFormProps } from '@/components/CuiDialog/templates/ShareForm/types.js';
import type { FindPick } from '@/components/CuiFindObjectView/types.js';
import type CuiMenu from '@/components/CuiMenu/CuiMenu.vue';
import type { MenuItem } from '@/components/CuiMenu/types.js';
import type { SimilarResultOpen } from '@/components/CuiSimilarResults/types.js';
import type { VideoStreamingMode } from '@camera.ui/browser';
import type { CuiTimeline as CuiTimelineComponent, NvrPlayback, TimelineSegment } from '@camera.ui/nvr';
import type { Detection, DetectionLabel, FaceDetection, PTZPoint, StreamingRole, StreamingSource, TrackedDetection } from '@camera.ui/sdk';
import type { PassThrough } from '@openvue/core';
import type { DBCamera } from '@shared/types';
import type { CardPassThroughOptions, Popover } from 'openvue';
import type { CSSProperties, WatchHandle } from 'vue';
import type { ZoomableEvent } from 'vue-zoomable';
import type { ControlBarItem, CuiCameraCardEmits, CuiCameraCardModels, CuiCameraCardProps, LiveActivity } from './types.js';

const ShareForm = asyncComponent(() => import('@/components/CuiDialog/templates/ShareForm/ShareForm.vue'));
const RecordOnRequest = asyncComponent(() => import('@/components/CuiDialog/templates/RecordOnRequest/RecordOnRequest.vue'));
const CuiTimeline = asyncComponent(() => import('./embeddedTimeline.js'));
const CuiFindObjectView = asyncComponent(() => import('@/components/CuiFindObjectView/CuiFindObjectView.vue'));

const camerasQuery = new CamerasQuery();

const props = withDefaults(defineProps<CuiCameraCardProps>(), CAMERA_CARD_DEFAULTS);

const emit = defineEmits<CuiCameraCardEmits>();

const activityMode = defineModel<CuiCameraCardModels['activityMode']>('activityMode');
const sourceRole = defineModel<CuiCameraCardModels['sourceRole']>('sourceRole');
const streamingMode = defineModel<CuiCameraCardModels['streamingMode']>('streamingMode');

const { leaveCamera } = useBackNavigation();
const log = useLogger();
const router = useRouter();
const routerStore = useRouterStore();
const drawer = useCuiCameraDrawer();
const { mounted: mountedOverlays, toggleOverlay } = useLazyOverlays<'layers' | 'actions' | 'cast' | 'ptzPreset' | 'speed' | 'more'>();
const dialog = useCuiDialog();
const toast = useCuiToast();
const notificationsSocket = useNotificationsSocket();
const { connect: connectStreamStatus, onSourceCodecsChange } = useStreamStatus();
const { mdBreakpoint } = useSharedCuiBreakpoint();
const { width: windowWidth } = useSharedWindowSize();
const { isPipSupported } = useSharedCuiUserAgent();
const { t } = useI18n();
const { switching: privacySwitching, setPrivacy } = usePrivacySwitch();
const { pressed: isMousePressed } = useMousePressed();

const {
  cameraInfo,
  backButton,
  swipeCloses,
  doubleClickZoom,
  expandableCard,
  flatCard,
  cardFit,
  resizable,
  playerFormat,
  cardProps,
  routerLink,
  cardClickAction,
  viewTransition,
  cardBackgroundColor,
  timelineContainerId,
  cameraNameOverlay,
  liveIndicatorOverlay,
  detectionIndicatorOverlay,
  detectionIconsOverlay,
  boundingBoxOverlay,
  privacyOverlay,
  compactNotice,
  control,
  controlFastForwardButton,
  controlFsButton,
  controlMicrophoneButton,
  controlPipButton,
  controlPlayPauseButton,
  controlRewindButton,
  controlSpeakerButton,
  fullscreenShortcuts,
  fullscreenTimeline,
  embeddedTimeline,
  subcontrol,
  subcontrolPtzButton,
  toolbar,
  toolbarAskButton,
  toolbarClass,
  toolbarDetectionButton,
  toolbarPipToggleButton,
  toolbarPipToggleActive,
  toolbarSettingsButton,
  toolbarShareButton,
  toolbarShortcutsButton,
  toolbarSnapshotButton,
  toolbarStyle,
  toolbarTimelineButton,
  toolbarZoneButton,
  toolbarDescriptionButton,
  eventDescription,
  currentEvent,
  showShortcuts,
  snapshotInterval,
} = toRefs(props);

camerasQuery.toggleQueryActivator('getCameraQuery', false);
const { data: cameraObj, isBusy: cameraLoading } = camerasQuery.getCameraQuery(typeof cameraInfo.value === 'string' ? cameraInfo.value : '');

const UNIFIED_MAX_ZOOM = 5;
const CONTROLS_MAX_ZOOM = 1.25;
const PLAYER_TINY_BREAKPOINT = 200;
const CONTROL_BAR_SLOT = 38;
const CONTROL_BAR_INSET = 32;
const HORIZONTAL_TIMELINE_HEIGHT = 200;
const MIN_TIMELINE_HEIGHT = 150;
const STREAM_WAKE_TIMEOUT_MS = 10_000;
const EMBEDDED_TIMELINE_VIEWS: TimelineSegment[] = ['timeline'];
const PRIVACY_REFUSAL = 'camera is in privacy mode';

const randomId = randomLetter();
const speedOptions = [0.25, 0.5, 1, 2, 4, 8];

const showDescription = ref(false);

const layerMenuRef = useTemplateRef<InstanceType<typeof CuiMenu>>('layerMenuRef');
const actionMenuRef = useTemplateRef<InstanceType<typeof CuiMenu>>('actionMenuRef');
const castMenuRef = useTemplateRef<InstanceType<typeof CuiMenu>>('castMenuRef');
const ptzPresetMenuRef = useTemplateRef<InstanceType<typeof CuiMenu>>('ptzPresetMenuRef');
const detectionCanvasRef = useTemplateRef<InstanceType<typeof CuiBBoxPlayground>>('detectionCanvasRef');
const embeddedTimelineRef = useTemplateRef<InstanceType<typeof CuiTimelineComponent>>('embeddedTimelineRef');
const playerContainerRef = useTemplateRef('playerContainerRef');
const timelineDockRef = useTemplateRef<HTMLElement>('timelineDockRef');
const arBoxRef = useTemplateRef<HTMLElement>('arBoxRef');
const videoBoxRef = useTemplateRef<HTMLElement>('videoBoxRef');
const speedPopoverRef = useTemplateRef<InstanceType<typeof Popover>>('speedPopoverRef');
const morePopoverRef = useTemplateRef<InstanceType<typeof Popover>>('morePopoverRef');

const nvrMap = inject(NvrPlaybackMapKey, undefined);
const nvrDirect = inject(NvrPlaybackKey, undefined);
const gridSearch = inject(GridSearchKey, undefined);
const find = inject(FindObjectKey, undefined);

useTimelineEntryMenu(embeddedTimelineRef);
const { openOnCamera, openSimilarSearch } = useSimilarSearchRoute();

const isHoveredZoom = useElementHover(playerContainerRef, { delayLeave: 0 });
const playerContainer = useElementSize(playerContainerRef);
const arBoxSize = useElementSize(arBoxRef);

const isAdapting = ref(false);
const liveFailing = ref(false);
const liveFailureReason = shallowRef<Error>();
const privacyRefused = ref(false);
const panValue = ref({ x: 0, y: 0 });
const zoomValue = ref(1);
const zoomState = { pan: panValue, zoom: zoomValue };
const lastZoom = ref(1);
const isConstraining = ref(false);
const internalExpanded = ref(false);
const shortcutsVisible = ref(false);
const shortcutsEditMode = ref(false);
const ptzState = ref(false);
const aimPoint = shallowRef<PTZPoint>();
const timelineState = ref(false);
const heatmapEnabled = ref(false);
const zoneState = ref(false);
const muted = ref(true);
const timelineScrolling = ref(false);
const embeddedTimelineStart = ref<number>();
const bboxEnabled = ref(false);
const controlBarPopoverOpen = ref(false);
const morePopoverOpen = ref(false);

const controls = useControlsVisibility(() => (control.value ? playerContainerRef.value : null), {
  held: () => controlBarPopoverOpen.value || morePopoverOpen.value || ptzState.value,
});

let panAtPointerDown = { x: 0, y: 0 };
let revealOnTap = false;
let lastPointerType = 'mouse';
let isUserChangingResolution = false;
let classifierWatchers: WatchHandle[] = [];
let isUnmounting = false;
let releaseNvrContainer: (() => void) | null = null;

const {
  frozen,
  still,
  point: stillPoint,
  freezeAt,
  follow: followFrozen,
  release: releaseFrozen,
  stillPosition,
  pick: pickFrozen,
} = useFrozenPicture({
  camera: () => camera.value,
  box: () => videoBoxRef.value,
  capture: () => (nvrPlaybackVisible.value ? nvr.value?.captureSnapshot() : cameraStream.captureScreenshot()),
  position: () => ({ from: nvrPlaybackVisible.value ? 'playback' : 'live', atMs: nvrCurrentTimestamp.value / 1000 }),
  privacyZones: () => cameraPrivacyZones.value,
  pause: pauseForFreeze,
  resume: resumeAfterFreeze,
  settled: () => !nvrLoading.value && !timelineScrolling.value,
});

const longPress = createLongPress({
  onPress: ({ clientX, clientY }) => {
    if (!canLongPress.value) return;
    hapticImpact('medium');
    freezeAt(clientX, clientY);
    find?.openView();
  },
  onTouchTap: ({ clientX, clientY }) => {
    if (!findArmed.value || panMoved()) return false;
    freezeAt(clientX, clientY);
    return true;
  },
});

const cameraName = computed(() => (typeof cameraInfo.value === 'string' ? cameraInfo.value : cameraInfo.value.name));
const morphTarget = computed(() => viewTransition.value && routerStore.morphCamera === cameraName.value);
const camera = computed<DBCamera | undefined>(() => (typeof cameraInfo.value === 'string' ? cameraObj.value : cameraInfo.value));
const streamActivityMode = computed(() => {
  const mode = activityMode.value ?? camera.value?.interfaceSettings.activityMode ?? 'always-on';
  return snapshotInterval.value && mode !== 'activity' ? 'standby' : mode;
});
const cameraId = computed(() => camera.value?._id);

const nvr = computed<NvrPlayback | undefined>(() => {
  if (props.nvrController) return props.nvrController as NvrPlayback;
  if (props.isolatedStream) return undefined;
  if (nvrMap) {
    const cam = camera.value;
    const ctrl = cam ? nvrMap.value.get(cam._id) : undefined;
    if (ctrl) return ctrl;
  }
  return nvrDirect;
});

const nvrMode = computed(() => nvr.value?.mode.value ?? 'idle');
const nvrCurrentTimestamp = computed(() => nvr.value?.currentTimestamp.value ?? 0);
const nvrPlaybackVisible = computed(() => nvrMode.value !== 'idle');
const nvrLicenseRequired = computed(() => nvrPlaybackVisible.value && (nvr.value?.licenseRequired.value ?? false));
const nvrNoData = computed(() => nvrPlaybackVisible.value && !nvrLicenseRequired.value && (nvr.value?.noData.value ?? false));
const nvrForbidden = computed(() => nvrPlaybackVisible.value && (nvr.value?.forbidden.value ?? false));
const nvrPlaybackFailed = computed(() => nvrPlaybackVisible.value && !nvrLicenseRequired.value && (nvr.value?.playbackError.value ?? false));
const nvrLoading = computed(() => nvrPlaybackVisible.value && (nvr.value?.loading.value ?? false));
const codecUnsupported = computed(() => (nvrPlaybackVisible.value ? (nvr.value?.unsupported.value ?? false) : streamUnsupported.value));
const playbackNotice = computed(() => {
  if (nvrLicenseRequired.value) return PLAYBACK_NOTICES.license;
  if (nvrForbidden.value) return PLAYBACK_NOTICES[refusedNotice()];
  if (codecUnsupported.value) return nvrPlaybackVisible.value ? PLAYBACK_NOTICES.codec_recording : PLAYBACK_NOTICES.codec;
  if (nvrPlaybackFailed.value) return PLAYBACK_NOTICES.failed;
  if (nvrNoData.value) return PLAYBACK_NOTICES.no_recording;
  return undefined;
});
const degraded = computed(() => {
  if (nvrPlaybackVisible.value) return nvr.value?.playbackDegraded.value ?? null;
  if (!streamDegradedFrom.value || !streamDegradeReason.value) return null;
  return { from: streamDegradedFrom.value as string, to: activeResolution.value as string, reason: streamDegradeReason.value };
});
const degradedTooltip = computed(() => {
  if (!degraded.value) return '';
  const { from, to, reason } = degraded.value;
  const roleLabel = (role: string) => (role.startsWith('high') ? t('live.quality.high') : role.startsWith('mid') ? t('live.quality.mid') : t('live.quality.low'));
  const quality = roleLabel(to);
  if (reason === 'coverage') return t('live.quality_info.coverage', { from: roleLabel(from), quality });
  if (reason === 'connection') return t('live.quality_info.connection', { quality });
  if (reason === 'speed') return t('live.quality_info.speed', { quality });
  return t('live.quality_info.codec', { quality });
});
const liveFailedTooltip = computed(() =>
  liveFailureReason.value ? t('live.error.unavailable_reason', { reason: liveFailureReason.value.message }) : t('live.error.unavailable'),
);

const selectedStreamingMode = computed<VideoStreamingMode>(() => streamingMode.value ?? camera.value?.interfaceSettings.streamingMode ?? 'auto');
const selectedSourceRole = computed<StreamingSource>(() => sourceRole.value ?? camera.value?.interfaceSettings.streamingSource ?? 'auto');

const cameraAspectRatio = computed(() => {
  return camera.value?.interfaceSettings.aspectRatio.replace(':', '/') ?? '16/9';
});

const { camera: cameraDevice, isLoading: cameraDeviceLoading } = useCameraById(cameraName);

// the device's camera follows the server, the camera list can lag behind it
const liveCamera = computed(() => (cameraDevice.value?.camera.value ?? camera.value) as DBCamera | undefined);
const livePrivacy = usePrivacyActive(liveCamera);
const privacyText = usePrivacyLabel(liveCamera);

const topmostFullscreen = useTopmostFullscreenElement();
const fullscreenArea = useElementSize(topmostFullscreen);
const fullscreenInsets = computed(() => {
  // read again when a turn changes the size
  if (!topmostFullscreen.value || !fullscreenArea.width.value) return { top: 0, right: 0, bottom: 0, left: 0 };
  const { paddingTop, paddingRight, paddingBottom, paddingLeft } = getComputedStyle(topmostFullscreen.value);
  return { top: parseFloat(paddingTop), right: parseFloat(paddingRight), bottom: parseFloat(paddingBottom), left: parseFloat(paddingLeft) };
});

const cameraStream = useCameraStream({
  camera: cameraName,
  mode: selectedStreamingMode,
  resolution: selectedSourceRole,
  activityMode: () => streamActivityMode.value,
  activityConfig: {
    standbyTimeout: 5000,
    activityTimeout: 5000,
  },
  autoStart: () => nvrMode.value === 'idle' && (camera.value ? !liveBlocked.value : activityMode.value !== undefined),
  isolated: props.isolatedStream,
});

const {
  status: streamStatus,
  isPlaying: streamFinishedLoading,
  hasAudio: streamHasAudio,
  hasBackchannel: streamHasBackchannel,
  activeMode,
  activeResolution,
  degradedFrom: streamDegradedFrom,
  degradeReason: streamDegradeReason,
  unsupported: streamUnsupported,
  isReconnecting: reconnecting,
  inStandby,
  stalled: streamStalled,
} = cameraStream;

const streamPathInfo = useStreamPathInfo(cameraStream.connectionPath, cameraStream.webrtcUnreachable);

const microphone = useCameraMicrophone({
  ready: async () => (!inStandby.value || (await wakeStream())) && streamHasBackchannel.value,
  held: () => cameraStream.hasMicrophone.value,
  setTrack: (track) => cameraStream.setMicrophone(track),
  onError: (error) => log.warn(cameraName.value, error),
});
const micActive = microphone.active;

const needsBoxes = computed(() => !nvrPlaybackVisible.value && boundingBoxOverlay.value && bboxEnabled.value);
const needsActivity = computed(
  () =>
    !nvrPlaybackVisible.value &&
    (detectionIndicatorOverlay.value || detectionIconsOverlay.value || cameraStream.activityMode.value === 'activity' || camera.value?.ptzAutotrack?.enabled === true),
);
const gatedCameraDevice = computed(() => (needsBoxes.value ? cameraDevice.value : undefined));
const activity = useCameraActivity(() => (needsActivity.value ? cameraDevice.value : undefined));

const { sensor: motionSensor } = useMotionSensor(gatedCameraDevice, () => camera.value?.assignments?.motion?.sensorId);
const { sensor: objectSensor } = useObjectSensor(gatedCameraDevice, () => camera.value?.assignments?.object?.sensorId);
const { sensor: faceSensor } = useFaceSensor(gatedCameraDevice, () => camera.value?.assignments?.face?.sensorId);
const { sensor: licensePlateSensor } = useLicensePlateSensor(gatedCameraDevice, () => camera.value?.assignments?.licensePlate?.sensorId);
const { sensors: classifierSensors } = useClassifierSensors(gatedCameraDevice);

const growsWithZoom = computed(() => resizable.value && !cameraStream.isFullscreen.value);
const isExpanded = computed(() => props.expanded ?? internalExpanded.value);

const frameRatio = computed(() => {
  if (!playerFormat.value) return undefined;
  if (cardFit.value !== 'aspect' || isExpanded.value || cameraStream.isFullscreen.value || pipActive.value) return undefined;
  return playerFrame(camera.value?.interfaceSettings.playerFormat);
});

const ownZoom = computed(() => resizable.value || cameraStream.isFullscreen.value);

const {
  zoomingIn: isZoomingIn,
  interacting: resizableInteracting,
  animating: zoomAnimating,
  covered: fullscreenCovered,
  bleed: fullscreenBleed,
  maxZoom: resizableMaxZoom,
  baseWidth: pictureWidth,
  baseHeight: pictureHeight,
  containerStyle: resizableContainerStyle,
  onTouchStart: onContentTouchStart,
  onTouchMove: onContentTouchMove,
  onTouchEnd: onContentTouchEnd,
  onDoubleClick: onResizableDoubleClick,
  onMouseDown: onContentMouseDown,
  onWheel: onContentWheel,
  onResizeStart,
  onResizeTouchStart,
} = useResizableZoom({
  container: playerContainerRef,
  content: arBoxRef,
  aspectRatio: () => cameraAspectRatio.value,
  enabled: ownZoom,
  zoom: zoomValue,
  pan: panValue,
  stage: () => {
    if (!cameraStream.isFullscreen.value) return undefined;
    return {
      width: fullscreenArea.width.value,
      height: fullscreenArea.height.value,
      covered: timelineVisible.value ? fullscreenTimelineHeight.value : 0,
      insets: fullscreenInsets.value,
    };
  },
  frame: () => frameRatio.value,
  locked: () => cameraStream.isFullscreen.value && (liveResting.value || pictureBlocked.value || gridSearchActive.value),
  canDoubleTap: () => (doubleClickZoom.value || cameraStream.isFullscreen.value) && !liveResting.value && !pictureBlocked.value && !aimArmed.value,
  onDoubleTap: toggleZoomAt,
});

const fillsCard = computed(() => cardFit.value !== 'aspect' && !isExpanded.value && !cameraStream.isFullscreen.value && zoomValue.value <= 1);

const coverStyle = computed(() => {
  if (!fillsCard.value || cardFit.value !== 'cover') return undefined;

  const cw = playerContainer.width.value;
  const ch = playerContainer.height.value;
  const { w, h } = arParsed.value;
  if (!cw || !ch) return undefined;

  const scale = Math.max(cw / w, ch / h);
  return { width: `${w * scale}px`, height: `${h * scale}px`, maxWidth: 'none', maxHeight: 'none', flexShrink: 0 };
});

const containStyle = computed(() => {
  if (frameRatio.value && ownZoom.value) {
    // the box grows with the zoom, the picture in it is scaled from this size
    return { width: `${pictureWidth.value}px`, height: `${pictureHeight.value}px`, maxWidth: 'none', maxHeight: 'none', flexShrink: 0 };
  }
  if (!frameRatio.value && (!fillsCard.value || cardFit.value !== 'contain')) return undefined;

  const cw = playerContainer.width.value;
  const ch = playerContainer.height.value;
  const { w, h } = arParsed.value;
  if (!cw || !ch) return undefined;

  const scale = Math.min(cw / w, ch / h);
  return { width: `${w * scale}px`, height: `${h * scale}px`, maxWidth: 'none', maxHeight: 'none', flexShrink: 0 };
});

const arStyle = computed(() => {
  if (coverStyle.value) {
    return coverStyle.value;
  }
  if (containStyle.value) {
    return containStyle.value;
  }
  if (fillsCard.value) {
    return { width: '100%', height: '100%' };
  }
  return {
    height: cameraStream.isFullscreen.value || zoomedIn.value ? 'auto' : '100%',
    aspectRatio: cameraAspectRatio.value,
  };
});

const playing = computed(() => !cameraStream.paused.value);
const isPip = computed(() => cameraStream.isPip.value || pipCovered.value);

const {
  sensor: ptzSensor,
  hasHome: hasPtzHome,
  hasPresets: hasPtzPresets,
  presets: ptzPresets,
  turnsToPoint: ptzTurnsToPoint,
  goToHome: goToPtzHome,
  goToPreset: goToPtzPreset,
  turnToPoint: turnPtzToPoint,
} = useCameraPtz(cameraDevice, () => camera.value?.assignments?.ptz?.sensorId);
const hasPtz = computed(() => Boolean(ptzSensor.value) && can('ptz:write', cameraId.value));
const ptzPresetMenuItems = computed<MenuItem[]>(() => ptzPresets.value.map((preset) => ({ key: preset, label: preset, onClick: () => goToPtzPreset(preset) })));
const hasMotionDetector = computed(() => cameraDevice.value?.hasMotionSensor.value ?? false);
const hasObjectDetector = computed(() => cameraDevice.value?.hasObjectSensor.value ?? false);

const cameraZones = computed(() => cameraDevice.value?.camera.value?.zones?.object ?? []);
const cameraMotionZones = computed(() => cameraDevice.value?.camera.value?.zones?.motion ?? []);
const cameraAlertZones = computed(() => cameraDevice.value?.camera.value?.zones?.alert ?? []);
const cameraAutotrackZones = computed(() => cameraDevice.value?.camera.value?.zones?.autotrack ?? []);
const cameraLines = computed(() => cameraDevice.value?.camera.value?.zones?.lines ?? []);
const cameraPrivacyZones = computed(() => cameraDevice.value?.camera.value?.zones?.privacy ?? []);

const bboxClasses = computed<DetectionLabel[]>(() => (bboxEnabled.value ? [] : ['__none__' as DetectionLabel]));
const gridSearchActive = computed(() => !!gridSearch?.active.value);

const infoText = computed<string | undefined>(() => undefined);
const hovered = computed(() => controls.visible.value && control.value && !shortcutsEditMode.value);
const cameraDisabled = computed(() => liveCamera.value?.disabled === true);
const liveForbidden = computed(() => !cameraDisabled.value && !can('live:read', cameraId.value));
const isPrivate = computed(() => !cameraDisabled.value && !liveForbidden.value && (livePrivacy.value || privacyRefused.value));
const liveBlocked = computed(() => cameraDisabled.value || liveForbidden.value || isPrivate.value);
// a recording plays on a camera that shows no live picture
const pictureBlocked = computed(() => liveBlocked.value && !nvrPlaybackVisible.value);
const liveResting = computed(() => inStandby.value && !nvrPlaybackVisible.value);
const liveStreamFailed = computed(() => !nvrPlaybackVisible.value && !liveBlocked.value && !liveResting.value && (streamStatus.value === 'error' || liveFailing.value));

const {
  active: pipActive,
  covered: pipCovered,
  toggle: toggleNativePip,
} = usePipPlayer({
  element: () => playerContainerRef.value,
  main: () => playerFormat.value || isExpanded.value || cameraStream.isFullscreen.value,
  playing: () => {
    if (nvrPlaybackVisible.value) return nvrMode.value === 'play' ? 'recording' : undefined;
    return cameraStream.videoElement.value && playing.value && !cameraStream.isPip.value && !inStandby.value && !liveBlocked.value ? 'live' : undefined;
  },
  loading: () => isLoading.value,
  aspectRatio: () => cameraAspectRatio.value,
  hasPrivacyZones: () => cameraPrivacyZones.value.length > 0,
  content: pipContent,
  handOver: () => {
    if (nvrMode.value === 'play') nvr.value?.pause();
    cameraStream.setMuted(true);
  },
  takeBack: ({ positionMs, paused }) => {
    cameraStream.setMuted(muted.value);
    if (positionMs === undefined || !nvrPlaybackVisible.value) return;
    if (paused) nvr.value?.fineScrub(positionMs * 1000, true);
    else nvr.value?.play(positionMs * 1000);
  },
});
const canPickObject = computed(() => can('analysis:read', cameraId.value) && Boolean(camera.value?.assignments?.object) && !liveBlocked.value);
const canFind = computed(() => Boolean(find?.pickable.value) && canPickObject.value && control.value);
const canFreeze = computed(() => canFind.value && !frozen.value && !liveResting.value && !gridSearchActive.value);
const canLongPress = computed(() => canFreeze.value && Boolean(find?.holdToPick));
const findViewOpen = computed(() => find?.segment.value === 'find');
const findUnavailable = computed(() => Boolean(find?.armed.value) && control.value && !liveBlocked.value && !camera.value?.assignments?.object);
// a fullscreen tile shows Find in its own timeline while the page's timeline is gone
const findArmed = computed(() => canFreeze.value && Boolean(find?.armed.value || (embeddedTimelineShown.value && findViewOpen.value)));
const embeddedTimelineViews = computed(() => (find ? find.views.value.filter((view) => view !== 'find' || canFind.value) : EMBEDDED_TIMELINE_VIEWS));
const liveRunning = computed(() => !nvrPlaybackVisible.value && !cameraStream.paused.value);
const isSnoozed = computed(() => camera.value?.detectionSettings?.snooze === true);
const isLoading = computed(() => {
  if (nvrPlaybackVisible.value) return nvrLoading.value;
  if (liveBlocked.value) return false;
  if (streamUnsupported.value) return false;
  return cameraDeviceLoading.value || cameraLoading.value || !streamFinishedLoading.value || reconnecting.value;
});
const pipAvailable = computed(() => isPip.value || (isPipSupported.value && !isLoading.value && (nativePip.value || !nvrPlaybackVisible.value)));
const showCenterSpinner = computed(() => {
  if (nvrPlaybackVisible.value) return nvrLoading.value;
  if (liveBlocked.value) return false;
  return isLoading.value || streamStalled.value;
});
const streamHasSound = computed(() => {
  if (nvrPlaybackVisible.value) return nvr.value?.hasAudio.value ?? false;
  return streamHasAudio.value && streamStatus.value !== 'error';
});
const speakerOn = computed(() => !muted.value && streamHasSound.value);
const streamHasIntercom = computed(() => Boolean(navigator.mediaDevices) && streamHasBackchannel.value);
const micButtonDisabled = computed(() => !streamHasIntercom.value || isLoading.value || nvrPlaybackVisible.value);
const streamIsLoading = computed(() => {
  if (nvrPlaybackVisible.value) return nvrLoading.value || timelineScrolling.value;
  if (liveBlocked.value || streamUnsupported.value || streamStatus.value === 'error') return false;
  return !streamFinishedLoading.value || timelineScrolling.value;
});
const showCameraName = computed(
  () => cameraNameOverlay.value && hovered.value && !mdBreakpoint.value && isFullPlayer.value && !gridSearchActive.value && !cameraStream.isFullscreen.value,
);
const zoomHidesControls = computed(() => cameraStream.isFullscreen.value && zoomValue.value > CONTROLS_MAX_ZOOM);
const controlPossible = computed(
  () => control.value && !liveResting.value && !pictureBlocked.value && playerContainer.width.value >= 150 && !gridSearchActive.value && !zoomHidesControls.value,
);
const showControl = computed(() => controlPossible.value && (hovered.value || controlBarPopoverOpen.value || morePopoverOpen.value));
const showPlayPauseIcon = computed(() => {
  if (nvrMode.value === 'play') return true;
  if (nvrMode.value !== 'idle') return false;
  return playing.value;
});
const showPtz = computed(() => ptzState.value && isFullPlayer.value && hasPtz.value);
const ptzControlsShown = computed(() => showPtz.value && !timelineState.value && !inStandby.value && !gridSearchActive.value);
const aimArmed = computed(() => ptzControlsShown.value && ptzTurnsToPoint.value && !liveBlocked.value && !nvrPlaybackVisible.value);
const picksPoint = computed(() => findArmed.value || aimArmed.value);
const aimRingStyle = computed<CSSProperties>(() => ({
  left: `${(aimPoint.value?.x ?? 0) * 100}%`,
  top: `${(aimPoint.value?.y ?? 0) * 100}%`,
  scale: 1 / zoomValue.value,
}));
const besideBackButton = computed(() => backButton.value && !cameraStream.isFullscreen.value);
const pictureSwipeable = computed(
  () =>
    zoomValue.value <= 1 && !resizableInteracting.value && !pipActive.value && !findArmed.value && !showPtz.value && !shortcutsEditMode.value && !gridSearchActive.value,
);
const swipeBackEnabled = computed(() => (backButton.value || swipeCloses.value) && pictureSwipeable.value && !cameraStream.isFullscreen.value && !timelineState.value);
const fullscreenOverlay = computed(() => (cameraStream.isFullscreen.value ? playerContainerRef.value?.parentElement : undefined));
const { style: swipeCloseStyle } = useSwipeDismiss(fullscreenOverlay, {
  // the timeline and open menus lie in the overlay too
  enabled: ({ target }) => pictureSwipeable.value && (target === fullscreenOverlay.value || Boolean(playerContainerRef.value?.contains(target as Node))),
  onDismiss: toggleFs,
});
const showCornerInfo = computed(() => !showPtz.value && !inStandby.value);
const streamPathIcon = computed(() => (showCornerInfo.value && !nvrPlaybackVisible.value ? streamPathInfo.value : undefined));
const showPtzToolbar = computed(
  () => showControl.value && hasPtz.value && subcontrol.value && subcontrolPtzButton.value && isFullPlayer.value && !timelineState.value && !nvrPlaybackVisible.value,
);
const activeDetectionKinds = computed(() => [...activity.value.objects, ...activity.value.attributes, ...(activity.value.motion ? ['motion'] : [])]);
const hasActiveDetection = computed(() => activeDetectionKinds.value.length > 0);
const showDetectionIndicator = computed(() => detectionIndicatorOverlay.value && hasActiveDetection.value);
const shortcutsAvailable = computed(() => showShortcuts.value || (fullscreenShortcuts.value && cameraStream.isFullscreen.value));
const timelineVisible = computed(
  () => timelineState.value && !showPtz.value && !liveResting.value && !gridSearchActive.value && (!cameraStream.isFullscreen.value || fullscreenTimeline.value),
);
const fullscreenFreeHeight = computed(() => {
  const { w, h } = arParsed.value;
  return fullscreenArea.height.value - Math.min(fullscreenArea.height.value, (fullscreenArea.width.value * h) / w);
});
const timelineFitsBelow = computed(() => fullscreenFreeHeight.value >= MIN_TIMELINE_HEIGHT);
const fullscreenTimelineHeight = computed(() =>
  timelineFitsBelow.value ? Math.min(HORIZONTAL_TIMELINE_HEIGHT, fullscreenFreeHeight.value) : HORIZONTAL_TIMELINE_HEIGHT,
);
const controlsOnTop = computed(() => timelineVisible.value && cameraStream.isFullscreen.value && !timelineFitsBelow.value);
const timelineOverVideo = computed(() => timelineVisible.value && cameraStream.isFullscreen.value && fullscreenCovered.value > 0);
const timelineDocked = computed(() => timelineVisible.value && !cameraStream.isFullscreen.value);
const timelineHost = computed(() => (cameraStream.isFullscreen.value ? topmostFullscreen.value : timelineDockRef.value));
const timelineContainerStyle = computed(() => {
  if (!cameraStream.isFullscreen.value) return { bottom: '0px' };
  return {
    top: 'auto',
    bottom: 'var(--safe-area-inset-bottom, 0px)',
    left: 'var(--safe-area-inset-left, 0px)',
    right: 'var(--safe-area-inset-right, 0px)',
    height: `${fullscreenTimelineHeight.value}px`,
  };
});
const canTimeline = computed(() => can('events:read', cameraId.value));
const canTalk = computed(() => controlMicrophoneButton.value && can('talk:write', cameraId.value));
const embeddedTimelineShown = computed(() => embeddedTimeline.value && canTimeline.value && timelineVisible.value && Boolean(cameraId.value));
const embeddedTimelineCameraIds = computed(() => (cameraId.value ? [cameraId.value] : []));
const { locks: embeddedLocks } = useRecordingLocks(
  cameraId,
  computed(() => embeddedTimelineShown.value && can('recordings:read', cameraId.value)),
);

const { icons: eventIconMap, generic: genericEventIcon } = resolveEventIcons();
const detectionIconChips = computed(() => {
  if (!detectionIconsOverlay.value || !hasActiveDetection.value) return [];
  return activeDetectionKinds.value.slice(0, 3).map((kind) => ({ kind, icon: eventIconMap[kind] ?? genericEventIcon }));
});

const followingText = computed(() => {
  const { following } = activity.value as LiveActivity;
  if (!following || inStandby.value || liveBlocked.value || shortcutsVisible.value) return undefined;
  return t('live.ptz.following', { target: t(`events.kind.${following}`) });
});

const arParsed = computed(() => {
  const ratio = cameraAspectRatio.value.split('/');
  return { w: parseFloat(ratio[0]) || 16, h: parseFloat(ratio[1]) || 9 };
});

const effectiveMaxZoom = computed(() => (ownZoom.value ? resizableMaxZoom.value : UNIFIED_MAX_ZOOM));

const videoContainerStyle = computed(() => {
  if (fillsCard.value) return { height: '100%' };
  if (!ownZoom.value) return frameRatio.value ? { aspectRatio: frameRatio.value, minHeight: 0 } : {};
  return resizableContainerStyle.value ?? {};
});

const videoContentSize = computed(() => ({
  width: arBoxSize.width.value || 0,
  height: arBoxSize.height.value || 0,
}));

const zoomedIn = computed(() => zoomValue.value > 1);

const videoWrapperStyle = computed(() => {
  if (fillsCard.value)
    return {
      width: '100%',
      height: '100%',
    };
  if (!ownZoom.value)
    return {
      aspectRatio: cameraAspectRatio.value,
    };
  const zoom = zoomValue.value;
  const pan = panValue.value;
  if (zoom <= 1)
    return {
      aspectRatio: cameraAspectRatio.value,
    };
  return {
    aspectRatio: cameraAspectRatio.value,
    transform: `scale(${zoom}) translate(${pan.x / zoom}px, ${pan.y / zoom}px)`,
    transformOrigin: 'center center',
    willChange: 'transform',
  };
});

const layerMenuItems = computed<MenuItem[]>(() => {
  const items: MenuItem[] = [];

  if (toolbarDescriptionButton.value) {
    items.push({
      key: 'ai-descriptions',
      label: t('live.player.ai_descriptions'),
      toggle: true,
      toggleState: showDescription.value,
      onClick: () => {
        showDescription.value = !showDescription.value;
      },
    });
  }

  if (toolbarDetectionButton.value && (hasMotionDetector.value || hasObjectDetector.value)) {
    items.push({
      key: 'detections',
      label: t('live.player.detections'),
      toggle: true,
      toggleState: bboxEnabled.value,
      disabled: nvrPlaybackVisible.value,
      onClick: () => toggleBbox(),
    });
  }

  if (toolbarZoneButton.value) {
    items.push({ key: 'zones', label: t('common.noun.zones'), toggle: true, toggleState: zoneState.value, onClick: () => toggleZones() });
  }

  items.push({
    key: 'heatmap',
    label: t('live.player.heatmap'),
    toggle: true,
    toggleState: heatmapEnabled.value,
    onClick: () => {
      heatmapEnabled.value = !heatmapEnabled.value;
    },
  });

  return items;
});

const layerMenuActive = computed(() => layerMenuItems.value.some((item) => item.toggle && item.toggleState));

const actionMenuItems = computed<MenuItem[]>(() => {
  const items: MenuItem[] = [];
  const id = cameraId.value;

  if (!pictureBlocked.value && toolbarSnapshotButton.value) {
    items.push({ key: 'snapshot', label: t('live.player.capture_snapshot'), onClick: () => captureScreenshot() });
  }

  if (!liveBlocked.value && toolbarShareButton.value && can('shares:write', id)) {
    items.push({ key: 'share', label: t('cameras.share.action'), onClick: () => openShareDialog() });
  }

  if (can('recordings:write', id) && camera.value && (camera.value.recordingSettings?.enabled ?? true)) {
    items.push({ key: 'record', label: t('recordings.request.action'), onClick: () => openRecordOnRequest() });
  }

  if (props.onOpenTrace && nvrPlaybackVisible.value && can('analysis:read', id)) {
    items.push({
      key: 'trace',
      label: t('event_trace.view.open'),
      disabled: !currentEvent.value,
      onClick: () => props.onOpenTrace?.(),
    });
  }

  return items;
});

const castTargets = notificationsSocket.castTargets;

const castMenuItems = computed<MenuItem[]>(() =>
  castTargets.value.map((target) => ({
    key: target.deviceId,
    label: target.name,
    onClick: () => sendCast(target.deviceId, target.name),
  })),
);

async function sendCast(deviceId: string, name: string): Promise<void> {
  const id = camera.value?._id;
  if (!id) return;
  const timestamp = nvrCurrentTimestamp.value;
  const startMs = nvrPlaybackVisible.value && timestamp > 0 ? Math.round(timestamp / 1000) : undefined;
  try {
    await castFn({ deviceId, cameraId: id, startMs });
    toast.add({ severity: 'success', detail: t('live.player.cast_started', { name }), life: 2500 });
  } catch {
    toast.add({ severity: 'error', detail: t('live.player.cast_failed'), life: 3000 });
  }
}

const cardPt = computed<PassThrough<CardPassThroughOptions>>(() => {
  const basePt: PassThrough<CardPassThroughOptions> = {
    body: { class: 'w-full h-full p-0 overflow-hidden justify-center', style: { backgroundColor: cardBackgroundColor.value } },
    root: { class: {} },
    content: { class: fillsCard.value ? 'flex flex-col justify-center h-full' : 'flex flex-col justify-center' },
  };

  if (flatCard.value) {
    (basePt as any).root.class = { ...(basePt as any).root.class, '!rounded-none !border-0': true };
  }

  return mergeWith(basePt, cardProps.value?.pt);
});

const isTinyPlayer = computed(() => playerContainer.width.value < PLAYER_TINY_BREAKPOINT);
const isFullPlayer = computed(() => playerContainer.width.value >= MEDIA_NOTICE_FULL_WIDTH);
const fullNotice = computed(() => isFullPlayer.value && !compactNotice.value);
const tapAction = computed(() => (cameraStream.isFullscreen.value ? 'none' : cardClickAction.value));
const tapsForRedirect = computed(() => tapAction.value === 'redirect' && routerLink.value !== undefined);
const tapsForExpand = computed(() => tapAction.value === 'expand' && expandableCard.value);
const cardIsTappable = computed(() => tapsForRedirect.value || tapsForExpand.value);
const showExpandButton = computed(() => expandableCard.value && !cameraStream.isFullscreen.value && !tapsForExpand.value);
const showOpenCameraButton = computed(() => cardClickAction.value !== 'redirect' && !cameraStream.isFullscreen.value && routerLink.value !== undefined);
const popoverAppendTarget = computed<HTMLElement | 'body'>(() => topmostFullscreen.value ?? 'body');
const appendedMenuPopover = computed(() => ({ appendTo: popoverAppendTarget.value }));

const controlBarOptional = computed<ControlBarItem[]>(() => {
  const shown: Record<ControlBarItem, boolean> = {
    speaker: controlSpeakerButton.value,
    rewind: controlRewindButton.value,
    fastForward: controlFastForwardButton.value,
    speed: true,
    microphone: canTalk.value,
    pip: controlPipButton.value,
    search: canFind.value,
    expand: showExpandButton.value,
  };
  return CONTROL_BAR_PRIORITY.filter((item) => shown[item]);
});

const controlBarInline = computed(() => {
  if (!isFullPlayer.value && !cameraStream.isFullscreen.value) return 0;
  const fixed = [controlPlayPauseButton.value, controlFsButton.value, showOpenCameraButton.value].filter(Boolean).length;
  const slots = Math.floor((playerContainer.width.value - CONTROL_BAR_INSET) / CONTROL_BAR_SLOT) - fixed;
  const optional = controlBarOptional.value.length;
  const menuSlot = showFullscreenMenu.value ? 1 : 0;
  return optional + menuSlot <= slots ? optional : Math.max(0, slots - 1);
});

const controlBarLayout = computed(() => {
  const inline = new Set(controlBarOptional.value.slice(0, controlBarInline.value));
  return Object.fromEntries(CONTROL_BAR_PRIORITY.map((item) => [item, { inline: inline.has(item), inMenu: !inline.has(item) }])) as Record<
    ControlBarItem,
    { inline: boolean; inMenu: boolean }
  >;
});

const fullscreenMenuItems = computed<MenuItem[]>(() => {
  const items: MenuItem[] = [];

  if (shortcutsAvailable.value) {
    items.push({
      key: 'shortcuts',
      label: t('live.shortcut.title'),
      icon: ShortcutsIcon,
      toggle: true,
      toggleState: shortcutsVisible.value,
      onClick: () => toggleShortcuts(),
    });
  }

  if (fullscreenTimeline.value && canTimeline.value) {
    items.push({
      key: 'timeline',
      label: t('cameras.page.view_timeline'),
      icon: timelineState.value ? TimelineFillIcon : TimelineIcon,
      toggle: true,
      toggleState: timelineState.value,
      disabled: showPtz.value,
      onClick: () => toggleTimeline(),
    });
  }

  if (toolbarPipToggleButton.value) {
    items.push({
      key: 'pip-source',
      label: t('cameras.source.pip_source'),
      icon: PipSourceIcon,
      toggle: true,
      toggleState: toolbarPipToggleActive.value,
      onClick: () => emit('togglePip'),
    });
  }

  return items;
});

const showFullscreenMenu = computed(() => cameraStream.isFullscreen.value && (fullscreenMenuItems.value.length > 0 || routerLink.value !== undefined));
const fullscreenMenuActive = computed(() => fullscreenMenuItems.value.some((item) => item.toggle && item.toggleState));

const hasMoreMenuItems = computed(() => {
  const l = controlBarLayout.value;
  return (
    (l.rewind.inMenu && controlRewindButton.value) ||
    (l.fastForward.inMenu && controlFastForwardButton.value) ||
    l.speed.inMenu ||
    (l.speaker.inMenu && controlSpeakerButton.value) ||
    (l.expand.inMenu && showExpandButton.value) ||
    (l.microphone.inMenu && canTalk.value) ||
    (l.pip.inMenu && controlPipButton.value) ||
    (l.search.inMenu && canFind.value)
  );
});

const displayResolution = computed(() => (selectedSourceRole.value === 'auto' ? activeResolution.value : selectedSourceRole.value));

function askAssistant() {
  router.push({ path: '/assistant', query: { prompt: assistantPrompt() } });
}

function assistantPrompt(): string {
  if (!nvrPlaybackVisible.value || !nvrCurrentTimestamp.value) return t('live.player.ask_assistant_prompt', { camera: cameraName.value });
  const time = formatMoment(nvrCurrentTimestamp.value / 1000, { dateStyle: 'medium', timeStyle: 'medium' });
  return t('live.player.ask_assistant_prompt_playback', { camera: cameraName.value, time });
}

function clearLiveFailure() {
  liveFailing.value = false;
  liveFailureReason.value = undefined;
}

function onCardPointerDown(event: PointerEvent) {
  panAtPointerDown = { ...panValue.value };
  revealOnTap = event.pointerType === 'touch' && controlPossible.value && !showControl.value;
  if (canFreeze.value) longPress.down(event);
}

function onCardPointerMove(event: PointerEvent) {
  longPress.move(event);
}

function onCardPointerUp(event: PointerEvent) {
  longPress.up(event);
}

function onCardContextMenu(event: MouseEvent) {
  if (canFind.value && (event as PointerEvent).pointerType === 'touch') event.preventDefault();
}

function panMoved(): boolean {
  return Math.hypot(panValue.value.x - panAtPointerDown.x, panValue.value.y - panAtPointerDown.y) > 5;
}

function onCardClick(event: MouseEvent) {
  if (longPress.takeClick() || panMoved()) return;

  if (findArmed.value) {
    freezeAt(event.clientX, event.clientY);
  } else if (aimArmed.value) {
    // the second click of a double click would turn the camera further
    if (event.detail < 2) aimAt(event.clientX, event.clientY);
    if (revealOnTap) controls.reveal();
  } else if (revealOnTap) {
    // on touch the first tap brings up the controls, the next one opens or expands
    controls.reveal();
  } else if (tapsForRedirect.value) {
    openCamera();
  } else if (tapsForExpand.value && !liveResting.value) {
    toggleExpand();
  }
  revealOnTap = false;
}

function aimAt(clientX: number, clientY: number) {
  const rect = videoBoxRef.value?.getBoundingClientRect();
  if (!rect?.width || !rect.height) return;
  aimPoint.value = { x: (clientX - rect.left) / rect.width, y: (clientY - rect.top) / rect.height };
  turnPtzToPoint(aimPoint.value);
}

function onBarsTap(event: PointerEvent) {
  if (event.pointerType === 'touch') controls.reveal();
}

function openCamera() {
  const link = routerLink.value!;
  router.push(nvrDirect?.isActive.value ? `${link}?startTs=${Math.floor(playheadUs(nvrDirect) / 1000)}` : link);
}

function toggleFullscreen() {
  cameraStream.toggleFullscreen();
}

function zoomMinimapStyle(): CSSProperties | null {
  const zoom = zoomValue.value;
  if (zoom <= 1) return null;

  const pan = panValue.value;
  const containerWidth = playerContainer.width.value;
  const containerHeight = playerContainer.height.value;
  if (!containerWidth || !containerHeight) return null;

  const { width: videoWidth, height: videoHeight } = videoContentSize.value;
  if (!videoWidth || !videoHeight) return null;

  const scaledVideoWidth = videoWidth * zoom;
  const scaledVideoHeight = videoHeight * zoom;

  const canPanX = scaledVideoWidth > containerWidth;
  const canPanY = scaledVideoHeight > containerHeight;

  const { top, right, bottom, left } = fullscreenBleed.value;
  const widthPct = canPanX ? ((containerWidth + left + right) / scaledVideoWidth) * 100 : 100;
  const heightPct = canPanY ? ((containerHeight - fullscreenCovered.value + top + bottom) / scaledVideoHeight) * 100 : 100;

  const leftPct = canPanX ? ((1 - containerWidth / scaledVideoWidth) / 2) * 100 - ((pan.x + left) / scaledVideoWidth) * 100 : 0;
  const topPct = canPanY ? ((1 - containerHeight / scaledVideoHeight) / 2) * 100 - ((pan.y + top) / scaledVideoHeight) * 100 : 0;

  return {
    width: `${widthPct}%`,
    height: `${heightPct}%`,
    left: `${leftPct}%`,
    top: `${topPct}%`,
  };
}

function getMaxPan(zoom: number) {
  if (!playerContainerRef.value || zoom <= 1) return { x: 0, y: 0 };

  const containerWidth = playerContainer.width.value;
  const containerHeight = playerContainer.height.value;
  const { width: videoWidth, height: videoHeight } = videoContentSize.value;

  // content size, not container size, so the pan never reaches the letterbox
  const scaledVideoWidth = videoWidth * zoom;
  const scaledVideoHeight = videoHeight * zoom;
  const maxPanX = Math.max(0, (scaledVideoWidth - containerWidth) / 2);
  const maxPanY = Math.max(0, (scaledVideoHeight - containerHeight) / 2);

  return { x: maxPanX, y: maxPanY };
}

function constrainPan(pan: { x: number; y: number }, zoom: number) {
  const maxPan = getMaxPan(zoom);
  return {
    x: Math.max(-maxPan.x, Math.min(maxPan.x, pan.x)),
    y: Math.max(-maxPan.y, Math.min(maxPan.y, pan.y)),
  };
}

function constrainPanValues(pan: { x: number; y: number }, zoom: number) {
  const maxPan = getMaxPan(zoom);
  return {
    x: Math.max(-maxPan.x, Math.min(maxPan.x, pan.x)),
    y: Math.max(-maxPan.y, Math.min(maxPan.y, pan.y)),
  };
}

function onZoomPan(event: ZoomableEvent) {
  if (!playerContainerRef.value || isConstraining.value) return;

  const maxZoom = effectiveMaxZoom.value;
  // snap to 1, zoom otherwise sticks at values like 1.0001
  let clampedZoom = Math.max(1, Math.min(event.zoom, maxZoom));
  if (clampedZoom < 1.02) clampedZoom = 1;
  const currentPan = { x: event.pan.x, y: event.pan.y };
  const previousZoom = lastZoom.value;

  // sync the clamp back to VueZoomable, this stops the feedback loop
  const wasClamped = Math.abs(event.zoom - clampedZoom) > 0.001;

  if (clampedZoom <= 1) {
    lastZoom.value = 1;
    if (panValue.value.x !== 0 || panValue.value.y !== 0 || zoomValue.value !== 1) {
      isConstraining.value = true;
      panValue.value = { x: 0, y: 0 };
      zoomValue.value = 1;
      requestAnimationFrame(() => setTimeout(() => (isConstraining.value = false), 150));
    }
    return;
  }

  const isZoomingOut = clampedZoom < previousZoom;
  if (isZoomingOut && previousZoom > 1) {
    const scale = (clampedZoom - 1) / (previousZoom - 1);
    currentPan.x = panValue.value.x * scale;
    currentPan.y = panValue.value.y * scale;
  }

  lastZoom.value = clampedZoom;

  const constrained = constrainPan(currentPan, clampedZoom);

  if (wasClamped) {
    isConstraining.value = true;
    zoomValue.value = clampedZoom;
    panValue.value = constrained;
    requestAnimationFrame(() => setTimeout(() => (isConstraining.value = false), 100));
  } else {
    panValue.value = constrained;
  }
}

function toggleExpand() {
  if (!expandableCard.value) return;
  const next = !isExpanded.value;
  if (props.expanded === undefined) internalExpanded.value = next;
  emit('expand', next);
}

function rememberPointer(event: PointerEvent) {
  lastPointerType = event.pointerType;
}

function onDoubleClickZoom(event: MouseEvent) {
  // a touch double tap already zoomed in the touch handler, the dblclick a browser adds would undo it
  if (lastPointerType === 'touch' || aimArmed.value) return;
  if (ownZoom.value) {
    onResizableDoubleClick(event);
    return;
  }
  if (!isHoveredZoom.value) return;

  event.preventDefault();
  event.stopPropagation();
  toggleZoomAt(event.clientX, event.clientY);
}

function toggleZoomAt(clientX: number, clientY: number) {
  if (!doubleClickZoom.value || liveResting.value || pictureBlocked.value) return;

  // reset first so a fast second double-click can interrupt the previous one
  isConstraining.value = true;

  const isZoomedIn = zoomValue.value > 1.01;

  if (isZoomedIn) {
    zoomValue.value = 1;
    panValue.value = { x: 0, y: 0 };
    lastZoom.value = 1;
  } else {
    if (!playerContainerRef.value) return;

    const containerRect = playerContainerRef.value.getBoundingClientRect();
    const clickX = clientX - containerRect.left;
    const clickY = clientY - containerRect.top;
    const centerX = containerRect.width / 2;
    const centerY = containerRect.height / 2;
    const maxZoom = effectiveMaxZoom.value;
    const offsetX = (centerX - clickX) * (maxZoom - 1);
    const offsetY = (centerY - clickY) * (maxZoom - 1);

    zoomValue.value = maxZoom;
    lastZoom.value = maxZoom;

    const maxPan = getMaxPan(maxZoom);
    panValue.value = {
      x: Math.max(-maxPan.x, Math.min(maxPan.x, offsetX)),
      y: Math.max(-maxPan.y, Math.min(maxPan.y, offsetY)),
    };
  }

  setTimeout(() => (isConstraining.value = false), 200);
}

function resumeStream() {
  if (liveBlocked.value || nvrPlaybackVisible.value) return;
  if (inStandby.value) cameraStream.resumeFromStandby();
  else cameraStream.resetIdleTimer();
}

async function wakeStream(): Promise<boolean> {
  resumeStream();
  if (inStandby.value) return false;
  await until(() => streamFinishedLoading.value || inStandby.value).toBe(true, { timeout: STREAM_WAKE_TIMEOUT_MS });
  return !inStandby.value;
}

async function captureScreenshot() {
  const prefix = cameraName.value.replace(/ /g, '_').toLowerCase();
  if (nvrPlaybackVisible.value) {
    const captured = await nvr.value?.captureSnapshot();
    if (!captured) return;
    // the canvas holds the raw video, the overlay is only painted on screen
    const blob = await maskPrivacyZones(captured, cameraPrivacyZones.value);
    if (!blob) return;
    const shownAt = nvr.value?.currentTimestamp.value;
    const stamp = shownAt ? new Date(shownAt / 1000) : new Date();
    await download({ blob, filename: `${prefix}_${stamp.toISOString()}.png`, mimeType: 'image/png' });
    return;
  }

  const dataURL = cameraStream.captureScreenshot();
  if (!dataURL) return;
  const blob = await maskPrivacyZones(dataURL, cameraPrivacyZones.value);
  if (!blob) return;
  await download({ blob, filename: `${prefix}_${new Date().toISOString()}.png`, mimeType: 'image/png' });
}

function clearCanvas() {
  detectionCanvasRef.value?.clear();
}

function drawCanvas(source: string, detections: Detection[]) {
  if (!streamFinishedLoading.value || nvrPlaybackVisible.value) return;
  detectionCanvasRef.value?.draw(source, detections);
}

function toggleBbox(state?: boolean) {
  bboxEnabled.value = state ?? !bboxEnabled.value;
}

function toggleZones(state?: boolean) {
  zoneState.value = state ?? !zoneState.value;
}

function toggleMute(state?: boolean) {
  muted.value = state !== undefined ? state : !muted.value;
  emit('muteChange', muted.value);
}

async function toggleMicrophone(state?: boolean, enableSpeaker = false) {
  if (!(state ?? !micActive.value)) {
    hapticImpact();
    await microphone.stop();
    return;
  }
  await microphone.start(() => {
    hapticImpact('medium');
    muted.value = !enableSpeaker || !streamHasSound.value;
  });
}

async function toggleSourceRole(state?: StreamingRole) {
  isUserChangingResolution = true;

  try {
    if (state) {
      sourceRole.value = state;
      await cameraStream.setResolution(state);
      return;
    }

    const availableRoles: StreamingRole[] = [];
    if (cameraDevice.value?.lowResolutionSource.value) availableRoles.push('low-resolution');
    if (cameraDevice.value?.midResolutionSource.value) availableRoles.push('mid-resolution');
    if (cameraDevice.value?.highResolutionSource.value) availableRoles.push('high-resolution');

    if (availableRoles.length === 0) return;

    // cycle from the displayed role, the event dialog never has live active
    const currentRole = displayResolution.value;
    const currentIndex = availableRoles.indexOf(currentRole);
    const nextIndex = (currentIndex + 1) % availableRoles.length;
    const nextRole = availableRoles[nextIndex];

    sourceRole.value = nextRole;
    await cameraStream.setResolution(nextRole);
  } finally {
    setTimeout(() => (isUserChangingResolution = false), 2000);
  }
}

async function toggleStreamingMode(state?: VideoStreamingMode) {
  const currentMode = activeMode.value;
  const mode = state ? state : currentMode === 'mse' ? 'webrtc' : 'mse';
  await cameraStream.setMode(mode);
  streamingMode.value = mode;
}

function togglePictureInPicture() {
  if (nativePip.value) toggleNativePip();
  else cameraStream.togglePip();
}

function pipContent(): PipContent | undefined {
  const role = activeResolution.value ?? selectedSourceRole.value;
  const source = cameraDevice.value?.sources.value.find((entry) => entry.role === role);
  const liveSource = source && camera.value ? createSourceName(camera.value.name, source.name) : undefined;
  const controller = nvr.value;
  if (!controller || !cameraId.value || !nvrPlaybackVisible.value) return liveSource ? { muted: muted.value, liveSource } : undefined;
  return {
    muted: muted.value,
    liveSource,
    recording: {
      cuts: [{ cameraId: cameraId.value }],
      cutIndex: 0,
      role: controller.sourceRole.value,
      speed: controller.speed.value,
      positionMs: playheadUs(controller) / 1000,
    },
  };
}

function togglePlay() {
  releaseFrozen(false);
  if (nvrMode.value !== 'idle') {
    if (nvrMode.value === 'play') {
      nvr.value?.pause();
    } else if (nvrMode.value === 'pause') {
      nvr.value?.resume();
    } else if (nvrMode.value === 'scrub') {
      nvr.value?.play(nvrCurrentTimestamp.value);
    }
    return;
  }

  if (inStandby.value) {
    resumeStream();
    if (cameraStream.paused.value) cameraStream.play();
    return;
  }

  if (!cameraStream.paused.value) {
    cameraStream.pause();
  } else {
    cameraStream.play();
  }
}

function toggleFs() {
  toggleFullscreen();
}

function toggleShortcuts(visible?: boolean) {
  shortcutsVisible.value = visible !== undefined ? visible : !shortcutsVisible.value;
  if (!shortcutsVisible.value) shortcutsEditMode.value = false;
}

function enterShortcutsEditMode() {
  shortcutsVisible.value = true;
  shortcutsEditMode.value = true;
}

function exitShortcutsEditMode() {
  if (shortcutsEditMode.value) {
    shortcutsVisible.value = true;
    shortcutsEditMode.value = false;
  }
}

function togglePtz() {
  ptzState.value = !ptzState.value;
}

function holdLeaving(el: Element, edge: 'left' | 'right'): void {
  const node = el as HTMLElement;
  const group = node.parentElement;
  if (!group) return;
  node.style[edge] = `${edge === 'left' ? node.offsetLeft : group.clientWidth - node.offsetLeft - node.offsetWidth}px`;
  // without a top the absolute leaver centers on the collapsing flex row and jumps up by half its height
  node.style.top = `${node.offsetTop}px`;
}

function toggleTimeline() {
  timelineState.value = !timelineState.value;
}

function toggleRewind() {
  if (!nvr.value) return;
  if (nvrMode.value === 'idle') {
    const nowUs = Date.now() * 1000;
    nvr.value.play(nowUs - 30_000_000);
    return;
  }
  nvr.value.seek(nvr.value.currentTimestamp.value - 30_000_000);
}

function toggleFastForward() {
  if (!nvr.value || nvrMode.value === 'idle') return;
  nvr.value.seek(nvr.value.currentTimestamp.value + 30_000_000);
}

function toggleFindView() {
  find?.toggleView();
}

function setFindSegment(segment: TimelineSegment) {
  if (find) find.segment.value = segment;
}

function openEmbeddedMatch({ event, camera: matchCamera, timestamp }: SimilarResultOpen, pick: FindPick) {
  if (event.cameraId === cameraId.value) {
    find?.releaseAll(false);
    embeddedTimelineRef.value?.scrollToEvent(timestamp, event.cameraId);
    return;
  }
  if (matchCamera) openOnCamera(matchCamera.name, timestamp, pick.request);
}

function pauseForFreeze() {
  if (nvrMode.value === 'play') nvr.value?.pause();
  else if (liveRunning.value) cameraStream.pause();
}

function resumeAfterFreeze() {
  if (nvrPlaybackVisible.value) nvr.value?.resume();
  else if (cameraStream.paused.value) cameraStream.play();
}

function timelineScroll(scrolling: boolean) {
  timelineScrolling.value = scrolling;
}

function openSpeedFromMore(event: Event) {
  morePopoverRef.value?.hide();
  nextTick(() => toggleOverlay('speed', () => speedPopoverRef.value?.toggle(event)));
}

function openShareDialog() {
  const id = cameraDevice.value?.id;
  if (!id) return;

  const sources = (cameraDevice.value?.sources.value ?? []).filter((s) => s.role !== 'snapshot').map((s) => ({ _id: s._id, name: s.name, role: s.role }));

  dialog.openComponentDialog<ShareFormProps>(ShareForm, {
    data: {
      title: t('cameras.share.action'),
      confirmText: t('common.action.create'),
      contentProps: {
        cameraId: id,
        cameraName: cameraName.value,
        sources,
      },
    },
    dialogSize: {
      desktop: { width: '450px' },
    },
  });
}

function openRecordOnRequest() {
  const id = camera.value?._id;
  if (!id) return;

  dialog.openComponentDialog<RecordOnRequestProps>(RecordOnRequest, {
    data: {
      title: t('recordings.request.title', { camera: cameraName.value }),
      confirmText: t('recordings.request.action'),
      contentProps: { cameraId: id },
    },
    dialogSize: {
      desktop: { width: '450px' },
    },
  });
}

function drawableDetections<T extends { box?: { x: number; y: number; width: number; height: number } }>(detections: T[]): T[] {
  return detections.filter((d) => !d.box || d.box.x > 0 || d.box.y > 0 || d.box.width < 1 || d.box.height < 1);
}

watch(
  playerContainerRef,
  (el) => {
    cameraStream.fullscreenElement.value = el ?? undefined;
  },
  { immediate: true },
);

watch(
  () => (frozen.value ? { mode: nvrMode.value, liveRunning: liveRunning.value, ...stillPosition(), nowMs: nvrCurrentTimestamp.value / 1000 } : undefined),
  (state) => {
    if (!state) return;
    const reaction = frozenReaction({ mode: state.mode, liveRunning: state.liveRunning, stillFrom: state.from, movedMs: state.nowMs - state.atMs });
    if (reaction === 'release') releaseFrozen(false);
    else if (reaction === 'follow') followFrozen();
  },
);

watch(
  [nvr, () => cameraStream.paused.value && !nvrPlaybackVisible.value],
  ([player, livePaused], [previous]) => {
    if (previous && previous !== player) previous.livePausedAt.value = null;
    if (player) player.livePausedAt.value = livePaused ? (player.livePausedAt.value ?? Date.now()) : null;
  },
  { immediate: true },
);

watch(pipActive, (active) => {
  if (!active && !nvrPlaybackVisible.value && cameraStream.paused.value) cameraStream.play();
});

watch(muted, (val) => cameraStream.setMuted(val), { immediate: true });

watch(
  [nvr, () => cameraStream.containerElement.value],
  ([controller, el]) => {
    releaseNvrContainer?.();
    releaseNvrContainer = controller && el ? controller.claimContainer(el) : null;
  },
  { immediate: true, flush: 'post' },
);

watch(
  [nvr, muted],
  ([controller, val]) => {
    if (controller) controller.muted.value = val;
  },
  { immediate: true },
);

// stop() keeps the canvas worker, nvr playback reuses it
watch(
  nvrPlaybackVisible,
  (active) => {
    if (isUnmounting) return;
    if (active) {
      cameraStream.stop();
    } else {
      cameraStream.start();
    }
  },
  { flush: 'sync' },
);

watch([sourceRole, activeResolution], ([requested, resolved]) => {
  if (isUserChangingResolution) return;
  if (requested && resolved && requested !== resolved) {
    sourceRole.value = resolved;
  }
});

watch(
  [() => nvrPlaybackVisible.value, nvrCurrentTimestamp],
  ([visible]) => {
    if (!visible) return;
    const container = cameraStream.containerElement.value;
    if (!container) return;
    const canvas = container.querySelector('canvas');
    if (canvas && canvas.width > 0 && canvas.height > 0) {
      if (cameraStream.nativeWidth.value !== canvas.width || cameraStream.nativeHeight.value !== canvas.height) {
        cameraStream.nativeWidth.value = canvas.width;
        cameraStream.nativeHeight.value = canvas.height;
      }
    }
  },
  { flush: 'post' },
);

watch(reconnecting, async (state) => {
  if (state) await toggleMicrophone(false, false);
});

watch(micButtonDisabled, async (disabled) => {
  if (disabled && micActive.value) await toggleMicrophone(false, false);
});

watch(streamFinishedLoading, (state) => {
  if (!state) clearCanvas();
  emit('streamFinishedLoading', state);
});

watch(activityMode, (mode) => {
  if (mode) cameraStream.setActivityMode(mode);
});

if (props.expanded) {
  watch(
    [inStandby, streamFinishedLoading],
    ([sleeping]) => {
      if (sleeping) resumeStream();
    },
    { once: true },
  );
}

watch(
  () => micActive.value || showPtz.value || cameraStream.isFullscreen.value || isPip.value || pipActive.value || controlBarPopoverOpen.value || morePopoverOpen.value,
  (awake) => cameraStream.setKeepAwake(awake),
);

watch(hasActiveDetection, (active) => cameraStream.reportActivity(active), { immediate: true });

watch(
  () => motionSensor.value?.properties.detections,
  (detections) => {
    drawCanvas('motion', drawableDetections((detections ?? []) as FaceDetection[]));
  },
  { deep: true },
);

watch(
  () => objectSensor.value?.properties.detections,
  (detections) => {
    drawCanvas('object', drawableDetections((detections ?? []) as TrackedDetection[]));
  },
  { deep: true },
);

watch(
  () => objectSensor.value?.properties.staticDetections,
  (detections) => {
    drawCanvas('object-static', (detections ?? []) as TrackedDetection[]);
  },
  { deep: true },
);

watch(
  () => faceSensor.value?.properties.detections,
  (detections) => {
    drawCanvas('face', (detections ?? []) as FaceDetection[]);
  },
  { deep: true },
);

watch(
  () => licensePlateSensor.value?.properties.detections,
  (detections) => {
    drawCanvas('license_plate', (detections ?? []) as Detection[]);
  },
  { deep: true },
);

watch(classifierSensors, (sensors) => {
  classifierWatchers.forEach((unwatch) => unwatch());
  classifierWatchers = sensors.map((sensor) =>
    watch(
      () => sensor.properties.detections,
      (detections) => {
        drawCanvas('classifier', (detections ?? []) as Detection[]);
      },
      { deep: true },
    ),
  );
});

watch(mdBreakpoint, () => {
  if (mdBreakpoint.value && !cameraStream.isFullscreen.value) timelineState.value = false;
});

watch(windowWidth, () => {
  speedPopoverRef.value?.hide();
  morePopoverRef.value?.hide();
});

watch(control, (enabled) => {
  if (!enabled) controls.hide();
});

watch(controlsOnTop, () => {
  morePopoverRef.value?.hide();
});

watch(zoomHidesControls, (hidden) => {
  if (!hidden) controls.reveal();
});

watch(cameraStream.isFullscreen, (fullscreen) => {
  emit('fullscreen', fullscreen);
  if (fullscreen) return;
  if (!toolbar.value || !toolbarTimelineButton.value) timelineState.value = false;
  if (!toolbar.value || !toolbarShortcutsButton.value || !showShortcuts.value) toggleShortcuts(false);
});

watch(toolbarTimelineButton, (shown) => {
  if (!shown && !cameraStream.isFullscreen.value) timelineState.value = false;
});

watch(embeddedTimelineShown, (shown) => {
  if (!shown) return;
  embeddedTimelineStart.value = nvrPlaybackVisible.value && nvrCurrentTimestamp.value > 0 ? Math.floor(nvrCurrentTimestamp.value / 1000) : undefined;
});

watch(findViewOpen, (open) => {
  if (open && canFind.value && embeddedTimeline.value && cameraStream.isFullscreen.value && !timelineState.value) timelineState.value = true;
});

watch(ownZoom, (on) => {
  lastZoom.value = 1;
  isConstraining.value = false;
  // vue-zoomable leaves its transform on the element once its selector stops matching
  if (on) {
    for (const property of ['transform', 'transform-origin', 'transform-box', 'transition']) videoBoxRef.value?.style.removeProperty(property);
  }
});

watch(
  () => [liveResting.value, pictureBlocked.value],
  ([standby, disabled]) => {
    if (resizableInteracting.value || isMousePressed.value) return;
    const shouldDisable = standby || disabled;
    if (shouldDisable && (zoomValue.value !== 1 || panValue.value.x !== 0 || panValue.value.y !== 0)) {
      isConstraining.value = true;
      zoomValue.value = 1;
      panValue.value = { x: 0, y: 0 };
      lastZoom.value = 1;
      setTimeout(() => (isConstraining.value = false), 200);
    }
  },
);

watch(zoomValue, (zoom, oldZoom) => {
  if (isConstraining.value) return;
  if (zoom <= 1) {
    panValue.value = { x: 0, y: 0 };
  } else if (zoom < oldZoom) {
    panValue.value = constrainPanValues(panValue.value, zoom);
  }
});

watch(streamStatus, (status) => {
  if (status === 'connecting' || status === 'reconnecting') {
    isAdapting.value = true;
  } else if (status === 'connected') {
    isAdapting.value = false;
  }

  if (status === 'error') liveFailing.value = true;
  else if (status === 'idle' || status === 'closed' || status === 'unsupported') clearLiveFailure();
});

watch(streamFinishedLoading, (playing) => {
  if (playing) clearLiveFailure();
});

watch(
  () => cameraStream.error.value,
  (error) => {
    if (!error) return;
    if (error.message.includes(PRIVACY_REFUSAL)) {
      privacyRefused.value = true;
      return;
    }
    log.error(cameraName.value, error);
    liveFailureReason.value = error;
  },
);

watch([livePrivacy, cameraName], () => (privacyRefused.value = false));

watch(liveBlocked, (disabled, wasDisabled) => {
  if (wasDisabled && !disabled) {
    if (!inStandby.value) cameraStream.stream.value?.restart();
  } else if (!wasDisabled && disabled) {
    cameraStream.stop();
  }
});

onSourceCodecsChange(
  cameraId,
  () => cameraStream.stream.value?.source.value?.name,
  () => cameraStream.stream.value?.invalidateProbe(),
);

onKeyStroke('Escape', () => exitShortcutsEditMode());

onBeforeMount(() => {
  if (typeof cameraInfo.value === 'string') {
    camerasQuery.toggleQueryActivator('getCameraQuery', true);
  }
  connectStreamStatus();
});

onBeforeUnmount(() => {
  isUnmounting = true;
  if (nvr.value) nvr.value.livePausedAt.value = null;
  if (cameraStream.isFullscreen.value) emit('fullscreen', false);
  releaseNvrContainer?.();
  releaseNvrContainer = null;

  classifierWatchers.forEach((unwatch) => unwatch());
  classifierWatchers = [];
});

defineExpose({
  activeResolution,
  videoBoxRef,
  showControl,
  micActive,
  speakerOn,
  streamHasSound,
  streamHasIntercom,
  micButtonDisabled,
  isFullscreen: cameraStream.isFullscreen,
  swipeBackEnabled,
  videoContainer: playerContainerRef,
  togglePlay,
  toggleSourceRole,
  togglePictureInPicture,
  toggleStreamingMode,
  toggleFs,
  toggleMute,
  toggleMicrophone,
  toggleShortcuts,
  togglePtz,
  toggleFastForward,
  toggleRewind,
  toggleBbox,
  toggleZones,
  toggleTimeline,
  timelineState,
  fullscreenCovered,
  controlsOnTop,
  timelineDocked,
  timelineScroll,
  captureScreenshot,
  askAssistant,
});
</script>

<style>
.timeline-over-video::before {
  content: '';
  position: absolute;
  inset: 0 calc(-1 * var(--safe-area-inset-right)) calc(-1 * var(--safe-area-inset-bottom)) calc(-1 * var(--safe-area-inset-left));
  background: linear-gradient(180deg, rgba(0, 0, 0, 0) 0%, rgba(0, 0, 0, 0.7) 50%, rgba(0, 0, 0, 1) 100%);
}

.more-menu-popover.p-popover {
  background: rgba(15, 15, 15, 0.92) !important;
  backdrop-filter: blur(16px) !important;
  -webkit-backdrop-filter: blur(16px) !important;
  border: 1px solid rgba(255, 255, 255, 0.08) !important;
  border-radius: 12px !important;
  box-shadow: 0 8px 32px rgba(0, 0, 0, 0.5) !important;
  overflow: hidden;
  padding: 0 !important;
}

.more-menu-popover .p-popover-content {
  padding: 4px !important;
}

.more-menu-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 9px 12px;
  font-size: 13px;
  color: rgba(255, 255, 255, 0.9);
  background: transparent;
  border: none;
  border-radius: 8px;
  cursor: pointer;
  white-space: nowrap;
  width: 100%;
  text-align: left;
  transition: background 0.15s ease;
}

.more-menu-item:hover:not(:disabled, .more-menu-item--disabled) {
  background: rgba(255, 255, 255, 0.1);
}

.more-menu-item:active:not(:disabled, .more-menu-item--disabled) {
  background: rgba(255, 255, 255, 0.18);
  transition: none;
}

.more-menu-item:disabled,
.more-menu-item--disabled {
  opacity: 0.35;
  cursor: default;
}

.more-menu-divider {
  height: 1px;
  margin: 4px 8px;
  background: rgba(255, 255, 255, 0.12);
}

.more-menu-item-active {
  color: var(--p-primary-color, #3b82f6);
}

.ar-box {
  max-width: 100%;
  max-height: 100%;
  width: 100%;
}

#video-container[data-cui-fullscreen='fit'] {
  --cui-fs-vw: calc(100dvw - var(--safe-area-inset-left) - var(--safe-area-inset-right));
  --cui-fs-vh: calc(100dvh - var(--safe-area-inset-top) - var(--safe-area-inset-bottom));
  --cui-fs-video-w: min(var(--cui-fs-vw), calc(var(--cui-fs-vh) * var(--cam-ar-w) / var(--cam-ar-h)));
  --cui-fs-video-h: min(var(--cui-fs-vh), calc(var(--cui-fs-vw) * var(--cam-ar-h) / var(--cam-ar-w)));
  width: min(var(--cui-fs-vw), calc(var(--cui-fs-video-w) * var(--cam-zoom))) !important;
  height: min(var(--cui-fs-vh), calc(var(--cui-fs-video-h) * var(--cam-zoom))) !important;
  max-width: none !important;
  max-height: none !important;
  aspect-ratio: auto !important;
  overflow: hidden !important;
}

#video-container.zoom-full-bleed[data-cui-fullscreen='fit'] {
  overflow: visible !important;
}

#video-container[data-cui-fullscreen='fit']:not(.swipe-closing) {
  transition: none !important;
}

.cui-fullscreen-fit {
  touch-action: none;
}

#video-container[data-cui-fullscreen='fit'] .ar-box {
  flex-shrink: 0;
  width: var(--cui-fs-video-w);
  height: var(--cui-fs-video-h);
  overflow: visible;
  max-width: none;
  max-height: none;
  aspect-ratio: auto;
}

#video-container.zoom-animated[data-cui-fullscreen='fit'] {
  transition-property: width, height, margin !important;
  transition-duration: 0.2s !important;
  transition-timing-function: ease-out !important;
}

#video-container.zoom-animated [data-zoomable-content] {
  transition: transform 0.2s ease-out;
}

html.cui-native-pip body > * {
  visibility: hidden !important;
}

html.cui-native-pip .native-pip,
html.cui-native-pip .native-pip * {
  visibility: visible !important;
}

html.cui-native-pip .native-pip > :not([data-native-pip-keep]),
html.cui-native-pip .native-pip > :not([data-native-pip-keep]) * {
  visibility: hidden !important;
}

html.cui-native-pip .native-pip-path {
  transform: none !important;
  translate: initial !important;
  scale: initial !important;
  filter: none !important;
  backdrop-filter: none !important;
  perspective: none !important;
  contain: none !important;
  container-type: normal !important;
  will-change: auto !important;
}

html.cui-native-pip .native-pip,
html.cui-native-pip #video-container.native-pip {
  position: fixed !important;
  inset: 0 !important;
  z-index: 2000 !important;
  width: 100vw !important;
  height: 100dvh !important;
  max-width: none !important;
  max-height: none !important;
  margin: 0 !important;
  aspect-ratio: auto !important;
  transition: none !important;
}

html.cui-native-pip .native-pip .ar-box {
  width: 100% !important;
  height: 100% !important;
  max-width: none !important;
  max-height: none !important;
  aspect-ratio: auto !important;
}

html.cui-native-pip .native-pip [data-zoomable-content] {
  transform: none !important;
}
</style>

<style scoped>
.aim-ring {
  position: absolute;
  z-index: 4;
  width: 44px;
  height: 44px;
  margin: -22px 0 0 -22px;
  border: 2px solid white;
  border-radius: 50%;
  pointer-events: none;
  animation: aim-ring 0.9s ease-out forwards;
}

@keyframes aim-ring {
  from {
    opacity: 1;
    transform: scale(0.3);
  }

  to {
    opacity: 0;
    transform: scale(1);
  }
}

.overlay-actions-move {
  transition: transform 0.2s ease;
}

.overlay-actions-enter-active,
.overlay-actions-leave-active {
  transition: opacity 0.2s ease;
}

.overlay-actions-enter-from,
.overlay-actions-leave-to {
  opacity: 0;
}

.overlay-actions-leave-active {
  position: absolute;
}

.control-bar {
  bottom: var(--cam-covered);
}

.control-bar-gradient {
  position: absolute;
  bottom: calc(-1 * var(--cam-bleed-bottom));
  left: calc(-1 * var(--cam-bleed-left));
  right: calc(-1 * var(--cam-bleed-right));
  height: 80px;
  background: linear-gradient(to bottom, transparent 0%, rgba(0, 0, 0, 0.6) 60%, rgba(0, 0, 0, 0.8) 100%);
}

.ai-description-overlay {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  z-index: 6;
  display: flex;
  gap: 0.5rem;
  align-items: flex-start;
  padding: 0.75rem 1rem 1.25rem;
  background: linear-gradient(to bottom, rgba(0, 0, 0, 0.85) 0%, rgba(0, 0, 0, 0.65) 55%, transparent 100%);
  pointer-events: none;
  border-top-left-radius: inherit;
  border-top-right-radius: inherit;
}

.control-bar-btn {
  width: 36px !important;
  height: 36px !important;
  min-width: 36px !important;
  flex-shrink: 0;
  border-radius: 8px !important;
  transition: background 0.15s ease !important;
}

.control-bar-btn:hover:not(:disabled) {
  background: rgba(255, 255, 255, 0.12) !important;
}

.control-bar-tiny .control-bar-gradient {
  height: 56px;
}

.control-bar-tiny .control-bar-btn {
  width: 28px !important;
  height: 28px !important;
  min-width: 28px !important;
  border-radius: 4px !important;
}

.find-unavailable {
  position: absolute;
  inset: 0;
  pointer-events: none;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgb(0 0 0 / 0.35);
}

.find-unavailable-pill {
  display: flex;
  align-items: center;
  gap: 6px;
  max-width: calc(100% - 24px);
  padding: 6px 12px;
  border-radius: 999px;
  background: rgb(0 0 0 / 0.7);
  color: #fff;
  font-size: 12px;
  font-weight: 600;
}

.control-bar-top {
  top: 0;
  bottom: auto;
}

.control-bar-top > .relative {
  padding-top: 0.75rem !important;
  padding-bottom: 2rem !important;
}

.control-bar-top .control-bar-gradient {
  top: calc(-1 * var(--cam-bleed-top));
  bottom: auto;
  transform: scaleY(-1);
}

#video-container.controls-on-top > .cui-card-top-start,
#video-container.controls-on-top > .cui-card-top-end,
#video-container.controls-on-top > .camera-name-line,
#video-container.controls-on-top > .ai-description-overlay {
  top: 56px;
}

.timeline-dock {
  position: relative;
  flex-shrink: 0;
  overflow: hidden;
  transition: height 0.2s ease;
}

.control-bar-tiny .control-bar-btn :deep(svg) {
  width: 14px !important;
  height: 14px !important;
}

.control-bar-tiny > .relative {
  padding-left: 0.5rem !important;
  padding-right: 0.5rem !important;
  padding-bottom: 0.5rem !important;
  padding-top: 1.5rem !important;
}

.active {
  background: var(--p-button-text-contrast-active-background) !important;
  border-color: transparent !important;
  color: var(--p-button-text-contrast-color) !important;
}

.camera-card-info-box {
  background: #df2a4cc7;
  border: 1px solid #331419;
  padding: 0.5rem;
  border-radius: 0.5rem;
  font-size: 0.9rem;
}

.zoom-constraining:not(.resizable-mode) :deep(> *) {
  transition: transform 0.15s ease-out !important;
}

#video-container.resizable-mode,
#video-container.resizable-mode *,
#video-container.resizable-mode :deep(*) {
  transition: none !important;
}

#video-container.edit-mode::before {
  content: '';
  position: absolute;
  inset: 0;
  box-shadow: inset 0 0 0 2px rgba(223, 42, 76, 0.9);
  pointer-events: none;
  z-index: 10;
}

#video-container.detection-detected::before {
  content: '';
  position: absolute;
  inset: calc(-1 * var(--cam-bleed-top)) calc(-1 * var(--cam-bleed-right)) calc(-1 * var(--cam-bleed-bottom)) calc(-1 * var(--cam-bleed-left));
  box-shadow: inset 0 0 10px 2px var(--primary-500);
  pointer-events: none;
  z-index: 10;
}

.zoom-minimap {
  bottom: calc(var(--cam-covered) + 10px);
  aspect-ratio: var(--cam-ar-w) / var(--cam-ar-h);
  z-index: 6;
  transition:
    opacity 0.1s ease,
    bottom 0.2s ease,
    right 0.2s ease,
    transform 0.2s ease;
}

.zoom-minimap-raised {
  bottom: calc(var(--cam-covered) + 50px);
}

/* the ptz pad owns the bottom right corner */
.zoom-minimap-centered {
  right: 50%;
  transform: translateX(50%);
}

.nvr-spinner :deep(circle) {
  stroke: #0ea5e9 !important;
}
</style>
