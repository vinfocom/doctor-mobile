export type WellnessSourceId = 'VISION' | 'COLOR_VISION' | 'HEARING' | 'SLEEP' | 'STRESS' | 'GENERAL';

export const WELLNESS_GENERAL_SOURCES: Record<WellnessSourceId, { label: string; url: string }[]> = {
    VISION: [
        { label: 'WHO: WHOeyes overview', url: 'https://www.who.int/teams/noncommunicable-diseases/sensory-functions-disability-and-rehabilitation/whoeyes' },
    ],
    COLOR_VISION: [
        { label: 'National Eye Institute: Color vision testing', url: 'https://www.nei.nih.gov/eye-health-information/eye-conditions-and-diseases/color-blindness/testing-color-vision-deficiency' },
    ],
    HEARING: [
        { label: 'WHO: Hearing screening', url: 'https://www.who.int/teams/noncommunicable-diseases/sensory-functions-disability-and-rehabilitation/ear-and-hearing-care/whoears' },
    ],
    SLEEP: [
        { label: 'CDC: About sleep', url: 'https://www.cdc.gov/sleep/about/' },
    ],
    STRESS: [
        { label: 'WHO: Stress information', url: 'https://www.who.int/news-room/questions-and-answers/item/stress' },
    ],
    GENERAL: [
        { label: 'WHO: Self-care and well-being', url: 'https://www.who.int/news-room/fact-sheets/detail/self-care-health-interventions' },
    ],
};
