"use client";

import {
  Menu, MenuButton, MenuItem, MenuItems
} from "@headlessui/react";
import clsx from "clsx";
import {
  Bell,
  BookOpen,
  Bot,
  BellOff,
  CalendarDays,
  Check,
  ExternalLink,
  FileUp,
  Film,
  GalleryThumbnails,
  Home,
  ImageIcon,
  ImagePlus,
  Images,
  Menu as MenuIcon,
  Monitor,
  Moon,
  Paintbrush,
  PanelsLeftRight,
  Send,
  Wrench,
  Share2,
  Sun,
  Video
} from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import PublishingPeek from "@/components/PublishingPeek";
import StockageMenuItems from "@/components/StockageMenuItems";
import {
  useStockageSync
} from "@/lib/stockage/useStockage";
import {
  RhythmWeekDots
} from "@/components/RhythmDots";
import {
  connAccounts
} from "@/lib/postiz/slotAsks";
import {
  usePathname, useSearchParams
} from "next/navigation";
import {
  useTheme
} from "next-themes";
import type React from "react";
import {
  useCallback, useEffect, useState, useSyncExternalStore
} from "react";
import {
  createPortal
} from "react-dom";
import Github from "@/components/ui/GithubIcon";
import {
  pauseSketchForNav
} from "@/lib/navigationPauseSignal";
import {
  useMenuBarSlot
} from "@/components/MenuBarPortal";
import useMediaQuery from "@/hooks/useMediaQuery";
import {
  usePanelDock
} from "@/hooks/usePanelDock";
import {
  useDevActions
} from "@/hooks/useDevActions";
import {
  useLiveSlideThumbnail
} from "@/hooks/useLiveSlideThumbnail";
import {
  connectBridge, disconnectBridge, getBridgeStatus, subscribeBridge, type BridgeStatus
} from "@/lib/agent/studioBridge";
import {
  onOpenPublishing, usePostiz
} from "@/lib/postiz/usePostiz";
import {
  useMenuCovered
} from "@/lib/menuCover";
import sleep from "@/utils/sleep";

// The agent setup guide only compiles when it is first opened.
const AgentGuideDialog = dynamic( () => import( "@/components/AgentGuideDialog" ) );
// Same for Publishing (the person's own Postiz), opened here or from Export.
const PublishingDialog = dynamic( () => import( "@/components/PublishingDialog" ) );
// The rhythm account by account (lab 10's canvas ⑤): its week under Publishing, its matrix on a click.
const RhythmDialog = dynamic( () => import( "@/components/RhythmDialog" ) );

type MenuBarProps = {
  hasMissingThumbnails?: boolean;
  hasMissingPreviews?: boolean;
};

type NavLink = {
  href: string;
  label: string;
  Icon: React.FC<React.SVGProps<SVGSVGElement>>;
  target?: string;
  external?: boolean;
};

const BACKEND_RECORDING = process.env.NEXT_PUBLIC_BACKEND_RECORDING === "true";

/* Push subscriptions live on the full server (api/push/*); the menu only
   offers them when it was built with the backend and notifications on. */
async function postPush(
  url: string, body: unknown
) {
  const response = await fetch(
    url,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify( body )
    }
  );

  if ( !response.ok ) {
    throw new Error( `${ url } answered ${ response.status }` );
  }
}

const NOTIFICATIONS_ENABLED = process.env.NEXT_PUBLIC_NOTIFICATIONS === "true";
const SHOW_NOTIFICATIONS = BACKEND_RECORDING && NOTIFICATIONS_ENABLED;
const GITHUB_REPO_URL = process.env.NEXT_PUBLIC_GITHUB_REPO_URL;
const IS_DEV = process.env.NODE_ENV === "development";

const themeOptions = [
  {
    value: "light",
    label: "Light",
    Icon: Sun
  },
  {
    value: "dark",
    label: "Dark",
    Icon: Moon
  },
  {
    value: "system",
    label: "System",
    Icon: Monitor
  }
] as const;

// Dev-only diagnostic pages. Each route 404s in production (see the
// notFound() guard inside the pages), so the section is gated the same way.
const DEBUG_LINKS: NavLink[] = [
  {
    href: "/debug/icons",
    label: "Icons",
    Icon: ImageIcon
  },
  {
    href: "/debug/opengraph",
    label: "OpenGraph",
    Icon: Share2
  }
];

function urlBase64ToUint8Array( base64String: string ) {
  const padding = "=".repeat( ( 4 - ( base64String.length % 4 ) ) % 4 );
  const base64 = ( base64String + padding ).replace(
    /-/g,
    "+"
  ).replace(
    /_/g,
    "/"
  );
  const rawData = window.atob( base64 );
  const outputArray = new Uint8Array( rawData.length );

  for ( let i = 0; i < rawData.length; ++i ) {
    outputArray[ i ] = rawData.charCodeAt( i );
  }

  return outputArray;
}

function SectionLabel( {
  children
}: { children: React.ReactNode } ) {
  return (
    <div className="px-3 py-2 bg-hover/30">
      <p className="text-xs font-semibold text-foreground/60 uppercase tracking-wider">
        {children}
      </p>
    </div>
  );
}

function Divider() {
  return <div className="h-px bg-border" />;
}

const itemClass = "flex w-full items-center gap-3 px-4 py-2.5 text-sm transition-colors disabled:opacity-50";

const OFF_BRIDGE: BridgeStatus = {
  state: "off"
};

function bridgeLabel( bridge: BridgeStatus ): string {
  switch ( bridge.state ) {
    case "connected":
      return "Agent connected — disconnect";
    case "connecting":
      return "Connecting an agent…";
    default:
      return "Connect an agent";
  }
}

function MenuBar( {
  hasMissingThumbnails = false,
  hasMissingPreviews = false
}: MenuBarProps ) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const slot = useMenuBarSlot();
  const {
    theme, setTheme
  } = useTheme();
  const [
    mounted,
    setMounted
  ] = useState( false );

  // `BACKEND_RECORDING` (server env) can't be reflected as a build-time
  // constant or a static layout prop without baking last build's value into
  // the prerendered shell, so it's fetched from a force-dynamic route at
  // runtime instead.
  const [
    showRecordings,
    setShowRecordings
  ] = useState( false );

  const [
    agentGuideOpen,
    setAgentGuideOpen
  ] = useState( false );
  const [
    publishingOpen,
    setPublishingOpen
  ] = useState( false );
  const [
    rhythmOpen,
    setRhythmOpen
  ] = useState( false );
  const postiz = usePostiz();
  const menuCovered = useMenuCovered();

  // The cloud sync runs from here, mounted on every page — not from its menu
  // lines, which exist only while the menu is open.
  useStockageSync();

  // Export's "accounts" link (and anything else) opens Publishing through here.
  useEffect(
    () => onOpenPublishing( () => setPublishingOpen( true ) ),
    []
  );

  const [
    generatingThumbnails,
    setGeneratingThumbnails
  ] = useState( false );
  const [
    generatingPreviews,
    setGeneratingPreviews
  ] = useState( false );

  const [
    pushSupported,
    setPushSupported
  ] = useState( false );
  const [
    pushSubscription,
    setPushSubscription
  ] = useState<PushSubscription | null>( null );
  const [
    pushLoading,
    setPushLoading
  ] = useState( false );

  // The studio's Workspace section. "Docked layout" is only meaningful on the
  // desktop editor (on mobile the studio drawer replaces the panels); the live
  // slide thumbnail applies to the filmstrip on every screen. The section is
  // hidden outside the sketch editor.
  const {
    docked, toggleDocked
  } = usePanelDock();
  const {
    liveSlideThumbnail, toggleLiveSlideThumbnail
  } = useLiveSlideThumbnail();
  const isDesktop = useMediaQuery( "(min-width: 768px)" );
  const isSketchEditor = /^\/sketches\/[^/]+\/.+/.test( pathname );
  // In docked mode the menu button portals into the editor's top bar, where
  // the bar supplies the surface — so drop the floating island chrome.
  const menuInDockedBar =
    mounted && docked && isDesktop && isSketchEditor && Boolean( slot?.slotEl && slot.inlineVisible );

  useEffect(
    () => {
      setMounted( true );
    },
    []
  );

  useEffect(
    () => {
      let cancelled = false;

      fetch( "/api/config" )
        .then( ( res ) => res.json() )
        .then( ( data ) => {
          if ( !cancelled ) {
            setShowRecordings( Boolean( data.backendRecording ) );
          }
        } )
        .catch( () => {} );

      return () => {
        cancelled = true;
      };
    },
    []
  );

  useEffect(
    () => {
      if ( !SHOW_NOTIFICATIONS ) {
        return;
      }

      if ( !( "serviceWorker" in navigator ) || !( "PushManager" in window ) ) {
        return;
      }

      setPushSupported( true );

      navigator.serviceWorker
        .register(
          "/sw.js",
          {
            scope: "/",
            updateViaCache: "none"
          }
        )
        .then( async( registration ) => {
          const sub = await registration.pushManager.getSubscription();

          setPushSubscription( sub );
        } )
        .catch( ( error ) => {
          console.error(
            "Error registering service worker:",
            error
          );
        } );
    },
    []
  );

  const handleGenerateThumbnails = useCallback(
    async() => {
      setGeneratingThumbnails( true );

      try {
        await fetch( "/api/thumbnails/generate" );
        await sleep( 1000 );
        window.location.reload();
      } finally {
        setGeneratingThumbnails( false );
      }
    },
    []
  );

  const handleGeneratePreviews = useCallback(
    async() => {
      setGeneratingPreviews( true );

      try {
        await fetch( "/api/previews/generate" );
        await sleep( 1000 );
        window.location.reload();
      } finally {
        setGeneratingPreviews( false );
      }
    },
    []
  );

  const subscribeToPush = useCallback(
    async() => {
      setPushLoading( true );

      try {
        const registration = await navigator.serviceWorker.ready;
        const permission = await Notification.requestPermission();

        if ( permission !== "granted" ) {
          alert( "Notification permission denied" );
          return;
        }

        const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;

        if ( !publicKey ) {
          alert( "Push notifications are not configured. Please add VAPID keys to .env file." );
          return;
        }

        const sub = await registration.pushManager.subscribe( {
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array( publicKey )
        } );

        setPushSubscription( sub );
        await postPush(
          "/api/push/subscribe",
          sub.toJSON()
        );
      } catch( error ) {
        console.error(
          "Error subscribing to push:",
          error
        );
        alert( "Failed to subscribe to notifications" );
      } finally {
        setPushLoading( false );
      }
    },
    []
  );

  const unsubscribeFromPush = useCallback(
    async() => {
      if ( !pushSubscription ) {
        return;
      }

      setPushLoading( true );

      try {
        await pushSubscription.unsubscribe();
        await postPush(
          "/api/push/unsubscribe",
          {
            endpoint: pushSubscription.endpoint
          }
        );
        setPushSubscription( null );
      } catch( error ) {
        console.error(
          "Error unsubscribing from push:",
          error
        );
      } finally {
        setPushLoading( false );
      }
    },
    [
      pushSubscription
    ]
  );

  // Dev affordances only exist in development, and only show once asked for —
  // the pending badge in particular sat over the canvas in every screenshot.
  const {
    devActionsVisible, devActionsAvailable, toggleDevActions
  } = useDevActions();

  // The agent relay (MCP level 1). Shown whenever it is on: a tab an agent
  // can write to must never look like one it cannot.
  const bridge = useSyncExternalStore(
    subscribeBridge,
    getBridgeStatus,
    () => OFF_BRIDGE
  );

  if ( searchParams.get( "capturing" ) === "" ) {
    return null;
  }

  const navLinks: NavLink[] = [
    {
      href: "/",
      label: "Home",
      Icon: Home
    },
    {
      href: "/sketches",
      label: "Sketches",
      Icon: Paintbrush
    },
    // The browser-side archive of kept pieces: no server behind it, so it is
    // there on every deployment, unlike /recordings below.
    {
      href: "/gallery",
      label: "Gallery",
      Icon: Images
    }
  ];

  if ( mounted && showRecordings ) {
    navLinks.push( {
      href: "/recordings",
      label: "Recordings",
      Icon: Video
    } );
  }

  if ( GITHUB_REPO_URL ) {
    navLinks.push( {
      href: GITHUB_REPO_URL,
      label: "GitHub",
      Icon: Github,
      target: "_blank",
      external: true
    } );
  }

  navLinks.push( {
    href: "//instagram.com/costardrouge.jpg",
    label: "Instagram",
    Icon: ExternalLink,
    target: "_blank",
    external: true
  } );

  const internalRoutes = [
    ...navLinks,
    ...( IS_DEV ? DEBUG_LINKS : [] )
  ]
    .filter( ( link ) => !link.external && link.href !== "/" )
    .map( ( link ) => link.href );

  const isActive = (
    href: string, external?: boolean
  ) => {
    if ( external ) {
      return false;
    }

    if ( href === "/" ) {
      return (
        pathname === "/" ||
        !internalRoutes.some( ( route ) => pathname.startsWith( route ) )
      );
    }

    return pathname.startsWith( href );
  };

  const hasPendingActions =
    devActionsVisible && ( hasMissingThumbnails || hasMissingPreviews );

  // Never inline before this component has mounted: the layout's Suspense
  // boundary around the menu can hydrate AFTER the page registered its slot
  // and the slot's observer said it is visible, and rendering inline then
  // mismatched the server's floating button (React #418 on /gallery, whose
  // heavier page hydrates longer). Mounted first, then moved into the slot.
  const renderInline = mounted && Boolean( slot?.slotEl && slot.inlineVisible );

  const menuNode = (
    <Menu as="div" className="relative">
      <MenuButton
        aria-label="Open menu"
        title="Menu"
        className={ clsx(
          "relative h-9 w-9 inline-flex items-center justify-center hover:bg-hover transition-colors group",
          menuInDockedBar
            ? "rounded-lg"
            : "bg-background/90 backdrop-blur-xl border border-border rounded-xl shadow-md"
        ) }
      >
        <MenuIcon className="h-4 w-4 text-foreground/70 group-hover:text-foreground transition-colors" />
        {hasPendingActions && (
          <span
            aria-hidden
            className="absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full bg-red-500 border-2 border-background animate-pulse-soft"
          />
        )}
        {bridge.state === "connected" && (
          <span
            title="An agent is connected to this tab"
            className="absolute -bottom-1 -right-1 h-2.5 w-2.5 rounded-full bg-emerald-500 border-2 border-background"
          />
        )}
      </MenuButton>

      <MenuItems
        anchor="bottom start"
        className="z-70 w-60 border border-border rounded-xl bg-background/95 backdrop-blur-xl shadow-xl overflow-hidden focus:outline-hidden [--anchor-gap:0.5rem]"
      >
        <SectionLabel>Navigate</SectionLabel>
        {navLinks.map( ( {
          href, label, Icon, target, external
        } ) => {
          const active = isActive(
            href,
            external
          );

          return (
            <MenuItem key={ href }>
              {( {
                focus
              } ) => (
                <Link
                  href={ href }
                  target={ target }
                  onClick={ external ? undefined : pauseSketchForNav }
                  className={ clsx(
                    itemClass,
                    focus && "bg-hover",
                    active && "font-semibold"
                  ) }
                >
                  <Icon className="h-4 w-4 text-foreground/70" />
                  <span className="flex-1">{label}</span>
                  {active && (
                    <span
                      aria-hidden
                      className="h-1.5 w-1.5 rounded-full bg-foreground"
                    />
                  )}
                </Link>
              )}
            </MenuItem>
          );
        } )}

        {slot?.importHandler && (
          <>
            <Divider />
            <MenuItem>
              {( {
                focus
              } ) => (
                <button
                  type="button"
                  onClick={ slot.importHandler ?? undefined }
                  className={ clsx(
                    itemClass,
                    focus && "bg-hover"
                  ) }
                >
                  <FileUp className="h-4 w-4 text-foreground/70" />
                  <span className="flex-1 text-left">Import .json</span>
                </button>
              )}
            </MenuItem>
          </>
        )}

        {devActionsVisible && (
          <>
            <Divider />
            <SectionLabel>Debug</SectionLabel>
            {DEBUG_LINKS.map( ( {
              href, label, Icon
            } ) => {
              const active = isActive( href );

              return (
                <MenuItem key={ href }>
                  {( {
                    focus
                  } ) => (
                    <Link
                      href={ href }
                      onClick={ pauseSketchForNav }
                      className={ clsx(
                        itemClass,
                        focus && "bg-hover",
                        active && "font-semibold"
                      ) }
                    >
                      <Icon className="h-4 w-4 text-foreground/70" />
                      <span className="flex-1">{label}</span>
                      {active && (
                        <span
                          aria-hidden
                          className="h-1.5 w-1.5 rounded-full bg-foreground"
                        />
                      )}
                    </Link>
                  )}
                </MenuItem>
              );
            } )}
          </>
        )}

        {hasPendingActions && (
          <>
            <Divider />
            <SectionLabel>Pending</SectionLabel>
            {hasMissingPreviews && (
              <MenuItem>
                {( {
                  focus
                } ) => (
                  <button
                    type="button"
                    onClick={ handleGeneratePreviews }
                    disabled={ generatingPreviews }
                    className={ clsx(
                      itemClass,
                      focus && "bg-hover"
                    ) }
                  >
                    <Film className={ clsx(
                      "h-4 w-4 text-foreground/70",
                      generatingPreviews && "animate-pulse"
                    ) } />
                    <span className="flex-1 text-left">
                      {generatingPreviews ? "Generating…" : "Generate previews"}
                    </span>
                  </button>
                )}
              </MenuItem>
            )}
            {hasMissingThumbnails && (
              <MenuItem>
                {( {
                  focus
                } ) => (
                  <button
                    type="button"
                    onClick={ handleGenerateThumbnails }
                    disabled={ generatingThumbnails }
                    className={ clsx(
                      itemClass,
                      focus && "bg-hover"
                    ) }
                  >
                    <ImagePlus className={ clsx(
                      "h-4 w-4 text-foreground/70",
                      generatingThumbnails && "animate-pulse"
                    ) } />
                    <span className="flex-1 text-left">
                      {generatingThumbnails ? "Generating…" : "Generate thumbnails"}
                    </span>
                  </button>
                )}
              </MenuItem>
            )}
          </>
        )}

        {isSketchEditor && (
          <>
            <Divider />
            <SectionLabel>Workspace</SectionLabel>
            {isDesktop && (
              <MenuItem>
                {( {
                  focus
                } ) => (
                  <button
                    type="button"
                    onClick={ toggleDocked }
                    className={ clsx(
                      itemClass,
                      focus && "bg-hover"
                    ) }
                  >
                    <PanelsLeftRight className="h-4 w-4 text-foreground/70" />
                    <span className="flex-1 text-left">Docked layout</span>
                    {docked && (
                      <Check className="h-4 w-4 text-foreground" />
                    )}
                  </button>
                )}
              </MenuItem>
            )}
            {/* The active slide's filmstrip tile mirrors the canvas while it
                plays. On by default; off, every tile is a still. */}
            <MenuItem>
              {( {
                focus
              } ) => (
                <button
                  type="button"
                  onClick={ toggleLiveSlideThumbnail }
                  className={ clsx(
                    itemClass,
                    focus && "bg-hover"
                  ) }
                >
                  <GalleryThumbnails className="h-4 w-4 text-foreground/70" />
                  <span className="flex-1 text-left">Live slide thumbnail</span>
                  {mounted && liveSlideThumbnail && (
                    <Check className="h-4 w-4 text-foreground" />
                  )}
                </button>
              )}
            </MenuItem>
          </>
        )}

        <Divider />
        <SectionLabel>Connections</SectionLabel>
        {/* Connect this tab to a Sketchbook studio relay running on this
            machine, so an agent (Claude, any MCP client) can drive the studio
            — scripts/mcp/studioRelay.ts, served at /mcp/sketchbook-studio-mcp.mjs. */}
        <MenuItem>
          {( {
            focus
          } ) => (
            <button
              type="button"
              onClick={ () => bridge.state === "connected" || bridge.state === "connecting"
                ? disconnectBridge()
                : connectBridge() }
              className={ clsx(
                itemClass,
                focus && "bg-hover"
              ) }
            >
              <Bot className="h-4 w-4 text-foreground/70" />
              <span className="flex-1 text-left">
                {bridgeLabel( bridge )}
              </span>
              {bridge.state === "connected" && (
                <Check className="h-4 w-4 text-emerald-500" />
              )}
            </button>
          )}
        </MenuItem>
        {bridge.state === "error" && (
          <p className="px-3 pb-2 text-xs text-foreground/60">
            {bridge.message}
          </p>
        )}
        {/* How to install the relay in Claude Desktop / Claude Code and what to
            ask — the step the connect item above cannot explain. */}
        <MenuItem>
          {( {
            focus
          } ) => (
            <button
              type="button"
              onClick={ () => setAgentGuideOpen( true ) }
              className={ clsx(
                itemClass,
                focus && "bg-hover"
              ) }
            >
              <BookOpen className="h-4 w-4 text-foreground/70" />
              <span className="flex-1 text-left">Agent setup guide</span>
            </button>
          )}
        </MenuItem>
        {/* The person's own Postiz: publish or schedule an export from the
            Export dialog — components/PublishingDialog.tsx. */}
        <MenuItem>
          {( {
            focus
          } ) => (
            <button
              type="button"
              onClick={ () => setPublishingOpen( true ) }
              className={ clsx(
                itemClass,
                focus && "bg-hover"
              ) }
            >
              <Send className="h-4 w-4 text-foreground/70" />
              <span className="flex-1 text-left">Publishing</span>
              <span className="flex items-center gap-1.5 font-mono text-[10px] text-label">
                {mounted && postiz ? (
                  <>
                    <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                    {postiz.channels.length} account{postiz.channels.length === 1 ? "" : "s"}
                  </>
                ) : "set up"}
              </span>
            </button>
          )}
        </MenuItem>
        {/* What goes out next, and a failure if there is one — to the gallery (lab 3 Q2). */}
        {mounted && postiz && <PublishingPeek postiz={ postiz } />}
        {mounted && postiz && (
          <MenuItem>
            {( {
              focus
            } ) => (
              <button
                type="button"
                onClick={ () => setRhythmOpen( true ) }
                data-menu-rhythm
                className={ clsx(
                  itemClass,
                  focus && "bg-hover"
                ) }
              >
                <CalendarDays className="h-4 w-4 text-foreground/70" />
                <span className="flex-1 text-left">Rhythm</span>
                <RhythmWeekDots accounts={ connAccounts( postiz ) } className="[&>span]:h-5" />
              </button>
            )}
          </MenuItem>
        )}
        {/* The person's shared storage, through Sésame: the gallery, the Plan
            and the settings found again on another device — src/lib/stockage/. */}
        <StockageMenuItems itemClass={ itemClass } mounted={ mounted } />

        {/* The studio's dev affordances — the pending badge, the Debug section,
            the inspector's save-defaults / thumbnail / preview trio and the
            export dialog's preview recorder — are hidden by default so the app
            reads (and screenshots) as the shipped product. */}
        {devActionsAvailable && <Divider />}
        {devActionsAvailable && (
          <MenuItem>
            {( {
              focus
            } ) => (
              <button
                type="button"
                onClick={ toggleDevActions }
                className={ clsx(
                  itemClass,
                  focus && "bg-hover"
                ) }
              >
                <Wrench className="h-4 w-4 text-foreground/70" />
                <span className="flex-1 text-left">Display dev actions</span>
                {devActionsVisible && (
                  <Check className="h-4 w-4 text-foreground" />
                )}
              </button>
            )}
          </MenuItem>
        )}

        <Divider />
        <SectionLabel>Theme</SectionLabel>
        {themeOptions.map( ( {
          value, label, Icon
        } ) => (
          <MenuItem key={ value }>
            {( {
              focus
            } ) => (
              <button
                type="button"
                onClick={ () => setTheme( value ) }
                className={ clsx(
                  itemClass,
                  focus && "bg-hover"
                ) }
              >
                <Icon className="h-4 w-4 text-foreground/70" />
                <span className="flex-1 text-left">{label}</span>
                {mounted && theme === value && (
                  <Check className="h-4 w-4 text-foreground" />
                )}
              </button>
            )}
          </MenuItem>
        ) )}

        {SHOW_NOTIFICATIONS && pushSupported && (
          <>
            <Divider />
            <SectionLabel>Notifications</SectionLabel>
            <MenuItem>
              {( {
                focus
              } ) => (
                <button
                  type="button"
                  onClick={ pushSubscription ? unsubscribeFromPush : subscribeToPush }
                  disabled={ pushLoading }
                  className={ clsx(
                    itemClass,
                    focus && "bg-hover"
                  ) }
                >
                  {pushSubscription ? (
                    <Bell className="h-4 w-4 text-foreground/70" />
                  ) : (
                    <BellOff className="h-4 w-4 text-foreground/70" />
                  )}
                  <span className="flex-1 text-left">
                    {pushSubscription ? "Disable notifications" : "Enable notifications"}
                  </span>
                </button>
              )}
            </MenuItem>
          </>
        )}
      </MenuItems>
    </Menu>
  );

  const agentGuide = (
    <>
      {agentGuideOpen && (
        <AgentGuideDialog
          open
          onClose={ () => setAgentGuideOpen( false ) }
        />
      )}
      {publishingOpen && (
        <PublishingDialog
          open
          onClose={ () => setPublishingOpen( false ) }
        />
      )}
      {rhythmOpen && (
        <RhythmDialog
          open
          onClose={ () => setRhythmOpen( false ) }
        />
      )}
    </>
  );

  if ( renderInline && slot?.slotEl ) {
    return (
      <>
        {createPortal(
          menuNode,
          slot.slotEl
        )}
        {agentGuide}
      </>
    );
  }

  return (
    <>
      {/* Hidden — never unmounted — while a full-screen surface covers it (the
          phone's Export dialog): it sat over that dialog's title, and this
          component also owns the dialogs the Export dialog opens. */}
      <div
        className={ clsx(
          "fixed top-2 left-2 md:top-4 md:left-4 z-70 md:z-50",
          menuCovered && "invisible"
        ) }
        aria-hidden={ menuCovered || undefined }
        inert={ menuCovered }
      >
        {menuNode}
      </div>
      {agentGuide}
    </>
  );
}

export default MenuBar;
