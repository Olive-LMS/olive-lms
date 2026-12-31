import type { GradingScheme } from '@/fixtures/types'

/** The letter scale a new institution starts with. */
export const STANDARD_GRADING_SCHEME: Pick<GradingScheme, 'name' | 'bands'> = {
  name: 'Standard letter scale',
  bands: [
    { letter: 'A', min: 93, isPassing: true },
    { letter: 'A−', min: 90, isPassing: true },
    { letter: 'B+', min: 87, isPassing: true },
    { letter: 'B', min: 83, isPassing: true },
    { letter: 'B−', min: 80, isPassing: true },
    { letter: 'C+', min: 77, isPassing: true },
    { letter: 'C', min: 73, isPassing: true },
    { letter: 'C−', min: 70, isPassing: true },
    { letter: 'D+', min: 67, isPassing: true },
    { letter: 'D', min: 63, isPassing: true },
    { letter: 'D−', min: 60, isPassing: true },
    { letter: 'F', min: 0, isPassing: false },
  ],
}
