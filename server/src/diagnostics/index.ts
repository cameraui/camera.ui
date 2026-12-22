import { PluginsService } from '../api/services/plugins.service.js';
import { updatesService } from '../api/services/updates.service.js';
import { inject } from '../container.js';
import { NVR_PLUGIN_NAMES } from '../plugins/nvrNames.js';
import { ConfigService } from '../services/config/index.js';
import { hardwareProbePath } from '../utils/path.js';
import { checkContainer } from './container.js';
import { checkHardware } from './hardware.js';
import { checkCameras, checkPlugins, checkWorkers, usedDecoders } from './instance.js';
import { msg } from './message.js';
import { recordingsPath } from './recordings.js';
import { localizeReport, reportText } from './render.js';
import { checkStorage } from './storage.js';
import { checkSystem } from './system.js';
import { nodeAvVersion } from './versions.js';
import { checkWebRtc } from './webrtc.js';

import type { LanguageAbbreviations } from '../api/schemas/users.schema.js';
import type { DiagnosticMessage, DiagnosticStatus, Report, Section } from './types.js';

const ORDER: DiagnosticMessage[] = ['system', 'container', 'versions', 'storage', 'hardware', 'plugins', 'workers', 'cameras', 'webrtc'];

class Diagnostics {
  private report?: Report;
  private partial?: Report;

  public start(): void {
    if (this.partial) return;

    this.run()
      .catch((error) => inject('logger').error('Diagnostics failed:', error))
      .finally(() => {
        this.partial = undefined;
      });
  }

  public status(language: LanguageAbbreviations): DiagnosticStatus {
    const report = this.partial ?? this.report;
    return {
      running: this.partial !== undefined,
      report: report && localizeReport(report, language),
      text: this.partial || !this.report ? undefined : reportText(this.report),
    };
  }

  private async run(): Promise<void> {
    const report: Report = { createdAt: Date.now(), scope: 'server', sections: ORDER.map((id) => ({ id, checks: [], pending: true })) };
    this.partial = report;

    const add = async (id: DiagnosticMessage, check: () => Section | undefined | Promise<Section | undefined>) => {
      const section = await attempt(id, check);
      report.sections = report.sections.flatMap((entry) => (entry.id === id ? (section ?? []) : entry));
    };

    let ffmpeg: string | undefined;
    await add('system', () => checkSystem(ConfigService.RUNNING_VERSION, process.uptime()));
    await add('container', () => checkContainer(inject('configService').STORAGE_PATH));
    await add('storage', storageSection);
    await add('plugins', checkPlugins);
    await add('workers', checkWorkers);
    await add('cameras', checkCameras);
    await add('webrtc', checkWebRtc);
    await add('hardware', async () => {
      const hardware = await checkHardware(hardwareProbePath, usedDecoders());
      ffmpeg = hardware.ffmpeg;
      return hardware.section;
    });
    await add('versions', () => checkVersions(ffmpeg));

    this.report = report;
  }
}

async function storageSection(): Promise<Section> {
  const dataPath = inject('configService').STORAGE_PATH;
  const nvr = NVR_PLUGIN_NAMES.find((name) => !new PluginsService().getPluginDbByName(name)?.workerAgentId);
  return checkStorage(dataPath, nvr && (await recordingsPath(dataPath, nvr)));
}

async function attempt(id: DiagnosticMessage, check: () => Section | undefined | Promise<Section | undefined>): Promise<Section | undefined> {
  try {
    return await check();
  } catch (error) {
    inject('logger').error(`Diagnostics: ${id} could not be checked:`, error);
    return { id, checks: [{ label: msg(id), status: 'error', value: msg('section_failed') }] };
  }
}

function checkVersions(ffmpeg?: string): Section {
  const version = ConfigService.RUNNING_VERSION;
  const { updateAvailable, latestVersion } = updatesService().pending().server;

  return {
    id: 'versions',
    checks: [
      { label: msg('server'), status: 'info', value: updateAvailable && latestVersion ? msg('update_available', { version, latest: latestVersion }) : version },
      { label: msg('node'), status: 'info', value: process.version },
      { label: msg('node_av'), status: 'info', value: nodeAvVersion() },
      ...(ffmpeg ? [{ label: msg('ffmpeg'), status: 'info' as const, value: ffmpeg }] : []),
    ],
  };
}

export const diagnostics = new Diagnostics();
