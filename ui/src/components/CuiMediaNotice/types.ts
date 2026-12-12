import LicenseIcon from '~icons/mdi/license';
import PlaybackFailedIcon from '~icons/mdi/alert-circle-outline';
import CodecIcon from '~icons/mdi/movie-off';
import NoRecordingIcon from '~icons/mdi/video-off';

import type { Component } from 'vue';

export const MEDIA_NOTICE_FULL_WIDTH = 350;

export interface CuiMediaNoticeProps {
  title?: string;
  hint?: string;
  compact?: boolean;
}

export interface PlaybackNoticeText {
  title: string;
  hint: string;
  icon: Component;
}

export type PlaybackNotice = 'license' | 'codec' | 'codec_recording' | 'failed' | 'no_recording';

export const PLAYBACK_NOTICES: Record<PlaybackNotice, PlaybackNoticeText> = {
  license: { title: 'components.player.license_required', hint: 'components.player.license_required_hint', icon: LicenseIcon },
  codec: { title: 'components.player.codec_unsupported', hint: 'components.player.codec_unsupported_hint', icon: CodecIcon },
  codec_recording: { title: 'components.player.codec_unsupported', hint: 'components.player.codec_unsupported_recording_hint', icon: CodecIcon },
  failed: { title: 'components.player.playback_failed', hint: 'components.player.playback_failed_hint', icon: PlaybackFailedIcon },
  no_recording: { title: 'components.player.no_recording', hint: 'components.player.no_recording_hint', icon: NoRecordingIcon },
};
