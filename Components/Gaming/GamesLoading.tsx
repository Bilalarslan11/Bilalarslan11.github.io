import styles from "@/styles/games-loading.module.css";

export function LoadingSpinner() {
    return <span className={styles.spinner} aria-hidden="true" />;
}

export function GamesSkeleton() {
    return (
        <section className={styles.skeletonSection}>
            <div className={styles.skeletonHeader}>
                <span className={styles.loadingLabel} role="status"><LoadingSpinner /> Loading the top games…</span>
                <span className={styles.skeletonControls} aria-hidden="true">
                    <span className={styles.shimmer} /><span className={styles.shimmer} />
                </span>
            </div>
            <div className="grid grid-cols-3 gap-2 min-w-0 sm:gap-4 md:gap-12 lg:grid-cols-4 xl:grid-cols-5" aria-hidden="true" aria-busy="true">
                {Array.from({ length: 10 }, (_, index) => (
                    <div key={index} className={styles.skeletonCard}>
                        <div className={`${styles.skeletonCover} ${styles.shimmer}`} />
                        <div className={styles.skeletonInfo}>
                            <span className={`${styles.skeletonRank} ${styles.shimmer}`} />
                            <span className={styles.skeletonTitle}>
                                <span className={styles.shimmer} /><span className={styles.shimmer} />
                            </span>
                            <span className={`${styles.skeletonScore} ${styles.shimmer}`} />
                        </div>
                    </div>
                ))}
            </div>
        </section>
    );
}
