// Core
export type { Hlc } from "./core/hlc";
export { tick, receive, encode, decode, compare, compareEncoded } from "./core/hlc";
export type { Op, Json } from "./core/ops";
export { compareOps, validateOp, makeOp, opKey } from "./core/ops";
export type { State } from "./core/merge";
export {
  emptyState,
  applyOp,
  materialize,
  mergeStates,
  mergeStatesDirect,
  docsOf,
} from "./core/merge";
export { generateId, generateNodeId, newId } from "./core/ids";
export type { Doc } from "./core/types";

// Store
export { createStore, type Store } from "./store/store";

// Sync
export { createSyncEngine, type SyncEngine, type SyncStatus, type SyncState } from "./sync/engine";
export { httpRelay, memoryRelay, type RelayAdapter, type PullResult } from "./sync/relay";
export { tabChannel, type TabSync } from "./sync/tabs";
export { resolveSpace, isValidSpace, listSpaces, saveSpaces, setCurrentSpace, openedFromLink, getCurrentSpace, removeSpaceEntry, decideOnOpen, type SpaceEntry, type OpenDecision } from "./sync/space";

// React
export { AfterlifeProvider, useAfterlife, useCollection, useDoc, useMutate, useSyncStatus, useOnline, useSpaces, type AfterlifeProviderProps, type SpacesApi } from "./react/provider";
export { GhostModeBanner, SyncPill, ShareSpace } from "./react/status";
export { Wisp } from "./react/Wisp";
export { Atmosphere, Fab, PageTransition, Sheet, Segmented, TabBar, EmptyState, StaggerList, ToastProvider, useToast, CountUp, Summoning } from "./react/ui";
export { useRoute, navigate, match } from "./react/router";export { ThemeToggle, useTheme, setThemeMode, type ThemeMode } from "./react/theme";
export { SpaceSwitcher, type SpaceAction } from "./react/spaces";
export { usePractice, type PracticeOptions } from "./react/practice";
export { Tour, type TourStep, type TourProps } from "./react/tour";
export { Bat } from "./react/Bat";
export { Mascot, MascotProvider, ScareTransitions, ScareAlarm, BatSwarm, triggerScare, type ScareCharacter } from "./react/scare";
export type { WispMood, WispProps } from "./react/Wisp";
export { play, sfx, setAmbient, setSoundEnabled, useSoundEnabled, type SfxName } from "./react/sound";
export { Spider, Cobweb, Pumpkin, Candle, Tombstone, Lantern, EyesInTheDark, DecorLayer } from "./react/decor";
export { Cauldron, Brewing, SoundToggle, PhotoCapture, PhotoThumb, compressImage } from "./react/extras";
export { LANGUAGES, LanguagePicker, createI18n, setLang, useLang, type LangCode } from "./react/i18n";
