import LicenseIcon from '~icons/mdi/license';
import PlaybackFailedIcon from '~icons/mdi/alert-circle-outline';
import CodecIcon from '~icons/mdi/movie-off';
import NoRecordingIcon from '~icons/mdi/video-off';

import type { InterfaceKey } from '@camera.ui/locales/interface';
import type { Component } from 'vue';

export const MEDIA_NOTICE_FULL_WIDTH = 350;

export interface CuiMediaNoticeProps {
  title?: string;
  hint?: string;
  compact?: boolean;
}

export interface PlaybackNoticeText {
  title: InterfaceKey;
  hint: InterfaceKey;
  icon: Component;
}

export type PlaybackNotice = 'license' | 'codec' | 'codec_recording' | 'failed' | 'no_recording';

export const PLAYBACK_NOTICES: Record<PlaybackNotice, PlaybackNoticeText> = {
  license: { title: 'live.error.license_required', hint: 'live.error.license_required_hint', icon: LicenseIcon },
  codec: { title: 'live.error.codec_unsupported', hint: 'live.error.codec_unsupported_hint', icon: CodecIcon },
  codec_recording: { title: 'live.error.codec_unsupported', hint: 'live.error.recording_codec_unsupported_hint', icon: CodecIcon },
  failed: { title: 'live.error.playback_failed', hint: 'live.error.playback_failed_hint', icon: PlaybackFailedIcon },
  no_recording: { title: 'live.error.no_recording', hint: 'live.error.no_recording_hint', icon: NoRecordingIcon },
};
