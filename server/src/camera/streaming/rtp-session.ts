import { reservePorts } from '@camera.ui/common/camera';
import { SubscribedPublic } from '@camera.ui/common/utils';
import { ReplaySubject, Subject } from '@camera.ui/sdk';
import { Decoder, Demuxer, Encoder, FilterAPI, FilterPreset, Muxer, StreamingUtils } from 'node-av/api';
import {
  AV_CODEC_ID_H264,
  AV_CODEC_ID_HEVC,
  AV_CODEC_ID_PCM_ALAW,
  AV_CODEC_ID_PCM_MULAW,
  AV_SAMPLE_FMT_S16,
  AVERROR_EXTERNAL,
  FF_ENCODER_LIBFDK_AAC,
  FF_ENCODER_LIBOPUS,
} from 'node-av/constants';
import { avGetSampleFmtFromName, Codec, FFmpegError, Rational } from 'node-av/lib';
import { RtpPacket, RTPStream } from 'node-av/webrtc';

import type {
  CameraDeviceSource,
  CameraInput,
  LoggerService,
  RtpSessionBackchannelOptions,
  RtpSession as RtpSessionInterface,
  RtpSessionOptions,
  RTSPUrlOptions,
} from '@camera.ui/sdk';
import type { RTPDemuxer } from 'node-av/api';
import type { AVCodecID, FFAudioEncoder, FFDecoderCodec, FFHWDeviceType, FFVideoEncoder } from 'node-av/constants';
import type { CameraDevice } from '../index.js';

export class RtpSession extends SubscribedPublic implements RtpSessionInterface {
  readonly onStarted = new ReplaySubject<void>(1);
  readonly onError = new Subject<Error>();
  readonly onEnded = new ReplaySubject<void>(1);
  readonly onVideoRtp = new Subject<RtpPacket>();
  readonly onAudioRtp = new Subject<RtpPacket>();

  #hasEnded = false;
  #abort = new AbortController();
  #shutdownPromise?: Promise<void>;
  #cameraDevice: CameraDevice;
  #logger: LoggerService;
  #source: CameraDeviceSource;
  #url: string;
  #startWithKeyframe: boolean;
  #options: RtpSessionOptions = {};

  #rtpStream?: RTPStream;

  #backchannelTrackIndex?: number;
  #backchannelStreamIndex?: number;
  #backchannelRtpInput?: RTPDemuxer;
  #backchannelDecoder?: Decoder;
  #backchannelFilter?: FilterAPI;
  #backchannelEncoder?: Encoder;
  #backchannelOutput?: Muxer;
  #backchannelActive = false;
  #backchannelTask?: Promise<void>;
  #backchannelStats = emptyBackchannelStats();

  constructor(cameraDevice: CameraDevice, source: CameraInput, urlOrOptions?: string | RTSPUrlOptions) {
    super();
    this.#cameraDevice = cameraDevice;
    this.#logger = cameraDevice.logger;
    this.#source = this.#cameraDevice.sources.find((s) => s.name === source.name)!;
    this.#url = typeof urlOrOptions === 'string' ? urlOrOptions : this.#source.generateRTSPUrl(urlOrOptions);
    this.#startWithKeyframe = typeof urlOrOptions === 'object' && urlOrOptions.gop === false;
  }

  get hasBackchannel(): boolean {
    return this.#backchannelTrackIndex !== undefined;
  }

  public async startStream(config?: RtpSessionOptions): Promise<void> {
    if (this.#hasEnded || this.#shutdownPromise) {
      throw new Error('RTP session has ended and cannot be restarted.');
    }

    if (this.#rtpStream) {
      throw new Error('RTP session already started.');
    }

    this.#options = {
      ...config,
      input: {
        options: {
          ...config?.input?.options,
          user_agent: 'camera.ui rtp session',
        },
      },
    };

    this.#logger.debug('Starting RTP session with options:', this.#options);

    let supportedVideoCodec: (AVCodecID | FFVideoEncoder)[] | undefined;
    switch (this.#options.video?.codec) {
      case 'h264':
        supportedVideoCodec = [AV_CODEC_ID_H264];
        break;
      case 'hevc':
        supportedVideoCodec = [AV_CODEC_ID_HEVC];
        break;
    }

    let supportedAudioCodec: (AVCodecID | FFAudioEncoder)[] | undefined;
    switch (this.#options.audio?.codec) {
      case 'opus':
        supportedAudioCodec = [FF_ENCODER_LIBOPUS];
        break;
      case 'aac':
        supportedAudioCodec = [FF_ENCODER_LIBFDK_AAC];
        break;
      case 'pcma':
        supportedAudioCodec = [AV_CODEC_ID_PCM_ALAW];
        break;
      case 'pcmu':
        supportedAudioCodec = [AV_CODEC_ID_PCM_MULAW];
        break;
    }

    const rtpStream = RTPStream.create(this.#url, {
      signal: this.#abort.signal,
      onAudioPacket: (packet: RtpPacket) => {
        this.onAudioRtp.next(packet);
      },
      onVideoPacket: (packet: RtpPacket) => {
        this.onVideoRtp.next(packet);
      },
      onClose: (err?: Error) => {
        const shutdown = err ? this.#onError(err) : this.#onEnded();
        shutdown.catch((error) => {
          this.#logger.error('Failed to shut down RTP session:', error);
        });
      },
      supportedVideoCodecs: supportedVideoCodec,
      supportedAudioCodecs: supportedAudioCodec,
      hardware: this.#options.hardware === 'auto' ? 'auto' : { deviceType: this.#options.hardware as FFHWDeviceType },
      video: {
        mtu: this.#options.video?.mtu,
        ssrc: this.#options.video?.ssrc,
        payloadType: this.#options.video?.payloadType,
        fps: this.#options.video?.fps,
        width: this.#options.video?.width,
        height: this.#options.video?.height,
        bitrate: this.#options.video?.bitrate,
        transcode: this.#options.video?.transcode,
        dumpExtra: true,
        encoderOptions: this.#options.video?.encoderOptions,
      },
      audio: {
        mtu: this.#options.audio?.mtu,
        ssrc: this.#options.audio?.ssrc,
        payloadType: this.#options.audio?.payloadType,
        sampleRate: this.#options.audio?.sampleRate,
        channels: this.#options.audio?.channels,
        transcode: this.#options.audio?.frameDuration !== undefined,
        encoderOptions: {
          frame_duration: this.#options.audio?.frameDuration,
          ...this.#options.audio?.encoderOptions,
        },
      },
      inputOptions: {
        format: 'rtsp',
        bufferSize: this.#options.video?.mtu,
        startWithKeyframe: this.#startWithKeyframe,
        options: this.#options.input?.options,
      },
    });

    this.#rtpStream = rtpStream;

    try {
      await rtpStream.start();
    } catch (error) {
      try {
        await this.#onEnded();
      } catch (stopError) {
        this.#logger.error('Failed to clean up RTP session after start error:', stopError);
      }
      throw error;
    }
  }

  public async startBackchannel(config: RtpSessionBackchannelOptions): Promise<void> {
    const input = this.#rtpStream?.getInput();
    if (!input) {
      throw new Error('Cannot start backchannel: main stream not open');
    }

    const formatContext = input.getFormatContext();
    const rtspInfo = formatContext.getRTSPStreamInfo();
    const backchannelInfo = rtspInfo?.find((s) => s.direction === 'sendonly');
    if (!backchannelInfo) {
      return;
    }

    const { srtp, ...shown } = config;
    this.#logger.debug('Starting backchannel with options:', shown);
    this.#backchannelStats = emptyBackchannelStats();

    const codec = Codec.findDecoderByName(config.decoderCodec as FFDecoderCodec);
    if (!codec) {
      throw new Error(`Unsupported decoder codec: ${config.decoderCodec}`);
    }

    this.#backchannelTrackIndex = backchannelInfo.streamIndex;
    const cameraCodecId = backchannelInfo.codecId;
    const cameraSampleRate = backchannelInfo.sampleRate ?? 8000;
    const cameraChannels = backchannelInfo.channels ?? 1;

    const [udpPort] = await reservePorts({ type: 'udp' });

    const sdp = StreamingUtils.createInputSDP([
      {
        port: udpPort,
        codecId: codec.id,
        payloadType: config.payloadType,
        clockRate: config.clockRate,
        channels: config.channels,
        fmtp: config.fmtp,
        srtp: config.srtp,
      },
    ]);

    this.#backchannelRtpInput = await Demuxer.openSDP(sdp);

    const audioStream = this.#backchannelRtpInput.input.audio();
    if (!audioStream) {
      throw new Error('No audio stream in backchannel SDP');
    }

    // ffmpeg reads Opus RTP timestamps at 48 kHz, HomeKit stamps them at the negotiated rate,
    // the encoder then takes every frame as overlapping and drops half the audio
    audioStream.timeBase = new Rational(1, config.clockRate);

    this.#backchannelDecoder = await Decoder.create(audioStream, codec, {
      exitOnError: false,
      signal: this.#abort.signal,
    });

    const filterChain = FilterPreset.chain();
    const sampleFormatName = config.sampleFormat ? avGetSampleFmtFromName(config.sampleFormat) : AV_SAMPLE_FMT_S16;
    filterChain.aformat(sampleFormatName, cameraSampleRate, cameraChannels === 1 ? 'mono' : 'stereo');
    const filterString = filterChain.build();

    this.#backchannelFilter = FilterAPI.create(filterString, { signal: this.#abort.signal });

    const cameraCodec = Codec.findEncoder(cameraCodecId);
    if (!cameraCodec) {
      throw new Error(`Camera codec not found: ${cameraCodecId}`);
    }

    this.#backchannelEncoder = await Encoder.create(cameraCodec, {
      decoder: this.#backchannelDecoder,
      filter: this.#backchannelFilter,
      signal: this.#abort.signal,
      options: {
        sample_rate: cameraSampleRate,
        channels: cameraChannels,
      },
    });

    this.#backchannelOutput = await Muxer.open(
      {
        write: (buffer: Buffer) => {
          try {
            const input = this.#rtpStream?.getInput();
            const rtp = RtpPacket.deSerialize(buffer);
            if (input && this.#backchannelTrackIndex !== undefined) {
              input
                .getFormatContext()
                ?.sendRTSPPacket(this.#backchannelTrackIndex, rtp.serialize())
                .then(
                  (result) => this.#countBackchannelSend(result),
                  () => this.#countBackchannelSend(AVERROR_EXTERNAL),
                );
            }
          } catch {
            // ignore
          }

          return buffer.length;
        },
      },
      {
        input: this.#backchannelRtpInput,
        format: 'rtp',
        options: { rtpflags: 'skip_rtcp' },
        useSyncQueue: false,
        useAsyncWrite: false,
        maxPacketSize: 1200,
        signal: this.#abort.signal,
      },
    );

    this.#backchannelStreamIndex = this.#backchannelOutput.addStream(this.#backchannelEncoder);

    this.#backchannelActive = true;
  }

  public async sendAudioPacket(rtp: RtpPacket | Buffer): Promise<void> {
    if (!this.#backchannelRtpInput || !this.#backchannelActive) {
      return;
    }

    this.#backchannelTask ??= this.#runBackchannel();
    this.#backchannelStats.received++;

    try {
      this.#backchannelRtpInput.sendPacket(rtp);
    } catch {
      // ignore
    }
  }

  public requestKeyframe(): void {
    this.#rtpStream?.requestVideoKeyframe();
  }

  public async stop(): Promise<void> {
    await this.#onEnded();
  }

  #runBackchannel(): Promise<void> {
    return this.#processBackchannel()
      .catch((error) => {
        this.#logger.error('Backchannel processing error:', error);
      })
      .finally(() => {
        this.#logger.trace('Backchannel processing ended');
        this.#backchannelActive = false;
      });
  }

  async #processBackchannel(): Promise<void> {
    if (
      !this.#backchannelRtpInput ||
      !this.#backchannelDecoder ||
      !this.#backchannelFilter ||
      !this.#backchannelEncoder ||
      !this.#backchannelOutput ||
      this.#backchannelStreamIndex === undefined
    ) {
      return;
    }

    const inputGenerator = this.#backchannelRtpInput.input.packets();
    const decoderGenerator = this.#backchannelDecoder.frames(inputGenerator);
    const filterGenerator = this.#backchannelFilter.frames(decoderGenerator);
    const encoderGenerator = this.#backchannelEncoder.packets(filterGenerator);

    try {
      for await (using encodedPacket of encoderGenerator) {
        if (!this.#backchannelActive) {
          break;
        }

        this.#backchannelStats.encoded++;
        await this.#backchannelOutput.writePacket(encodedPacket, this.#backchannelStreamIndex);
      }
    } catch (error: any) {
      if (!this.#backchannelActive || this.#abort.signal.aborted) {
        return;
      }

      throw error;
    }
  }

  #countBackchannelSend(result: number): void {
    if (result >= 0) {
      this.#backchannelStats.sent++;
      return;
    }
    this.#backchannelStats.failed++;
    this.#backchannelStats.error = result;
  }

  #logBackchannelSummary(): void {
    const { received, encoded, sent, failed, error } = this.#backchannelStats;
    const decodeErrors = this.#backchannelDecoder?.decodeErrors ?? 0;
    const lastError = error ? ` (${FFmpegError.strerror(error)})` : '';
    this.#logger.debug(
      `Backchannel summary: received ${received} packets, ${decodeErrors} decode errors, encoded ${encoded}, sent ${sent} to the camera, ${failed} failed${lastError}`,
    );
  }

  async #cleanupStream(): Promise<void> {
    const stream = this.#rtpStream;
    if (!stream) {
      return;
    }

    this.#rtpStream = undefined;

    try {
      await stream.stop();
    } catch (error) {
      this.#logger.error('Error stopping RTP stream:', error);
    }
  }

  async #cleanupBackchannel(): Promise<void> {
    // guard on the resources, not the active flag: a half-started backchannel still holds them
    const input = this.#backchannelRtpInput;
    if (!input) {
      return;
    }

    this.#backchannelActive = false;
    this.#backchannelRtpInput = undefined;
    input.input.interrupt();

    try {
      await input.close();
    } catch (error) {
      this.#logger.error('Error closing backchannel input:', error);
    }

    try {
      await this.#backchannelTask;
    } catch {
      // already logged by the task's own catch
    }
    this.#backchannelTask = undefined;
    this.#logBackchannelSummary();

    try {
      this.#backchannelDecoder?.close();
      this.#backchannelFilter?.close();
      this.#backchannelEncoder?.close();
    } catch (error) {
      this.#logger.error('Error closing backchannel codecs:', error);
    }

    try {
      await this.#backchannelOutput?.close();
    } catch (error) {
      this.#logger.error('Error closing backchannel output:', error);
    }

    this.#backchannelDecoder = undefined;
    this.#backchannelFilter = undefined;
    this.#backchannelEncoder = undefined;
    this.#backchannelOutput = undefined;
    this.#backchannelTrackIndex = undefined;
    this.#backchannelStreamIndex = undefined;
  }

  async #onError(error: Error): Promise<void> {
    if (this.#shutdownPromise) {
      return this.#shutdownPromise;
    }

    const shutdown = this.#onEnded();
    this.onError.next(error);
    await shutdown;
  }

  #onEnded(): Promise<void> {
    this.#shutdownPromise ??= Promise.resolve().then(() => this.#shutdown());
    return this.#shutdownPromise;
  }

  async #shutdown(): Promise<void> {
    this.#hasEnded = true;
    this.#abort.abort();

    try {
      await this.#cleanupBackchannel();
      await this.#cleanupStream();
    } finally {
      this.onStarted.complete();
      this.onError.complete();
      this.onVideoRtp.complete();
      this.onAudioRtp.complete();

      this.unsubscribe();

      this.onEnded.next();
      this.onEnded.complete();
    }
  }
}

function emptyBackchannelStats() {
  return { received: 0, encoded: 0, sent: 0, failed: 0, error: 0 };
}
