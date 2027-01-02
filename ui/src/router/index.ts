import { sleep } from '@camera.ui/common/utils';
import { CAMERA_RIGHTS } from '@camera.ui/sdk';
import { startViewTransition } from 'vue-view-transitions';
import CctvIcon from '~icons/bx/cctv';
import InstancesIcon from '~icons/bx/server';
import CctvIconActive from '~icons/bxs/cctv';
import InstancesIconActive from '~icons/bxs/server';
import SettingsBackupIcon from '~icons/clarity/backup-restore-line';
import SettingsBackupIconActive from '~icons/clarity/backup-restore-solid';
import SettingsAppearanceIcon from '~icons/ic/outline-design-services';
import SettingsAppearanceIconActive from '~icons/ic/round-design-services';
import WorkersIcon from '~icons/icon-park-outline/circular-connection';
import LogsIcon from '~icons/icon-park-outline/log';
import TerminalIcon from '~icons/icon-park-outline/terminal';
import WorkersIconActive from '~icons/icon-park-solid/circular-connection';
import LogsIconActive from '~icons/icon-park-solid/log';
import TerminalIconActive from '~icons/icon-park-solid/terminal';
import FloorplanIcon from '~icons/lucide-lab/floor-plan';
import AutomationsIconActive from '~icons/material-symbols/automation';
import AutomationsIcon from '~icons/material-symbols/automation-outline';
import SettingsRemoteIconActive from '~icons/material-symbols/cloud';
import SettingsRemoteIcon from '~icons/material-symbols/cloud-outline';
import UpdatesIconActive from '~icons/material-symbols/deployed-code-update';
import UpdatesIcon from '~icons/material-symbols/deployed-code-update-outline';
import SensorsIconActive from '~icons/material-symbols/home-iot-device';
import SensorsIcon from '~icons/material-symbols/home-iot-device-outline';
import HomeIcon from '~icons/material-symbols/home-outline-rounded';
import HomeIconActive from '~icons/material-symbols/home-rounded';
import TrainingIcon from '~icons/material-symbols/model-training';
import SettingsAccountIconActive from '~icons/mdi/account-circle';
import SettingsAccountIcon from '~icons/mdi/account-circle-outline';
import SettingsNotificationsIconActive from '~icons/mdi/bell';
import SettingsNotificationsIcon from '~icons/mdi/bell-outline';
import ConsoleIconActive from '~icons/mdi/bug';
import ConsoleIcon from '~icons/mdi/bug-outline';
import SettingsIconActive from '~icons/mdi/cog';
import SettingsIcon from '~icons/mdi/cog-outline';
import FacesIcon from '~icons/mdi/face-recognition';
import AssistantIconActive from '~icons/mdi/robot';
import AssistantIcon from '~icons/mdi/robot-outline';
import SettingsPermissionsIconActive from '~icons/mdi/shield-check';
import SettingsPermissionsIcon from '~icons/mdi/shield-check-outline';
import SettingsMqttIcon from '~icons/mdi/transit-connection-variant';
import SettingsUsersIconActive from '~icons/mdi/users';
import SettingsUsersIcon from '~icons/mdi/users-outline';
import AuditIcon from '~icons/mdi/clipboard-text-clock-outline';
import AuditIconActive from '~icons/mdi/clipboard-text-clock';
import SettingsStreamingIconActive from '~icons/mdi/video-wireless';
import SettingsStreamingIcon from '~icons/mdi/video-wireless-outline';
import GridIconActive from '~icons/mingcute/grid-fill';
import GridIcon from '~icons/mingcute/grid-line';
import RecordingsIconActive from '~icons/mingcute/photo-album-fill';
import RecordingsIcon from '~icons/mingcute/photo-album-line';
import SettingsSystemIconActive from '~icons/mingcute/settings-2-fill';
import SettingsSystemIcon from '~icons/mingcute/settings-2-line';
import MenuIcon from '~icons/proicons/grid-dots';
import MetricsIconActive from '~icons/solar/graph-bold';
import MetricsIcon from '~icons/solar/graph-outline';
import PluginsIcon from '~icons/tabler/puzzle';
import PluginsIconActive from '~icons/tabler/puzzle-filled';

import { runtimeBase } from '@/common/base.js';
import { attemptChunkReload } from '@/common/chunkReload.js';
import { isCameraPage } from '@/common/entryMenu.js';
import { dropParkedPage, holdPageAt, isPageHeld, pageScrollY, settlePage } from '@/common/pageScroll.js';
import { noteReload } from '@/common/reloadReason.js';
import { animateSwipeBack, takeSwipeBack } from '@/common/swipeBack.js';
import { isAppPath, isWebUrl } from '@/common/utils.js';
import { scrollPageToTop } from '@/composables/useCuiTopbarSlots.js';
import { isInAppSession, useConnection } from '@/connection/index.js';
import Home from '@/views/Home.vue';
import Login from '@/views/Login.vue';

import type { SwipeBack } from '@/common/swipeBack.js';

const NotFound = () => import('@/views/404.vue');
const FirstSteps = () => import('@/views/FirstSteps.vue');
const Authorize = () => import('@/views/Authorize.vue');
const Cameras = () => import('@/views/Cameras.vue');
const Sensors = () => import('@/views/Sensors.vue');
const Assistant = () => import('@/views/Assistant.vue');
const Camera = () => import('@/views/Camera.vue');
const Camview = () => import('@/views/Camview.vue');
const EventPopup = () => import('@/views/EventPopup.vue');
const Recordings = () => import('@/views/Recordings.vue');
const Floorplan = () => import('@/views/Floorplan.vue');
const Faces = () => import('@/views/Faces.vue');
const Training = () => import('@/views/Training.vue');
const Plugins = () => import('@/views/Plugins.vue');
const Plugin = () => import('@/views/Plugin.vue');
const Metrics = () => import('@/views/Metrics.vue');
const Updates = () => import('@/views/Updates.vue');
const Logs = () => import('@/views/Logs.vue');
const Audit = () => import('@/views/Audit.vue');
const Terminal = () => import('@/views/Terminal.vue');
const Automations = () => import('@/views/Automations.vue');
const Automation = () => import('@/views/Automation.vue');
const Instances = () => import('@/views/Instances.vue');
const Workers = () => import('@/views/Workers.vue');
const Settings = () => import('@/views/Settings.vue');
const Menu = () => import('@/views/Menu.vue');
const About = () => import('@/views/About.vue');
const Notifications = () => import('@/views/Notifications.vue');
const Console = () => import('@/views/Console.vue');

const SettingsAccount = () => import('@/subviews/SettingsAccount.vue');
const SettingsAppearance = () => import('@/subviews/SettingsAppearance.vue');
const SettingsBackup = () => import('@/subviews/SettingsBackup.vue');
const SettingsRecordings = () => import('@/subviews/SettingsRecordings.vue');
const SettingsRemote = () => import('@/subviews/SettingsRemote.vue');
const SettingsMqtt = () => import('@/subviews/SettingsMqtt.vue');
const SettingsStreaming = () => import('@/subviews/SettingsStreaming.vue');
const SettingsAssistant = () => import('@/subviews/SettingsAssistant.vue');
const SettingsList = () => import('@/subviews/SettingsList.vue');
const SettingsSystem = () => import('@/subviews/SettingsSystem.vue');
const SettingsAudit = () => import('@/subviews/SettingsAudit.vue');
const SettingsUsers = () => import('@/subviews/SettingsUsers.vue');
const SettingsNotifications = () => import('@/subviews/SettingsNotifications.vue');
const SettingsPermissions = () => import('@/subviews/SettingsPermissions.vue');

const { smBreakpoint, shortBreakpoint } = useSharedCuiBreakpoint();

const { duo, halfFold } = useFoldable();

const phoneCameraPage = computed(() => smBreakpoint.value || (duo.value && shortBreakpoint.value) || Boolean(halfFold.value));

export const routes: RouteRecordRaw[] = [
  {
    name: 'NotFound',
    path: '/:pathMatch(.*)*',
    component: NotFound,
    meta: {
      name: 'notfound',
      auth: {
        requiresAuth: false,
        right: 'none',
      },
    },
  },
  {
    name: 'Login',
    path: '/login',
    alias: '/',
    component: Login,
    meta: {
      name: 'login',
      auth: {
        requiresAuth: false,
        right: 'none',
      },
      ui: {
        containerSettings: {
          disableScroll: true,
        },
      },
    },
  },
  {
    name: 'Authorize',
    path: '/authorize',
    component: Authorize,
    meta: {
      name: 'authorize',
      auth: {
        requiresAuth: true,
        right: 'none',
        returnAfterLogin: true,
      },
      ui: {
        containerSettings: {
          disableScroll: true,
        },
      },
    },
  },
  {
    name: 'FirstSteps',
    path: '/first-steps',
    component: FirstSteps,
    meta: {
      name: 'firststeps',
      auth: {
        requiresAuth: true,
        right: 'none',
      },
    },
  },
  {
    name: 'Home',
    path: '/home',
    component: Home,
    meta: {
      name: 'home',
      titleKey: 'navigation.page.home',
      auth: {
        requiresAuth: true,
        right: 'none',
      },
      ui: {
        containerSettings: {
          showTitle: true,
          padding: true,
          allowOverflowX: true,
        },
        showNavbar: true,
        showTopbar: true,
        showBottombar: true,
        showRouterLoading: true,
      },
      navbar: {
        position: 'top',
        icon: {
          default: HomeIcon,
          active: HomeIconActive,
        },
      },
      bottombar: {
        icon: {
          default: HomeIcon,
          active: HomeIconActive,
        },
      },
    },
  },
  {
    name: 'Cameras',
    path: '/cameras',
    component: Cameras,
    meta: {
      name: 'cameras',
      titleKey: 'common.noun.cameras',
      auth: {
        requiresAuth: true,
        right: CAMERA_RIGHTS,
      },
      ui: {
        containerSettings: {
          showTitle: true,
          padding: true,
        },
        showNavbar: true,
        showTopbar: true,
        showBottombar: true,
        showRouterLoading: true,
      },
      navbar: {
        position: 'bottom',
        group: 'manage',
        icon: {
          default: CctvIcon,
          active: CctvIconActive,
        },
      },
      bottombar: {
        icon: {
          default: CctvIcon,
          active: CctvIconActive,
        },
      },
    },
  },
  {
    name: 'Assistant',
    path: '/assistant',
    component: Assistant,
    meta: {
      name: 'assistant',
      titleKey: 'common.noun.assistant',
      auth: {
        requiresAuth: true,
        right: 'assistant:write',
      },
      ui: {
        containerSettings: {
          showTitle: false,
          padding: false,
          disableScroll: true,
          flushBottom: true,
        },
        showNavbar: true,
        showTopbar: true,
        showBottombar: true,
        showRouterLoading: true,
      },
      navbar: {
        position: 'bottom',
        icon: {
          default: AssistantIcon,
          active: AssistantIconActive,
        },
      },
      menu: {
        icon: {
          default: AssistantIcon,
          active: AssistantIconActive,
        },
      },
    },
  },
  {
    name: 'Sensors',
    path: '/sensors',
    component: Sensors,
    meta: {
      name: 'sensors',
      titleKey: 'common.noun.sensors',
      auth: {
        requiresAuth: true,
        right: 'sensors:read',
      },
      ui: {
        containerSettings: {
          showTitle: true,
          padding: true,
        },
        showNavbar: true,
        showTopbar: true,
        showBottombar: true,
        showRouterLoading: true,
      },
      navbar: {
        position: 'bottom',
        group: 'manage',
        icon: {
          default: SensorsIcon,
          active: SensorsIconActive,
        },
      },
      menu: {
        icon: {
          default: SensorsIcon,
          active: SensorsIconActive,
        },
      },
    },
  },
  {
    name: 'Camera',
    path: '/cameras/:cameraname',
    component: Camera,
    meta: {
      name: 'camera',
      titleKey: 'common.noun.camera',
      auth: {
        requiresAuth: true,
        right: CAMERA_RIGHTS,
      },
      ui: {
        containerSettings: {
          disableScroll: true,
          flushBottom: computed(() => smBreakpoint.value || Boolean(halfFold.value)),
        },
        showNavbar: true,
        showTopbar: computed(() => !phoneCameraPage.value),
        showBottombar: computed(() => !phoneCameraPage.value),
        showRouterLoading: true,
      },
    },
  },
  {
    name: 'Camview',
    path: '/camview',
    component: Camview,
    meta: {
      name: 'camview',
      titleKey: 'navigation.page.camview',
      auth: {
        requiresAuth: true,
        right: ['live:read', 'recordings:read'],
      },
      ui: {
        containerSettings: {
          disableScroll: true,
          flushBottom: true,
        },
        background: '#000000',
        showNavbar: true,
        showTopbar: true,
        showBottombar: true,
        showRouterLoading: true,
      },
      navbar: {
        position: 'top',
        icon: {
          default: GridIcon,
          active: GridIconActive,
        },
      },
      bottombar: {
        icon: {
          default: GridIcon,
          active: GridIconActive,
        },
      },
    },
  },
  {
    name: 'EventPopup',
    path: '/event-popup',
    component: EventPopup,
    meta: {
      name: 'eventpopup',
      auth: {
        requiresAuth: true,
        right: ['live:read', 'events:read'],
      },
      ui: {
        standalone: true,
        background: '#000000',
      },
    },
  },
  {
    name: 'Recordings',
    path: '/recordings',
    component: Recordings,
    meta: {
      name: 'recordings',
      titleKey: 'common.noun.recordings',
      auth: {
        requiresAuth: true,
        right: 'events:read',
      },
      ui: {
        containerSettings: {
          showTitle: false,
          padding: false,
          disableScroll: true,
          flushBottom: true,
        },
        showNavbar: true,
        showTopbar: true,
        showBottombar: true,
        showRouterLoading: true,
      },
      navbar: {
        position: 'top',
        icon: {
          default: RecordingsIcon,
          active: RecordingsIconActive,
        },
      },
      bottombar: {
        icon: {
          default: RecordingsIcon,
          active: RecordingsIconActive,
        },
      },
    },
  },
  {
    name: 'Floorplan',
    path: '/floorplan',
    component: Floorplan,
    meta: {
      name: 'floorplan',
      titleKey: 'navigation.page.floorplan',
      auth: {
        requiresAuth: true,
        right: [...CAMERA_RIGHTS, 'rooms:write'],
      },
      ui: {
        containerSettings: {
          showTitle: false,
          padding: false,
          paddingBottom: false,
          disableScroll: true,
          flushBottom: true,
        },
        showNavbar: true,
        showTopbar: true,
        showBottombar: true,
        showRouterLoading: true,
      },
      navbar: {
        position: 'bottom',
        group: 'manage',
        icon: {
          default: FloorplanIcon,
          active: FloorplanIcon,
        },
      },
      menu: {
        icon: {
          default: FloorplanIcon,
          active: FloorplanIcon,
        },
      },
    },
  },
  {
    name: 'About',
    path: '/about',
    component: About,
    meta: {
      name: 'about',
      titleKey: 'navigation.page.about',
      auth: {
        requiresAuth: true,
        right: 'none',
      },
      ui: {
        containerSettings: {
          showTitle: true,
          padding: true,
        },
        showNavbar: true,
        showTopbar: true,
        showBottombar: true,
        showRouterLoading: true,
      },
    },
  },
  {
    name: 'Notifications',
    path: '/notifications',
    component: Notifications,
    meta: {
      name: 'notifications',
      titleKey: 'common.noun.notifications',
      auth: {
        requiresAuth: true,
        right: 'none',
      },
      ui: {
        containerSettings: {
          showTitle: true,
          padding: true,
          paddingBottom: false,
          disableScroll: true,
          flushBottom: true,
        },
        showNavbar: true,
        showTopbar: true,
        showBottombar: true,
        showRouterLoading: true,
      },
    },
  },
  {
    name: 'Faces',
    path: '/faces',
    component: Faces,
    meta: {
      name: 'faces',
      titleKey: 'common.noun.faces',
      auth: {
        requiresAuth: true,
        right: 'faces:read',
        edit: 'faces:write',
      },
      ui: {
        containerSettings: {
          showTitle: true,
          padding: true,
          allowOverflowX: true,
        },
        showNavbar: true,
        showTopbar: true,
        showBottombar: true,
        showRouterLoading: true,
      },
      menu: {
        icon: {
          default: FacesIcon,
          active: FacesIcon,
        },
      },
      navbar: {
        position: 'bottom',
        group: 'manage',
        icon: {
          default: FacesIcon,
          active: FacesIcon,
        },
      },
    },
  },
  {
    name: 'Training',
    path: '/training',
    component: Training,
    meta: {
      name: 'training',
      titleKey: 'navigation.page.training',
      auth: {
        requiresAuth: true,
        right: 'training:read',
        edit: 'training:write',
      },
      ui: {
        containerSettings: {
          showTitle: true,
          padding: true,
          paddingBottom: false,
          disableScroll: true,
          flushBottom: true,
        },
        showNavbar: true,
        showTopbar: true,
        showBottombar: true,
        showRouterLoading: true,
      },
      menu: {
        icon: {
          default: TrainingIcon,
          active: TrainingIcon,
        },
      },
      navbar: {
        position: 'bottom',
        group: 'manage',
        icon: {
          default: TrainingIcon,
          active: TrainingIcon,
        },
      },
    },
  },
  {
    name: 'Plugins',
    path: '/plugins',
    component: Plugins,
    meta: {
      name: 'plugins',
      titleKey: 'common.noun.plugins',
      auth: {
        requiresAuth: true,
        right: 'plugins:read',
        edit: 'plugins:write',
      },
      ui: {
        containerSettings: {
          showTitle: true,
          padding: true,
        },
        showNavbar: true,
        showTopbar: true,
        showBottombar: true,
        showRouterLoading: true,
      },
      navbar: {
        position: 'bottom',
        group: 'manage',
        icon: {
          default: PluginsIcon,
          active: PluginsIconActive,
        },
      },
      menu: {
        icon: {
          default: PluginsIcon,
          active: PluginsIconActive,
        },
      },
    },
  },
  {
    name: 'ScopedPlugin',
    path: '/plugins/:scope/:pluginname',
    component: Plugin,
    meta: {
      name: 'plugin',
      titleKey: 'common.noun.plugin',
      auth: {
        requiresAuth: true,
        right: 'plugins:read',
        edit: 'plugins:write',
      },
      ui: {
        containerSettings: {
          padding: true,
        },
        showNavbar: true,
        showTopbar: true,
        showBottombar: true,
        showRouterLoading: true,
      },
    },
  },
  {
    name: 'Plugin',
    path: '/plugins/:pluginname',
    component: Plugin,
    meta: {
      name: 'plugin',
      titleKey: 'common.noun.plugin',
      auth: {
        requiresAuth: true,
        right: 'plugins:read',
        edit: 'plugins:write',
      },
      ui: {
        containerSettings: {
          padding: true,
        },
        showNavbar: true,
        showTopbar: true,
        showBottombar: true,
        showRouterLoading: true,
      },
    },
  },
  {
    name: 'Metrics',
    path: '/metrics',
    component: Metrics,
    meta: {
      name: 'metrics',
      titleKey: 'navigation.page.metrics',
      auth: {
        requiresAuth: true,
        right: 'metrics:read',
      },
      ui: {
        containerSettings: {
          showTitle: true,
          padding: true,
        },
        showNavbar: true,
        showTopbar: true,
        showBottombar: true,
        showRouterLoading: true,
      },
      navbar: {
        position: 'bottom',
        group: 'system',
        icon: {
          default: MetricsIcon,
          active: MetricsIconActive,
        },
      },
      menu: {
        icon: {
          default: MetricsIcon,
          active: MetricsIconActive,
        },
      },
    },
  },
  {
    path: '/admin',
    redirect: '/metrics',
  },
  {
    name: 'Audit',
    path: '/audit',
    component: Audit,
    meta: {
      name: 'audit',
      titleKey: 'audit.page.title',
      auth: {
        requiresAuth: true,
        right: 'audit:read',
      },
      ui: {
        containerSettings: {
          showTitle: true,
          padding: true,
          paddingBottom: false,
          disableScroll: true,
          flushBottom: true,
        },
        showNavbar: true,
        showTopbar: true,
        showBottombar: true,
        showRouterLoading: true,
      },
      navbar: {
        position: 'bottom',
        group: 'system',
        icon: {
          default: AuditIcon,
          active: AuditIconActive,
        },
      },
      menu: {
        icon: {
          default: AuditIcon,
          active: AuditIconActive,
        },
      },
    },
  },
  {
    name: 'Updates',
    path: '/updates',
    component: Updates,
    meta: {
      name: 'updates',
      titleKey: 'navigation.page.updates',
      auth: {
        requiresAuth: true,
        right: 'updates:read',
        edit: 'updates:write',
      },
      ui: {
        containerSettings: {
          showTitle: true,
          padding: true,
        },
        showNavbar: true,
        showTopbar: true,
        showBottombar: true,
        showRouterLoading: true,
      },
      navbar: {
        position: 'bottom',
        icon: {
          default: UpdatesIcon,
          active: UpdatesIconActive,
        },
      },
      menu: {
        icon: {
          default: UpdatesIcon,
          active: UpdatesIconActive,
        },
      },
    },
  },
  {
    name: 'Logs',
    path: '/logs',
    component: Logs,
    meta: {
      name: 'logs',
      titleKey: 'navigation.page.logs',
      auth: {
        requiresAuth: true,
        right: 'logs:read',
      },
      ui: {
        background: '#000000',
        containerSettings: {
          disableScroll: true,
          flushBottom: computed(() => smBreakpoint.value),
        },
        showNavbar: true,
        showTopbar: true,
        showBottombar: true,
        showRouterLoading: true,
      },
      navbar: {
        position: 'bottom',
        group: 'system',
        icon: {
          default: LogsIcon,
          active: LogsIconActive,
        },
      },
      menu: {
        icon: {
          default: LogsIcon,
          active: LogsIconActive,
        },
      },
    },
  },
  {
    name: 'Console',
    path: '/console',
    component: Console,
    meta: {
      name: 'console',
      titleKey: 'navigation.page.console',
      auth: {
        requiresAuth: true,
        right: 'none',
      },
      ui: {
        background: '#000000',
        containerSettings: {
          disableScroll: true,
          flushBottom: computed(() => smBreakpoint.value),
        },
        showNavbar: true,
        showTopbar: true,
        showBottombar: true,
        showRouterLoading: true,
      },
      navbar: {
        position: 'bottom',
        group: 'system',
        icon: {
          default: ConsoleIcon,
          active: ConsoleIconActive,
        },
      },
      menu: {
        icon: {
          default: ConsoleIcon,
          active: ConsoleIconActive,
        },
      },
    },
  },
  {
    name: 'Terminal',
    path: '/terminal',
    component: Terminal,
    meta: {
      name: 'terminal',
      titleKey: 'navigation.page.terminal',
      disabledInElectron: true,
      auth: {
        requiresAuth: true,
        right: 'terminal:write',
      },
      ui: {
        background: '#000000',
        containerSettings: {
          disableScroll: true,
          flushBottom: computed(() => smBreakpoint.value),
        },
        showNavbar: true,
        showTopbar: true,
        showBottombar: true,
        showRouterLoading: true,
      },
      navbar: {
        position: 'bottom',
        group: 'system',
        icon: {
          default: TerminalIcon,
          active: TerminalIconActive,
        },
      },
      menu: {
        icon: {
          default: TerminalIcon,
          active: TerminalIconActive,
        },
      },
    },
  },
  {
    name: 'Automations',
    path: '/automations',
    component: Automations,
    meta: {
      name: 'automations',
      titleKey: 'common.noun.automations',
      auth: {
        requiresAuth: true,
        right: ['automations:read', 'automations_run:write'],
        edit: 'automations:write',
      },
      ui: {
        containerSettings: {
          showTitle: true,
          padding: true,
        },
        showNavbar: true,
        showTopbar: true,
        showBottombar: true,
        showRouterLoading: true,
      },
      navbar: {
        position: 'bottom',
        group: 'manage',
        icon: {
          default: AutomationsIcon,
          active: AutomationsIconActive,
        },
      },
      menu: {
        icon: {
          default: AutomationsIcon,
          active: AutomationsIconActive,
        },
      },
    },
  },
  {
    name: 'Automation',
    path: '/automations/:id',
    component: Automation,
    meta: {
      name: 'automation',
      titleKey: 'common.noun.automation',
      auth: {
        requiresAuth: true,
        right: 'automations:read',
        edit: 'automations:write',
      },
      ui: {
        containerSettings: {
          disableScroll: true,
          paddingBottom: false,
          flushBottom: true,
        },
        showNavbar: true,
        showTopbar: true,
        showBottombar: true,
      },
    },
  },
  {
    name: 'Instances',
    path: '/instances',
    component: Instances,
    meta: {
      name: 'instances',
      titleKey: 'navigation.page.instances',
      auth: {
        requiresAuth: true,
        right: 'instances:read',
        edit: 'instances:write',
      },
      ui: {
        containerSettings: {
          showTitle: true,
          padding: true,
        },
        showNavbar: true,
        showTopbar: true,
        showBottombar: true,
        showRouterLoading: true,
      },
      navbar: {
        position: 'bottom',
        group: 'manage',
        icon: {
          default: InstancesIcon,
          active: InstancesIconActive,
        },
      },
      menu: {
        icon: {
          default: InstancesIcon,
          active: InstancesIconActive,
        },
      },
    },
  },
  {
    name: 'Workers',
    path: '/workers',
    component: Workers,
    meta: {
      name: 'workers',
      titleKey: 'navigation.page.workers',
      auth: {
        requiresAuth: true,
        right: 'workers:read',
        edit: 'workers:write',
      },
      ui: {
        containerSettings: {
          showTitle: true,
          padding: true,
        },
        showNavbar: true,
        showTopbar: true,
        showBottombar: true,
        showRouterLoading: true,
      },
      navbar: {
        position: 'bottom',
        group: 'manage',
        icon: {
          default: WorkersIcon,
          active: WorkersIconActive,
        },
      },
      menu: {
        icon: {
          default: WorkersIcon,
          active: WorkersIconActive,
        },
      },
    },
  },
  {
    name: 'Menu',
    path: '/menu',
    component: Menu,
    meta: {
      name: 'menu',
      titleKey: 'navigation.page.menu',
      auth: {
        requiresAuth: true,
        right: 'none',
      },
      ui: {
        containerSettings: {
          padding: false,
        },
        showNavbar: false,
        showTopbar: true,
        showBottombar: true,
        showRouterLoading: true,
        minifiedTopbar: true,
      },
      bottombar: {
        icon: {
          default: MenuIcon,
          active: MenuIcon,
        },
      },
    },
  },
  {
    name: 'Settings',
    path: '/settings',
    component: Settings,
    meta: {
      name: 'settings',
      titleKey: 'common.section.settings',
      path: '/settings/account',
      auth: {
        requiresAuth: true,
        right: 'none',
      },
      navbar: {
        position: 'bottom',
        icon: {
          default: SettingsIcon,
          active: SettingsIconActive,
        },
      },
      menu: {
        icon: {
          default: SettingsIcon,
          active: SettingsIconActive,
        },
      },
    },
    children: [
      {
        name: 'SettingsList',
        path: '',
        component: SettingsList,
        meta: {
          name: 'settings',
          titleKey: 'common.section.settings',
          auth: {
            requiresAuth: true,
            right: 'none',
          },
          ui: {
            showNavbar: true,
            showTopbar: true,
            showBottombar: true,
            showRouterLoadingSub: true,
          },
        },
      },
      {
        name: 'SettingsAccount',
        path: 'account',
        component: SettingsAccount,
        meta: {
          name: 'account',
          titleKey: 'common.noun.account',
          descriptionKey: 'navigation.page_description.account',
          auth: {
            requiresAuth: true,
            right: 'none',
          },
          ui: {
            showNavbar: true,
            showTopbar: true,
            showBottombar: true,
            showRouterLoadingSub: true,
          },
          settingsBar: {
            group: 'personal',
            icon: {
              default: SettingsAccountIcon,
              active: SettingsAccountIconActive,
            },
          },
        },
      },
      {
        name: 'SettingsAppearance',
        path: 'appearance',
        component: SettingsAppearance,
        meta: {
          name: 'appearance',
          titleKey: 'navigation.page.appearance',
          descriptionKey: 'navigation.page_description.appearance',
          auth: {
            requiresAuth: true,
            right: 'none',
          },
          ui: {
            showNavbar: true,
            showTopbar: true,
            showBottombar: true,
            showRouterLoadingSub: true,
          },
          settingsBar: {
            group: 'personal',
            icon: {
              default: SettingsAppearanceIcon,
              active: SettingsAppearanceIconActive,
            },
          },
        },
      },
      {
        name: 'SettingsUsers',
        path: 'user',
        component: SettingsUsers,
        meta: {
          name: 'user',
          titleKey: 'navigation.page.users',
          descriptionKey: 'navigation.page_description.users',
          auth: {
            requiresAuth: true,
            right: 'users:read',
            edit: 'users:write',
          },
          ui: {
            showNavbar: true,
            showTopbar: true,
            showBottombar: true,
            showRouterLoadingSub: true,
          },
          settingsBar: {
            group: 'system',
            icon: {
              default: SettingsUsersIcon,
              active: SettingsUsersIconActive,
            },
          },
        },
      },
      {
        name: 'SettingsAudit',
        path: 'audit',
        component: SettingsAudit,
        meta: {
          name: 'audit',
          titleKey: 'audit.page.title',
          descriptionKey: 'navigation.page_description.audit',
          auth: {
            requiresAuth: true,
            right: 'audit:read',
            edit: 'system:write',
          },
          ui: {
            showNavbar: true,
            showTopbar: true,
            showBottombar: true,
            showRouterLoadingSub: true,
          },
          settingsBar: {
            group: 'system',
            icon: {
              default: AuditIcon,
              active: AuditIconActive,
            },
          },
        },
      },
      {
        name: 'SettingsNotifications',
        path: 'notifications',
        component: SettingsNotifications,
        meta: {
          name: 'notifications',
          titleKey: 'common.noun.notifications',
          descriptionKey: 'navigation.page_description.notifications',
          auth: {
            requiresAuth: true,
            right: 'none',
            ownAccount: true,
          },
          ui: {
            showNavbar: true,
            showTopbar: true,
            showBottombar: true,
            showRouterLoadingSub: true,
          },
          settingsBar: {
            group: 'personal',
            icon: {
              default: SettingsNotificationsIcon,
              active: SettingsNotificationsIconActive,
            },
          },
        },
      },
      {
        name: 'SettingsPermissions',
        path: 'permissions',
        component: SettingsPermissions,
        meta: {
          name: 'permissions',
          titleKey: 'navigation.page.permissions',
          descriptionKey: 'navigation.page_description.permissions',
          auth: {
            requiresAuth: true,
            right: 'none',
          },
          ui: {
            showNavbar: true,
            showTopbar: true,
            showBottombar: true,
            showRouterLoadingSub: true,
          },
          settingsBar: {
            group: 'personal',
            icon: {
              default: SettingsPermissionsIcon,
              active: SettingsPermissionsIconActive,
            },
          },
        },
      },
      {
        name: 'SettingsRecordings',
        path: 'recordings',
        component: SettingsRecordings,
        meta: {
          name: 'recordings',
          titleKey: 'common.noun.recordings',
          descriptionKey: 'navigation.page_description.recordings',
          auth: {
            requiresAuth: true,
            right: 'recording_settings:read',
            edit: 'recording_settings:write',
          },
          ui: {
            showNavbar: true,
            showTopbar: true,
            showBottombar: true,
            showRouterLoadingSub: true,
          },
          settingsBar: {
            group: 'system',
            icon: {
              default: RecordingsIcon,
              active: RecordingsIconActive,
            },
          },
        },
      },
      {
        name: 'SettingsRemote',
        path: 'remote',
        component: SettingsRemote,
        meta: {
          name: 'remote',
          titleKey: 'navigation.page.remote_access',
          descriptionKey: 'navigation.page_description.remote_access',
          auth: {
            requiresAuth: true,
            right: 'remote:read',
            edit: 'remote:write',
          },
          ui: {
            showNavbar: true,
            showTopbar: true,
            showBottombar: true,
            showRouterLoadingSub: true,
          },
          settingsBar: {
            group: 'system',
            icon: {
              default: SettingsRemoteIcon,
              active: SettingsRemoteIconActive,
            },
          },
        },
      },
      {
        name: 'SettingsStreaming',
        path: 'streaming',
        component: SettingsStreaming,
        meta: {
          name: 'streaming',
          titleKey: 'navigation.page.streaming',
          descriptionKey: 'navigation.page_description.streaming',
          auth: {
            requiresAuth: true,
            right: 'streaming:read',
            edit: 'streaming:write',
          },
          ui: {
            showNavbar: true,
            showTopbar: true,
            showBottombar: true,
            showRouterLoadingSub: true,
          },
          settingsBar: {
            group: 'system',
            icon: {
              default: SettingsStreamingIcon,
              active: SettingsStreamingIconActive,
            },
          },
        },
      },
      {
        name: 'SettingsMqtt',
        path: 'mqtt',
        component: SettingsMqtt,
        meta: {
          name: 'mqtt',
          titleKey: 'navigation.page.mqtt',
          descriptionKey: 'navigation.page_description.mqtt',
          auth: {
            requiresAuth: true,
            right: 'mqtt:read',
            edit: 'mqtt:write',
          },
          ui: {
            showNavbar: true,
            showTopbar: true,
            showBottombar: true,
            showRouterLoadingSub: true,
          },
          settingsBar: {
            group: 'system',
            icon: {
              default: SettingsMqttIcon,
              active: SettingsMqttIcon,
            },
          },
        },
      },
      {
        name: 'SettingsAssistant',
        path: 'assistant',
        component: SettingsAssistant,
        meta: {
          name: 'assistant',
          titleKey: 'common.noun.assistant',
          descriptionKey: 'navigation.page_description.assistant',
          auth: {
            requiresAuth: true,
            right: 'assistant_settings:read',
            edit: 'assistant_settings:write',
          },
          ui: {
            showNavbar: true,
            showTopbar: true,
            showBottombar: true,
            showRouterLoadingSub: true,
          },
          settingsBar: {
            group: 'system',
            icon: {
              default: AssistantIcon,
              active: AssistantIconActive,
            },
          },
        },
      },
      {
        name: 'SettingsBackup',
        path: 'backup',
        component: SettingsBackup,
        meta: {
          name: 'backup',
          titleKey: 'navigation.page.backup',
          descriptionKey: 'navigation.page_description.backup',
          auth: {
            requiresAuth: true,
            right: 'backup:read',
            edit: 'backup:write',
          },
          ui: {
            showNavbar: true,
            showTopbar: true,
            showBottombar: true,
            showRouterLoadingSub: true,
          },
          settingsBar: {
            group: 'system',
            icon: {
              default: SettingsBackupIcon,
              active: SettingsBackupIconActive,
            },
          },
        },
      },
      {
        name: 'SettingsSystem',
        path: 'system',
        component: SettingsSystem,
        meta: {
          name: 'system',
          titleKey: 'common.noun.system',
          descriptionKey: 'navigation.page_description.system',
          auth: {
            requiresAuth: true,
            right: 'system:read',
            edit: 'system:write',
          },
          ui: {
            showNavbar: true,
            showTopbar: true,
            showBottombar: true,
            showRouterLoadingSub: true,
          },
          settingsBar: {
            group: 'system',
            icon: {
              default: SettingsSystemIcon,
              active: SettingsSystemIconActive,
            },
          },
        },
      },
    ],
  },
];

const settingsPages = routes.find(({ name }) => name === 'Settings')!.children!;

const landingPages = [
  '/home',
  '/camview',
  '/cameras',
  '/recordings',
  '/faces',
  '/automations',
  '/plugins',
  '/settings',
  '/logs',
  '/terminal',
  '/instances',
  '/workers',
  '/metrics',
];

function serverRunsInElectron(): boolean {
  try {
    return !!(useQueryClient().getQueryData(['api']) as { electron?: boolean } | undefined)?.electron;
  } catch {
    return false;
  }
}

export function landingPageRoutes(): RouteRecordRaw[] {
  const isElectron = serverRunsInElectron();
  return landingPages.flatMap((path) => {
    const route = routes.find((r) => r.path === path);
    if (!route || !canOpen(route) || (route.meta?.disabledInElectron && isElectron)) return [];
    return [route];
  });
}

export function settingsLandingPages(): RouteRecordRaw[] {
  return settingsViews.map((view) => settingsPages.find(({ meta }) => meta!.name === view)!).filter(canOpen);
}

export function resolveSettingsPage(): string {
  const view = useUiStore().uiSettings.interface.selectedSettingsView;
  const page = settingsLandingPages().find(({ meta }) => meta!.name === view);
  return `/settings/${page?.path ?? 'account'}`;
}

export function resolveLandingPage(): string {
  const stored = useUiStore().uiSettings.interface.landingPage;
  if (stored && landingPageRoutes().some((route) => route.path === stored)) {
    return stored;
  }
  return '/home';
}

export function resolvePostLoginPage(): string {
  let path: string | null = null;
  try {
    path = sessionStorage.getItem(RETURN_PATH_KEY);
    sessionStorage.removeItem(RETURN_PATH_KEY);
  } catch {
    // ignore
  }
  return path && router.resolve(path).meta.auth?.returnAfterLogin ? path : resolveLandingPage();
}

function rememberReturnPath(path: string): void {
  try {
    sessionStorage.setItem(RETURN_PATH_KEY, path);
  } catch {
    // ignore
  }
}

function getTransitionInfo(path: string): { group: string; key: string; ignore?: string; depth?: number } | null {
  const p = path.toLowerCase();
  if (p === '/home') return { group: 'main', key: 'home', ignore: 'camview', depth: 0 };
  if (p === '/camview') return { group: 'main', key: 'camview', ignore: 'home', depth: 0 };
  if (p.startsWith('/cameras/')) return { group: 'main', key: 'cameras', depth: 1 };
  if (p === '/menu') return { group: 'menu', key: 'menu', depth: 0 };
  if (p === '/sensors') return { group: 'menu', key: 'sensors', depth: 1 };
  if (p === '/floorplan') return { group: 'menu', key: 'floorplan', depth: 1 };
  if (p === '/faces') return { group: 'menu', key: 'faces', depth: 1 };
  if (p === '/training') return { group: 'menu', key: 'training', depth: 1 };
  if (p === '/plugins') return { group: 'menu', key: 'plugins', depth: 1 };
  if (p.startsWith('/plugins/')) return { group: 'menu', key: 'plugin-detail', depth: 2 };
  if (p === '/settings') return { group: 'menu', key: 'settings', depth: 1 };
  if (p.startsWith('/settings/')) return { group: 'menu', key: 'settings-detail', depth: 2 };
  if (p === '/metrics') return { group: 'menu', key: 'metrics', depth: 1 };
  if (p === '/updates') return { group: 'menu', key: 'updates', depth: 1 };
  if (p === '/audit') return { group: 'menu', key: 'audit', depth: 1 };
  if (p === '/logs') return { group: 'menu', key: 'logs', depth: 1 };
  if (p === '/console') return { group: 'menu', key: 'console', depth: 1 };
  if (p === '/terminal') return { group: 'menu', key: 'terminal', depth: 1 };
  if (p === '/instances') return { group: 'menu', key: 'instances', depth: 1 };
  if (p === '/workers') return { group: 'menu', key: 'workers', depth: 1 };
  if (p === '/automations') return { group: 'menu', key: 'automations', depth: 1 };
  if (p === '/assistant') return { group: 'menu', key: 'assistant', depth: 1 };
  if (p === '/about') return { group: 'menu', key: 'about', depth: 1 };
  if (p.startsWith('/automations/')) return { group: 'menu', key: 'automation-detail', depth: 2 };
  return null;
}

const RETURN_PATH_KEY = 'cui-return-path';
const scrollPositions = new Map<string, number>();

function returnsToParent(to: string, from: string): boolean {
  if (isCameraPage(from)) return to === useRouterStore().cameraOpener;
  if (from.startsWith(`${to}/`)) return true;
  const toInfo = getTransitionInfo(to);
  const fromInfo = getTransitionInfo(from);
  return toInfo?.group === fromInfo?.group && toInfo?.depth !== undefined && fromInfo?.depth !== undefined && toInfo.depth < fromInfo.depth;
}

const MORPH_MAX_WAIT_MS = 600;
const MORPH_QUIET_MS = 150;

// inside an iframe on iOS (HA app) view transitions leave the camera card and the bars undrawn and swallow taps
const VIEW_TRANSITIONS = window.parent === window || !useCuiUserAgent().isIos.value;

let activeMorphs = 0;

function cameraMorphReady(queryClient: ReturnType<typeof useQueryClient>): Promise<void> {
  return new Promise((resolve) => {
    let navigated = false;
    let settled = false;
    let quietTimer: ReturnType<typeof setTimeout> | undefined;

    const observer = new MutationObserver(check);
    const deadline = setTimeout(finish, MORPH_MAX_WAIT_MS);
    const removeHook = router.afterEach(() => {
      removeHook();
      navigated = true;
      observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style', 'data-camera-morph'] });
      nextTick(check);
    });

    function check(): void {
      if (!navigated || settled) return;
      const target = Array.from(document.querySelectorAll<HTMLElement>('[data-camera-morph]')).find((el) => el.offsetWidth > 0);
      if (target && !target.closest('[class*="-enter-"]')) {
        settle(target);
        return;
      }
      clearTimeout(quietTimer);
      quietTimer = setTimeout(() => {
        if (!queryClient.isFetching()) finish();
      }, MORPH_QUIET_MS);
    }

    function settle(target: HTMLElement): void {
      settled = true;
      observer.disconnect();
      clearTimeout(quietTimer);
      const images = Array.from(target.querySelectorAll('img')).map((img) => img.decode().catch(() => undefined));
      Promise.all(images).then(finish);
    }

    function finish(): void {
      observer.disconnect();
      clearTimeout(quietTimer);
      clearTimeout(deadline);
      removeHook();
      resolve();
    }
  });
}

const router = createRouter({
  history: __CAPACITOR__ ? createWebHashHistory() : createWebHistory(runtimeBase()),
  routes,
  scrollBehavior: async (to, from) => {
    if (activeMorphs || isPageHeld()) return false;

    if (to.fullPath === from.fullPath) {
      scrollPageToTop();
      return false;
    }

    const saved = scrollPositions.get(to.path);
    if (saved === undefined || !returnsToParent(to.path, from.path)) return { top: 0, left: 0 };

    scrollPositions.delete(to.path);
    await sleep(10);
    return { top: saved, left: 0 };
  },
});

router.absUrl = (url?: string, newTab: boolean = true): void => {
  if (!url || !isWebUrl(url)) return;

  const link = document.createElement('a');
  link.href = url;

  if (newTab) {
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
  }

  link.click();
};

router.openLink = (url: string): void => {
  if (isAppPath(url)) {
    router.push(url);
    return;
  }

  router.absUrl(url);
};

router.beforeEach(async (to, from) => {
  if (__CAPACITOR__ && !isInAppSession()) {
    window.location.replace(`${window.location.origin}/`);
    return false;
  }

  const queryClient = useQueryClient();
  const authStore = useAuthStore();
  const routerStore = useRouterStore();

  if (to.meta.disabledInElectron && (queryClient.getQueryData(['api']) as { electron?: boolean } | undefined)?.electron) {
    return resolveLandingPage();
  }

  const pageName = (to.name as string).toLowerCase();

  routerStore.routerLoading = true;
  routerStore.setRoutes(from.fullPath, to.fullPath);

  scrollPositions.set(from.path, pageScrollY());
  if (to.path !== from.path) dropParkedPage();

  if (authStore.user) {
    if (to.path !== from.path) {
      queryClient.cancelQueries(undefined, { revert: false });
    }

    if (authStore.mustSetPassword && to.path !== '/first-steps') {
      return '/first-steps';
    } else if ((!authStore.mustSetPassword && to.path === '/first-steps') || !canOpen(to)) {
      return resolveLandingPage();
    } else if (pageName === 'login') {
      return resolveLandingPage();
    } else if (to.path === '/settings' && window.innerWidth >= 640 && !useFoldable().duo.value) {
      return resolveSettingsPage();
    }
  } else if (pageName !== 'login') {
    if (to.meta.auth?.returnAfterLogin) rememberReturnPath(to.fullPath);
    return '/';
  }
});

router.beforeResolve(async (to, from) => {
  const fromInfo = getTransitionInfo(from.path);
  const toInfo = getTransitionInfo(to.path);
  // camera pages don't scroll, so a held page stays held between them and never trades margin for scroll
  const keepHeld = toInfo?.group === 'main' && Boolean(toValue(to.meta.ui?.containerSettings?.disableScroll));

  if (
    !VIEW_TRANSITIONS ||
    !fromInfo ||
    !toInfo ||
    fromInfo.group !== toInfo.group ||
    fromInfo.key === toInfo.key ||
    fromInfo.ignore === toInfo.key ||
    toInfo.ignore === fromInfo.key
  ) {
    if (!keepHeld) settlePage();
    return;
  }

  const morph = fromInfo.group === 'main';
  if (!morph) settlePage();

  let swipe: SwipeBack | undefined;
  if (fromInfo.group === 'menu' && fromInfo.depth !== undefined && toInfo.depth !== undefined) {
    if (window.innerWidth > 640) return; // desktop: no slide
    if (fromInfo.depth === toInfo.depth) return;

    const direction = toInfo.depth > fromInfo.depth ? 'forward' : 'back';
    if (direction === 'back') swipe = takeSwipeBack();
    document.documentElement.dataset.menuDirection = swipe ? 'swipe' : direction;
  }

  const hasMenuDirection = !!document.documentElement.dataset.menuDirection;
  const routerStore = useRouterStore();
  routerStore.isTransitioning = true;

  const queryClient = useQueryClient();
  const scrollTop = returnsToParent(to.path, from.path) ? (scrollPositions.get(to.path) ?? 0) : 0;
  if (morph) {
    scrollPositions.delete(to.path);
    activeMorphs++;
  }

  const viewTransition = startViewTransition(morph ? () => cameraMorphReady(queryClient) : undefined);
  await viewTransition.captured;
  if (swipe) {
    swipe.release();
    viewTransition.ready.then(() => animateSwipeBack(swipe, viewTransition.finished));
  }
  // iOS misplaces morph frames when the document scroll changes inside the transition
  if (morph) holdPageAt(scrollTop);

  viewTransition.finished.finally(() => {
    if (morph) {
      if (!keepHeld) settlePage(scrollTop);
      activeMorphs--;
    }
    routerStore.isTransitioning = false;
    if (hasMenuDirection) {
      delete document.documentElement.dataset.menuDirection;
    }
  });
});

function isDynamicImportError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /dynamically imported module|importing a module script failed|failed to (load|fetch) module script|expected a javascript|chunkloaderror|loading( css)? chunk/i.test(
    message,
  );
}

router.afterEach((to) => {
  const routerStore = useRouterStore();
  routerStore.routerLoading = false;
  if (isCameraPage(to.path)) routerStore.cameraOpened(router.options.history.state.back);

  const connection = useConnection();
  if (connection.bannerMode.value === null) adoptUpdateIfPending();
});

router.onError((error, to) => {
  const routerStore = useRouterStore();
  routerStore.routerLoading = false;

  if (isDynamicImportError(error)) {
    attemptChunkReload(() => {
      noteReload('because a file of the app failed to load');
      window.location.assign(to.fullPath);
    });
  }
});

export default router;
