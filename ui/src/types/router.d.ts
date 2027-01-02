import type { InterfaceKey } from '@camera.ui/locales/interface';
import type { AccessRight } from '@camera.ui/sdk';
import type { _RouterClassic } from 'vue-router';

interface RouteMetaAuth {
  requiresAuth: boolean;
  right: AccessRight | readonly AccessRight[] | 'none';
  edit?: AccessRight;
  ownAccount?: boolean;
  returnAfterLogin?: boolean;
}

interface RouteMetaUi {
  background?: ComputedRef<string | undefined> | string;
  standalone?: boolean;

  showNavbar?: ComputedRef<boolean> | boolean;
  showTopbar?: ComputedRef<boolean> | boolean;
  showBottombar?: ComputedRef<boolean> | boolean;
  showRouterLoading?: ComputedRef<boolean> | boolean;
  showRouterLoadingSub?: ComputedRef<boolean> | boolean;
  minifiedTopbar?: ComputedRef<boolean> | boolean;

  containerSettings?: {
    showTitle?: ComputedRef<boolean> | boolean;
    padding?: ComputedRef<boolean> | boolean;
    paddingTop?: ComputedRef<boolean> | boolean;
    paddingBottom?: ComputedRef<boolean> | boolean;
    paddingLeft?: ComputedRef<boolean> | boolean;
    paddingRight?: ComputedRef<boolean> | boolean;
    fullwidth?: ComputedRef<boolean> | boolean;
    disableScroll?: ComputedRef<boolean> | boolean;
    flushBottom?: ComputedRef<boolean> | boolean;
    allowOverflowX?: ComputedRef<boolean> | boolean;
  };
}

interface RouteMetaNavigation {
  icon: {
    default: string;
    active: string;
  };
}

interface RouteMetaNavbar extends RouteMetaNavigation {
  position: 'top' | 'bottom';
  group?: 'manage' | 'system';
}

interface RouteMetaBottombar extends RouteMetaNavigation {}

interface RouteMetaSettingsBar extends RouteMetaNavigation {
  group?: 'personal' | 'system';
}

interface RouteMetaProfileMenu extends RouteMetaNavigation {}

declare module 'vue-router' {
  interface Router extends _RouterClassic {
    absUrl: (url?: string, newTab?: boolean) => void;
    openLink: (url: string) => void;
  }

  interface TypesConfig {
    Router: Router;
  }

  interface RouteMeta {
    name: string;
    path?: string;
    titleKey?: InterfaceKey;
    descriptionKey?: InterfaceKey;
    auth?: RouteMetaAuth;
    ui?: RouteMetaUi;
    navbar?: RouteMetaNavbar;
    bottombar?: RouteMetaBottombar;
    settingsBar?: RouteMetaSettingsBar;
    menu?: RouteMetaProfileMenu;
    disabledInElectron?: boolean;
  }
}
