import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, LayoutChangeEvent, Platform, Pressable, ScrollView, Text, TouchableOpacity, Vibration, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming, type SharedValue } from 'react-native-reanimated';
import { ArrowLeft, CheckCircle2, Clock3, Pause, Play, RotateCcw } from 'lucide-react-native';
import { getOddSpinConfig, ODD_SPIN_BOARD_GAP, ODD_SPIN_DIFFICULTIES, ODD_SPIN_POINTS_PER_ROUND, ODD_SPIN_SESSION_ROUND_LIMIT, type OddSpinDifficulty } from '../lib/oddSpinConfig';
import { calculateOddSpinAccuracy, createOddSpinRound, type OddSpinCell } from '../lib/oddSpinEngine';
import { getOddSpinPersonalBest, saveOddSpinResult, saveOddSpinSession, type OddSpinResult, type OddSpinUnfinishedRound } from '../lib/oddSpinHistory';

type Phase = 'countdown' | 'playing' | 'paused' | 'result';
type Props = { isScreenFocused: boolean; onBack: () => void; onComplete: () => void };
const BOARD_BLUE = '#1e3a8a';
const RING = '#60a5fa';

const MovingDot = memo(function MovingDot({ cell, cellSize, gap, clock }: { cell: OddSpinCell; cellSize: number; gap: number; clock: SharedValue<number> }) {
    const angle = (cell.angle * Math.PI) / 180;
    const orbitRadius = Math.max(3, cellSize * 0.32);
    const glowSize = 7.6;
    const center = cellSize / 2;
    const animatedStyle = useAnimatedStyle(() => ({
        transform: [{ rotateZ: `${cell.direction * clock.value * 360}deg` }],
    }), [cell.direction]);
    return <Animated.View pointerEvents="none" style={[
        { position: 'absolute', left: cell.column * (cellSize + gap), top: cell.row * (cellSize + gap), width: cellSize, height: cellSize },
        animatedStyle,
    ]}>
        <View style={{ position: 'absolute', left: center + Math.cos(angle) * orbitRadius - glowSize / 2, top: center + Math.sin(angle) * orbitRadius - glowSize / 2, width: glowSize, height: glowSize, borderRadius: glowSize / 2, backgroundColor: 'rgba(255,255,255,0.24)' }} />
        <View style={{ position: 'absolute', left: center + Math.cos(angle) * orbitRadius - 2.1, top: center + Math.sin(angle) * orbitRadius - 2.1, width: 4.2, height: 4.2, borderRadius: 2.1, backgroundColor: '#fff' }} />
    </Animated.View>;
});

function formatTime(milliseconds: number) {
    const seconds = Math.floor(milliseconds / 1000);
    return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}

function formatDuration(milliseconds: number) {
    return `${(milliseconds / 1000).toFixed(2)} s`;
}

function makeRound(difficulty: OddSpinDifficulty, previousTarget: React.MutableRefObject<number | null>) {
    const next = createOddSpinRound(difficulty, previousTarget.current);
    previousTarget.current = next.targetIndex;
    return next;
}

export default function SpotTheOddSpinScreen({ isScreenFocused, onBack, onComplete }: Props) {
    const [boardArea, setBoardArea] = useState({ width: 0, height: 0 });
    const [difficulty, setDifficulty] = useState<OddSpinDifficulty>('Easy');
    const [, setRoundGeneration] = useState(0);
    const [roundNumber, setRoundNumber] = useState(1);
    const [score, setScore] = useState(0);
    const [attempts, setAttempts] = useState(0);
    const [incorrectAttempts, setIncorrectAttempts] = useState(0);
    const [phase, setPhase] = useState<Phase>('countdown');
    const [countdownMs, setCountdownMs] = useState(3000);
    const [elapsedMs, setElapsedMs] = useState(0);
    const [errorIndex, setErrorIndex] = useState<number | null>(null);
    const [result, setResult] = useState<OddSpinResult | null>(null);
    const [best, setBest] = useState<OddSpinResult | null>(null);
    const [slowMotion, setSlowMotion] = useState(false);
    const clock = useSharedValue(0);
    const previousTarget = useRef<number | null>(null);
    const roundRef = useRef(makeRound('Easy', previousTarget));
    const sessionIdRef = useRef<string | null>(null);
    const sessionStartedAtRef = useRef(new Date().toISOString());
    const sessionRoundsRef = useRef<OddSpinResult[]>([]);
    const sessionRoundCountRef = useRef(0);
    const sessionDifficultiesRef = useRef(new Set<OddSpinDifficulty>());
    const attemptsRef = useRef(0);
    const incorrectRef = useRef(0);
    const elapsedRef = useRef(0);
    const countdownRef = useRef(3000);
    const displayedCountdownSecond = useRef(3);
    const displayedElapsedSecond = useRef(0);
    const lastTick = useRef(Date.now());
    const pausedPhase = useRef<'countdown' | 'playing'>('playing');
    const phaseRef = useRef<Phase>('countdown');
    const currentDifficultyRef = useRef(difficulty);
    const currentRoundNumberRef = useRef(roundNumber);
    const hasLoggedCompletion = useRef(false);
    const errorTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
    const appIsActive = useRef(AppState.currentState !== 'background');
    const config = useMemo(() => getOddSpinConfig(difficulty), [difficulty]);
    currentDifficultyRef.current = difficulty;
    currentRoundNumberRef.current = roundNumber;
    if (sessionIdRef.current === null) sessionIdRef.current = `odd-spin-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    const gridGap = ODD_SPIN_BOARD_GAP;
    const board = roundRef.current;
    const gridFit = boardArea.width > 0 && boardArea.height > 0
        ? Math.min((boardArea.width - gridGap * (config.columns - 1)) / config.columns, (boardArea.height - gridGap * (config.rows - 1)) / config.rows)
        : 0;
    const cellSize = Math.max(0, Math.min(gridFit, 56));
    const boardWidth = cellSize * config.columns + gridGap * (config.columns - 1);
    const boardHeight = cellSize * config.rows + gridGap * (config.rows - 1);

    const setPhaseSafe = useCallback((next: Phase) => { phaseRef.current = next; setPhase(next); }, []);

    const accountUntilNow = useCallback(() => {
        const now = Date.now();
        const delta = Math.max(0, now - lastTick.current);
        lastTick.current = now;
        if (phaseRef.current === 'countdown') {
            countdownRef.current = Math.max(0, countdownRef.current - delta);
            const shownSecond = Math.ceil(countdownRef.current / 1000);
            if (shownSecond !== displayedCountdownSecond.current) {
                displayedCountdownSecond.current = shownSecond;
                setCountdownMs(countdownRef.current);
            }
        } else if (phaseRef.current === 'playing') {
            elapsedRef.current += delta;
            const shownSecond = Math.floor(elapsedRef.current / 1000);
            if (shownSecond !== displayedElapsedSecond.current) {
                displayedElapsedSecond.current = shownSecond;
                setElapsedMs(elapsedRef.current);
            }
        }
    }, []);

    useEffect(() => {
        let mounted = true;
        void getOddSpinPersonalBest(difficulty).then((personalBest) => {
            if (!mounted) return;
            setBest(personalBest);
        });
        return () => { mounted = false; };
    }, [difficulty]);

    useEffect(() => {
        const subscription = AppState.addEventListener('change', (state) => {
            const foreground = state !== 'background';
            if (appIsActive.current && !foreground && (phaseRef.current === 'playing' || phaseRef.current === 'countdown')) {
                pausedPhase.current = phaseRef.current;
                accountUntilNow();
                setPhaseSafe('paused');
            }
            appIsActive.current = foreground;
        });
        return () => subscription.remove();
    }, [accountUntilNow, setPhaseSafe]);

    useEffect(() => {
        if (phase !== 'playing' || !isScreenFocused || !appIsActive.current) {
            cancelAnimation(clock);
            return;
        }
        const revolutionMs = config.rotationMs * (slowMotion ? 2 : 1);
        const progress = Math.min(0.999999, Math.max(0, clock.value));
        const loop = withRepeat(withTiming(1, { duration: revolutionMs, easing: Easing.linear }), -1, false);
        clock.value = progress > 0.000001
            ? withSequence(
                withTiming(1, { duration: Math.max(1, revolutionMs * (1 - progress)), easing: Easing.linear }),
                withTiming(0, { duration: 0 }),
                loop,
            )
            : loop;
        return () => cancelAnimation(clock);
    }, [phase, isScreenFocused, difficulty, config.rotationMs, slowMotion, clock]);

    useEffect(() => {
        if ((phase !== 'playing' && phase !== 'countdown') || !isScreenFocused || !appIsActive.current) return;
        lastTick.current = Date.now();
        const interval = setInterval(() => {
            const now = Date.now();
            const delta = Math.max(0, now - lastTick.current);
            lastTick.current = now;
            if (phaseRef.current === 'countdown') {
                const next = Math.max(0, countdownRef.current - delta);
                countdownRef.current = next;
                const shownSecond = Math.ceil(next / 1000);
                if (shownSecond !== displayedCountdownSecond.current) {
                    displayedCountdownSecond.current = shownSecond;
                    setCountdownMs(next);
                }
                if (next === 0) {
                    elapsedRef.current = 0;
                    displayedElapsedSecond.current = 0;
                    setElapsedMs(0);
                    lastTick.current = now;
                    setPhaseSafe('playing');
                }
            } else if (phaseRef.current === 'playing') {
                elapsedRef.current += delta;
                const shownSecond = Math.floor(elapsedRef.current / 1000);
                if (shownSecond !== displayedElapsedSecond.current) {
                    displayedElapsedSecond.current = shownSecond;
                    setElapsedMs(elapsedRef.current);
                }
            }
        }, 80);
        return () => clearInterval(interval);
    }, [phase, isScreenFocused, setPhaseSafe]);

    useEffect(() => () => {
        if (errorTimeout.current) clearTimeout(errorTimeout.current);
        cancelAnimation(clock);
    }, [clock]);

    useEffect(() => () => {
        const rounds = [...sessionRoundsRef.current];
        const currentPhase = phaseRef.current;
        const activeElapsed = elapsedRef.current + (currentPhase === 'playing' ? Math.max(0, Date.now() - lastTick.current) : 0);
        let unfinishedRound: OddSpinUnfinishedRound | undefined;
        if ((currentPhase === 'playing' || currentPhase === 'paused') && (attemptsRef.current > 0 || activeElapsed > 0)) {
            unfinishedRound = {
                difficulty: currentDifficultyRef.current,
                roundNumber: currentRoundNumberRef.current,
                elapsedMs: activeElapsed,
                totalAttempts: attemptsRef.current,
                incorrectAttempts: incorrectRef.current,
                accuracy: attemptsRef.current > 0 ? calculateOddSpinAccuracy(attemptsRef.current, incorrectRef.current) : 0,
            };
        }
        if (!rounds.length && !unfinishedRound) return;
        void saveOddSpinSession({
            sessionId: sessionIdRef.current || `odd-spin-${Date.now()}`,
            startedAt: sessionStartedAtRef.current,
            exitedAt: new Date().toISOString(),
            totalScore: rounds[rounds.length - 1]?.score || 0,
            roundsPlayed: sessionRoundCountRef.current,
            difficulties: [...new Set([...sessionDifficultiesRef.current, ...(unfinishedRound ? [unfinishedRound.difficulty] : [])])],
            rounds,
            ...(unfinishedRound ? { unfinishedRound } : {}),
        }).catch(() => undefined);
    }, []);

    const finishRound = useCallback(async () => {
        if (phaseRef.current !== 'playing') return;
        const finalElapsed = elapsedRef.current;
        const nextScore = score + ODD_SPIN_POINTS_PER_ROUND;
        const nextAttempts = attemptsRef.current;
        const nextIncorrect = incorrectRef.current;
        const record: OddSpinResult = {
            difficulty,
            roundNumber,
            completionTimeMs: finalElapsed,
            totalAttempts: nextAttempts,
            incorrectAttempts: nextIncorrect,
            accuracy: calculateOddSpinAccuracy(nextAttempts, nextIncorrect),
            score: nextScore,
            completedAt: new Date().toISOString(),
            sessionId: sessionIdRef.current || undefined,
        };
        sessionRoundsRef.current.push(record);
        if (sessionRoundsRef.current.length > ODD_SPIN_SESSION_ROUND_LIMIT) sessionRoundsRef.current.shift();
        sessionRoundCountRef.current += 1;
        sessionDifficultiesRef.current.add(difficulty);
        setAttempts(nextAttempts);
        setScore(nextScore);
        setResult(record);
        setBest((previous) => previous === null || record.completionTimeMs < previous.completionTimeMs ? record : previous);
        setPhaseSafe('result');
        if (Platform.OS !== 'web') Vibration.vibrate(12);
        try {
            const saved = await saveOddSpinResult(record);
            setBest(saved.personalBest);
        } catch {
            // The round remains playable if device storage is temporarily unavailable.
        }
        if (!hasLoggedCompletion.current) {
            hasLoggedCompletion.current = true;
            onComplete();
        }
    }, [difficulty, onComplete, roundNumber, score, setPhaseSafe]);

    const selectCircle = useCallback((index: number) => {
        if (phaseRef.current !== 'playing' || !isScreenFocused || !appIsActive.current) return;
        attemptsRef.current += 1;
        setAttempts(attemptsRef.current);
        if (index === roundRef.current.targetIndex) {
            void finishRound();
            return;
        }
        incorrectRef.current += 1;
        setIncorrectAttempts(incorrectRef.current);
        setErrorIndex(index);
        if (errorTimeout.current) clearTimeout(errorTimeout.current);
        errorTimeout.current = setTimeout(() => setErrorIndex(null), 500);
    }, [finishRound, isScreenFocused]);

    const restartRound = useCallback((nextDifficulty = difficulty, incrementRound = false) => {
        if (errorTimeout.current) clearTimeout(errorTimeout.current);
        setErrorIndex(null);
        cancelAnimation(clock);
        clock.value = 0;
        previousTarget.current = nextDifficulty === difficulty ? roundRef.current.targetIndex : null;
        roundRef.current = makeRound(nextDifficulty, previousTarget);
        setRoundGeneration((value) => value + 1);
        if (nextDifficulty !== difficulty) {
            setDifficulty(nextDifficulty);
            setBest(null);
        }
        attemptsRef.current = 0;
        incorrectRef.current = 0;
        elapsedRef.current = 0;
        countdownRef.current = 3000;
        displayedCountdownSecond.current = 3;
        displayedElapsedSecond.current = 0;
        setAttempts(0);
        setIncorrectAttempts(0);
        setElapsedMs(0);
        setCountdownMs(3000);
        setResult(null);
        if (incrementRound) setRoundNumber((value) => value + 1);
        lastTick.current = Date.now();
        setPhaseSafe('countdown');
    }, [clock, difficulty, setPhaseSafe]);

    const togglePause = () => {
        if (phase === 'playing' || phase === 'countdown') {
            pausedPhase.current = phase;
            accountUntilNow();
            setPhaseSafe('paused');
        } else if (phase === 'paused') {
            lastTick.current = Date.now();
            setPhaseSafe(pausedPhase.current);
        }
    };

    const onBoardLayout = (event: LayoutChangeEvent) => setBoardArea({ width: event.nativeEvent.layout.width, height: event.nativeEvent.layout.height });

    if (phase === 'result' && result) return <OddSpinResultScreen result={result} best={best} onSelectDifficulty={(next) => restartRound(next)} onNext={() => restartRound(difficulty, true)} onBack={onBack} />;

    return (
        <View className="flex-1 bg-slate-50">
            <View className="rounded-b-[28px] bg-blue-700 px-4 pb-4 pt-2">
                <TouchableOpacity accessibilityRole="button" accessibilityLabel="Back to Brain Games" onPress={onBack} className="mb-2 h-10 flex-row items-center"><ArrowLeft size={20} color="white" /><Text className="ml-2 font-semibold text-white">Brain Games</Text></TouchableOpacity>
                <Text className="text-[24px] font-bold text-white">Spot the Odd Spin</Text>
                <Text className="mt-1 text-sm text-blue-100">Find the one circle rotating anticlockwise.</Text>
                <Text className="mt-1 text-[10px] text-blue-100">A recreational visual attention and focus game.</Text>
                <View className="mt-4 flex-row rounded-2xl border border-blue-500 bg-blue-800/40 px-3 py-3">
                    <Stat label="ROUND" value={String(roundNumber).padStart(2, '0')} align="left" />
                    <Stat label="TIME" value={phase === 'countdown' ? `0${Math.ceil(countdownMs / 1000)}` : formatTime(elapsedMs)} align="center" />
                    <Stat label="SCORE" value={String(score)} align="right" />
                </View>
            </View>

            <DifficultySelector difficulty={difficulty} onSelect={(next) => restartRound(next)} />

            <View className="mx-4 mt-3 flex-1 items-center justify-center rounded-2xl border border-slate-200" style={{ backgroundColor: BOARD_BLUE }} onLayout={onBoardLayout}>
                {boardArea.width > 0 && cellSize > 0 ? <RingBoard board={board} cellSize={cellSize} gap={gridGap} width={boardWidth} height={boardHeight} columns={config.columns} rows={config.rows} errorIndex={errorIndex} phase={phase} countdownMs={countdownMs} isInteractive={isScreenFocused && appIsActive.current} clock={clock} onSelect={selectCircle} /> : null}
            </View>

            <View className="px-4 pb-2 pt-3">
                <Text className="mb-2 text-center text-xs text-slate-600">Observe carefully and tap the odd circle.</Text>
                <View className="flex-row gap-2">
                    <TouchableOpacity accessibilityRole="button" onPress={togglePause} className="h-12 flex-1 flex-row items-center justify-center rounded-xl border border-slate-200 bg-white">
                        {phase === 'paused' ? <Play size={18} color="#334155" /> : <Pause size={18} color="#334155" />}
                        <Text className="ml-2 font-bold text-slate-700">{phase === 'paused' ? 'Resume' : 'Pause'}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity accessibilityRole="button" onPress={() => restartRound(difficulty)} className="h-12 flex-1 flex-row items-center justify-center rounded-xl bg-blue-600"><RotateCcw size={17} color="white" /><Text className="ml-2 font-bold text-white">New round</Text></TouchableOpacity>
                </View>
                <TouchableOpacity accessibilityRole="switch" accessibilityState={{ checked: slowMotion }} onPress={() => setSlowMotion((value) => !value)} className="mt-2 self-center px-3 py-1"><Text className="text-xs font-medium text-blue-700">{slowMotion ? '✓ Slower motion on' : 'Slower motion off'}</Text></TouchableOpacity>
            </View>
        </View>
    );
}

function Stat({ label, value, align }: { label: string; value: string; align: 'left' | 'center' | 'right' }) {
    const alignment = align === 'center' ? 'center' : align === 'right' ? 'flex-end' : 'flex-start';
    return <View className="flex-1" style={{ alignItems: alignment }}><Text className="text-[10px] tracking-[1.5px] text-blue-100" style={{ textAlign: align }}>{label}</Text><Text className="mt-1 text-lg font-bold text-white" style={{ textAlign: align }}>{value}</Text></View>;
}

const RingBoard = memo(function RingBoard({ board, cellSize, gap, width, height, columns, rows, errorIndex, phase, countdownMs, isInteractive, clock, onSelect }: {
    board: { targetIndex: number; cells: OddSpinCell[] };
    cellSize: number;
    gap: number;
    width: number;
    height: number;
    columns: number;
    rows: number;
    errorIndex: number | null;
    phase: Phase;
    countdownMs: number;
    isInteractive: boolean;
    clock: SharedValue<number>;
    onSelect: (index: number) => void;
}) {
    return <View style={{ width, height, position: 'relative' }}>
        <Svg width={width} height={height} pointerEvents="none">
            {board.cells.map((cell, index) => {
                const x = cell.column * (cellSize + gap) + cellSize / 2;
                const y = cell.row * (cellSize + gap) + cellSize / 2;
                const radius = Math.max(3, cellSize * 0.32);
                return <Circle key={index} cx={x} cy={y} r={radius} fill="none" stroke={index === errorIndex ? '#d98787' : RING} strokeWidth={Math.max(1.4, cellSize * 0.065)} />;
            })}
        </Svg>
        <View pointerEvents="none" style={{ position: 'absolute', inset: 0 }}>
            {board.cells.map((cell, index) => <MovingDot key={`dot-${index}`} cell={cell} cellSize={cellSize} gap={gap} clock={clock} />)}
        </View>
        <View style={{ position: 'absolute', inset: 0, flexDirection: 'row', flexWrap: 'wrap' }}>
            {board.cells.map((cell, index) => <TouchableOpacity key={`hit-${index}`} accessibilityRole="button" accessibilityLabel={`Circle row ${cell.row + 1}, column ${cell.column + 1}`} disabled={phase !== 'playing' || !isInteractive} onPress={() => onSelect(index)} style={{ width: cellSize, height: cellSize, marginRight: cell.column === columns - 1 ? 0 : gap, marginBottom: cell.row === rows - 1 ? 0 : gap, borderRadius: 12, backgroundColor: index === errorIndex ? 'rgba(218,114,114,0.14)' : 'transparent' }} />)}
        </View>
        {phase === 'countdown' || phase === 'paused' ? <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}><Text className="text-5xl font-bold text-white">{phase === 'countdown' ? Math.max(1, Math.ceil(countdownMs / 1000)) : 'Paused'}</Text></View> : null}
    </View>;
});

function OddSpinResultScreen({ result, best, onSelectDifficulty, onNext, onBack }: { result: OddSpinResult; best: OddSpinResult | null; onSelectDifficulty: (difficulty: OddSpinDifficulty) => void; onNext: () => void; onBack: () => void }) {
    const isPersonalBest = best?.completedAt === result.completedAt;
    return <View className="flex-1 bg-slate-50">
        <View className="rounded-b-[28px] bg-blue-700 px-4 pb-4 pt-2">
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Exit Spot the Odd Spin" onPress={onBack} className="mb-3 h-10 flex-row items-center"><ArrowLeft size={20} color="white" /><Text className="ml-2 font-semibold text-white">Exit Game</Text></TouchableOpacity>
            <View className="flex-row items-center justify-between">
                <View><Text className="text-2xl font-bold text-white">Round complete</Text><Text className="mt-1 text-sm text-blue-100">Nice focus. You found the odd spin.</Text></View>
                <View className="rounded-full bg-blue-800 px-3 py-2"><Text className="text-xs font-bold text-white">{result.difficulty} · R{String(result.roundNumber).padStart(2, '0')}</Text></View>
            </View>
        </View>

        <DifficultySelector difficulty={result.difficulty} onSelect={onSelectDifficulty} />
        <ScrollView className="mt-3 flex-1" contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 16 }} showsVerticalScrollIndicator={false}>
            <View className="rounded-3xl border border-slate-200 bg-white p-4">
                <View className="mb-3 flex-row items-center"><CheckCircle2 size={21} color="#16a34a" /><Text className="ml-2 text-base font-bold text-slate-900">Your round</Text></View>
                <View className="flex-row flex-wrap justify-between gap-y-2">
                    <ResultMetric label="COMPLETION TIME" value={formatDuration(result.completionTimeMs)} accent />
                    <ResultMetric label="TOTAL ATTEMPTS" value={String(result.totalAttempts)} />
                    <ResultMetric label="INCORRECT ATTEMPTS" value={String(result.incorrectAttempts)} />
                    <ResultMetric label="ACCURACY" value={`${result.accuracy}%`} />
                    <ResultMetric label="SCORE" value={String(result.score)} />
                    <ResultMetric label="PERSONAL BEST" value={best ? formatDuration(best.completionTimeMs) : '—'} accent={isPersonalBest} />
                </View>
                {isPersonalBest ? <Text className="mt-3 text-center text-sm font-semibold text-emerald-700">A new personal best for {result.difficulty}!</Text> : null}
            </View>

        </ScrollView>

        <View className="flex-row gap-3 px-4 pb-3 pt-2">
            <TouchableOpacity accessibilityRole="button" onPress={onBack} className="h-14 flex-1 items-center justify-center rounded-2xl border border-blue-200 bg-white"><Text className="font-bold text-blue-700">Exit Game</Text></TouchableOpacity>
            <TouchableOpacity accessibilityRole="button" onPress={onNext} className="h-14 flex-1 items-center justify-center rounded-2xl bg-blue-600"><Text className="font-bold text-white">Next Round</Text></TouchableOpacity>
        </View>
    </View>;
}

function DifficultySelector({ difficulty, onSelect }: { difficulty: OddSpinDifficulty; onSelect: (difficulty: OddSpinDifficulty) => void }) {
    return <View className="mx-4 mt-3 rounded-xl border border-slate-200 bg-white p-1">
        <View className="flex-row">
            {ODD_SPIN_DIFFICULTIES.map((item) => {
                const active = item.id === difficulty;
                return <Pressable key={item.id} hitSlop={3} accessibilityRole="button" accessibilityState={{ selected: active }} accessibilityLabel={`${item.id} difficulty, ${item.rows} by ${item.columns}`} onPress={() => onSelect(item.id)} className="h-11 flex-1 items-center justify-center rounded-lg" style={active ? { backgroundColor: '#2563eb', borderWidth: 1, borderColor: '#2563eb' } : undefined}>
                    <Text numberOfLines={1} adjustsFontSizeToFit className="px-0.5 text-[11px] font-semibold" style={{ color: active ? 'white' : '#475569' }}>{item.id}</Text>
                </Pressable>;
            })}
        </View>
    </View>;
}

function ResultMetric({ label, value, accent = false }: { label: string; value: string; accent?: boolean }) {
    return <View className="w-[48.5%] rounded-2xl bg-blue-50 px-3 py-3">
        <Text className="text-[10px] font-semibold tracking-[1px] text-slate-500">{label}</Text>
        <Text numberOfLines={1} adjustsFontSizeToFit className="mt-1 text-2xl font-bold" style={{ color: accent ? '#2563eb' : '#0f172a' }}>{value}</Text>
    </View>;
}
