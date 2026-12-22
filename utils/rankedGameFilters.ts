import type { Game } from "@/models/Game";
import type { GameStatus, GameStatusEntry } from "@/utils/gameStatusManager";

export const progressFilters = [
    { key: "all", label: "All" },
    { key: "remaining", label: "Not completed" },
    { key: "completed", label: "Completed" },
    { key: "playing", label: "Playing" },
    { key: "quit", label: "Quit" },
    { key: "unstarted", label: "Not started" },
] as const;

export type ProgressFilter = typeof progressFilters[number]["key"];

export interface RankedFilters {
    progress: ProgressFilter;
    query: string;
    release: string;
    minimumRating: string;
}

export const defaultRankedFilters: RankedFilters = {
    progress: "all",
    query: "",
    release: "",
    minimumRating: "",
};

export function releaseYearFromTimestamp(timestamp: unknown): string {
    if (typeof timestamp !== "number" || !Number.isFinite(timestamp)) return "";
    const year = new Date(timestamp * 1000).getUTCFullYear();
    return Number.isInteger(year) && year >= 1900 && year <= 9999 ? String(year) : "";
}

export function getReleaseOptions(games: readonly Game[]) {
    const years = [...new Set(games.map(game => game.year).filter(year => /^\d{4}$/.test(year)).map(Number))]
        .sort((a, b) => b - a);
    const decades = [...new Set(years.map(year => Math.floor(year / 10) * 10))];
    return { years, decades, hasUnknown: games.some(game => !/^\d{4}$/.test(game.year)) };
}

export function indexStatuses(statuses: readonly GameStatusEntry[]): ReadonlyMap<number, GameStatus> {
    return new Map(statuses.map(entry => [entry.id, entry.status]));
}

function normalizeTitle(text: string): string {
    return text.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[’']/g, "").toLowerCase();
}

export function filterMetadata(games: readonly Game[], filters: RankedFilters): Game[] {
    const terms = normalizeTitle(filters.query).trim().split(/\s+/).filter(Boolean);
    return games.filter(game => {
        if (terms.length && !terms.every(term => normalizeTitle(game.title).includes(term))) return false;
        if (filters.release === "unknown" && /^\d{4}$/.test(game.year)) return false;
        if (filters.release.startsWith("year:") && game.year !== filters.release.slice(5)) return false;
        if (filters.release.startsWith("decade:")) {
            if (!/^\d{4}$/.test(game.year) || Math.floor(Number(game.year) / 10) * 10 !== Number(filters.release.slice(7))) return false;
        }
        // The game cards display the rounded IGDB user rating in the hours field.
        if (filters.minimumRating && (!Number.isFinite(game.hours) || game.hours < Number(filters.minimumRating))) return false;
        return true;
    });
}

export function filterProgress(games: readonly Game[], statuses: ReadonlyMap<number, GameStatus>, progress: ProgressFilter): Game[] {
    // Filtering never sorts or renumbers the original ranking.
    return games.filter(game => {
        const status = statuses.get(game.id);
        switch (progress) {
            case "remaining": return status !== "Completed";
            case "completed": return status === "Completed";
            case "playing": return status === "Playing";
            case "quit": return status === "Quit";
            case "unstarted": return status === undefined;
            default: return true;
        }
    });
}

export function countProgress(games: readonly Game[], statuses: ReadonlyMap<number, GameStatus>): Record<ProgressFilter, number> {
    const counts = { all: games.length, remaining: 0, completed: 0, playing: 0, quit: 0, unstarted: 0 };
    for (const game of games) {
        const status = statuses.get(game.id);
        if (status === "Completed") counts.completed++;
        else if (status === "Playing") counts.playing++;
        else if (status === "Quit") counts.quit++;
        else if (status === undefined) counts.unstarted++;
    }
    counts.remaining = counts.all - counts.completed;
    return counts;
}
