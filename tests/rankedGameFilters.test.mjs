import test from "node:test";
import assert from "node:assert/strict";
import {
    countProgress, defaultRankedFilters, filterMetadata, filterProgress, getReleaseOptions, indexStatuses, releaseYearFromTimestamp,
} from "../utils/rankedGameFilters.ts";

const games = [
    { id: 12, rank: 1, title: "Red Dead Redemption 2", year: "2018", hours: 96 },
    { id: 14, rank: 2, title: "The Legend of Zelda: Breath of the Wild", year: "2017", hours: 95 },
    { id: 17, rank: 4, title: "Baldur's Gate 3", year: "2023", hours: 94 },
    { id: 22, rank: 7, title: "Portal 2", year: "2011", hours: 89 },
    { id: 30, rank: 9, title: "Pokémon", year: "", hours: 0 },
];
const statuses = [
    { id: 12, status: "Completed", name: games[0].title },
    { id: 14, status: "Playing", name: games[1].title },
    { id: 22, status: "Quit", name: games[3].title },
    { id: 999, status: "Completed", name: "Outside the ranking" },
];
const indexed = indexStatuses(statuses);
const ranks = list => list.map(game => game.rank);

test("completed and remaining are complementary and preserve published ranks", () => {
    assert.deepEqual(ranks(filterProgress(games, indexed, "all")), [1, 2, 4, 7, 9]);
    assert.deepEqual(ranks(filterProgress(games, indexed, "completed")), [1]);
    assert.deepEqual(ranks(filterProgress(games, indexed, "remaining")), [2, 4, 7, 9]);
    assert.deepEqual(ranks(filterProgress(games, indexed, "playing")), [2]);
    assert.deepEqual(ranks(filterProgress(games, indexed, "quit")), [7]);
    assert.deepEqual(ranks(filterProgress(games, indexed, "unstarted")), [4, 9]);
});

test("status counts ignore games not in the current ranking", () => {
    assert.deepEqual(countProgress(games, indexed), {
        all: 5, remaining: 4, completed: 1, playing: 1, quit: 1, unstarted: 2,
    });
});

test("title, release and displayed rating can be combined with progress", () => {
    const matches = filterMetadata(games, { ...defaultRankedFilters, release: "decade:2010", minimumRating: "90" });
    assert.deepEqual(ranks(matches), [1, 2]);
    assert.deepEqual(ranks(filterProgress(matches, indexed, "remaining")), [2]);
    assert.deepEqual(ranks(filterMetadata(games, { ...defaultRankedFilters, query: "zelda wild", release: "year:2017" })), [2]);
    assert.deepEqual(ranks(filterMetadata(games, { ...defaultRankedFilters, query: "Baldurs Gate" })), [4]);
    assert.deepEqual(ranks(filterMetadata(games, { ...defaultRankedFilters, query: "pokemon" })), [9]);
    assert.deepEqual(ranks(filterMetadata(games, { ...defaultRankedFilters, release: "unknown" })), [9]);
    assert.deepEqual(filterMetadata(games, { ...defaultRankedFilters, query: "does not exist" }), []);
});

test("release options are data-driven and UTC year parsing is safe", () => {
    assert.deepEqual(getReleaseOptions(games), { years: [2023, 2018, 2017, 2011], decades: [2020, 2010], hasUnknown: true });
    assert.equal(releaseYearFromTimestamp(Date.UTC(2023, 0, 1) / 1000), "2023");
    assert.equal(releaseYearFromTimestamp(undefined), "");
    assert.equal(releaseYearFromTimestamp(Infinity), "");
});

test("completing a previously unstarted game removes it from remaining without renumbering", () => {
    const updated = indexStatuses([...statuses, { id: 17, status: "Completed", name: games[2].title }]);
    assert.deepEqual(ranks(filterProgress(games, updated, "remaining")), [2, 7, 9]);
    assert.deepEqual(ranks(filterProgress(games, updated, "completed")), [1, 4]);
    assert.deepEqual(ranks(games), [1, 2, 4, 7, 9]);
});
