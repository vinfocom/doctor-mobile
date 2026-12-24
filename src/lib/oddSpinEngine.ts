import { getOddSpinConfig, type OddSpinDifficulty } from './oddSpinConfig';

export type OddSpinCell = { row: number; column: number; angle: number; direction: 1 | -1 };
export type OddSpinRound = { targetIndex: number; cells: OddSpinCell[] };

export function createOddSpinRound(difficulty: OddSpinDifficulty, previousTargetIndex: number | null): OddSpinRound {
    const { rows, columns } = getOddSpinConfig(difficulty);
    const count = rows * columns;
    let targetIndex = Math.floor(Math.random() * count);
    if (count > 1 && previousTargetIndex !== null && targetIndex === previousTargetIndex) {
        targetIndex = (targetIndex + 1 + Math.floor(Math.random() * (count - 1))) % count;
    }
    return {
        targetIndex,
        cells: Array.from({ length: count }, (_, index) => ({
            row: Math.floor(index / columns),
            column: index % columns,
            angle: Math.random() * 360,
            direction: index === targetIndex ? -1 : 1,
        })),
    };
}

export function calculateOddSpinAccuracy(attempts: number, incorrectAttempts: number) {
    if (attempts <= 0) return 100;
    return Math.round(((attempts - incorrectAttempts) / attempts) * 100);
}
