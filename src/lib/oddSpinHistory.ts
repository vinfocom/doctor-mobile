import { Platform } from 'react-native';
import { Directory, File, Paths } from 'expo-file-system';
import { getOddSpinConfig, ODD_SPIN_ROUND_HISTORY_LIMIT, ODD_SPIN_SESSION_HISTORY_LIMIT, ODD_SPIN_SESSION_ROUND_LIMIT, type OddSpinDifficulty } from './oddSpinConfig';

export type OddSpinResult = {
    difficulty: OddSpinDifficulty;
    roundNumber: number;
    completionTimeMs: number;
    totalAttempts: number;
    incorrectAttempts: number;
    accuracy: number;
    score: number;
    completedAt: string;
    sessionId?: string;
};

export type OddSpinUnfinishedRound = {
    difficulty: OddSpinDifficulty;
    roundNumber: number;
    elapsedMs: number;
    totalAttempts: number;
    incorrectAttempts: number;
    accuracy: number;
};

export type OddSpinSession = {
    sessionId: string;
    startedAt: string;
    exitedAt: string;
    totalScore: number;
    roundsPlayed: number;
    difficulties: OddSpinDifficulty[];
    rounds: OddSpinResult[];
    unfinishedRound?: OddSpinUnfinishedRound;
};

type OddSpinHistory = {
    version: 1;
    results: Partial<Record<OddSpinDifficulty, OddSpinResult[]>>;
    personalBests: Partial<Record<OddSpinDifficulty, OddSpinResult>>;
    sessions: OddSpinSession[];
};
const WEB_KEY = 'dapto:wellness:spot-the-odd-spin:history:v1';
const file = new File(Paths.document, 'dapto-odd-spin-history-v1.json');
let writeQueue: Promise<void> = Promise.resolve();

function emptyHistory(): OddSpinHistory {
    return { version: 1, results: {}, personalBests: {}, sessions: [] };
}

function findBest(results: OddSpinResult[]) {
    return results.reduce<OddSpinResult | null>((best, current) => best === null || current.completionTimeMs < best.completionTimeMs ? current : best, null);
}

function normalizeHistory(value: unknown): OddSpinHistory {
    if (!value || typeof value !== 'object') return emptyHistory();
    const candidate = value as Partial<OddSpinHistory> & Record<string, unknown>;
    if (candidate.version === 1 && candidate.results && typeof candidate.results === 'object') {
        const results = candidate.results;
        const computedBests = Object.fromEntries(Object.entries(results).map(([difficulty, rows]) => [difficulty, findBest(Array.isArray(rows) ? rows : [])]).filter(([, best]) => best !== null)) as Partial<Record<OddSpinDifficulty, OddSpinResult>>;
        return {
            version: 1,
            results: Object.fromEntries(Object.entries(results).map(([difficulty, rows]) => [difficulty, Array.isArray(rows) ? rows.slice(0, ODD_SPIN_ROUND_HISTORY_LIMIT) : []])) as Partial<Record<OddSpinDifficulty, OddSpinResult[]>>,
            personalBests: candidate.personalBests || computedBests,
            sessions: Array.isArray(candidate.sessions)
                ? candidate.sessions.slice(0, ODD_SPIN_SESSION_HISTORY_LIMIT).map((session) => ({ ...session, rounds: Array.isArray(session.rounds) ? session.rounds.slice(-ODD_SPIN_SESSION_ROUND_LIMIT) : [] }))
                : [],
        };
    }
    // Keep result history written by the first version of this feature.
    const results = value as Partial<Record<OddSpinDifficulty, OddSpinResult[]>>;
    return {
        version: 1,
        results: Object.fromEntries(Object.entries(results).map(([difficulty, rows]) => [difficulty, Array.isArray(rows) ? rows.slice(0, ODD_SPIN_ROUND_HISTORY_LIMIT) : []])) as Partial<Record<OddSpinDifficulty, OddSpinResult[]>>,
        personalBests: Object.fromEntries(Object.entries(results).map(([difficulty, rows]) => [difficulty, findBest(Array.isArray(rows) ? rows : [])]).filter(([, best]) => best !== null)) as Partial<Record<OddSpinDifficulty, OddSpinResult>>,
        sessions: [],
    };
}

async function readHistory(): Promise<OddSpinHistory> {
    try {
        if (Platform.OS === 'web') {
            const raw = globalThis.localStorage?.getItem(WEB_KEY);
            return raw ? normalizeHistory(JSON.parse(raw)) : emptyHistory();
        }
        if (!file.exists) return emptyHistory();
        return normalizeHistory(JSON.parse(await file.text()));
    } catch {
        return emptyHistory();
    }
}

async function writeHistory(history: OddSpinHistory) {
    const serialized = JSON.stringify(history);
    if (Platform.OS === 'web') {
        globalThis.localStorage?.setItem(WEB_KEY, serialized);
        return;
    }
    const directory = new Directory(Paths.document);
    if (!directory.exists) directory.create();
    file.write(serialized);
}

function updateHistory<T>(update: (history: OddSpinHistory) => T): Promise<T> {
    const operation = writeQueue.then(async () => {
        const history = await readHistory();
        const result = update(history);
        await writeHistory(history);
        return result;
    });
    writeQueue = operation.then(() => undefined, () => undefined);
    return operation;
}

export async function saveOddSpinResult(result: OddSpinResult) {
    return updateHistory((history) => {
        const previous = history.results[result.difficulty] || [];
        history.results[result.difficulty] = [result, ...previous].slice(0, ODD_SPIN_ROUND_HISTORY_LIMIT);
        const currentBest = history.personalBests[result.difficulty];
        if (!currentBest || result.completionTimeMs < currentBest.completionTimeMs) history.personalBests[result.difficulty] = result;
        return { results: history.results[result.difficulty] || [], personalBest: history.personalBests[result.difficulty] || result };
    });
}

export async function saveOddSpinSession(session: OddSpinSession) {
    await updateHistory((history) => {
        history.sessions = [{ ...session, rounds: session.rounds.slice(-ODD_SPIN_SESSION_ROUND_LIMIT) }, ...history.sessions.filter((item) => item.sessionId !== session.sessionId)].slice(0, ODD_SPIN_SESSION_HISTORY_LIMIT);
    });
}

export async function getOddSpinPersonalBest(difficulty: OddSpinDifficulty) {
    await writeQueue;
    const history = await readHistory();
    return history.personalBests[difficulty] || findBest(history.results[difficulty] || []);
}

export function oddSpinRotationDuration(difficulty: OddSpinDifficulty) {
    return getOddSpinConfig(difficulty).rotationMs;
}
