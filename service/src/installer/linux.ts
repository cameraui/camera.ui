import { APP_CLI_NAME, sleep } from '@camera.ui/common';
import { execSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { chmod, mkdir, readdir, rm, writeFile } from 'node:fs/promises';
import { userInfo } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { osInfo } from 'systeminformation';

import { BasePlatform } from './base.js';

import type { PersistedInstall } from './base.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

export class LinuxInstaller extends BasePlatform {
  private get systemdServiceName() {
    return this.cli.serviceName.toLowerCase();
  }

  private get systemdServicePath(): string {
    return resolve('/etc/systemd/system', this.systemdServiceName + '.service');
  }

  private get systemdEnvPath(): string {
    return resolve('/etc/default', this.systemdServiceName);
  }

  private get runPartsPath(): string {
    return resolve('/etc/cameraui', this.cli.serviceName.toLowerCase(), 'prestart.d');
  }

  public async install(): Promise<void> {
    this.checkForRoot();

    await this.checkUser();
    await this.cli.portCheck();
    await this.cli.homePathCheck();

    try {
      await this.createSystemdEnvFile();
      await this.createSystemdService();
      await this.createRunPartsPath();
      await this.reloadSystemd();
      await this.enableService();
      await this.createFirewallRules();
      await this.start();
    } catch (e) {
      console.error(e.toString());
      this.cli.logger('ERROR: Failed Operation', 'fail');
    }
  }

  public async uninstall(): Promise<void> {
    this.checkForRoot();

    await this.stop();

    await this.disableService();

    try {
      if (existsSync(this.systemdServicePath)) {
        rmSync(this.systemdServicePath);
      }
      if (existsSync(this.systemdEnvPath)) {
        rmSync(this.systemdEnvPath);
      }
      if (existsSync(this.runPartsPath)) {
        rmSync(this.runPartsPath, { recursive: true });
      }

      await this.reloadSystemd();

      this.cli.logger(`Removed ${this.cli.serviceName} service`, 'succeed');
    } catch (e) {
      console.error(e.toString());
      this.cli.logger('ERROR: Failed Operation', 'fail');
    }
  }

  public async reinstall(): Promise<void> {
    await this.uninstall();
    await sleep(2000);
    await this.install();
  }

  public async start(): Promise<void> {
    this.checkForRoot();
    this.fixPermissions();

    try {
      execSync(`systemctl start ${this.systemdServiceName}`);
      execSync(`systemctl status ${this.systemdServiceName} --no-pager`);
      await this.waitForApiAndPrintInstructions('start');
    } catch (e) {
      this.cli.logger(`Failed to start ${this.cli.serviceName} - ` + e, 'fail');
      process.exit(1);
    }
  }

  public async stop(): Promise<void> {
    this.checkForRoot();

    try {
      execSync(`systemctl stop ${this.systemdServiceName} 2>/dev/null`);
      this.cli.logger(`${this.cli.serviceName} stopped`, 'succeed');
    } catch (e) {
      this.cli.logger(`Failed to stop ${this.systemdServiceName} - ` + e, 'fail');
    }
  }

  public async restart(): Promise<void> {
    this.checkForRoot();
    this.fixPermissions();

    try {
      execSync(`systemctl restart ${this.systemdServiceName}`);
      execSync(`systemctl status ${this.systemdServiceName} --no-pager`);
      this.cli.logger(`${this.cli.serviceName} restarted`, 'succeed');
      await this.waitForApiAndPrintInstructions('restart');
    } catch (e) {
      this.cli.logger(`Failed to restart ${this.cli.serviceName} - ` + e, 'fail');
    }
  }

  public async beforeStart(): Promise<void> {
    // an update cut off midway leaves npm's renamed copy (.camera.ui-xxxx) next to the package
    const modulesPath = dirname(resolve(__dirname, '..', '..'));

    if (basename(modulesPath) === 'node_modules') {
      // systemd stops pre-start jobs after 90 s by default, so exit after 60 s
      setTimeout(() => {
        process.exit(0);
      }, 60000);

      const temporaryDirectoriesToClean = (await readdir(modulesPath)).filter((x) => x.startsWith(`.${APP_CLI_NAME}-`));

      for (const directory of temporaryDirectoriesToClean) {
        const pathToRemove = join(modulesPath, directory);
        try {
          console.log('Removing stale temporary directory:', pathToRemove);
          await rm(pathToRemove, { recursive: true, force: true });
        } catch (e) {
          console.error('Failed to remove:', pathToRemove, e);
        }
      }
    }

    process.exit(0);
  }

  public getPersistedInstall(): PersistedInstall {
    const persisted: PersistedInstall = {};

    try {
      const env = readFileSync(this.systemdEnvPath, 'utf8');
      persisted.homePath = /^CAMERA_UI_HOME_PATH="?([^"\n]+)"?$/m.exec(env)?.[1];
      persisted.worker = /^CAMERA_UI_OPTS=.* --worker\b/m.test(env);
    } catch {
      // no env file, nothing installed
    }

    try {
      persisted.user = /^User=(.+)$/m.exec(readFileSync(this.systemdServicePath, 'utf8'))?.[1];
    } catch {
      // no unit
    }

    return persisted;
  }

  public warnOutdatedService(): void {
    try {
      if (readFileSync(this.systemdServicePath, 'utf8').includes('KillMode=process')) {
        // prettier-ignore
        this.cli.logger(
          `The ${this.systemdServiceName} service still uses KillMode=process, so stopping it can cut off cameras and plugins. ` +
          'Run "sudo cameraui reinstall" to update it.',
          'warn',
        );
      }
    } catch {
      // no unit, not started by systemd
    }
  }

  public serviceStateCommand(): string {
    return `journalctl -u ${this.systemdServiceName} -n 50`;
  }

  public async getId(): Promise<{ uid: number; gid: number }> {
    if (process.getuid?.() === 0 && this.cli.asUser) {
      const uid = execSync(`id -u ${this.cli.asUser}`).toString('utf8');
      const gid = execSync(`id -g ${this.cli.asUser}`).toString('utf8');
      return {
        uid: parseInt(uid, 10),
        gid: parseInt(gid, 10),
      };
    } else {
      return {
        uid: userInfo().uid,
        gid: userInfo().gid,
      };
    }
  }

  public getPidOfPort(port: number): string | null {
    try {
      if (this.cli.isDocker) {
        return execSync('pidof cui').toString('utf8').trim();
      } else {
        return execSync(`fuser ${port}/tcp 2>/dev/null`).toString('utf8').trim();
      }
    } catch {
      return null;
    }
  }

  protected async waitForApiAndPrintInstructions(type: 'start' | 'restart'): Promise<void> {
    const apiReady = await this.cli.waitForApiHealth();
    if (apiReady) {
      await this.cli.printPostInstallInstructions(type);
    } else {
      // prettier-ignore
      this.cli.logger(
        'WARNING: There might be errors, or the setup might still be in progress.\n' +
        '  You can check the logs using the command: cameraui logs\n' +
        `  If that log does not exist, the service never started. Check: ${this.serviceStateCommand()}`,
        'warn',
      );
    }
  }

  private async reloadSystemd(): Promise<void> {
    try {
      execSync('systemctl daemon-reload');
    } catch (error) {
      this.cli.logger(`WARNING: failed to run "systemctl daemon-reload": ${error.message}`, 'warn');
    }
  }

  private async enableService(): Promise<void> {
    try {
      execSync(`systemctl enable ${this.systemdServiceName} 2> /dev/null`);
    } catch (error) {
      this.cli.logger(`WARNING: failed to run "systemctl enable ${this.systemdServiceName}": ${error.message}`, 'warn');
    }
  }

  private async disableService(): Promise<void> {
    try {
      execSync(`systemctl disable ${this.systemdServiceName} 2> /dev/null`);
    } catch (error) {
      this.cli.logger(`WARNING: failed to run "systemctl disable ${this.systemdServiceName}": ${error.message}`, 'warn');
    }
  }

  protected checkForRoot(): void {
    if (process.getuid?.() !== 0) {
      this.cli.logger('ERROR: This command must be executed using sudo on Linux', 'fail');
      this.cli.logger(`EXAMPLE: sudo cameraui ${this.cli.action}`, 'fail');
      process.exit(1);
    }

    if ((this.cli.action === 'install' || this.cli.action === 'reinstall') && !this.cli.asUser) {
      this.cli.logger('ERROR: User parameter missing. Pass in the user you want to run camera.ui as using the --user flag eg.', 'fail');
      this.cli.logger(`EXAMPLE: sudo cameraui ${this.cli.action} --user your-user`, 'fail');
      process.exit(1);
    }
  }

  protected async checkUser(): Promise<void> {
    try {
      execSync(`id ${this.cli.asUser} 2> /dev/null`);
    } catch {
      this.createUser();
      this.cli.logger(`Created service user: ${this.cli.asUser}`, 'info');
      this.cli.serviceUserCreated();
      if (this.cli.addGroup) {
        this.addUserToGroups(this.cli.addGroup);
        this.cli.logger(`Added ${this.cli.asUser} to group ${this.cli.addGroup}`, 'info');
      }
    }

    try {
      const os = await osInfo();
      if (os.distro === 'Raspbian GNU/Linux' || os.distro === 'Raspberry Pi OS') {
        execSync(`usermod -a -G audio,bluetooth,dialout,gpio,video ${this.cli.asUser} 2> /dev/null`);
        execSync(`usermod -a -G input,i2c,spi ${this.cli.asUser} 2> /dev/null`);
      }
    } catch {
      // do nothing
    }
  }

  private createUser(): void {
    if (hasCommand('useradd')) {
      execSync(`useradd -m --system ${this.cli.asUser}`);
      return;
    }

    // busybox (Alpine) has adduser/addgroup instead of the shadow tools
    execSync(`addgroup -S ${this.cli.asUser} && adduser -S -D -h /home/${this.cli.asUser} -G ${this.cli.asUser} ${this.cli.asUser}`);
  }

  private addUserToGroups(groups: string): void {
    if (hasCommand('usermod')) {
      execSync(`usermod -a -G ${groups} ${this.cli.asUser}`, { timeout: 10000 });
      return;
    }

    for (const group of groups.split(',')) {
      execSync(`addgroup ${this.cli.asUser} ${group}`, { timeout: 10000 });
    }
  }

  private fixPermissions(): void {
    if (existsSync(this.systemdServicePath) && existsSync(this.systemdEnvPath)) {
      try {
        const serviceUser = execSync(`cat "${this.systemdServicePath}" | grep "User=" | awk -F'=' '{print $2}'`).toString('utf8').trim();

        // the start command may not know the home path yet
        const homePath = execSync(`cat "${this.systemdEnvPath}" | grep "CAMERA_UI_HOME_PATH" | awk -F'=' '{print $2}' | sed -e 's/^"//' -e 's/"$//'`)
          .toString('utf8')
          .trim();

        const storagePath = execSync(`cat "${this.systemdEnvPath}" | grep "CAMERA_UI_STORAGE_PATH" | awk -F'=' '{print $2}' | sed -e 's/^"//' -e 's/"$//'`)
          .toString('utf8')
          .trim();

        if (existsSync(homePath)) {
          execSync(`chown -R ${serviceUser}: "${homePath}"`);
        }

        if (existsSync(storagePath)) {
          execSync(`chown -R ${serviceUser}: "${storagePath}"`);
        }

        execSync(`chmod a+x ${this.cli.selfPath}`);
      } catch (error) {
        this.cli.logger(`WARNING: Failed to set permissions: ${error.message}`, 'warn');
      }
    }
  }

  protected async createFirewallRules(): Promise<void> {
    if (existsSync('/usr/sbin/ufw')) {
      return await this.createUfwRules();
    }

    if (existsSync('/usr/bin/firewall-cmd')) {
      return await this.createFirewallCmdRules();
    }
  }

  private async createUfwRules(): Promise<void> {
    try {
      const status = execSync('/bin/echo -n "$(ufw status)" 2> /dev/null').toString('utf8');
      if (!status.includes('Status: active')) {
        return;
      }

      execSync(`ufw allow ${this.cli.uiPort}/tcp 2> /dev/null`);
      this.cli.logger(`Added firewall rule to allow inbound traffic on port ${this.cli.uiPort}/tcp`, 'info');
    } catch (error) {
      this.cli.logger(`WARNING: failed to allow ports through firewall: ${error.message}`, 'warn');
    }
  }

  private async createFirewallCmdRules(): Promise<void> {
    try {
      const status = execSync('/bin/echo -n "$(firewall-cmd --state)" 2> /dev/null').toString('utf8');
      if (status !== 'running') {
        return;
      }
      execSync(`firewall-cmd --permanent --add-port=${this.cli.uiPort}/tcp 2> /dev/null`);
      this.cli.logger(`Added firewall rule to allow inbound traffic on port ${this.cli.uiPort}/tcp`, 'info');

      execSync('firewall-cmd --reload 2> /dev/null');
      this.cli.logger('Firewall reloaded', 'info');
    } catch (error) {
      this.cli.logger(`WARNING: failed to allow ports through firewall: ${error.message}`, 'warn');
    }
  }

  private async createRunPartsPath(): Promise<void> {
    await mkdir(this.runPartsPath, { recursive: true });

    const permissionScriptPath = resolve(this.runPartsPath, '10-fix-permissions');
    const permissionScript = [
      '#!/bin/sh',
      '',
      '# Function to set a safe PATH',
      'set_safe_path() {',
      '    echo "Setting safe PATH..."',
      '    PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin:/opt/homebridge/bin',
      '    export PATH',
      '}',
      '',
      '# Function to ensure correct permissions',
      'ensure_permissions() {',
      '    local path="$1"',
      '    local owner="$2"',
      '    echo "Ensuring $path is owned by $owner"',
      '    [ -d "$path" ] || mkdir -p "$path"',
      '    if ! chown -R "$owner": "$path" 2>/dev/null; then',
      '        echo "chown failed. Attempting to set a safe PATH."',
      '        set_safe_path',
      '        if ! chown -R "$owner": "$path"; then',
      '            echo "chown still failed after setting safe PATH. Please check your system configuration."',
      '            return 1',
      '        fi',
      '    fi',
      '}',
      '',
      '# Check if chown is available',
      'if ! command -v chown >/dev/null 2>&1; then',
      '    echo "chown not found in current PATH. Setting safe PATH."',
      '    set_safe_path',
      'fi',
      '',
      '# Ensure the home path permissions are correct',
      'if [ -n "$CAMERA_UI_HOME_PATH" ] && [ -n "$USER" ]; then',
      '    ensure_permissions "$CAMERA_UI_HOME_PATH" "$USER" || exit 1',
      'fi',
      '',
      '# Ensure the storage path permissions are correct',
      'if [ -n "$CAMERA_UI_STORAGE_PATH" ] && [ -n "$USER" ]; then',
      '    ensure_permissions "$CAMERA_UI_STORAGE_PATH" "$USER" || exit 1',
      'fi',
      '',
      '# Set sysctl values for camera.ui',
      `${execSync('which sysctl').toString('utf8').trim()} -w net.core.rmem_default=5242880`,
      `${execSync('which sysctl').toString('utf8').trim()} -w net.core.rmem_max=5242880`,
    ]
      .filter((x) => x !== null)
      .join('\n');

    await writeFile(permissionScriptPath, permissionScript);
    await chmod(permissionScriptPath, '755');
  }

  protected servicePath(): string {
    const nodeDir = dirname(process.execPath);
    const basePath = '/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin:/opt/homebridge/bin';
    return basePath.split(':').includes(nodeDir) ? basePath : `${nodeDir}:${basePath}`;
  }

  private async createSystemdEnvFile(): Promise<void> {
    const envFile = [
      `CAMERA_UI_OPTS=-H "${this.cli.homePath}"${this.cli.worker ? ' --worker' : ''}`,
      `CAMERA_UI_HOME_PATH="${this.cli.homePath}"`,
      `CAMERA_UI_STORAGE_PATH="${this.cli.storagePath}"`,
      '',
      'DISABLE_OPENCOLLECTIVE=true',
      `PATH=${this.servicePath()}`,
    ]
      .filter((x) => x !== null)
      .join('\n');

    await writeFile(this.systemdEnvPath, envFile);
  }

  private async createSystemdService(): Promise<void> {
    const serviceFile = [
      '[Unit]',
      `Description=${this.cli.serviceName}`,
      'Wants=network-online.target',
      'After=syslog.target network-online.target',
      '',
      '[Service]',
      'Type=simple',
      `User=${this.cli.asUser}`,
      'PermissionsStartOnly=true',
      `WorkingDirectory=${this.cli.homePath}`,
      `EnvironmentFile=/etc/default/${this.systemdServiceName}`,
      `ExecStartPre=-/bin/run-parts ${this.runPartsPath}`,
      `ExecStartPre=-${this.cli.selfPath} before-start $CAMERA_UI_OPTS`,
      `ExecStart=${this.cli.selfPath} run $CAMERA_UI_OPTS`,
      'Restart=always',
      'RestartSec=3',
      // SIGTERM to the launcher only, so the server and its children stop in order
      'KillMode=mixed',
      'TimeoutStopSec=30',
      // eslint-disable-next-line @stylistic/max-len
      'CapabilityBoundingSet=CAP_IPC_LOCK CAP_NET_ADMIN CAP_NET_BIND_SERVICE CAP_NET_RAW CAP_SETGID CAP_SETUID CAP_SYS_CHROOT CAP_CHOWN CAP_FOWNER CAP_DAC_OVERRIDE CAP_AUDIT_WRITE CAP_SYS_ADMIN',
      'AmbientCapabilities=CAP_NET_RAW CAP_NET_BIND_SERVICE',
      '',
      '[Install]',
      'WantedBy=multi-user.target',
    ]
      .filter((x) => x !== null)
      .join('\n');

    await writeFile(this.systemdServicePath, serviceFile);
  }
}

function hasCommand(name: string): boolean {
  try {
    execSync(`command -v ${name}`, { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}
