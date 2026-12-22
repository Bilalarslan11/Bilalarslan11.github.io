import GamesList from "@/Components/Gaming/GamesList";
import type { Game } from "@/models/Game";
import type { GameStatusEntry } from "@/utils/gameStatusManager";
import {
    countProgress, defaultRankedFilters, filterMetadata, filterProgress, getReleaseOptions, indexStatuses,
    progressFilters, type RankedFilters,
} from "@/utils/rankedGameFilters";
import { Close, ExpandMore, FileDownloadOutlined, Search, Tune } from "@mui/icons-material";
import { useId, useMemo, useState } from "react";
import styles from "@/styles/ranked-games-filter.module.css";

interface Props {
    games: Game[];
    gameStatuses: GameStatusEntry[];
    statusesLoaded: boolean;
    statusesLoading: boolean;
    canEdit: boolean;
    onStatusUpdate: () => void;
}

export default function RankedGamesCatalog({
    games, gameStatuses, statusesLoaded, statusesLoading, canEdit, onStatusUpdate,
}: Props) {
    const [filters, setFilters] = useState<RankedFilters>(defaultRankedFilters);
    const [expanded, setExpanded] = useState(false);
    const filtersId = useId();
    const [exportError, setExportError] = useState<string | null>(null);
    const statuses = useMemo(() => indexStatuses(gameStatuses), [gameStatuses]);
    const releaseOptions = useMemo(() => getReleaseOptions(games), [games]);
    const metadataMatches = useMemo(() => filterMetadata(games, filters), [games, filters]);
    const counts = useMemo(() => countProgress(metadataMatches, statuses), [metadataMatches, statuses]);
    const visibleGames = useMemo(() => filterProgress(metadataMatches, statuses, statusesLoaded ? filters.progress : "all"),
        [metadataMatches, statuses, filters.progress, statusesLoaded]);
    const activeCount = Number(filters.progress !== "all") + Number(Boolean(filters.query.trim()))
        + Number(Boolean(filters.release)) + Number(Boolean(filters.minimumRating));
    const patchFilters = (patch: Partial<RankedFilters>) => setFilters(previous => ({ ...previous, ...patch }));

    const exportProgress = () => {
        setExportError(null);
        let objectUrl: string | undefined;
        try {
            objectUrl = URL.createObjectURL(new Blob([JSON.stringify(gameStatuses, null, 2)], { type: "application/json" }));
            const link = document.createElement("a");
            link.href = objectUrl;
            link.download = `game-statuses-${new Date().toISOString().split("T")[0]}.json`;
            document.body.appendChild(link);
            link.click();
            link.remove();
        } catch {
            setExportError("Couldn't export your progress. Try again.");
        } finally {
            if (objectUrl) {
                const url = objectUrl;
                window.setTimeout(() => URL.revokeObjectURL(url), 1000);
            }
        }
    };

    return (
        <>
            <section className={styles.filters} aria-label="Filter ranked games">
                <div className={styles.summary}>
                    <div className={styles.resultInfo}>
                        <span className={styles.results} role="status"><strong>{visibleGames.length}</strong> of {games.length} games</span>
                        {activeCount > 0 && <button type="button" onClick={() => setFilters(defaultRankedFilters)} className={styles.reset}>Clear filters</button>}
                    </div>
                    <button type="button" className={styles.toggle} aria-expanded={expanded} aria-controls={filtersId}
                        aria-label={activeCount ? `Filters, ${activeCount} active` : "Filters"}
                        onClick={() => setExpanded(previous => !previous)}>
                        <Tune fontSize="small" aria-hidden="true" />
                        Filters
                        {activeCount > 0 && <span className={styles.activeCount} title="Active filters">{activeCount}</span>}
                        <ExpandMore fontSize="small" aria-hidden="true" className={styles.chevron} />
                    </button>
                </div>
                <div id={filtersId} className={styles.disclosure} data-expanded={expanded} inert={!expanded} aria-hidden={!expanded}>
                    <div className={styles.disclosureClip}>
                        <div className={styles.details}>
                            <div className={styles.progressGroup} role="group" aria-label="Game progress">
                                {progressFilters.map(option => (
                                    <button key={option.key} type="button" className={styles.progressButton}
                                        data-tone={option.key} aria-pressed={filters.progress === option.key}
                                        disabled={option.key !== "all" && !statusesLoaded}
                                        onClick={() => patchFilters({ progress: option.key })}>
                                        <span className={styles.statusDot} aria-hidden="true" />
                                        <span>{option.label}</span>
                                        {(statusesLoaded || option.key === "all") && <span className={styles.count}>{counts[option.key]}</span>}
                                    </button>
                                ))}
                            </div>
                            <div className={styles.fields}>
                                <div className={styles.search}>
                                    <Search fontSize="small" aria-hidden="true" />
                                    <input type="search" placeholder="Search games…" aria-label="Search games by title" value={filters.query}
                                        onChange={event => patchFilters({ query: event.target.value })} />
                                    {filters.query && <button type="button" className={styles.clearSearch} aria-label="Clear search"
                                        onClick={() => patchFilters({ query: "" })}><Close fontSize="small" /></button>}
                                </div>
                                <label className={styles.selectField}>
                                    <span className={styles.fieldLabel}>Release</span>
                                    <select aria-label="Release year or decade" value={filters.release} onChange={event => patchFilters({ release: event.target.value })}>
                                        <option value="">All years</option>
                                        {releaseOptions.decades.length > 0 && (
                                            <optgroup label="Decades">
                                                {releaseOptions.decades.map(decade => <option key={decade} value={`decade:${decade}`}>{decade}s</option>)}
                                            </optgroup>
                                        )}
                                        {releaseOptions.years.length > 0 && (
                                            <optgroup label="Years">
                                                {releaseOptions.years.map(year => <option key={year} value={`year:${year}`}>{year}</option>)}
                                            </optgroup>
                                        )}
                                        {releaseOptions.hasUnknown && <option value="unknown">Unknown year</option>}
                                    </select>
                                </label>
                                <label className={styles.selectField}>
                                    <span className={styles.fieldLabel}>Rating</span>
                                    <select aria-label="Minimum displayed game rating" value={filters.minimumRating}
                                        onChange={event => patchFilters({ minimumRating: event.target.value })}>
                                        <option value="">Any rating</option>
                                        {[95, 90, 85, 80].map(rating => <option key={rating} value={rating}>{rating}+</option>)}
                                    </select>
                                </label>
                            </div>
                            <div className={styles.footer}>
                                <button type="button" className={styles.export} disabled={!canEdit || !gameStatuses.length}
                                    onClick={exportProgress} title="Download all saved game statuses">
                                    <FileDownloadOutlined fontSize="small" aria-hidden="true" /> Export progress
                                </button>
                            </div>
                            {exportError && <p className={styles.exportError} role="alert">{exportError}</p>}
                        </div>
                    </div>
                </div>
            </section>
            {visibleGames.length > 0 ? (
                <GamesList games={visibleGames} gameStatuses={gameStatuses} onStatusUpdate={onStatusUpdate}
                    valueLabel="/ 100" showStatusButton={canEdit} statusPending={statusesLoading && !statusesLoaded} disableLink />
            ) : (
                <div className={styles.empty}>
                    <Search sx={{ fontSize: 30 }} aria-hidden="true" />
                    <p>No games match these filters.</p>
                    <button type="button" onClick={() => setFilters(defaultRankedFilters)} className={styles.reset}>Clear filters</button>
                </div>
            )}
        </>
    );
}
