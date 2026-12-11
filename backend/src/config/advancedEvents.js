// Content-only event records; eligibility and effects are evaluated by the engine.
export const ADVANCED_EVENTS = Object.freeze([
  {
    id: 'advanced-general-convener', type: 'ADVANCED', category: 'leadership', title: '接下總召的邀請',
    description: '籌備團隊希望你擔任下一場大型活動的總召。這會帶來責任，也讓你有機會把想法真正落實。',
    eligibleSemesters: [3, 4, 5, 6, 7], tags: ['組織', '領導'], repeatable: false, cooldown: null,
    conditions: { social: 50, experience: 5 }, history: { choiceIds: ['volunteer', 'join-casually'] }, probability: 1, weight: 1,
    choices: [
      { id: 'lead-event', label: '接下總召並組成工作團隊', description: '承擔高強度協調工作，累積領導經驗。', requirements: {}, effects: { skills: 8, social: 10, experience: 12, stress: 12 }, outcome: '活動順利落幕，團隊也記住了你帶領大家解決問題的方式。', flags: ['convener_completed'] },
      { id: 'co-lead', label: '提議和夥伴共同負責', description: '分擔壓力，仍能參與重要決策。', requirements: {}, effects: { skills: 5, social: 6, experience: 8, stress: 5 }, outcome: '你和夥伴分工合作，完成了一次扎實的活動籌備。', flags: ['convener_completed'] },
      { id: 'decline-convener', label: '婉拒，先完成目前承諾', description: '保留時間照顧課業與既有安排。', requirements: {}, effects: { academic: 2, stress: -3 }, outcome: '你坦誠說明目前的安排，團隊另找人接手。', flags: [] }
    ]
  },
  {
    id: 'advanced-double-major', type: 'ADVANCED', category: 'academics', title: '雙主修申請的抉擇',
    description: '跨領域課程讓你愈來愈確定另一個專業方向。你開始評估雙主修所需的時間與投入。',
    eligibleSemesters: [2, 3, 4, 5], tags: ['雙主修', '跨域'], repeatable: false, cooldown: null,
    conditions: { academic: 65, skills: 40 }, history: { choiceIds: ['start-outline', 'join-discussion', 'read-only'] }, probability: 1, weight: 1,
    choices: [
      { id: 'apply-double-major', label: '正式準備雙主修申請', description: '投入時間規劃課程與申請資料。', requirements: {}, effects: { academic: 6, skills: 10, experience: 8, stress: 8 }, outcome: '你完成申請準備，也開始規劃更長期的跨域修課路徑。', flags: ['double_major_started'] },
      { id: 'take-electives', label: '先用選修課持續探索', description: '保留彈性，循序累積第二專長。', requirements: {}, effects: { academic: 3, skills: 7, experience: 4, stress: 2 }, outcome: '你以選修課延伸專業邊界，逐漸找到合適的學習節奏。', flags: [] },
      { id: 'stay-focused', label: '專注完成原主修規劃', description: '把資源留給目前最重要的學業目標。', requirements: {}, effects: { academic: 5, stress: -2 }, outcome: '你重新確認主修方向，並把目前的學習計畫安排得更完整。', flags: [] }
    ]
  }
]);
