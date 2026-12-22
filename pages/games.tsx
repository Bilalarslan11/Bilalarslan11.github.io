import GameFilter from "@/Components/Gaming/GameFilter";
import GamesList from "@/Components/Gaming/GamesList";
import GamingPageLayout from "@/Components/Gaming/GamingPageLayout";
import { GamesSkeleton, LoadingSpinner } from "@/Components/Gaming/GamesLoading";
import { Game } from "@/models/Game";
import { GameStatusEntry, syncGameStatuses } from "@/utils/gameStatusManager";
import { upgradeImageUrl } from "@/utils/imageUtils";
import { useCallback, useEffect, useRef, useState } from "react";
import { getGameSession, ownerConfigured, signIn, signOut, type GameSession } from "@/utils/gameAuth";
import styles from "@/styles/games-loading.module.css";

type AuthAction = "sign-in" | "sign-out";
const authTransitionKey = "games-auth-transition";

function readAuthTransition(): AuthAction | null {
    try {
        const value = window.sessionStorage.getItem(authTransitionKey);
        const [action, started] = value?.split(":") ?? [];
        return (action === "sign-in" || action === "sign-out") && Date.now() - Number(started) < 15 * 60 * 1000
            ? action : null;
    } catch {
        return null;
    }
}

function clearAuthTransition() {
    try { window.sessionStorage.removeItem(authTransitionKey); } catch { /* Storage is optional. */ }
}

const Gaming = () => {
    const [nav, setNav] = useState(false);
    const openNav = () => setNav(true);
    const closeNav = () => setNav(false);
    const scrollToSection = () => closeNav();

    const [games, setGames] = useState<Game[]>([]);
    const [filteredGames, setFilteredGames] = useState<Game[]>([]);
    const [gameStatuses, setGameStatuses] = useState<GameStatusEntry[]>([]);
    const [error, setError] = useState<string | null>(null);
    const [session, setSession] = useState<GameSession>({ signedIn: false, canEdit: false });
    const [checkingSession, setCheckingSession] = useState(true);
    const [returningFromAuth, setReturningFromAuth] = useState<AuthAction | null>(null);
    const [authAction, setAuthAction] = useState<AuthAction | null>(null);
    const redirecting = useRef<AuthAction | null>(null);
    const redirectTimer = useRef<number | null>(null);
    const [authError, setAuthError] = useState<string | null>(null);
    const [statusError, setStatusError] = useState<string | null>(null);
    const [gamesLoading, setGamesLoading] = useState(true);
    const [statusesLoading, setStatusesLoading] = useState(true);
    const [statusesLoaded, setStatusesLoaded] = useState(false);
    const [gamesRequest, setGamesRequest] = useState(0);
    const [statusesRequest, setStatusesRequest] = useState(0);

    useEffect(() => {
        let cancelled = false;
        let checking = false;
        let sessionController: AbortController | null = null;
        const checkSession = async () => {
            if (checking || redirecting.current) return;
            checking = true;
            setCheckingSession(true);
            sessionController = new AbortController();
            const controller = sessionController;
            const timeout = window.setTimeout(() => controller.abort(), 30000);
            try {
                const nextSession = await getGameSession(controller.signal);
                if (!cancelled && !redirecting.current) {
                    setSession(nextSession);
                    setAuthError(null);
                }
            } catch {
                if (!cancelled && !redirecting.current) {
                    setSession({ signedIn: false, canEdit: false });
                    setAuthError("Could not check sign-in. Refresh the page to retry.");
                }
            } finally {
                window.clearTimeout(timeout);
                checking = false;
                if (!cancelled && !redirecting.current) {
                    setCheckingSession(false);
                    setReturningFromAuth(null);
                    clearAuthTransition();
                }
            }
        };
        const restorePage = (event: PageTransitionEvent) => {
            if (!event.persisted) return;
            redirecting.current = null;
            setAuthAction(null);
            setReturningFromAuth(null);
            clearAuthTransition();
            if (redirectTimer.current !== null) window.clearTimeout(redirectTimer.current);
            void checkSession();
        };
        setReturningFromAuth(readAuthTransition());
        void checkSession();
        window.addEventListener("focus", checkSession);
        window.addEventListener("pageshow", restorePage);
        return () => {
            cancelled = true;
            sessionController?.abort();
            redirecting.current = null;
            if (redirectTimer.current !== null) window.clearTimeout(redirectTimer.current);
            window.removeEventListener("focus", checkSession);
            window.removeEventListener("pageshow", restorePage);
        };
    }, []);

    const beginAuth = (action: AuthAction) => {
        if (redirecting.current) return;
        redirecting.current = action;
        setAuthAction(action);
        setAuthError(null);
        try { window.sessionStorage.setItem(authTransitionKey, `${action}:${Date.now()}`); } catch { /* Storage is optional. */ }

        const recover = () => {
            redirecting.current = null;
            setAuthAction(null);
            clearAuthTransition();
            setAuthError("The Microsoft redirect did not complete. Please try again.");
        };
        // Give the pressed button a paint before handing navigation to Microsoft.
        window.requestAnimationFrame(() => window.requestAnimationFrame(() => {
            if (redirecting.current !== action) return;
            try {
                redirectTimer.current = window.setTimeout(recover, 30000);
                action === "sign-in" ? signIn() : signOut();
            } catch {
                if (redirectTimer.current !== null) window.clearTimeout(redirectTimer.current);
                recover();
            }
        }));
    };

    useEffect(() => {
        if (!session.canEdit) {
            setGameStatuses([]);
            setStatusesLoaded(false);
            setStatusesLoading(true);
            setStatusError(null);
            return;
        }
        let cancelled = false;
        const controller = new AbortController();
        const timeout = window.setTimeout(() => controller.abort(), 30000);
        setStatusesLoading(true);
        setStatusError(null);
        const loadStatuses = async () => {
            try {
                const statuses = await syncGameStatuses(controller.signal);
                if (!cancelled) {
                    setGameStatuses(statuses);
                    setStatusesLoaded(true);
                }
            } catch (err) {
                if (!cancelled) setStatusError(err instanceof Error ? err.message : "Unable to load game statuses.");
            } finally {
                window.clearTimeout(timeout);
                if (!cancelled) setStatusesLoading(false);
            }
        };
        void loadStatuses();
        return () => {
            cancelled = true;
            window.clearTimeout(timeout);
            controller.abort();
        };
    }, [session.canEdit, statusesRequest]);

    useEffect(() => {
        if (!session.canEdit) {
            setGames([]);
            setFilteredGames([]);
            setGamesLoading(true);
            setError(null);
            return;
        }
        let cancelled = false;
        const controller = new AbortController();
        const timeout = window.setTimeout(() => controller.abort(), 30000);
        setGamesLoading(true);
        setError(null);
        (async () => {
            try {
                const res = await fetch(
                    "https://api.zehai.dk/api/games/top-rated",
                    {
                        cache: "no-store",
                        mode: "cors",
                        credentials: "include",
                        redirect: "error",
                        signal: controller.signal,
                    }
                );
                if (!res.ok) {
                    throw new Error(`API responded ${res.status}`);
                }
                const json = await res.json();
                let raw: unknown = json;
                if (!Array.isArray(raw)) {
                    const maybeObj =
                        typeof json === "object" && json !== null
                            ? (json as { games?: unknown[] })
                            : null;
                    if (!Array.isArray(maybeObj?.games)) throw new Error("The API returned an invalid game list.");
                    raw = maybeObj.games;
                }
                type RawGame = {
                    id?: number;
                    name?: string;
                    rating?: number;
                    weightedRating?: number;
                    cover?: { url?: string } | string;
                };
                const normalized: Game[] = (raw as RawGame[]).map((g, idx) => {
                    let coverUrl = "";
                    let coverUrlValue: string | undefined;
                    if (typeof g.cover === "string") {
                        coverUrlValue = g.cover;
                    } else if (
                        g.cover &&
                        typeof g.cover === "object" &&
                        "url" in g.cover
                    ) {
                        coverUrlValue = (g.cover as { url?: string }).url;
                    }
                    if (coverUrlValue && coverUrlValue.trim() !== "") {
                        const upgraded = upgradeImageUrl(coverUrlValue);
                        if (upgraded && upgraded.trim() !== "") {
                            coverUrl = upgraded;
                        }
                    }
                    return {
                        id: g.id ?? idx + 1,
                        rank: idx + 1,
                        title: g.name ?? "Untitled",
                        producer: "",
                        hours: Math.round(g.rating ?? 0),
                        image: coverUrl,
                        rating: Number(g.weightedRating ?? g.rating ?? 0),
                        console: "",
                        year: "",
                        genre: "",
                        company: "",
                        credits: "",
                        hundredPercent: "",
                        dlc: "",
                    };
                });

                if (!cancelled) {
                    setGames(normalized);
                    setFilteredGames(normalized);
                }
            } catch (e) {
                if (!cancelled) {
                    setError(controller.signal.aborted ? "The request timed out. Please try again." : e instanceof Error ? e.message : "Unable to load games.");
                    setGames([]);
                    setFilteredGames([]);
                }
            } finally {
                window.clearTimeout(timeout);
                if (!cancelled) setGamesLoading(false);
            }
        })();
        return () => {
            cancelled = true;
            window.clearTimeout(timeout);
            controller.abort();
        };
    }, [session.canEdit, gamesRequest]);

    const refreshStatuses = () => {
        if (!session.canEdit) return;
        setStatusesLoading(true);
        setStatusError(null);
        setStatusesRequest((request) => request + 1);
    };

    const handleFilterChange = useCallback((filtered: Game[]) => {
        setFilteredGames(filtered);
    }, []);

    const canChangeStatus = session.canEdit && statusesLoaded && !statusesLoading && !statusError && !authAction;
    const authBusy = checkingSession || authAction !== null;
    const authMessage = authAction === "sign-in" ? "Opening Microsoft sign-in…"
        : authAction === "sign-out" ? "Signing out…"
        : returningFromAuth === "sign-in" ? "Completing sign-in…"
        : returningFromAuth === "sign-out" ? "Completing sign-out…"
        : "Checking your session…";

    return (
        <GamingPageLayout nav={nav} openNav={openNav} closeNav={closeNav} scrollToSection={scrollToSection}>
            {!session.canEdit ? (
                <section className={styles.authPanel}>
                    <h2 className={styles.authTitle}>Games</h2>
                    <p className={styles.authDescription}>
                        {authBusy ? "Your library is protected by Microsoft sign-in." : session.signedIn
                            ? ownerConfigured ? "This Microsoft account does not have access." : "Owner access has not been configured yet."
                            : "Sign in with your Microsoft account to access this page."}
                    </p>
                    {authError && <p role="alert" className={styles.errorText}>{authError}</p>}
                    <button type="button" className={styles.authButton} disabled={authBusy}
                        onClick={() => beginAuth(session.signedIn ? "sign-out" : "sign-in")}>
                        {authBusy ? <LoadingSpinner /> : !session.signedIn && (
                            <span className={styles.microsoftMark} aria-hidden="true"><i /><i /><i /><i /></span>
                        )}
                        <span aria-live="polite">
                            {authBusy ? authMessage : session.signedIn ? "Sign out" : "Sign in with Microsoft"}
                        </span>
                    </button>
                    {authBusy && <div className={styles.authProgress} aria-hidden="true" />}
                </section>
            ) : (
                <>
                    <div className={styles.toolbar}>
                        <div className={styles.toolbarMain}>
                            <div className={styles.toolbarMeta}>
                                <div className={styles.sessionLabel}>
                                    <span className={styles.sessionDot} aria-hidden="true" />
                                    <span>Signed in as the owner.</span>
                                </div>
                                <div className={styles.syncLabel} role="status">
                                    {statusesLoading && !gamesLoading ? <><LoadingSpinner /> Syncing your game progress…</>
                                        : checkingSession ? <><LoadingSpinner /> Checking session…</> : null}
                                </div>
                            </div>
                            <button type="button" onClick={() => beginAuth("sign-out")} disabled={authBusy}
                                className={styles.secondaryButton}>
                                {authAction === "sign-out" && <LoadingSpinner />}
                                {authAction === "sign-out" ? "Signing out…" : "Sign out"}
                            </button>
                        </div>
                        {authError && <p role="alert" className={styles.errorText}>{authError}</p>}
                        {statusError && (
                            <div className={styles.inlineError} role="alert">
                                <span>{statusError}</span>
                                <button type="button" onClick={refreshStatuses} className={styles.retryButton}>Retry sync</button>
                            </div>
                        )}
                    </div>
                    {gamesLoading ? <GamesSkeleton /> : error ? (
                        <div className={styles.listMessage} role="alert">
                            <h2>Could not load the top games</h2>
                            <p>{error}</p>
                            <button type="button" className={styles.secondaryButton} onClick={() => {
                                setGamesLoading(true);
                                setGamesRequest((request) => request + 1);
                            }}>Try again</button>
                        </div>
                    ) : games.length === 0 ? (
                        <div className={styles.listMessage} role="status">No games found.</div>
                    ) : (
                        <div className={styles.reveal}>
                            <GameFilter games={games} onFilterChange={handleFilterChange}
                                gameStatuses={canChangeStatus ? gameStatuses : undefined} />
                            <GamesList games={filteredGames} gameStatuses={gameStatuses}
                                onStatusUpdate={refreshStatuses} valueLabel="/ 100"
                                showStatusButton={canChangeStatus}
                                statusPending={statusesLoading && !statusesLoaded} disableLink />
                        </div>
                    )}
                </>
            )}
        </GamingPageLayout>
    );
};

export default Gaming;
