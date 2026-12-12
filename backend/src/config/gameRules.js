export const GAME_RULES = Object.freeze({
  initial: Object.freeze({
    money: 100,
    energy: 100,
    stress: 25,
    happiness: 70,
    academic: 50,
    skills: 35,
    social: 30,
    experience: 0,
    credits: 0,
    mainEventsCompleted: 0,
    mainEventsTotal: 20,
    advancedEventsCompleted: 0,
    randomEventsCompleted: 0,
    gameStatus: 'in_progress',
    graduationResult: null,
    semester: '大一上',
    week: 1,
    day: 1,
    period: 'Morning',
    location: '指南宮校門'
  }),
  bounds: Object.freeze({
    academic: [0, 200], skills: [0, 200], social: [0, 200], stress: [0, 200], money: [0, 200], experience: [0, 200],
    energy: [0, 100], happiness: [0, 100]
  }),
  coreStats: Object.freeze(['academic', 'skills', 'social', 'stress', 'money', 'experience']),
  aiEffects: Object.freeze({ perStatLimit: 10, generalBudget: 18, advancedBudget: 30, validationRetries: 1 }),
  semesterMainEventCounts: Object.freeze([3, 2, 3, 2, 3, 2, 3, 2]),
  maxEventsPerTurn: 1,
  randomEventProbability: 0.18,
  legacyMoneyUnitScale: 100,
  legacyCategoryEffects: Object.freeze({
    academics: Object.freeze({ skills: 2, experience: 1 }),
    social: Object.freeze({ skills: 1, experience: 3 }),
    work: Object.freeze({ skills: 2, experience: 2 }),
    campus_culture: Object.freeze({ skills: 1, experience: 2 }),
    transport: Object.freeze({ experience: 1 }),
    food: Object.freeze({ experience: 1 }),
    dormitory: Object.freeze({ skills: 1, experience: 1 }),
    life: Object.freeze({ experience: 2 }),
    wellbeing: Object.freeze({ experience: 1 }),
    campus_life: Object.freeze({ experience: 1 })
  }),
  graduation: Object.freeze({
    thresholds: Object.freeze({ honors: 125, distinction: 95, pass: 60 }),
    titles: Object.freeze([
      Object.freeze({ id: 'campus-organizer', title: '校園活動推手', when: { social: 126 } }),
      Object.freeze({ id: 'double-major', title: '跨域修課達人', when: { skills: 125, experience: 60 } }),
      Object.freeze({ id: 'resilient-graduate', title: '逆風前行者', when: { stress: 180 } }),
      Object.freeze({ id: 'well-rounded', title: '全方位探索者', when: { academic: 100, skills: 100, social: 100, experience: 80 } })
    ])
  }),
  periods: Object.freeze(['Morning', 'Afternoon', 'Evening', 'Night']),
  daysPerWeek: 7,
  weeksPerSemester: 18,
  semestersPerAcademicYear: 2
});
