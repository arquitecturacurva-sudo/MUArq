import { DK, UI } from "./features/ui/tokens";
import { Btn } from "./features/ui/form-primitives";
import React, { lazy, Suspense, useCallback, useEffect, useMemo, useState } from "react";
import html2canvas from "html2canvas";
import { jsPDF } from "jspdf";
import { clonePrintableDocument, getProposalPageSize } from "./features/printing/documents";
import type { User } from "firebase/auth";
import type { CommercialStatus, PersistedToolState, ProjectBaseMetadata, ProjectCurrency, ProjectRecord, TrackId, TrackState } from "./features/runtime/runtime";
import { BrandSettingsView } from "./features/branding/BrandSettingsView";
import {
  cloneDocumentWithBranding,
  DocumentBrandThemeProvider,
  getDocumentBrandingCss,
  waitForDocumentImages,
} from "./lib/branding/documentBranding";
import { loadBrandProfile } from "./lib/branding/brandProfileService";
import { brandProfileToDocumentTheme } from "./lib/branding/brandProfileToDocumentTheme";
import type { BrandProfileDraft, DocumentTheme } from "./lib/branding/types";
import { DemoGallery } from "./features/demos/DemoGallery";
import { DemoTour } from "./features/demos/DemoTour";
import { DEMO_DEFINITIONS, getDemoDefinition } from "./features/demos/demoDefinitions";
import {
  createDemoDuplicate,
  createDemoSessionSnapshot,
  getDemoStorageProjectId,
} from "./features/demos/demoService";
import type { DemoProjectDefinition, DemoProjectId, DemoTourStep } from "./features/demos/types";
import AppHeader from "./features/layout/AppHeader";
import AppLoadingView from "./features/layout/AppLoadingView";
import AdminPanelView from "./features/admin/AdminPanelView";
import { isSuperAdmin } from "./infrastructure/admin/firebaseSupportAccess";
import AuthView from "./features/layout/AuthView";
import TenantUnavailable from "./features/layout/TenantUnavailable";
import LandingView from "./features/layout/LandingView";
import HomeView from "./features/layout/HomeView";
import OnboardingTour from "./features/layout/OnboardingTour";
import WorkspaceMain from "./features/layout/WorkspaceMain";
import { WorkspaceBody, WorkspacePage } from "./features/layout/WorkspaceLayout";
import WorkspaceSidebar from "./features/layout/WorkspaceSidebar";
import { openPrint } from "./features/printing/openPrint";
import { APP_TOUR_STEPS } from "./features/help/toolGuideContent";
import { DEFAULT_TOOLS, DEFAULT_TOOL_STATES } from "./composition/toolRegistry";
import {
  DEFAULT_TRACKS,
  LEGACY_MIGRATION_FLAG_KEY,
  PROJECT_STORAGE_EVENT,
  PROJECT_SNAPSHOT_UPDATED_AT_KEY,
  SHARED_PROJECT_LOCATION_KEY,
  SHARED_PROJECT_NAME_KEY,
  TRACK_DEFAULT_ORDER,
  TRACK_REQUIRED_TOOL,
  TRACK_TOOLS,
  calcDesignMiniGantt,
  calcObraMiniGantt,
  clearProjectStorage,
  collectProjectSnapshot,
  computeDashboardMetrics,
  createProjectRecord,
  getTrackForTool,
  hasSavedProjectData,
  hydrateProjectSnapshot,
  isProjectRecordArray,
  isProjectCurrency,
  isString,
  isValidCommercialStatus,
  isValidTrackId,
  isValidToolStateArray,
  migrateLegacyStorageToProject,
  normalizeProjectRecords,
  normalizeTracks,
  nowIso,
  type ProjectSnapshot,
  readStorage,
  readProjectBaseMetadata,
  setActiveStorageProjectId,
  trackLocalProductEvent,
  usePersistentState,
  writeProjectBaseMetadata,
  writeStorage,
} from "./features/runtime/runtime";
import {
  loginWithEmail,
  loginWithGoogle,
  logout,
  registerWithEmail,
  watchAuth,
} from "./lib/auth/authService";
import { resolveClientAccess, type ClientAccess, type ClientBilling } from "./lib/billing";
import { createCheckout } from "./lib/billing/billingService";
import {
  CHECKOUT_CONFIRM_INTERVAL_MS,
  readCheckoutReturn,
  shouldKeepConfirmingCheckout,
  stripCheckoutReturn,
  type CheckoutReturn,
} from "./lib/billing/checkoutReturn";
import {
  fetchProjectSnapshotByClient,
  getProjectSyncEntryByClient,
  getRemoteSnapshotDescriptor,
  importLocalProjectsOnce,
  listProjectSyncEntriesByClient,
  subscribeToProjectChanges,
  ProjectRevisionConflictError,
  tombstoneProjectByClient,
  upsertProjectByClient,
  type ProjectHydrationSnapshot,
  type ProjectSyncEntry,
} from "./features/runtime/projectSyncServices";
import {
  decideRemoteSnapshotHydrationByFingerprint,
  decideMissingRemoteProject,
  getProjectSnapshotFingerprint,
  retargetProjectSnapshotForCopy,
} from "./features/runtime/storage/projectSnapshot";
import {
  clearProjectSyncError,
  clearProjectSyncState,
  markProjectCloudSaved,
  markLocalConflictCloudSaved,
  markProjectDirty,
  markProjectHydrated,
  markProjectSyncConflict,
  markProjectSyncError,
  readProjectSyncState,
  resolveProjectSyncConflict,
  type ProjectSaveStatus,
} from "./features/runtime/storage/projectSyncState";
import { replaceCloudWithLocal } from "./application/project/replaceCloudWithLocal";
import { readConflictCloudEntry } from "./application/project/readConflictCloudEntry";
import { THEME_VARS } from "./features/ui/theme";
import {
  classifyProjectSyncError,
  getProjectSyncRetryDelay,
} from "./features/runtime/storage/projectSyncRetry";
import {
  ProjectSyncLeaseLostError,
  withProjectSyncLease,
} from "./features/runtime/storage/projectSyncLease";
import { ensureUserHasClient, getClientById, type ClientPlan } from "./lib/tenant/clientService";

const DELETED_PROJECT_IDS_KEY = "app.deletedProjectIds.v1";
const ConnectedTeamAccess = lazy(() => import("./composition/ConnectedTeamAccess"));

type AppRoute = "landing" | "auth" | "home" | "workspace" | "team-access" | "branding" | "demos" | "demo" | "admin";
const LANDING_DEMO_IDS: Record<string, DemoProjectId> = {
  residencial: "casa-ladera",
  "interiorismo-comercial": "cafe-nerea",
  "design-build": "oficinas-gotomarket",
};

const isStringArray = (value: unknown): value is string[] => (
  Array.isArray(value) && value.every((item) => typeof item === "string")
);

export default function App() {
  const [authUser,setAuthUser]=useState<User | null>(null);
  const [authReady,setAuthReady]=useState(false);
  const [authBusy,setAuthBusy]=useState(false);
  const [authError,setAuthError]=useState("");
  // Tenant provisioning is now a server round-trip that can fail. Without an explicit state the
  // app renders Home looking healthy while activeClientId is "" and every sync effect silently
  // no-ops on `if (!authUser || !activeClientId) return;`.
  const [tenantState,setTenantState]=useState<"idle"|"provisioning"|"ready"|"error">("idle");
  const [tenantError,setTenantError]=useState("");
  const [authIntent,setAuthIntent]=useState(false);
  const [superAdmin,setSuperAdmin]=useState(false);
  const [activeClientId,setActiveClientId]=useState("");
  const [tenantRetryTick,setTenantRetryTick]=useState(0);
  const [documentTheme,setDocumentTheme]=useState<DocumentTheme | null>(null);
  const [clientBilling,setClientBilling]=useState<ClientBilling | null>(null);
  const [clientAccess,setClientAccess]=useState<ClientAccess>(() => resolveClientAccess(null));
  const [billingRefreshTick,setBillingRefreshTick]=useState(0);
  const [checkoutBusyPlan, setCheckoutBusyPlan] = useState<ClientPlan | null>(null);
  // Set when Mercado Pago redirects back to back_url (`?checkout=success|cancel`).
  const [checkoutReturn,setCheckoutReturn]=useState<CheckoutReturn | null>(() => (
    typeof window === "undefined" ? null : readCheckoutReturn(window.location.search)
  ));
  const checkoutConfirmAttemptsRef = React.useRef(0);
  const [projects,setProjects]=usePersistentState<ProjectRecord[]>("app.projects",[],isProjectRecordArray);
  const [activeProjectId,setActiveProjectId]=usePersistentState("app.activeProjectId","",isString);
  const [route,setRoute]=usePersistentState<AppRoute>(
    "app.route",
    "landing",
    (value): value is AppRoute => value === "landing" || value === "auth" || value === "home" || value === "workspace" || value === "team-access" || value === "branding" || value === "demos" || value === "demo" || value === "admin"
  );
  const [,setLandingSeen]=usePersistentState("app.landingSeen", false, (value): value is boolean => typeof value === "boolean");
  const [onboardingSeen,setOnboardingSeen]=usePersistentState("app.onboardingSeen",false);
  const [activeDemoId,setActiveDemoId]=useState<DemoProjectId | null>(null);
  const [pendingDemoId,setPendingDemoId]=useState<DemoProjectId | null>(null);
  const [demoTourRestartToken,setDemoTourRestartToken]=useState(0);
  const activeDemo = activeDemoId ? getDemoDefinition(activeDemoId) : null;
  const isDemoWorkspace = route === "demo" && !!activeDemo;
  const workspaceProjectId = isDemoWorkspace && activeDemo
    ? getDemoStorageProjectId(activeDemo.id, activeDemo.version)
    : activeProjectId;
  setActiveStorageProjectId(workspaceProjectId);
  const projectScopeKey = workspaceProjectId || "none";
  const [storedTools,setStoredTools]=usePersistentState<PersistedToolState[]>(`app.tools.${projectScopeKey}`,DEFAULT_TOOL_STATES,isValidToolStateArray);
  const [active,setActive]=usePersistentState(`app.active.${projectScopeKey}`,"calc",(value): value is string => (
    typeof value === "string" && DEFAULT_TOOLS.some((tool) => tool.id === value)
  ));
  const [workspaceTrack,setWorkspaceTrack]=usePersistentState<TrackId>(`app.track.${projectScopeKey}`,"diseno",isValidTrackId);
  const [tourOpen,setTourOpen]=useState(false);
  const [tourStepIndex,setTourStepIndex]=useState(0);
  const [tourTargetRect,setTourTargetRect]=useState<DOMRect | null>(null);
  const [projectResetToken,setProjectResetToken]=useState(0);
  const [hasSavedData,setHasSavedData]=useState(() => (activeProjectId ? hasSavedProjectData(activeProjectId) : false));
  const [storageTick,setStorageTick]=useState(0);
  const [syncTick,setSyncTick]=useState(0);
  const [reconcileTick,setReconcileTick]=useState(0);
  const [reconcileError,setReconcileError]=useState("");
  const [online,setOnline]=useState(() => typeof navigator === "undefined" || navigator.onLine);
  const [savingProjectIds,setSavingProjectIds]=useState<Set<string>>(() => new Set());
  const [retryingProjectIds,setRetryingProjectIds]=useState<Set<string>>(() => new Set());
  const [newProjectName,setNewProjectName]=useState("");
  const [newProjectClient,setNewProjectClient]=useState("");
  const [newProjectCode,setNewProjectCode]=useState("");
  const [newProjectType,setNewProjectType]=useState("");
  const [newProjectLocation,setNewProjectLocation]=useState("");
  const [newProjectCurrency,setNewProjectCurrency]=useState<ProjectCurrency>("PEN");
  const [newProjectStatus,setNewProjectStatus]=useState<CommercialStatus>("Lead");
  const [newProjectTracks,setNewProjectTracks]=useState<Record<TrackId,boolean>>({...DEFAULT_TRACKS});
  const themeVars: React.CSSProperties = THEME_VARS;
  // Radix renders dialogs, selects and tooltips through a portal on <body>, outside the
  // themed wrappers. Without the palette on the document root those portals resolve
  // `var(--ui-*)` to nothing and render fully transparent.
  useEffect(() => {
    const root = document.documentElement;
    Object.entries(THEME_VARS).forEach(([key, value]) => {
      if (key.startsWith("--")) root.style.setProperty(key, String(value));
    });
    root.removeAttribute("data-theme");
  }, []);
  const normalizedProjects = useMemo(
    () => normalizeProjectRecords(projects).sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt)),
    [projects]
  );
  const activeProject = useMemo(
    () => normalizedProjects.find((project) => project.id === activeProjectId) || null,
    [activeProjectId, normalizedProjects]
  );
  const workspaceProject = isDemoWorkspace && activeDemo ? activeDemo.project : activeProject;
  const enabledTrackOrder = useMemo(() => {
    const tracks = workspaceProject?.tracks || DEFAULT_TRACKS;
    const enabled = TRACK_DEFAULT_ORDER.filter((track) => tracks[track]);
    return (enabled.length ? enabled : ["diseno"]) as TrackId[];
  }, [workspaceProject]);
  const bootstrappedRef = React.useRef(false);
  const cloudHydratedRef = React.useRef(false);
  const forceLandingOnBootRef = React.useRef(false);
  const suppressedDirtyProjectIdsRef = React.useRef<Set<string>>(new Set());
  const storageScanQueuedRef = React.useRef(false);
  const storageScanShouldMarkDirtyRef = React.useRef(false);
  const projectFingerprintsRef = React.useRef<Map<string, string>>(new Map());
  const savingProjectIdsRef = React.useRef<Set<string>>(new Set());
  const retryAttemptsRef = React.useRef<Map<string, number>>(new Map());
  const retryTimersRef = React.useRef<Map<string, number>>(new Map());
  const retryProjectSyncRef = React.useRef<(projectId: string) => void>(() => undefined);
  const reconcilePromiseRef = React.useRef<{
    sessionKey: string;
    promise: Promise<void>;
    rerun: boolean;
  } | null>(null);
  const reconcileRetryAttemptRef = React.useRef(0);
  const reconcileRetryTimerRef = React.useRef<number | null>(null);
  const authContextRef = React.useRef({ uid: authUser?.uid || "", clientId: activeClientId });
  const activeProjectIdRef = React.useRef(activeProjectId);
  authContextRef.current = { uid: authUser?.uid || "", clientId: activeClientId };
  activeProjectIdRef.current = activeProjectId;

  const applyBrandProfile = useCallback((profile: BrandProfileDraft) => {
    const fallbackName = authUser?.displayName || authUser?.email?.split("@")[0] || "Mi estudio";
    const nextTheme = brandProfileToDocumentTheme(profile, fallbackName);
    setDocumentTheme(nextTheme);
    return nextTheme;
  }, [authUser?.displayName, authUser?.email]);

  const loadActiveDocumentTheme = useCallback(async () => {
    if (!activeClientId || !authUser) return null;
    const result = await loadBrandProfile(activeClientId, {
      ownerUid: authUser.uid,
      displayName: authUser.displayName || undefined,
      email: authUser.email || undefined,
    });
    return applyBrandProfile(result.profile);
  }, [activeClientId, applyBrandProfile, authUser]);

  const closeBranding = useCallback(() => {
    void loadActiveDocumentTheme()
      .catch((error) => console.error("[branding] document theme could not be refreshed", error))
      .finally(() => setRoute("home"));
  }, [loadActiveDocumentTheme, setRoute]);

  useEffect(() => {
    let active = true;
    if (!activeClientId || !authUser) {
      setDocumentTheme(null);
      return () => {
        active = false;
      };
    }
    void loadBrandProfile(activeClientId, {
      ownerUid: authUser.uid,
      displayName: authUser.displayName || undefined,
      email: authUser.email || undefined,
    })
      .then((result) => {
        if (active) applyBrandProfile(result.profile);
      })
      .catch((error) => {
        console.error("[branding] document theme could not be loaded", error);
        if (active) setDocumentTheme(null);
      });
    return () => {
      active = false;
    };
  }, [activeClientId, applyBrandProfile, authUser]);

  const readDeletedProjectIds = useCallback(() => (
    new Set(readStorage<string[]>(DELETED_PROJECT_IDS_KEY, [], isStringArray))
  ), []);

  const markProjectDeletedLocally = useCallback((projectId: string) => {
    const trimmedProjectId = projectId.trim();
    if (!trimmedProjectId) return;
    const deletedProjectIds = readDeletedProjectIds();
    deletedProjectIds.add(trimmedProjectId);
    writeStorage(DELETED_PROJECT_IDS_KEY, Array.from(deletedProjectIds).sort());
  }, [readDeletedProjectIds]);

  const rememberProjectFingerprint = useCallback((projectId: string) => {
    const trimmedProjectId = projectId.trim();
    if (!trimmedProjectId) return;
    projectFingerprintsRef.current.set(
      trimmedProjectId,
      getProjectSnapshotFingerprint(collectProjectSnapshot(trimmedProjectId, activeClientId))
    );
  }, [activeClientId]);

  const markProjectLocallyDirty = useCallback((projectId: string) => {
    const trimmedProjectId = projectId.trim();
    if (!trimmedProjectId) return;
    markProjectDirty(trimmedProjectId, nowIso());
    rememberProjectFingerprint(trimmedProjectId);
    setSyncTick((value) => value + 1);
  }, [rememberProjectFingerprint]);

  const replaceProjectStorageFromSnapshot = useCallback((
    projectId: string,
    snapshot: Parameters<typeof hydrateProjectSnapshot>[1]
  ) => {
    suppressedDirtyProjectIdsRef.current.add(projectId);
    try {
      clearProjectStorage(projectId);
      hydrateProjectSnapshot(projectId, snapshot);
      projectFingerprintsRef.current.set(projectId, getProjectSnapshotFingerprint(snapshot));
    } finally {
      suppressedDirtyProjectIdsRef.current.delete(projectId);
    }
    if (activeProjectIdRef.current === projectId) {
      setProjectResetToken((value) => value + 1);
    }
    setStorageTick((value) => value + 1);
  }, []);

  const mapFirebaseError = (error: unknown) => {
    const raw = error instanceof Error ? error.message : String(error || "Error inesperado");
    if (raw.includes("auth/invalid-credential")) return "Credenciales inválidas.";
    if (raw.includes("auth/invalid-email")) return "Correo inválido.";
    if (raw.includes("auth/email-already-in-use")) return "Este correo ya está en uso.";
    if (raw.includes("auth/weak-password")) return "La contraseña es demasiado débil.";
    return raw;
  };

  useEffect(() => {
    let active = true;
    const unsubscribe = watchAuth(async (user) => {
      if (!active) return;
      setAuthUser(user);
      cloudHydratedRef.current = false;
      setReconcileError("");
      if (!user) {
        setActiveClientId("");
        setClientBilling(null);
        setClientAccess(resolveClientAccess(null));
        setTenantState("idle");
        setTenantError("");
        setAuthReady(true);
        return;
      }
      setTenantState("provisioning");
      try {
        const clientId = await ensureUserHasClient({
          displayName: user.displayName || undefined,
        });
        if (!active) return;
        setActiveClientId(clientId);
        setAuthError("");
        setTenantError("");
        setTenantState("ready");
      } catch (error) {
        if (!active) return;
        const message = mapFirebaseError(error);
        setAuthError(message);
        setTenantError(message);
        setTenantState("error");
      } finally {
        if (active) setAuthReady(true);
      }
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!tenantRetryTick || !authUser || activeClientId) return;
    let active = true;
    (async () => {
      try {
        const clientId = await ensureUserHasClient({
          displayName: authUser.displayName || undefined,
        });
        if (!active) return;
        setActiveClientId(clientId);
        setTenantError("");
      } catch (error) {
        if (!active) return;
        setTenantError(mapFirebaseError(error));
      }
    })();
    return () => { active = false; };
  }, [activeClientId, authUser, tenantRetryTick]);

  useEffect(() => {
    if (!activeProject) return;
    const baseMeta = readProjectBaseMetadata(activeProject.id);
    const patch: Partial<ProjectBaseMetadata> = {};
    if (!baseMeta.projectName.trim() && activeProject.name.trim()) patch.projectName = activeProject.name.trim();
    if (!baseMeta.location.trim() && activeProject.location.trim()) patch.location = activeProject.location.trim();
    if (!baseMeta.currency) patch.currency = "PEN";
    if (!Object.keys(patch).length) return;
    writeProjectBaseMetadata(patch, activeProject.id);
  }, [activeProject]);

  useEffect(() => {
    if (bootstrappedRef.current) return;
    bootstrappedRef.current = true;
    const existing = normalizeProjectRecords(readStorage<ProjectRecord[]>("app.projects", [], isProjectRecordArray));
    if (existing.length) {
      if (!activeProjectId || !existing.some((project) => project.id === activeProjectId)) {
        setActiveProjectId(existing[0].id);
      }
      return;
    }
    if (readStorage<boolean>(LEGACY_MIGRATION_FLAG_KEY, false, (value): value is boolean => typeof value === "boolean")) return;
    if (!hasSavedProjectData()) {
      writeStorage(LEGACY_MIGRATION_FLAG_KEY, true);
      return;
    }
    const migratedName = readStorage<string>(SHARED_PROJECT_NAME_KEY, "", isString).trim() || "Proyecto migrado";
    const migratedType = readStorage<string>("calc.ti", "", isString).trim();
    const migratedLocation = readStorage<string>(SHARED_PROJECT_LOCATION_KEY, "", isString).trim();
    const migrated = createProjectRecord({
      name: migratedName,
      type: migratedType,
      location: migratedLocation,
      tracks: {...DEFAULT_TRACKS},
      commercialStatus: "Propuesta",
    });
    migrateLegacyStorageToProject(migrated.id);
    setProjects([migrated]);
    setActiveProjectId(migrated.id);
    setRoute("workspace");
    writeStorage(LEGACY_MIGRATION_FLAG_KEY, true);
  }, [activeProjectId, setActiveProjectId, setProjects, setRoute]);

  useEffect(() => {
    if (!authUser) return;
    if (!activeProject && route === "workspace") setRoute("home");
  }, [activeProject, authUser, route, setRoute]);

  useEffect(() => {
    if (!authUser) return;
    if (route !== "workspace") return;
    if (clientAccess.canUseWorkspace) return;
    setRoute("home");
  }, [authUser, clientAccess.canUseWorkspace, route, setRoute]);

  useEffect(() => {
    if (!authReady) return;
    if (!forceLandingOnBootRef.current) {
      forceLandingOnBootRef.current = true;
      setAuthIntent(false);
      // Authenticated entry (including accepted invitations) opens the workspace dashboard.
      setRoute(authUser ? "home" : "landing");
      return;
    }

    if (!authUser) {
      if (route === "home" || route === "workspace") {
        setRoute("landing");
        setAuthIntent(false);
        return;
      }
      if (!authIntent && route !== "landing") setRoute("landing");
      return;
    }
    if (route === "auth") setRoute("home");
  }, [authIntent, authReady, authUser, route, setRoute]);

  useEffect(() => {
    let active = true;
    if (!authUser) { setSuperAdmin(false); return; }
    void isSuperAdmin(authUser).then((value) => { if (active) setSuperAdmin(value); });
    return () => { active = false; };
  }, [authUser]);

  useEffect(() => {
    if (route === "admin" && authReady && authUser && !superAdmin) setRoute("home");
  }, [authReady, authUser, route, setRoute, superAdmin]);

  useEffect(() => {
    if (!enabledTrackOrder.includes(workspaceTrack)) setWorkspaceTrack(enabledTrackOrder[0] || "diseno");
  }, [enabledTrackOrder, setWorkspaceTrack, workspaceTrack]);

  useEffect(() => {
    const updateOnlineState = () => {
      const isOnline = navigator.onLine;
      if (!isOnline) cloudHydratedRef.current = false;
      setOnline(isOnline);
      if (isOnline) setReconcileTick((value) => value + 1);
    };
    window.addEventListener("online", updateOnlineState);
    window.addEventListener("offline", updateOnlineState);
    return () => {
      window.removeEventListener("online", updateOnlineState);
      window.removeEventListener("offline", updateOnlineState);
    };
  }, []);

  useEffect(() => {
    const scanActiveProject = (shouldMarkDirty: boolean) => {
      setHasSavedData(workspaceProjectId ? hasSavedProjectData(workspaceProjectId) : false);
      setStorageTick((n) => n + 1);
      if (!workspaceProjectId) return;
      const fingerprint = getProjectSnapshotFingerprint(
        collectProjectSnapshot(workspaceProjectId, isDemoWorkspace ? "" : activeClientId)
      );
      const previous = projectFingerprintsRef.current.get(workspaceProjectId);
      projectFingerprintsRef.current.set(workspaceProjectId, fingerprint);
      if (isDemoWorkspace) return;
      if (!shouldMarkDirty) {
        setSyncTick((value) => value + 1);
        return;
      }
      if (
        suppressedDirtyProjectIdsRef.current.has(workspaceProjectId)
        || previous === undefined
        || previous === fingerprint
      ) return;
      markProjectDirty(workspaceProjectId, nowIso());
      setSyncTick((value) => value + 1);
    };
    const scheduleScan = (event: Event) => {
      if (event.type === PROJECT_STORAGE_EVENT) {
        storageScanShouldMarkDirtyRef.current = true;
      }
      if (storageScanQueuedRef.current) return;
      storageScanQueuedRef.current = true;
      queueMicrotask(() => {
        storageScanQueuedRef.current = false;
        const shouldMarkDirty = storageScanShouldMarkDirtyRef.current;
        storageScanShouldMarkDirtyRef.current = false;
        scanActiveProject(shouldMarkDirty);
      });
    };
    scanActiveProject(false);
    window.addEventListener(PROJECT_STORAGE_EVENT, scheduleScan);
    window.addEventListener("storage", scheduleScan);
    return () => {
      window.removeEventListener(PROJECT_STORAGE_EVENT, scheduleScan);
      window.removeEventListener("storage", scheduleScan);
    };
  }, [activeClientId, isDemoWorkspace, workspaceProjectId]);

  useEffect(() => {
    if (!activeProjectId) return;
    const baseMeta = readProjectBaseMetadata(activeProjectId);
    const nextName = baseMeta.projectName.trim();
    const nextLocation = baseMeta.location.trim();
    if (!nextName && !nextLocation) return;
    setProjects((prev) => {
      const base = normalizeProjectRecords(prev);
      let changed = false;
      const next = base.map((project) => {
        if (project.id !== activeProjectId) return project;
        const resolvedName = nextName || project.name;
        const resolvedLocation = nextLocation || project.location;
        if (resolvedName === project.name && resolvedLocation === project.location) return project;
        changed = true;
        return {...project, name: resolvedName, location: resolvedLocation, updatedAt: nowIso()};
      });
      return changed ? next : prev;
    });
  }, [activeProjectId, setProjects, storageTick]);

  const reconcileCloudProjects = useCallback((): Promise<void> => {
    if (!authUser || !activeClientId) return Promise.resolve();
    const uid = authUser.uid;
    const clientId = activeClientId;
    const sessionKey = `${uid}:${clientId}`;
    if (reconcilePromiseRef.current?.sessionKey === sessionKey) {
      reconcilePromiseRef.current.rerun = true;
      return reconcilePromiseRef.current.promise;
    }
    const isCurrentSession = () => (
      authContextRef.current.uid === uid
      && authContextRef.current.clientId === clientId
    );

    const task = (async () => {
      try {
        const projectsAtImportStart = normalizeProjectRecords(
          readStorage<ProjectRecord[]>("app.projects", [], isProjectRecordArray)
        );
        await importLocalProjectsOnce({
          uid,
          clientId,
          projects: projectsAtImportStart.filter((project) => (
            decideMissingRemoteProject(readProjectSyncState(project.id)) === "upload"
          )),
          readBaseMetaByProjectId: (projectId) => readProjectBaseMetadata(projectId),
          readSnapshotByProjectId: (projectId, snapshotClientId) => (
            collectProjectSnapshot(projectId, snapshotClientId)
          ),
        });
        if (!isCurrentSession()) return;

        const serverListStartedAt = nowIso();
        const cloudEntries = await listProjectSyncEntriesByClient(clientId);
        if (!isCurrentSession()) return;

        // Firebase reads may take long enough for a project to be created, edited, archived, or
        // deleted locally. Merge against the latest durable list, never the pre-request snapshot.
        const localProjects = normalizeProjectRecords(
          readStorage<ProjectRecord[]>("app.projects", [], isProjectRecordArray)
        );
        const deletedProjectIds = readDeletedProjectIds();
        const mergedProjects = new Map(
          localProjects
            .filter((project) => !deletedProjectIds.has(project.id))
            .map((project) => [project.id, project])
        );
        const remoteProjectIds = new Set(cloudEntries.map((entry) => entry.projectId));
        // Pass 1 decides from parent-document metadata only and queues the projects that actually
        // need tool data. Pass 2 fetches. Home therefore paints before any subcollection read.
        const hydrateQueue: {
          projectId: string;
          hydration: ProjectHydrationSnapshot;
          revision: number;
          localRevision: number;
        }[] = [];

        cloudEntries.forEach((entry) => {
          if (entry.kind === "deleted") {
            const localSync = readProjectSyncState(entry.projectId);
            if (localSync.dirty || localSync.conflict) {
              markProjectSyncConflict(entry.projectId, {
                kind: "remote-deleted",
                remoteRevision: entry.revision,
                detectedAt: nowIso(),
              });
              return;
            }
            if (mergedProjects.has(entry.projectId)) {
              clearProjectStorage(entry.projectId);
              clearProjectSyncState(entry.projectId);
              projectFingerprintsRef.current.delete(entry.projectId);
              mergedProjects.delete(entry.projectId);
            }
            return;
          }

          const { project, baseMeta, revision } = entry.hydration;
          if (deletedProjectIds.has(project.id)) return;
          remoteProjectIds.add(project.id);
          const localProject = mergedProjects.get(project.id);
          const localSync = readProjectSyncState(project.id);
          const localUpdatedAt = readStorage<string>(
            PROJECT_SNAPSHOT_UPDATED_AT_KEY,
            localSync.updatedAt,
            isString,
            project.id
          );

          const remote = getRemoteSnapshotDescriptor(entry.hydration);
          if (!remote) {
            if (!localSync.dirty && !localSync.conflict && revision >= localSync.cloudRevision) {
              writeProjectBaseMetadata(baseMeta, project.id);
              markProjectHydrated(project.id, revision, project.updatedAt);
              rememberProjectFingerprint(project.id);
              mergedProjects.set(project.id, project);
            } else if (!localProject) {
              mergedProjects.set(project.id, project);
            }
            return;
          }

          const localSnapshot = {
            ...collectProjectSnapshot(project.id, clientId),
            revision: localSync.cloudRevision,
            updatedAt: localSync.updatedAt || localUpdatedAt,
          };
          const decision = decideRemoteSnapshotHydrationByFingerprint({
            localFingerprint: getProjectSnapshotFingerprint(localSnapshot),
            remoteFingerprint: remote.fingerprint,
            remoteRevision: remote.revision,
            remoteUpdatedAt: remote.updatedAt,
            localDirty: localSync.dirty,
            localCloudRevision: localSync.cloudRevision,
            localUpdatedAt,
            hasLocalData: Boolean(localProject) || hasSavedProjectData(project.id),
          });

          if (decision === "hydrate") {
            // Show the card now; its tool data and metrics arrive in pass 2.
            hydrateQueue.push({ projectId: project.id, hydration: entry.hydration, revision, localRevision: localSync.localRevision });
            mergedProjects.set(project.id, project);
          } else if (decision === "same") {
            markProjectHydrated(project.id, revision, remote.updatedAt);
            projectFingerprintsRef.current.set(project.id, getProjectSnapshotFingerprint(localSnapshot));
            mergedProjects.set(project.id, project);
          } else if (decision === "conflict") {
            markProjectSyncConflict(project.id, {
              kind: "revision",
              remoteRevision: revision,
              detectedAt: nowIso(),
            });
          }
        });

        mergedProjects.forEach((project) => {
          if (remoteProjectIds.has(project.id)) return;
          const localSync = readProjectSyncState(project.id);
          // A save confirmed after this list started may be absent from its result.
          if (savingProjectIdsRef.current.has(project.id)
            || (localSync.cloudUpdatedAt && localSync.cloudUpdatedAt >= serverListStartedAt)) return;
          const decision = decideMissingRemoteProject(localSync);
          if (decision === "remove") {
            clearProjectStorage(project.id);
            clearProjectSyncState(project.id);
            projectFingerprintsRef.current.delete(project.id);
            mergedProjects.delete(project.id);
          } else if (decision === "conflict") {
            markProjectSyncConflict(project.id, {
              kind: "remote-deleted",
              remoteRevision: 0,
              detectedAt: nowIso(),
            });
          } else if (!localSync.dirty) {
            markProjectDirty(project.id, project.updatedAt || nowIso());
            rememberProjectFingerprint(project.id);
          }
        });

        const nextProjects = normalizeProjectRecords(Array.from(mergedProjects.values()));
        setProjects(nextProjects);
        setActiveProjectId((currentProjectId) => (
          nextProjects.some((project) => project.id === currentProjectId)
            ? currentProjectId
            : nextProjects[0]?.id || ""
        ));

        // Pass 2. Applying a snapshot stays synchronous and suppresses dirty events per project,
        // so concurrent hydrations cannot make one another look like user edits.
        const applyRemoteSnapshot = (
          projectId: string,
          revision: number,
          snapshot: ProjectSnapshot
        ) => {
          replaceProjectStorageFromSnapshot(projectId, snapshot);
          markProjectHydrated(projectId, revision, snapshot.updatedAt);
        };

        let queueCursor = 0;
        const drainHydrationQueue = async () => {
          while (queueCursor < hydrateQueue.length) {
            const item = hydrateQueue[queueCursor];
            queueCursor += 1;
            if (!isCurrentSession()) return;
            try {
              const snapshot = await fetchProjectSnapshotByClient(
                activeClientId,
                item.projectId,
                item.hydration
              );
              if (!isCurrentSession()) return;
              const currentSync = readProjectSyncState(item.projectId);
              if (
                currentSync.dirty || currentSync.conflict
                || currentSync.localRevision !== item.localRevision
                || currentSync.cloudRevision > item.revision
                || readDeletedProjectIds().has(item.projectId)
              ) continue;
              if (!snapshot) {
                markProjectSyncError(
                  item.projectId,
                  "No se pudo reconstruir la copia en la nube. Se conservo la copia local."
                );
                continue;
              }
              applyRemoteSnapshot(item.projectId, item.revision, snapshot);
            } catch (error) {
              if (!isCurrentSession()) return;
              console.warn("[client-projects] tool hydration failed", error);
              markProjectSyncError(
                item.projectId,
                "No se pudieron descargar los datos del proyecto. Reintenta cuando haya conexion."
              );
            }
          }
        };
        await Promise.all(
          Array.from({ length: Math.min(4, hydrateQueue.length) }, drainHydrationQueue)
        );
        if (!isCurrentSession()) return;

        // Only now may the debounced writer run: before the queue drains it would see a
        // mid-hydration project as dirty and push its empty local snapshot over good cloud data.
        cloudHydratedRef.current = true;
        setReconcileError("");
        reconcileRetryAttemptRef.current = 0;
        if (reconcileRetryTimerRef.current !== null) {
          window.clearTimeout(reconcileRetryTimerRef.current);
          reconcileRetryTimerRef.current = null;
        }
        setSyncTick((value) => value + 1);
      } catch (error) {
        if (!isCurrentSession()) return;
        cloudHydratedRef.current = false;
        const kind = classifyProjectSyncError(error);
        if (kind === "transient") {
          const delay = getProjectSyncRetryDelay(reconcileRetryAttemptRef.current);
          reconcileRetryAttemptRef.current += 1;
          if (reconcileRetryTimerRef.current !== null) {
            window.clearTimeout(reconcileRetryTimerRef.current);
          }
          reconcileRetryTimerRef.current = window.setTimeout(() => {
            reconcileRetryTimerRef.current = null;
            setReconcileTick((value) => value + 1);
          }, delay);
          console.info("[client-projects] reconcile retry scheduled", { delay });
        } else {
          setReconcileError(
            error instanceof Error
              ? error.message
              : "No se pudo reconciliar el proyecto con la nube."
          );
          console.warn("[client-projects] reconcile failed", error);
        }
      }
    })();

    reconcilePromiseRef.current = { sessionKey, promise: task, rerun: false };
    void task.finally(() => {
      if (reconcilePromiseRef.current?.promise !== task) return;
      const rerun = reconcilePromiseRef.current.rerun;
      reconcilePromiseRef.current = null;
      if (rerun && isCurrentSession()) {
        cloudHydratedRef.current = false;
        setReconcileTick((value) => value + 1);
      }
    });
    return task;
  }, [
    activeClientId,
    authUser,
    readDeletedProjectIds,
    rememberProjectFingerprint,
    replaceProjectStorageFromSnapshot,
    setActiveProjectId,
    setProjects,
  ]);

  useEffect(() => {
    void reconcileCloudProjects();
  }, [reconcileCloudProjects, reconcileTick]);

  useEffect(() => {
    if (!authUser || !activeClientId) return;
    return subscribeToProjectChanges(activeClientId, () => {
      cloudHydratedRef.current = false;
      setReconcileTick((value) => value + 1);
    }, (error) => {
      console.warn("[client-projects] subscription failed", error);
      setReconcileError(error.message);
    });
  }, [activeClientId, authUser]);

  useEffect(() => {
    if (!authUser || !activeClientId) return;
    const requestVisibleReconcile = () => {
      if (!navigator.onLine || document.visibilityState !== "visible") return;
      cloudHydratedRef.current = false;
      setReconcileTick((value) => value + 1);
    };
    window.addEventListener("focus", requestVisibleReconcile);
    document.addEventListener("visibilitychange", requestVisibleReconcile);
    return () => {
      window.removeEventListener("focus", requestVisibleReconcile);
      document.removeEventListener("visibilitychange", requestVisibleReconcile);
    };
  }, [activeClientId, authUser]);

  useEffect(() => () => {
    if (reconcileRetryTimerRef.current !== null) {
      window.clearTimeout(reconcileRetryTimerRef.current);
    }
    retryTimersRef.current.forEach((timer) => window.clearTimeout(timer));
    retryTimersRef.current.clear();
  }, []);

  useEffect(() => {
    if (!authUser || !activeClientId) return;
    let cancelled = false;
    (async () => {
      try {
        const client = await getClientById(activeClientId);
        if (cancelled) return;
        const billing = client?.billing || null;
        setClientBilling(billing);
        setClientAccess(resolveClientAccess(billing));
      } catch (error) {
        if (cancelled) return;
        console.warn("[billing] refresh failed", error);
        setClientBilling(null);
        setClientAccess(resolveClientAccess(null));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [activeClientId, authUser, billingRefreshTick]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    // Runs once on boot: the marker only matters for the redirect that carried it.
    const marker = readCheckoutReturn(window.location.search);
    if (!marker) return;
    window.history.replaceState(window.history.state, "", stripCheckoutReturn(window.location.href));
    if (marker === "cancel") setCheckoutReturn(null);
  }, []);

  useEffect(() => {
    if (checkoutReturn !== "success" || !authUser || !activeClientId) return;
    if (!shouldKeepConfirmingCheckout(clientAccess, checkoutConfirmAttemptsRef.current)) {
      setCheckoutReturn(null);
      return;
    }
    // The webhook can land a few seconds after the redirect: re-read billing until active.
    const timer = window.setTimeout(() => {
      checkoutConfirmAttemptsRef.current += 1;
      setBillingRefreshTick((n) => n + 1);
    }, CHECKOUT_CONFIRM_INTERVAL_MS);
    return () => window.clearTimeout(timer);
  }, [activeClientId, authUser, checkoutReturn, clientAccess]);

  const clearScheduledProjectRetry = useCallback((projectId: string) => {
    const timer = retryTimersRef.current.get(projectId);
    if (timer !== undefined) window.clearTimeout(timer);
    retryTimersRef.current.delete(projectId);
    retryAttemptsRef.current.delete(projectId);
    setRetryingProjectIds((current) => {
      if (!current.has(projectId)) return current;
      const next = new Set(current);
      next.delete(projectId);
      return next;
    });
  }, []);

  const scheduleProjectRetry = useCallback((projectId: string) => {
    if (retryTimersRef.current.has(projectId)) return;
    const attempt = retryAttemptsRef.current.get(projectId) || 0;
    const delay = getProjectSyncRetryDelay(attempt);
    retryAttemptsRef.current.set(projectId, attempt + 1);
    setRetryingProjectIds((current) => new Set(current).add(projectId));
    const timer = window.setTimeout(() => {
      retryTimersRef.current.delete(projectId);
      setRetryingProjectIds((current) => {
        const next = new Set(current);
        next.delete(projectId);
        return next;
      });
      retryProjectSyncRef.current(projectId);
    }, delay);
    retryTimersRef.current.set(projectId, timer);
  }, []);

  const syncProjectToCloud = useCallback(async (project: ProjectRecord) => {
    if (!authUser || !activeClientId || !navigator.onLine || !cloudHydratedRef.current) return;
    if (savingProjectIdsRef.current.has(project.id)) return;

    const confirmedCommitRef: {
      current: {
        attemptedLocalRevision: number;
        revision: number;
        updatedAt: string;
      } | null;
    } = { current: null };
    try {
      await withProjectSyncLease(activeClientId, project.id, async (guard) => {
        guard.assertOwner();
        const syncState = readProjectSyncState(project.id);
        if (
          !syncState.dirty
          || syncState.lastError
          || syncState.conflict
          || !navigator.onLine
          || !cloudHydratedRef.current
        ) return;

        const latestProject = normalizeProjectRecords(
          readStorage<ProjectRecord[]>("app.projects", [], isProjectRecordArray)
        ).find((candidate) => candidate.id === project.id) || project;
        savingProjectIdsRef.current.add(project.id);
        setSavingProjectIds(new Set(savingProjectIdsRef.current));
        setRetryingProjectIds((current) => {
          if (!current.has(project.id)) return current;
          const next = new Set(current);
          next.delete(project.id);
          return next;
        });
        const snapshot = {
          ...collectProjectSnapshot(project.id, activeClientId),
          revision: syncState.cloudRevision,
          updatedAt: syncState.updatedAt || latestProject.updatedAt,
        };

        try {
          guard.assertOwner();
          const commit = await upsertProjectByClient(
            activeClientId,
            latestProject,
            readProjectBaseMetadata(project.id),
            authUser.uid,
            snapshot,
            syncState.cloudRevision
          );
          confirmedCommitRef.current = {
            attemptedLocalRevision: syncState.localRevision,
            revision: commit.revision,
            updatedAt: commit.updatedAt,
          };
          guard.assertOwner();
          markProjectCloudSaved(
            project.id,
            syncState.localRevision,
            commit.revision,
            commit.updatedAt
          );
          rememberProjectFingerprint(project.id);
          clearScheduledProjectRetry(project.id);
        } catch (error) {
          const kind = error instanceof ProjectRevisionConflictError
            ? "conflict"
            : classifyProjectSyncError(error);
          if (kind === "conflict") {
            let remoteEntry: ProjectSyncEntry | null = null;
            try {
              remoteEntry = await getProjectSyncEntryByClient(activeClientId, project.id);
            } catch {
              // The transaction already returned the authoritative remote revision.
            }
            markProjectSyncConflict(project.id, {
              kind: remoteEntry?.kind === "deleted" ? "remote-deleted" : "revision",
              remoteRevision: remoteEntry?.revision
                ?? (error instanceof ProjectRevisionConflictError ? error.remoteRevision : syncState.cloudRevision),
              detectedAt: nowIso(),
            });
            clearScheduledProjectRetry(project.id);
          } else if (kind === "transient") {
            clearProjectSyncError(project.id);
            scheduleProjectRetry(project.id);
          } else {
            const message = error instanceof Error
              ? error.message
              : "No se pudo guardar en la nube.";
            markProjectSyncError(project.id, message);
            clearScheduledProjectRetry(project.id);
            console.warn("[client-projects] sync failed", error);
          }
        } finally {
          savingProjectIdsRef.current.delete(project.id);
          setSavingProjectIds(new Set(savingProjectIdsRef.current));
          setSyncTick((value) => value + 1);
        }
      });
    } catch (error) {
      const confirmedCommit = confirmedCommitRef.current;
      if (error instanceof ProjectSyncLeaseLostError && confirmedCommit) {
        // The Firestore transaction is already authoritative. Do not retry it with the old
        // expected revision merely because this tab was suspended and lost the fallback lease.
        markProjectCloudSaved(
          project.id,
          confirmedCommit.attemptedLocalRevision,
          confirmedCommit.revision,
          confirmedCommit.updatedAt
        );
        rememberProjectFingerprint(project.id);
        clearScheduledProjectRetry(project.id);
        cloudHydratedRef.current = false;
        setReconcileTick((value) => value + 1);
      } else if (classifyProjectSyncError(error) === "transient") {
        scheduleProjectRetry(project.id);
      } else {
        const message = error instanceof Error
          ? error.message
          : "No se pudo coordinar el guardado entre pestañas.";
        markProjectSyncError(project.id, message);
        console.warn("[client-projects] sync lease failed", error);
      }
      setSyncTick((value) => value + 1);
    }
  }, [
    activeClientId,
    authUser,
    clearScheduledProjectRetry,
    rememberProjectFingerprint,
    scheduleProjectRetry,
  ]);

  retryProjectSyncRef.current = (projectId) => {
    const latestProject = normalizeProjectRecords(
      readStorage<ProjectRecord[]>("app.projects", [], isProjectRecordArray)
    ).find((candidate) => candidate.id === projectId);
    if (latestProject) void syncProjectToCloud(latestProject);
  };

  const flushDirtyProjects = useCallback(() => {
    if (!authUser || !activeClientId || !cloudHydratedRef.current || !navigator.onLine) return;
    normalizedProjects.forEach((project) => {
      const syncState = readProjectSyncState(project.id);
      if (
        syncState.dirty
        && !syncState.lastError
        && !syncState.conflict
        && !savingProjectIdsRef.current.has(project.id)
        && !retryTimersRef.current.has(project.id)
      ) {
        void syncProjectToCloud(project);
      }
    });
  }, [activeClientId, authUser, normalizedProjects, syncProjectToCloud]);

  useEffect(() => {
    if (!online) return;
    const timer = window.setTimeout(flushDirtyProjects, 800);
    return () => window.clearTimeout(timer);
  }, [flushDirtyProjects, online, syncTick]);

  useEffect(() => {
    const flushWhenHidden = () => {
      if (document.visibilityState === "hidden") flushDirtyProjects();
    };
    document.addEventListener("visibilitychange", flushWhenHidden);
    window.addEventListener("pagehide", flushDirtyProjects);
    return () => {
      document.removeEventListener("visibilitychange", flushWhenHidden);
      window.removeEventListener("pagehide", flushDirtyProjects);
    };
  }, [flushDirtyProjects]);

  const activeProjectSyncState = readProjectSyncState(activeProjectId);
  const activeSaveState: { status: ProjectSaveStatus; label: string; detail: string } = (() => {
    if (isDemoWorkspace) {
      return {
        status: "saved_local",
        label: "Proyecto demo",
        detail: "Esta demo permanece aislada y no se sincroniza con tu cuenta.",
      };
    }
    if (activeProjectSyncState.conflict) {
      return {
        status: "conflict",
        label: activeProjectSyncState.conflict.kind === "remote-deleted"
          ? "Eliminado en otro dispositivo"
          : "Conflicto de versiones",
        detail: activeProjectSyncState.conflict.kind === "remote-deleted"
          ? "Tu copia local está protegida. Puedes conservarla como un proyecto nuevo."
          : "Tu copia local está protegida. Elige usar la nube, conservar ambas o sustituir la nube por tu versión.",
      };
    }
    if (savingProjectIds.has(activeProjectId)) {
      return { status: "saving", label: "Guardando...", detail: "Enviando cambios a la nube." };
    }
    if (retryingProjectIds.has(activeProjectId)) {
      return {
        status: "retrying",
        label: "Reintentando...",
        detail: "La copia local está segura; volveremos a intentar el guardado automáticamente.",
      };
    }
    if (activeProjectSyncState.lastError) {
      return { status: "error", label: "Error al guardar", detail: activeProjectSyncState.lastError };
    }
    if (authUser && activeClientId && reconcileError) {
      return { status: "error", label: "Error de sincronización", detail: reconcileError };
    }
    if (authUser && activeClientId && !online) {
      return { status: "offline", label: "Sin conexion", detail: "Los cambios estan guardados en este dispositivo." };
    }
    if (authUser && activeClientId && !activeProjectSyncState.dirty && activeProjectSyncState.cloudUpdatedAt) {
      return { status: "saved_cloud", label: "Guardado en la nube", detail: "La nube tiene la ultima version." };
    }
    return { status: "saved_local", label: "Guardado local", detail: "Los cambios estan seguros en este dispositivo." };
  })();

  const retryActiveProjectSave = useCallback(() => {
    if (!activeProjectId || isDemoWorkspace) return;
    clearProjectSyncError(activeProjectId);
    if (reconcileError) {
      setReconcileError("");
      cloudHydratedRef.current = false;
      setReconcileTick((value) => value + 1);
    }
    setSyncTick((value) => value + 1);
  }, [activeProjectId, isDemoWorkspace, reconcileError]);

  const applyResolvedRemoteEntry = useCallback((
    projectId: string,
    entry: ProjectSyncEntry | null,
    resolution: "use-cloud" | "keep-local-copy"
  ) => {
    const currentProjects = normalizeProjectRecords(
      readStorage<ProjectRecord[]>("app.projects", [], isProjectRecordArray)
    );

    if (!entry || entry.kind === "deleted") {
      clearProjectStorage(projectId);
      clearProjectSyncState(projectId);
      projectFingerprintsRef.current.delete(projectId);
      markProjectDeletedLocally(projectId);
      const nextProjects = currentProjects.filter((project) => project.id !== projectId);
      setProjects(nextProjects);
      if (activeProjectIdRef.current === projectId) {
        setActiveProjectId(nextProjects[0]?.id || "");
        setRoute("home");
      }
      setProjectResetToken((value) => value + 1);
      setSyncTick((value) => value + 1);
      return;
    }

    const { project, baseMeta, snapshot, revision } = entry.hydration;
    if (snapshot) {
      replaceProjectStorageFromSnapshot(projectId, snapshot);
    } else {
      suppressedDirtyProjectIdsRef.current.add(projectId);
      try {
        clearProjectStorage(projectId);
        writeProjectBaseMetadata(baseMeta, projectId);
        rememberProjectFingerprint(projectId);
      } finally {
        suppressedDirtyProjectIdsRef.current.delete(projectId);
      }
      if (activeProjectIdRef.current === projectId) {
        setProjectResetToken((value) => value + 1);
      }
    }
    resolveProjectSyncConflict(projectId, resolution, {
      revision,
      updatedAt: snapshot?.updatedAt || project.updatedAt,
    });
    // The next local edit must be compared with the loaded cloud copy, not the
    // discarded local fingerprint, so it starts a normal save at this revision.
    rememberProjectFingerprint(projectId);
    const byId = new Map(currentProjects.map((item) => [item.id, item]));
    byId.set(projectId, project);
    setProjects(normalizeProjectRecords(Array.from(byId.values())));
    setSyncTick((value) => value + 1);
  }, [
    markProjectDeletedLocally,
    rememberProjectFingerprint,
    replaceProjectStorageFromSnapshot,
    setActiveProjectId,
    setProjects,
    setRoute,
  ]);

  const resolveActiveConflictWithCloud = useCallback(async () => {
    const projectId = activeProjectIdRef.current;
    const uid = authContextRef.current.uid;
    if (!projectId || !activeClientId || savingProjectIdsRef.current.has(projectId)) return;
    const conflictKind = readProjectSyncState(projectId).conflict?.kind;
    const accepted = window.confirm(
      conflictKind === "remote-deleted"
        ? "Este proyecto fue eliminado en otro dispositivo. Al usar la nube se eliminará esta copia local. ¿Deseas continuar?"
        : "Se reemplazará la copia local por la versión de la nube. ¿Deseas continuar?"
    );
    if (!accepted) return;
    const confirmedLocalRevision = readProjectSyncState(projectId).localRevision;
    savingProjectIdsRef.current.add(projectId);
    setSavingProjectIds(new Set(savingProjectIdsRef.current));
    let resolutionApplied = false;
    try {
      await withProjectSyncLease(activeClientId, projectId, async (guard) => {
        const entry = await readConflictCloudEntry(
          { getProjectSyncEntryByClient, fetchProjectSnapshotByClient }, activeClientId, projectId
        );
        guard.assertOwner();
        if (authContextRef.current.uid !== uid || authContextRef.current.clientId !== activeClientId || activeProjectIdRef.current !== projectId) {
          throw new Error("Cambió la sesión o el proyecto. Abre el proyecto y confirma nuevamente.");
        }
        if (readProjectSyncState(projectId).localRevision !== confirmedLocalRevision) {
          throw new Error(
            "La copia local cambió mientras se cargaba la nube. Revísala y confirma nuevamente."
          );
        }
        applyResolvedRemoteEntry(projectId, entry, "use-cloud");
        resolutionApplied = true;
      });
      clearScheduledProjectRetry(projectId);
      // Reopen the global save gate through reconciliation if a previous list/read
      // error left it closed. Do not mark all projects hydrated from this one read.
      setReconcileTick((value) => value + 1);
    } catch (error) {
      if (error instanceof ProjectSyncLeaseLostError && resolutionApplied) {
        cloudHydratedRef.current = false;
        setReconcileTick((value) => value + 1);
        return;
      }
      const message = error instanceof Error
        ? error.message
        : "No se pudo cargar la copia de la nube.";
      markProjectSyncError(projectId, message);
      window.alert(message);
    } finally {
      savingProjectIdsRef.current.delete(projectId);
      setSavingProjectIds(new Set(savingProjectIdsRef.current));
      setSyncTick((value) => value + 1);
    }
  }, [activeClientId, applyResolvedRemoteEntry, clearScheduledProjectRetry]);

  const replaceActiveConflictWithLocal = useCallback(async () => {
    const projectId = activeProjectIdRef.current;
    const uid = authUser?.uid;
    const clientId = activeClientId;
    if (!projectId || !uid || !clientId || savingProjectIdsRef.current.has(projectId)) return;
    const syncState = readProjectSyncState(projectId);
    const conflict = syncState.conflict;
    if (conflict?.kind !== "revision") return;
    if (!navigator.onLine) {
      window.alert("Conéctate a internet para sustituir la versión de la nube. Tu copia local está protegida.");
      return;
    }
    if (!window.confirm(
      "Se sustituirá la versión de la nube por tus datos locales en este mismo proyecto. Los demás navegadores recibirán tu versión. La versión anterior de la nube no podrá recuperarse con esta acción. ¿Deseas usar tu versión?"
    )) return;

    const isCurrentSession = () => authContextRef.current.uid === uid && authContextRef.current.clientId === clientId;
    savingProjectIdsRef.current.add(projectId);
    setSavingProjectIds(new Set(savingProjectIdsRef.current));
    const confirmedCommit: { current: { revision: number; updatedAt: string } | null } = { current: null };
    try {
      await withProjectSyncLease(clientId, projectId, async (guard) => {
        const commit = await replaceCloudWithLocal(
          { getProjectSyncEntryByClient, upsertProjectByClient },
          {
            uid, clientId, projectId,
            expectedRemoteRevision: conflict.remoteRevision,
            assertCurrent: () => {
              guard.assertOwner();
              if (!isCurrentSession() || activeProjectIdRef.current !== projectId) {
                throw new Error("Cambió la sesión o el proyecto. Abre el proyecto y confirma nuevamente.");
              }
              if (readProjectSyncState(projectId).localRevision !== syncState.localRevision) {
                throw new Error("Tu copia local cambió. Revísala y confirma nuevamente qué versión deseas usar.");
              }
            },
            readLocalCopy: () => {
              const project = normalizeProjectRecords(
                readStorage<ProjectRecord[]>("app.projects", [], isProjectRecordArray)
              ).find((item) => item.id === projectId);
              if (!project) throw new Error("La copia local ya no está disponible.");
              return { project, snapshot: collectProjectSnapshot(projectId, clientId) };
            },
          }
        );
        confirmedCommit.current = commit;
        if (!isCurrentSession()) return;
        markLocalConflictCloudSaved(projectId, syncState.localRevision, commit.revision, commit.updatedAt);
        rememberProjectFingerprint(projectId);
        guard.assertOwner();
      });
      clearScheduledProjectRetry(projectId);
      if (isCurrentSession()) setReconcileTick((value) => value + 1);
    } catch (error) {
      if (!isCurrentSession()) return;
      if (error instanceof ProjectSyncLeaseLostError && confirmedCommit.current) {
        const commit = confirmedCommit.current;
        markLocalConflictCloudSaved(projectId, syncState.localRevision, commit.revision, commit.updatedAt);
        cloudHydratedRef.current = false;
        setReconcileTick((value) => value + 1);
        return;
      }
      if (error instanceof ProjectRevisionConflictError) {
        // Preserve the transaction's authoritative revision even if the follow-up read fails.
        let remoteEntry: ProjectSyncEntry | null | undefined;
        try { remoteEntry = await getProjectSyncEntryByClient(clientId, projectId); }
        catch { /* Keep the revision conflict when connectivity prevents a fresh read. */ }
        if (!isCurrentSession()) return;
        markProjectSyncConflict(projectId, {
          kind: remoteEntry === null || remoteEntry?.kind === "deleted" ? "remote-deleted" : "revision",
          remoteRevision: remoteEntry?.revision ?? error.remoteRevision,
          detectedAt: nowIso(),
        });
        window.alert("La nube cambió o el proyecto fue eliminado. Tu copia local se conserva. Revisa el conflicto y confirma nuevamente.");
      } else {
        const message = error instanceof Error ? error.message : "No se pudo guardar tu versión en la nube.";
        markProjectSyncError(projectId, message);
        window.alert(message);
      }
    } finally {
      savingProjectIdsRef.current.delete(projectId);
      setSavingProjectIds(new Set(savingProjectIdsRef.current));
      setSyncTick((value) => value + 1);
    }
  }, [activeClientId, authUser, clearScheduledProjectRetry, rememberProjectFingerprint]);

  const preserveActiveConflictCopy = useCallback(async () => {
    const projectId = activeProjectIdRef.current;
    if (!projectId || !activeClientId || savingProjectIdsRef.current.has(projectId)) return;
    const accepted = window.confirm(
      "Se creará un proyecto nuevo con tu copia local y luego se cargará el estado de la nube en el proyecto original. ¿Deseas continuar?"
    );
    if (!accepted) return;
    savingProjectIdsRef.current.add(projectId);
    setSavingProjectIds(new Set(savingProjectIdsRef.current));
    let resolutionApplied = false;
    try {
      await withProjectSyncLease(activeClientId, projectId, async (guard) => {
        const remoteEntry = await readConflictCloudEntry(
          { getProjectSyncEntryByClient, fetchProjectSnapshotByClient }, activeClientId, projectId
        );
        guard.assertOwner();

        // Capture after the remote read so every edit made while Firebase was responding is
        // included. From here to replacement there is no await, so the local copy is atomic.
        const sourceProject = normalizeProjectRecords(
          readStorage<ProjectRecord[]>("app.projects", [], isProjectRecordArray)
        ).find((project) => project.id === projectId);
        if (!sourceProject) throw new Error("La copia local ya no está disponible.");
        const localSnapshot = collectProjectSnapshot(projectId, activeClientId);
        const localProjectName = localSnapshot.baseMeta.projectName.trim() || sourceProject.name;
        const copy = createProjectRecord({
          name: `${localProjectName} (copia recuperada)`,
          type: sourceProject.type,
          location: sourceProject.location,
          tracks: sourceProject.tracks,
          archived: false,
          commercialStatus: sourceProject.commercialStatus,
        });
        const copySnapshot = retargetProjectSnapshotForCopy(
          localSnapshot,
          {
            projectId: copy.id,
            clientId: activeClientId,
            updatedAt: copy.updatedAt,
            projectName: copy.name,
          }
        );
        replaceProjectStorageFromSnapshot(copy.id, copySnapshot);
        markProjectDirty(copy.id, copy.updatedAt);
        rememberProjectFingerprint(copy.id);
        setProjects((current) => [
          copy,
          ...normalizeProjectRecords(current).filter((project) => project.id !== copy.id),
        ]);
        applyResolvedRemoteEntry(projectId, remoteEntry, "keep-local-copy");
        setActiveProjectId(copy.id);
        setRoute("workspace");
        resolutionApplied = true;
      });
      clearScheduledProjectRetry(projectId);
      setSyncTick((value) => value + 1);
    } catch (error) {
      if (error instanceof ProjectSyncLeaseLostError && resolutionApplied) {
        cloudHydratedRef.current = false;
        setReconcileTick((value) => value + 1);
        return;
      }
      const message = error instanceof Error
        ? error.message
        : "No se pudo conservar la copia local.";
      markProjectSyncError(projectId, message);
      window.alert(message);
    } finally {
      savingProjectIdsRef.current.delete(projectId);
      setSavingProjectIds(new Set(savingProjectIdsRef.current));
    }
  }, [
    activeClientId,
    applyResolvedRemoteEntry,
    clearScheduledProjectRetry,
    rememberProjectFingerprint,
    replaceProjectStorageFromSnapshot,
    setActiveProjectId,
    setProjects,
    setRoute,
  ]);

  useEffect(() => {
    document.body.style.background = "var(--ui-bg)";
    document.body.style.color = "var(--ui-text)";
  }, []);

  const tools = useMemo(() => {
    const checkedMap = new Map<string, boolean>();
    if (Array.isArray(storedTools)) {
      storedTools.forEach((entry) => {
        if (!entry || typeof entry !== "object") return;
        if (typeof entry.id !== "string" || typeof entry.checked !== "boolean") return;
        checkedMap.set(entry.id, entry.checked);
      });
    }
    return DEFAULT_TOOLS.map((tool) => ({
      ...tool,
      checked: checkedMap.get(tool.id) ?? tool.checked,
    }));
  }, [storedTools]);
  const activeTrackTools = useMemo(
    () => tools.filter((tool) => TRACK_TOOLS[workspaceTrack].includes(tool.id) && (workspaceProject?.tracks?.[getTrackForTool(tool.id)] ?? true)),
    [tools, workspaceProject, workspaceTrack]
  );
  const demoRenderedTools = useMemo(
    () => tools.filter((tool) => (
      (workspaceProject?.tracks?.[getTrackForTool(tool.id)] ?? true)
      && (tool.checked || tool.id === active)
    )),
    [active, tools, workspaceProject]
  );
  const projectsWithMetrics = useMemo(
    () => {
      void storageTick;
      return normalizedProjects.map((project) => ({
        project,
        baseMeta: readProjectBaseMetadata(project.id),
        metrics: computeDashboardMetrics(project),
        disenoGantt: calcDesignMiniGantt(project.id),
        obraGantt: calcObraMiniGantt(project.id),
      }));
    },
    [normalizedProjects, storageTick]
  );
  const totalsByTrack = useMemo(() => {
    const seed: Record<TrackId, Record<TrackState, number>> = {
      diseno: {"No iniciado": 0, "En curso": 0, "Completado": 0},
      construccion: {"No iniciado": 0, "En curso": 0, "Completado": 0},
      seguimiento: {"No iniciado": 0, "En curso": 0, "Completado": 0},
    };
    projectsWithMetrics.forEach(({project, metrics}) => {
      TRACK_DEFAULT_ORDER.forEach((track) => {
        if (!project.tracks[track]) return;
        seed[track][metrics.states[track]] += 1;
      });
    });
    return seed;
  }, [projectsWithMetrics]);

  const toggleCheck=(id: string)=>setStoredTools((prev)=>{
    const base = Array.isArray(prev) ? prev : DEFAULT_TOOL_STATES;
    return DEFAULT_TOOLS.map((tool) => {
      const current = base.find((entry) => entry?.id === tool.id);
      const checked = typeof current?.checked === "boolean" ? current.checked : tool.checked;
      return {id: tool.id, checked: tool.id === id ? !checked : checked};
    });
  });

  const hydrateDemoWorkspace = (definition: DemoProjectDefinition) => {
    const scopeProjectId = getDemoStorageProjectId(definition.id, definition.version);
    const snapshot = createDemoSessionSnapshot(definition);
    const firstStep = definition.tourSteps[0];
    clearProjectStorage(scopeProjectId);
    hydrateProjectSnapshot(scopeProjectId, snapshot);
    if (firstStep) {
      writeStorage(`app.active.${scopeProjectId}`, firstStep.toolId, scopeProjectId);
      writeStorage(`app.track.${scopeProjectId}`, firstStep.track, scopeProjectId);
    }
    projectFingerprintsRef.current.set(scopeProjectId, getProjectSnapshotFingerprint(snapshot));
    return { scopeProjectId, snapshot, firstStep };
  };

  const openDemo = (definition: DemoProjectDefinition) => {
    const { firstStep } = hydrateDemoWorkspace(definition);
    setActiveDemoId(definition.id);
    setProjectResetToken((value) => value + 1);
    setDemoTourRestartToken((value) => value + 1);
    setHasSavedData(true);
    setRoute("demo");
    trackLocalProductEvent({
      name: "demo_opened",
      payload: { demoId: definition.id, version: definition.version },
    });
    if (firstStep) {
      setWorkspaceTrack(firstStep.track);
      setActive(firstStep.toolId);
    }
  };

  const openLandingDemo = (landingDemoId: string) => {
    const demoId = LANDING_DEMO_IDS[landingDemoId] ?? DEMO_DEFINITIONS.find(d => d.id === landingDemoId)?.id;
    const definition = demoId ? getDemoDefinition(demoId) : undefined;
    if (!definition) return;
    if (authUser) {
      openDemo(definition);
      return;
    }
    setPendingDemoId(definition.id);
    setAuthIntent(true);
    setLandingSeen(true);
    setRoute("auth");
  };

  const resetActiveDemo = () => {
    if (!activeDemo) return;
    const shouldReset = window.confirm("Se restaurarán todos los datos originales de esta demo. ¿Deseas continuar?");
    if (!shouldReset) return;
    const { snapshot, scopeProjectId, firstStep } = hydrateDemoWorkspace(activeDemo);
    const selectedTools = snapshot.tools[`app.tools.${scopeProjectId}`];
    if (isValidToolStateArray(selectedTools)) setStoredTools(selectedTools);
    if (firstStep) {
      setWorkspaceTrack(firstStep.track);
      setActive(firstStep.toolId);
    }
    setProjectResetToken((value) => value + 1);
    setDemoTourRestartToken((value) => value + 1);
    setHasSavedData(true);
  };

  const activateDemoTourStep = (step: DemoTourStep) => {
    setWorkspaceTrack(step.track);
    setActive(step.toolId);
  };

  const trackDemoStepCompleted = (step: DemoTourStep, stepIndex: number) => {
    if (!activeDemo) return;
    trackLocalProductEvent({
      name: "demo_step_completed",
      toolId: step.toolId,
      payload: { demoId: activeDemo.id, stepId: step.id, stepNumber: stepIndex + 1 },
    });
  };

  const trackDemoCompleted = () => {
    if (!activeDemo) return;
    trackLocalProductEvent({
      name: "demo_completed",
      payload: { demoId: activeDemo.id, version: activeDemo.version },
    });
  };

  const duplicateActiveDemo = () => {
    if (!activeDemo) return;
    if (!activeClientId || !cloudHydratedRef.current) {
      window.alert("Tu cuenta todavía se está preparando. Espera unos segundos e inténtalo nuevamente.");
      return;
    }
    try {
      const demoScopeProjectId = getDemoStorageProjectId(activeDemo.id, activeDemo.version);
      const currentSnapshot = collectProjectSnapshot(demoScopeProjectId, "");
      const { project, snapshot } = createDemoDuplicate(
        activeDemo,
        activeClientId,
        new Date(),
        undefined,
        currentSnapshot,
      );
      clearProjectStorage(project.id);
      hydrateProjectSnapshot(project.id, snapshot);
      const firstStep = activeDemo.tourSteps[0];
      if (firstStep) {
        writeStorage(`app.active.${project.id}`, firstStep.toolId, project.id);
        writeStorage(`app.track.${project.id}`, firstStep.track, project.id);
      }
      setProjects((previous) => [project, ...normalizeProjectRecords(previous)]);
      setActiveProjectId(project.id);
      markProjectLocallyDirty(project.id);
      setActiveDemoId(null);
      setProjectResetToken((value) => value + 1);
      setRoute("workspace");
      trackLocalProductEvent({
        name: "demo_duplicated",
        projectId: project.id,
        payload: { demoId: activeDemo.id, version: activeDemo.version },
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "No se pudo duplicar la demo.";
      window.alert(message);
    }
  };

  const createProjectFromScratch = () => {
    setActiveDemoId(null);
    setRoute("home");
  };

  const returnToDemoGallery = () => {
    setActiveDemoId(null);
    setRoute("demos");
  };

  const runAuthAction = async (action: () => Promise<User>) => {
    setAuthBusy(true);
    setAuthError("");
    try {
      const user = await action();
      // displayName is a hint only: registerWithEmail calls updateProfile() after account
      // creation, so the ID token's name claim is still stale at this point.
      const clientId = await ensureUserHasClient({
        displayName: user.displayName || undefined,
      });
      setAuthUser(user);
      setActiveClientId(clientId);
      setTenantState("ready");
      setAuthIntent(false);
      setLandingSeen(true);
      const requestedDemo = pendingDemoId ? getDemoDefinition(pendingDemoId) : undefined;
      setPendingDemoId(null);
      if (requestedDemo) openDemo(requestedDemo);
      else setRoute("home");
    } catch (error) {
      setAuthError(mapFirebaseError(error));
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLoginWithEmail = async (email: string, password: string) => {
    await runAuthAction(async () => {
      return loginWithEmail(email, password);
    });
  };

  const handleRegisterWithEmail = async (input: { displayName: string; email: string; password: string }) => {
    await runAuthAction(async () => {
      return registerWithEmail(input);
    });
  };

  const handleLoginWithGoogle = async () => {
    await runAuthAction(async () => {
      return loginWithGoogle();
    });
  };

  const handleLogout = async () => {
    setAuthBusy(true);
    try {
      await logout();
      setAuthIntent(false);
      setRoute("landing");
      setLandingSeen(false);
      setProjects([]);
      setActiveProjectId("");
      setActiveDemoId(null);
      setPendingDemoId(null);
      setAuthError("");
    } catch (error) {
      setAuthError(mapFirebaseError(error));
    } finally {
      setAuthBusy(false);
    }
  };

  const handleStartCheckout = async (plan: ClientPlan) => {
    if (!authUser || !activeClientId) {
      window.alert("Inicia sesión para continuar con la suscripción.");
      return;
    }
    setCheckoutBusyPlan(plan);
    try {
      const baseUrl = window.location.origin;
      const successUrl = `${baseUrl}/?checkout=success`;
      const cancelUrl = `${baseUrl}/?checkout=cancel`;
      const idToken = await authUser.getIdToken();
      const checkout = await createCheckout({
        clientId: activeClientId,
        plan,
        idToken,
        email: authUser.email || undefined,
        successUrl,
        cancelUrl,
      });
      window.location.assign(checkout.url);
    } catch (error) {
      const message = error instanceof Error ? error.message : "No se pudo iniciar el checkout.";
      window.alert(message);
    } finally {
      setCheckoutBusyPlan(null);
    }
  };

  useEffect(() => {
    if (!activeTrackTools.length) return;
    if (activeTrackTools.some((tool) => tool.id === active)) return;
    setActive(activeTrackTools[0].id);
  }, [active, activeTrackTools, setActive]);

  const createProject = () => {
    const name = newProjectName.trim();
    if (!name) {
      window.alert("Ingresa al menos un nombre de proyecto.");
      return;
    }
    const tracks = {...newProjectTracks};
    if (!tracks.diseno && !tracks.construccion && !tracks.seguimiento) tracks.diseno = true;
    const created = createProjectRecord({
      name,
      type: newProjectType.trim(),
      location: newProjectLocation.trim(),
      tracks,
      commercialStatus: newProjectStatus,
    });
    writeProjectBaseMetadata(
      {
        client: newProjectClient.trim(),
        projectName: created.name,
        location: created.location,
        code: newProjectCode.trim(),
        currency: newProjectCurrency,
      },
      created.id
    );
    markProjectLocallyDirty(created.id);
    setProjects((prev) => [created, ...normalizeProjectRecords(prev)]);
    setActiveProjectId(created.id);
    setActiveDemoId(null);
    setRoute("workspace");
    setNewProjectName("");
    setNewProjectClient("");
    setNewProjectCode("");
    setNewProjectType("");
    setNewProjectLocation("");
    setNewProjectCurrency("PEN");
    setNewProjectStatus("Lead");
    setNewProjectTracks({...DEFAULT_TRACKS});
  };

  const updateProject = (projectId: string, patch: Partial<ProjectRecord>) => {
    setProjects((prev) => normalizeProjectRecords(prev).map((project) => {
      if (project.id !== projectId) return project;
      const updated: ProjectRecord = {
        ...project,
        ...patch,
        tracks: patch.tracks ? normalizeTracks(patch.tracks) : project.tracks,
        updatedAt: nowIso(),
      };
      return updated;
    }));
    const basePatch: Partial<ProjectBaseMetadata> = {};
    if (typeof patch.name === "string") basePatch.projectName = patch.name.trim();
    if (typeof patch.location === "string") basePatch.location = patch.location.trim();
    if (Object.keys(basePatch).length) writeProjectBaseMetadata(basePatch, projectId);
    markProjectLocallyDirty(projectId);
  };

  const handleEditProject = (project: ProjectRecord) => {
    const baseMeta = readProjectBaseMetadata(project.id);
    const name = window.prompt("Nombre del proyecto", baseMeta.projectName.trim() || project.name);
    if (name === null) return;
    const client = window.prompt("Cliente", baseMeta.client.trim());
    if (client === null) return;
    const code = window.prompt("Codigo interno", baseMeta.code.trim());
    if (code === null) return;
    const type = window.prompt("Tipo de proyecto", project.type);
    if (type === null) return;
    const location = window.prompt("Ubicación", baseMeta.location.trim() || project.location);
    if (location === null) return;
    const currency = window.prompt("Moneda (PEN, USD o MXN)", baseMeta.currency);
    if (currency === null) return;
    const status = window.prompt("Estado comercial (Lead, Propuesta, Negociacion, Ganado, Perdido)", project.commercialStatus);
    if (status === null) return;
    const commercialStatus = isValidCommercialStatus(status.trim()) ? status.trim() as CommercialStatus : project.commercialStatus;
    const normalizedCurrencyRaw = currency.trim().toUpperCase();
    const normalizedCurrency = isProjectCurrency(normalizedCurrencyRaw) ? normalizedCurrencyRaw : baseMeta.currency;
    updateProject(project.id, {name: name.trim() || project.name, type: type.trim(), location: location.trim(), commercialStatus});
    writeProjectBaseMetadata({client: client.trim(), code: code.trim(), currency: normalizedCurrency}, project.id);
  };

  const toggleArchiveProject = (project: ProjectRecord) => {
    updateProject(project.id, {archived: !project.archived});
  };

  const handleDeleteProject = async (project: ProjectRecord) => {
    const projectName = readProjectBaseMetadata(project.id).projectName.trim() || project.name;
    const shouldDelete = window.confirm(`Se eliminará el proyecto "${projectName}" y sus datos guardados. ¿Deseas continuar?`);
    if (!shouldDelete) return;

    if (authUser && activeClientId) {
      if (!navigator.onLine) {
        window.alert("No se puede confirmar la eliminacion sin conexion. El proyecto sigue disponible localmente.");
        return;
      }
      let attemptedCloudRevision = readProjectSyncState(project.id).cloudRevision;
      let tombstoneCommitted = false;
      savingProjectIdsRef.current.add(project.id);
      setSavingProjectIds(new Set(savingProjectIdsRef.current));
      try {
        await withProjectSyncLease(activeClientId, project.id, async (guard) => {
          guard.assertOwner();
          attemptedCloudRevision = readProjectSyncState(project.id).cloudRevision;
          await tombstoneProjectByClient(
            activeClientId,
            project.id,
            authUser.uid,
            attemptedCloudRevision
          );
          tombstoneCommitted = true;
          guard.assertOwner();
        });
        clearScheduledProjectRetry(project.id);
      } catch (error) {
        if (error instanceof ProjectSyncLeaseLostError && tombstoneCommitted) {
          // Firestore already confirmed the tombstone; losing the fallback lease afterwards must
          // not resurrect the project or turn our own deletion into a revision conflict.
          clearScheduledProjectRetry(project.id);
        } else {
        const message = error instanceof Error ? error.message : "No se pudo eliminar el proyecto en la nube.";
        if (
          error instanceof ProjectRevisionConflictError
          || classifyProjectSyncError(error) === "conflict"
        ) {
          let remoteEntry: ProjectSyncEntry | null = null;
          try {
            remoteEntry = await getProjectSyncEntryByClient(activeClientId, project.id);
          } catch {
            // Keep the transaction revision if the follow-up read is unavailable.
          }
          markProjectSyncConflict(project.id, {
            kind: remoteEntry?.kind === "deleted" ? "remote-deleted" : "revision",
            remoteRevision: remoteEntry?.revision
              ?? (error instanceof ProjectRevisionConflictError ? error.remoteRevision : attemptedCloudRevision),
            detectedAt: nowIso(),
          });
        } else {
          markProjectSyncError(project.id, message);
          console.warn("[client-projects] delete failed", error);
        }
        setSyncTick((value) => value + 1);
        window.alert(`${message} El proyecto no fue eliminado localmente.`);
        return;
        }
      } finally {
        savingProjectIdsRef.current.delete(project.id);
        setSavingProjectIds(new Set(savingProjectIdsRef.current));
      }
    }
    clearProjectStorage(project.id);
    clearProjectSyncState(project.id);
    projectFingerprintsRef.current.delete(project.id);
    markProjectDeletedLocally(project.id);
    const remaining = normalizeProjectRecords(
      readStorage<ProjectRecord[]>("app.projects", [], isProjectRecordArray)
    ).filter((item) => item.id !== project.id);
    setProjects(remaining);

    if (activeProjectId === project.id) {
      setActiveProjectId(remaining[0]?.id || "");
      setRoute("home");
    }
  };

  const openProject = (projectId: string) => {
    trackLocalProductEvent({
      name: "home.project_opened",
      projectId,
      payload: {from: "home"},
    });
    setActiveProjectId(projectId);
    setActiveDemoId(null);
    setRoute("workspace");
    if (authUser && activeClientId && navigator.onLine) {
      cloudHydratedRef.current = false;
      setReconcileTick((value) => value + 1);
    }
  };

  const handleResetActiveProject = () => {
    if (isDemoWorkspace) {
      resetActiveDemo();
      return;
    }
    if (!activeProjectId) return;
    const shouldReset = window.confirm("Se limpiará todo el proyecto activo y se eliminarán los datos guardados. ¿Deseas continuar?");
    if (!shouldReset) return;
    clearProjectStorage(activeProjectId);
    setStoredTools(DEFAULT_TOOL_STATES);
    setActive(TRACK_REQUIRED_TOOL[workspaceTrack]);
    setTourOpen(false);
    setTourStepIndex(0);
    setTourTargetRect(null);
    setProjectResetToken((n) => n + 1);
    setHasSavedData(false);
    markProjectLocallyDirty(activeProjectId);
  };
  const shouldShowAutoTour = route==="workspace" && !!activeProject && !hasSavedData && !onboardingSeen;
  useEffect(() => {
    if (!shouldShowAutoTour) return;
    const raf = window.requestAnimationFrame(() => {
      setTourOpen(true);
      setTourStepIndex(0);
    });
    return () => window.cancelAnimationFrame(raf);
  }, [shouldShowAutoTour]);
  useEffect(() => {
    if (route === "workspace") return;
    const raf = window.requestAnimationFrame(() => {
      setTourOpen(false);
      setTourTargetRect(null);
    });
    return () => window.cancelAnimationFrame(raf);
  }, [route]);
  const closeTour = () => {
    setOnboardingSeen(true);
    setTourOpen(false);
    setTourStepIndex(0);
    setTourTargetRect(null);
  };
  const openOnboarding = () => {
    if (isDemoWorkspace) {
      setDemoTourRestartToken((value) => value + 1);
      return;
    }
    setTourOpen(true);
    setTourStepIndex(0);
  };
  const goToCalcFromTour = useCallback(() => {
    setWorkspaceTrack("diseno");
    setActive("calc");
  }, [setActive, setWorkspaceTrack]);
  const goNextTourStep = () => {
    if (tourStepIndex >= APP_TOUR_STEPS.length - 1) {
      closeTour();
      return;
    }
    setTourStepIndex((n) => Math.min(n + 1, APP_TOUR_STEPS.length - 1));
  };
  const goPrevTourStep = () => {
    setTourStepIndex((n) => Math.max(n - 1, 0));
  };
  useEffect(() => {
    if (!tourOpen) return;
    const update = () => {
      const target = APP_TOUR_STEPS[tourStepIndex];
      if (!target) {
        setTourTargetRect(null);
        return;
      }
      const el = document.querySelector(`[data-tour-id="${target.target}"]`) as HTMLElement | null;
      if (!el) {
        setTourTargetRect(null);
        return;
      }
      if (target.target === "tool-calc") goToCalcFromTour();
      setTourTargetRect(el.getBoundingClientRect());
    };
    const raf = window.requestAnimationFrame(update);
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [goToCalcFromTour, tourOpen, tourStepIndex]);

  const printTool=async (id: string, printMode?: "client" | "internal")=>{
    let exportTheme = documentTheme;
    if (activeClientId && authUser) {
      try {
        exportTheme = await loadActiveDocumentTheme();
        await new Promise((resolve) => window.requestAnimationFrame(() => resolve(undefined)));
      } catch (error) {
        console.error("[branding] document theme could not be refreshed", error);
        alert("No pudimos cargar la identidad del producto. No se generó el PDF para evitar exportarlo sin marca.");
        return;
      }
    }
    const documentId = id === "brief" && printMode === "internal" ? `${id}-internal` : id;
    const el=document.querySelector(`[data-doc-id="${documentId}"]`);
    if(!el){
      alert('El documento para esta herramienta aún no está disponible.\nCompleta el formulario hasta ver la vista de documento.');
      return;
    }
    if (!(el instanceof HTMLElement) || !exportTheme) {
      openPrint(el instanceof HTMLElement ? clonePrintableDocument(el).outerHTML : el.outerHTML);
      return;
    }
    const branded = cloneDocumentWithBranding(clonePrintableDocument(el), exportTheme);
    openPrint(`<style>${getDocumentBrandingCss(exportTheme)}</style>${branded.outerHTML}`);
  };

  const exportProposal=async ()=>{
    const checked=tools.filter(t=>t.checked);
    if(!checked.length){alert('Selecciona al menos una sección en el checklist del panel izquierdo.');return;}
    let exportTheme = documentTheme;
    if (activeClientId && authUser) {
      try {
        exportTheme = await loadActiveDocumentTheme();
        await new Promise((resolve) => window.requestAnimationFrame(() => resolve(undefined)));
      } catch (error) {
        console.error("[branding] document theme could not be refreshed", error);
        alert("No pudimos cargar la identidad del producto. No se generó el PDF para evitar exportarlo sin marca.");
        return;
      }
    }
    const docNodes: HTMLElement[]=[]; const missing: string[]=[];
    checked.forEach(t=>{
      const el=document.querySelector(`[data-doc-id="${t.id}"]`);
      if(el instanceof HTMLElement) docNodes.push(el);
      else missing.push(t.label);
    });
    if(missing.length){
      const go=window.confirm(`Las siguientes secciones aún no tienen documento generado:\n• ${missing.join('\n• ')}\n\n¿Exportar igual con las secciones disponibles?`);
      if(!go) return;
    }
    if(!docNodes.length){alert('No hay secciones disponibles para exportar.');return;}

    const exportRoot = document.createElement("div");
    exportRoot.setAttribute("data-export-proposal-root", "true");
    exportRoot.style.position = "fixed";
    exportRoot.style.left = "-100000px";
    exportRoot.style.top = "0";
    exportRoot.style.width = "210mm";
    exportRoot.style.padding = "0";
    exportRoot.style.margin = "0";
    exportRoot.style.background = "#fff";
    exportRoot.style.zIndex = "-1";

    const exportStyle = document.createElement("style");
    exportStyle.textContent = `
      [data-export-proposal-root="true"],
      [data-export-proposal-root="true"] * {
        box-sizing: border-box;
      }
      [data-export-proposal-root="true"] .__export_section__ {
        width: 100%;
        break-inside: avoid;
        page-break-inside: avoid;
      }
      [data-export-proposal-root="true"] .__export_section__ + .__export_section__ {
        margin-top: 12px;
      }
      ${exportTheme ? getDocumentBrandingCss(exportTheme) : ""}
    `;
    exportRoot.appendChild(exportStyle);
    docNodes.forEach((node) => {
      const section = document.createElement("section");
      section.className = "__export_section__";
      const printable = clonePrintableDocument(node);
      section.appendChild(exportTheme ? cloneDocumentWithBranding(printable, exportTheme) : printable);
      exportRoot.appendChild(section);
    });
    document.body.appendChild(exportRoot);

    try {
      if (document.fonts?.ready) await document.fonts.ready;
      await waitForDocumentImages(exportRoot);
      await new Promise((resolve) => window.requestAnimationFrame(() => resolve(undefined)));
      const canvas = await html2canvas(exportRoot, {
        scale: 2,
        useCORS: true,
        backgroundColor: exportTheme?.background || "#ffffff",
        logging: false,
        windowWidth: exportRoot.scrollWidth,
        windowHeight: exportRoot.scrollHeight,
      });
      const { pageWidth: pageWidthMm, pageHeight: pageHeightMm, orientation } = getProposalPageSize(canvas.width, canvas.height);
      const pdf = new jsPDF({
        orientation,
        unit: "mm",
        format: [pageWidthMm, pageHeightMm],
      });
      const img = canvas.toDataURL("image/png");
      pdf.addImage(img, "PNG", 0, 0, pageWidthMm, pageHeightMm, undefined, "FAST");

      const fallbackName = workspaceProject?.name?.trim() || "propuesta";
      const explicitName = workspaceProjectId ? readProjectBaseMetadata(workspaceProjectId).projectName.trim() : "";
      const rawName = explicitName || fallbackName;
      const safeName = rawName.replace(/[\\/:*?"<>|]+/g, "-").replace(/\s+/g, " ").trim() || "propuesta";
      pdf.save(`${safeName}.pdf`);
      trackLocalProductEvent({
        name: "proposal.exported",
        projectId: workspaceProjectId,
        payload: {sectionCount: docNodes.length, missingCount: missing.length},
      });
    } catch (error) {
      console.error(error);
      alert("No se pudo exportar la propuesta en PDF.");
    } finally {
      exportRoot.remove();
    }
  };

  const current=activeTrackTools.find(t=>t.id===active) || activeTrackTools[0];
  const nChecked=tools.filter(t=>t.checked).length;

  // authReady only flips after provisioning settles, so a signed-in user is already past the
  // session check while it is still false.
  if (!authReady || (authUser && tenantState === "provisioning")) {
    return (
      <div style={themeVars}>
        <AppLoadingView stage={authUser && tenantState === "provisioning" ? "workspace" : "session"} />
      </div>
    );
  }

  // Never fall through to Home with an empty activeClientId: the app would look healthy while
  // every sync effect silently no-ops.
  if (authUser && tenantState === "error") {
    return (
      <div style={{...themeVars, minHeight: "100vh", display: "grid", placeItems: "center", padding: 24, fontFamily: "'Inter','Helvetica Neue',sans-serif"}}>
        <div style={{maxWidth: 420, display: "grid", gap: 12, textAlign: "center"}}>
          <div style={{fontSize: 15, fontWeight: 600, color: UI.text}}>
            No pudimos preparar tu espacio de trabajo
          </div>
          <div style={{fontSize: 13, color: UI.textMuted}}>
            {tenantError || "Reintenta en unos segundos."}
          </div>
          <div style={{display: "flex", gap: 8, justifyContent: "center", marginTop: 4}}>
            <Btn onClick={() => {
              if (!authUser) return;
              setTenantState("provisioning");
              setTenantError("");
              ensureUserHasClient({ displayName: authUser.displayName || undefined })
                .then((clientId) => {
                  setActiveClientId(clientId);
                  setTenantState("ready");
                })
                .catch((error) => {
                  setTenantError(mapFirebaseError(error));
                  setTenantState("error");
                });
            }}>Reintentar</Btn>
            <Btn onClick={() => { void logout(); }}>Cerrar sesión</Btn>
          </div>
        </div>
      </div>
    );
  }

  if (!authUser && route === "auth") {
    return (
      <AuthView
        themeVars={themeVars}
        busy={authBusy}
        error={authError}
        onBackLanding={() => {
          setAuthIntent(false);
          setPendingDemoId(null);
          setRoute("landing");
        }}
        onLoginWithEmail={handleLoginWithEmail}
        onRegisterWithEmail={handleRegisterWithEmail}
        onLoginWithGoogle={handleLoginWithGoogle}
      />
    );
  }

  if (!authUser || route === "landing") {
    return (
      <LandingView
        canContinueWorkspace={!!authUser && !!activeProject}
        openAuth={() => {
          setPendingDemoId(null);
          setAuthIntent(true);
          setLandingSeen(true);
          setRoute("auth");
        }}
        openDemo={openLandingDemo}
        continueWorkspace={() => {
          setLandingSeen(true);
          setRoute("workspace");
        }}
      />
    );
  }

  if (route === "admin" && superAdmin) {
    return <div style={{...themeVars, minHeight: "100vh", background: UI.bg, color: DK}}>
      <AppHeader title="Administración" active="admin"
        onBack={() => setRoute("home")} backLabel="Dashboard" onOpenDashboard={() => setRoute("home")}
        onOpenDemos={() => setRoute("demos")} onOpenTeamAccess={() => setRoute("team-access")}
        onOpenBranding={() => setRoute("branding")} onOpenAdmin={() => setRoute("admin")} onLogout={handleLogout} />
      <AdminPanelView activeClientId={activeClientId} />
    </div>;
  }

  if (route === "team-access") {
    return <div style={{...themeVars, minHeight: "100vh", background: UI.bg, color: DK}}>
      <AppHeader title="Equipo y acceso" active="team-access"
        onBack={() => setRoute("home")} backLabel="Dashboard" onOpenDashboard={() => setRoute("home")}
        onOpenDemos={() => setRoute("demos")} onOpenTeamAccess={() => setRoute("team-access")}
        onOpenBranding={() => setRoute("branding")} onLogout={handleLogout} />
      <Suspense fallback={<p role="status">Cargando equipo...</p>}>{activeClientId ? <ConnectedTeamAccess key={authUser.uid + ":" + activeClientId} uid={authUser.uid} tenantId={activeClientId} projects={projects.map(project => ({ id: project.id, name: project.name, tenantId: activeClientId }))} /> : <TenantUnavailable error={tenantError} onRetry={() => setTenantRetryTick(tick => tick + 1)} />}</Suspense>
    </div>;
  }

  if (route === "branding") {
    if (!activeClientId) {
      return (
        <div style={{...themeVars, minHeight: "100vh", background: UI.bg, color: DK}}>
          <AppHeader
            title="Identidad del estudio"
            active="branding"
            onBack={closeBranding}
            backLabel="Dashboard"
            onOpenDashboard={closeBranding}
            onOpenTeamAccess={() => setRoute("team-access")}
            onOpenDemos={() => setRoute("demos")}
            onLogout={handleLogout}
          />
          <TenantUnavailable
            error={tenantError}
            onRetry={() => setTenantRetryTick((tick) => tick + 1)}
          />
        </div>
      );
    }
    return (
      <div style={{...themeVars, minHeight: "100vh", background: UI.bg}}>
        <AppHeader
          title="Identidad del estudio"
          active="branding"
          onBack={closeBranding}
          backLabel="Dashboard"
          onOpenDashboard={closeBranding}
          onOpenTeamAccess={() => setRoute("team-access")}
          onOpenDemos={() => setRoute("demos")}
          onLogout={handleLogout}
        />
        <BrandSettingsView
          key={activeClientId}
          clientId={activeClientId}
          ownerUid={authUser.uid}
          userDisplayName={authUser.displayName || undefined}
          userEmail={authUser.email || undefined}
          onProfileSaved={applyBrandProfile}
        />
      </div>
    );
  }

  if (route === "demos") {
    return (
      <DemoGallery
        definitions={DEMO_DEFINITIONS}
        onOpenDemo={openDemo}
        onBackHome={() => setRoute("home")}
        onOpenTeamAccess={() => setRoute("team-access")}
        onOpenBranding={() => {
          trackLocalProductEvent({name: "brand_settings_opened", payload: {source: "demos"}});
          setRoute("branding");
        }}
        onLogout={handleLogout}
        themeVars={themeVars}
      />
    );
  }

  if (route === "home" || (route === "workspace" && !activeProject) || (route === "demo" && !activeDemo)) {
    return (
      <HomeView
        themeVars={themeVars}
        onLogout={handleLogout}
        paywallAccess={clientAccess}
        paywallPlan={clientBilling?.plan || "BASE"}
        onRefreshBilling={() => setBillingRefreshTick((n) => n + 1)}
        onStartCheckout={handleStartCheckout}
        checkoutBusyPlan={checkoutBusyPlan}
        checkoutConfirming={checkoutReturn === "success"}
        newProjectName={newProjectName}
        setNewProjectName={setNewProjectName}
        newProjectClient={newProjectClient}
        setNewProjectClient={setNewProjectClient}
        newProjectCode={newProjectCode}
        setNewProjectCode={setNewProjectCode}
        newProjectType={newProjectType}
        setNewProjectType={setNewProjectType}
        newProjectLocation={newProjectLocation}
        setNewProjectLocation={setNewProjectLocation}
        newProjectCurrency={newProjectCurrency}
        setNewProjectCurrency={setNewProjectCurrency}
        newProjectStatus={newProjectStatus}
        setNewProjectStatus={setNewProjectStatus}
        newProjectTracks={newProjectTracks}
        setNewProjectTracks={setNewProjectTracks}
        createProject={createProject}
        normalizedProjects={normalizedProjects}
        totalsByTrack={totalsByTrack}
        projectsWithMetrics={projectsWithMetrics}
        demoDefinitions={DEMO_DEFINITIONS}
        openDemoHub={() => {
          trackLocalProductEvent({name: "landing.cta_clicked", payload: {source: "home_demo_hub"}});
          setRoute("demos");
        }}
        openDemo={openDemo}
        openTeamAccess={() => setRoute("team-access")}
        openAdminPanel={superAdmin ? () => setRoute("admin") : undefined}
        openBrandSettings={() => {
          trackLocalProductEvent({name: "brand_settings_opened", payload: {source: "dashboard"}});
          setRoute("branding");
        }}
        openProject={openProject}
        handleEditProject={handleEditProject}
        toggleArchiveProject={toggleArchiveProject}
        handleDeleteProject={handleDeleteProject}
      />
    );
  }

  if (!workspaceProject || !workspaceProjectId) {
    return (
      <div style={{...themeVars, minHeight: "100vh", display: "grid", placeItems: "center", background: UI.bg, color: UI.textMuted}}>
        Preparando el espacio de trabajo…
      </div>
    );
  }

  return (
    <WorkspacePage themeVars={themeVars}>
      <style>{`
        [data-workspace-page] * {
          scrollbar-width: thin;
          scrollbar-color: var(--ui-border) transparent;
        }
        [data-workspace-page] input:focus,
        [data-workspace-page] select:focus,
        [data-workspace-page] textarea:focus,
        [data-workspace-page] button:focus-visible {
          outline: 2px solid rgba(201, 169, 110, 0.42) !important;
          outline-offset: 2px;
        }
        [data-workspace-page] table {
          border-color: var(--ui-border-soft) !important;
        }
        [data-workspace-page] table th {
          font-weight: 700 !important;
          letter-spacing: 0.2px !important;
          background: var(--ui-bg-band) !important;
        }
        [data-workspace-page] table td {
          border-color: var(--ui-border-soft) !important;
        }
        [data-workspace-page] table input,
        [data-workspace-page] table select {
          border-radius: 5px !important;
        }
      `}</style>

      {/* Same navigation bar as the dashboard, so global actions never move between screens. */}
      <AppHeader
        title={readProjectBaseMetadata(workspaceProjectId).projectName.trim() || workspaceProject.name}
        active="workspace"
        onBack={() => (isDemoWorkspace ? returnToDemoGallery() : setRoute("home"))}
        backLabel={isDemoWorkspace ? "Demos" : "Dashboard"}
        onOpenDashboard={() => (isDemoWorkspace ? returnToDemoGallery() : setRoute("home"))}
        onOpenDemos={returnToDemoGallery}
        onOpenTeamAccess={() => setRoute("team-access")}
        onOpenBranding={isDemoWorkspace ? undefined : () => {
          trackLocalProductEvent({name: "brand_settings_opened", payload: {source: "workspace"}});
          setRoute("branding");
        }}
        onLogout={handleLogout}
      />

      <WorkspaceBody>
      <WorkspaceSidebar
        activeProject={workspaceProject}
        activeProjectId={workspaceProjectId}
        isDemo={isDemoWorkspace}
        demoStatusLabel={activeDemo?.displayStatus}
        enabledTrackOrder={enabledTrackOrder}
        workspaceTrack={workspaceTrack}
        setWorkspaceTrack={setWorkspaceTrack}
        activeTrackTools={activeTrackTools}
        active={active}
        toggleCheck={toggleCheck}
        setActive={setActive}
        exportProposal={exportProposal}
        nChecked={nChecked}
        tools={tools}
        handleResetActiveProject={handleResetActiveProject}
      />

      <DocumentBrandThemeProvider theme={documentTheme}>
        <WorkspaceMain
        openOnboarding={openOnboarding}
        tools={tools}
        active={active}
        hasSavedData={hasSavedData}
        saveState={activeSaveState}
        onRetrySave={retryActiveProjectSave}
        onUseCloudCopy={resolveActiveConflictWithCloud}
        onKeepBothCopies={preserveActiveConflictCopy}
        onUseLocalCopy={activeProjectSyncState.conflict?.kind === "revision" ? replaceActiveConflictWithLocal : undefined}
        conflictBusy={savingProjectIds.has(activeProjectId)}
        activeTrackTools={activeTrackTools}
        renderedTools={isDemoWorkspace ? demoRenderedTools : undefined}
        activeProjectId={workspaceProjectId}
        projectResetToken={projectResetToken}
        printTool={printTool}
        current={current}
        />
      </DocumentBrandThemeProvider>
      </WorkspaceBody>

      {!isDemoWorkspace && (
        <OnboardingTour
          tourOpen={tourOpen}
          closeTour={closeTour}
          tourTargetRect={tourTargetRect}
          tourStepIndex={tourStepIndex}
          goPrevTourStep={goPrevTourStep}
          goNextTourStep={goNextTourStep}
        />
      )}
      {isDemoWorkspace && activeDemo && (
        <DemoTour
          definition={activeDemo}
          restartToken={demoTourRestartToken}
          onActivateTool={activateDemoTourStep}
          onStepCompleted={trackDemoStepCompleted}
          onCompleted={trackDemoCompleted}
          onDuplicate={duplicateActiveDemo}
          onCreateFromScratch={createProjectFromScratch}
          onBackToDemos={returnToDemoGallery}
        />
      )}
    </WorkspacePage>
  );
}
