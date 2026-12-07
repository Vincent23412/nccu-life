export const GAME_RULES = Object.freeze({
  initial: Object.freeze({
    money: 10000,
    energy: 100,
    stress: 20,
    happiness: 70,
    academic: 50,
    social: 30,
    credits: 0,
    semester: '第一學期',
    week: 1,
    day: 1,
    period: 'Morning',
    location: '指南宮校門'
  }),
  bounds: Object.freeze({ energy: [0, 100], stress: [0, 100], happiness: [0, 100], academic: [0, 100], social: [0, 100] }),
  periods: Object.freeze(['Morning', 'Afternoon', 'Evening', 'Night']),
  daysPerWeek: 7,
  weeksPerSemester: 18,
  semestersPerAcademicYear: 2
});
