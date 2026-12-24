export type OddSpinDifficulty = 'Easy' | 'Medium' | 'Hard' | 'Expert';

export type OddSpinDifficultyConfig = {
    id: OddSpinDifficulty;
    rows: number;
    columns: number;
    rotationMs: number;
};

export const ODD_SPIN_DIFFICULTIES: readonly OddSpinDifficultyConfig[] = [
    { id: 'Easy', rows: 4, columns: 4, rotationMs: 2500 },
    { id: 'Medium', rows: 6, columns: 6, rotationMs: 2000 },
    { id: 'Hard', rows: 8, columns: 8, rotationMs: 1600 },
    { id: 'Expert', rows: 10, columns: 10, rotationMs: 1300 },
];

export const ODD_SPIN_BOARD_GAP = 6;
export const ODD_SPIN_POINTS_PER_ROUND = 100;
export const ODD_SPIN_ROUND_HISTORY_LIMIT = 20;
export const ODD_SPIN_SESSION_HISTORY_LIMIT = 10;
export const ODD_SPIN_SESSION_ROUND_LIMIT = 20;

export function getOddSpinConfig(difficulty: OddSpinDifficulty) {
    return ODD_SPIN_DIFFICULTIES.find((item) => item.id === difficulty) || ODD_SPIN_DIFFICULTIES[0];
}

