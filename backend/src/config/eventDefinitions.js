export const EVENT_DEFINITIONS = [
  { id: 'rainy-morning', category: 'transport', title: '木柵的雨來得正是時候', description: '早八前開始下雨。上山的步道變得濕滑，校園接駁站也聚起等車的人。', probability: 0.24, oncePerGame: true, trigger: { actions: ['attend-class'], periods: ['Morning'] }, choices: [
    { id: 'wait-for-shuttle', label: '排隊等校車', description: '晚一點到教室，但不用淋著雨爬坡。', requirements: {}, effects: { energy: 2, stress: 2, academic: -1 } },
    { id: 'walk-in-rain', label: '撐傘走上去', description: '趕上課程，鞋襪和心情都受到一點考驗。', requirements: {}, effects: { energy: -8, stress: 5, academic: 2 } },
    { id: 'message-classmate', label: '傳訊息問課堂重點', description: '留在室內整理筆記，也承擔缺席的代價。', requirements: {}, effects: { energy: 2, stress: -1, academic: -3, social: 2 } }
  ] },
  { id: 'campus-bus-queue', category: 'transport', title: '接駁車前排起隊伍', description: '你望了一眼隊伍和時間，開始盤算是等車還是改走其他路線。', probability: 0.28, oncePerGame: true, trigger: { actions: ['attend-class', 'study'], periods: ['Morning', 'Afternoon'] }, choices: [
    { id: 'stay-in-line', label: '繼續排隊', description: '保留體力，接受可能遲到的風險。', requirements: {}, effects: { energy: 3, stress: 4, academic: -1 } },
    { id: 'take-the-hill', label: '改走坡道', description: '用體力換取時間，趕到課堂時氣喘吁吁。', requirements: { minEnergy: 12 }, effects: { energy: -10, stress: 2, academic: 2 } }
  ] },
  { id: 'library-full', category: 'academics', title: '圖書館座位滿了', description: '常坐的位置已經有人，你得決定今天要在哪裡讀書。', probability: 0.3, oncePerGame: true, trigger: { actions: ['study'], periods: ['Afternoon', 'Evening'] }, choices: [
    { id: 'find-another-floor', label: '多繞幾層找位子', description: '花時間找座位，最後找到一處安靜角落。', requirements: {}, effects: { energy: -4, stress: 3, academic: 4 } },
    { id: 'study-outside', label: '到戶外找個地方讀', description: '環境沒那麼安靜，但心情輕鬆一些。', requirements: {}, effects: { academic: 1, happiness: 4, stress: -2 } },
    { id: 'return-to-dorm', label: '回宿舍讀書', description: '省下找位子的時間，也容易被其他事情分心。', requirements: {}, effects: { energy: 2, academic: -1, happiness: 1 } }
  ] },
  { id: 'lunch-queue', category: 'food', title: '午餐尖峰大排長龍', description: '午餐時間的隊伍比預期長，你的下一堂課也快開始了。', probability: 0.24, oncePerGame: true, trigger: { actions: ['eat'], periods: ['Morning', 'Afternoon'] }, choices: [
    { id: 'wait-and-eat', label: '排隊吃喜歡的餐點', description: '吃得滿足，但需要留意下一堂課的時間。', requirements: { minMoney: 80 }, effects: { money: -80, energy: 8, happiness: 5, stress: 2 } },
    { id: 'quick-snack', label: '買簡單點心', description: '快速補充一點體力，這餐沒有吃得很完整。', requirements: { minMoney: 45 }, effects: { money: -45, energy: 3, happiness: -1 } },
    { id: 'eat-with-friend', label: '和同學換一家店', description: '多走一小段路，順便和同學聊聊。', requirements: { minMoney: 100 }, effects: { money: -100, energy: 5, social: 3, happiness: 3 } }
  ] },
  { id: 'midterm-cram', category: 'academics', title: '期中考前的臨時抱佛腳', description: '考試範圍比你記得的還多，今晚的安排突然變得重要。', probability: 0.28, oncePerGame: true, trigger: { actions: ['study'], minWeek: 7, maxWeek: 10 }, choices: [
    { id: 'study-late', label: '再讀一個時段', description: '多準備一些，但精神和壓力都會受影響。', requirements: { minEnergy: 15 }, effects: { energy: -12, academic: 8, stress: 7, happiness: -3 } },
    { id: 'make-a-plan', label: '整理重點後休息', description: '用較穩定的節奏準備，成績提升有限但壓力較小。', requirements: {}, effects: { academic: 4, stress: 1, happiness: 1 } },
    { id: 'ask-a-friend', label: '找同學一起複習', description: '交換筆記和觀念，也增加一點社交連結。', requirements: {}, effects: { academic: 5, social: 3, energy: -4, stress: 2 } }
  ] },
  { id: 'group-project', category: 'academics', title: '分組報告遇到溝通落差', description: '組員對分工的理解不太一樣，截止日卻沒有因此變遠。', probability: 0.2, oncePerGame: true, trigger: { actions: ['study', 'attend-class'], periods: ['Afternoon', 'Evening'] }, choices: [
    { id: 'coordinate-tasks', label: '重新整理分工與期限', description: '花心力協調，讓大家對接下來的工作更清楚。', requirements: {}, effects: { energy: -4, stress: 2, academic: 4, social: 2 } },
    { id: 'do-extra-work', label: '先把缺口補起來', description: '報告進度前進，但你得額外承擔工作量。', requirements: { minEnergy: 12 }, effects: { energy: -10, academic: 6, stress: 6, social: -2 } },
    { id: 'request-help', label: '和組員坦白討論困難', description: '進度暫時慢一點，換來較公平的分工。', requirements: {}, effects: { stress: -2, social: 3, academic: 1 } }
  ] },
  { id: 'missed-course', category: 'academics', title: '想選的課沒有選上', description: '選課結果和預期不同，你需要決定如何安排這學期。', probability: 0.2, oncePerGame: true, trigger: { actions: ['attend-class'], minWeek: 1, maxWeek: 3 }, choices: [
    { id: 'find-alternative', label: '研究替代課程', description: '花時間調整課表，仍能找到新的學習方向。', requirements: {}, effects: { energy: -3, stress: 3, academic: 2 } },
    { id: 'ask-for-add', label: '詢問是否有候補方式', description: '多做一些功課，但結果仍不一定。', requirements: {}, effects: { stress: 4, academic: 1, happiness: -2 } },
    { id: 'take-a-break', label: '先接受結果休息一下', description: '暫時放下焦慮，之後再重新規劃。', requirements: {}, effects: { stress: -4, happiness: 3 } }
  ] },
  { id: 'club-invite', category: 'social', title: '社團夥伴邀你留下來', description: '活動剛結束，幾位夥伴邀你一起參加下次的企劃。', probability: 0.27, oncePerGame: true, trigger: { actions: ['join-club-activity'] }, choices: [
    { id: 'volunteer', label: '接下一項小任務', description: '投入更多時間，換來參與感和人際連結。', requirements: {}, effects: { social: 6, happiness: 3, energy: -5, stress: 2 } },
    { id: 'join-casually', label: '先以一般成員參加', description: '保留自己的時間，也維持社團互動。', requirements: {}, effects: { social: 3, happiness: 2 } },
    { id: 'decline-kindly', label: '婉拒並說明最近課業多', description: '把時間留給自己，少一些社交收穫。', requirements: {}, effects: { energy: 2, stress: -2, social: -1 } }
  ] },
  { id: 'noisy-roommate', category: 'dormitory', title: '室友還醒著', description: '你已經有點累，室友那邊仍傳來聊天和影片聲。', probability: 0.23, oncePerGame: true, trigger: { actions: ['sleep'], minStress: 25 }, choices: [
    { id: 'talk-calmly', label: '先和室友溝通', description: '需要一點勇氣，但可能一起找到作息共識。', requirements: {}, effects: { social: 2, stress: -3, energy: 8 } },
    { id: 'use-earplugs', label: '戴耳塞準備睡覺', description: '不引發衝突，睡眠品質略受影響。', requirements: {}, effects: { energy: 6, stress: 2 } },
    { id: 'study-elsewhere', label: '帶著書去公共空間', description: '避開噪音繼續讀書，但犧牲休息。', requirements: { minEnergy: 10 }, effects: { energy: -6, academic: 3, stress: 3 } }
  ] },
  { id: 'low-budget', category: 'life', title: '月底生活費有點緊', description: '看了看錢包，你開始盤點接下來幾天的支出。', probability: 0.35, oncePerGame: true, trigger: { minMoney: 2500 }, choices: [
    { id: 'plan-weekly-budget', label: '先排一份簡單預算', description: '花點時間規劃，焦慮感下降但娛樂變少。', requirements: {}, effects: { stress: -3, happiness: -1, academic: 1 } },
    { id: 'take-extra-shift', label: '詢問能否多排一班', description: '可能增加收入，也會消耗體力。', requirements: { minEnergy: 15 }, effects: { money: 500, energy: -12, stress: 3 } },
    { id: 'ask-family', label: '向家人商量支援', description: '短期壓力減少，但需要開口討論財務。', requirements: {}, effects: { money: 400, stress: -2, social: 1 } }
  ] },
  { id: 'work-class-conflict', category: 'work', title: '打工排班撞上課程', description: '你發現排班時間和課程準備撞在一起，得重新協調。', probability: 0.22, oncePerGame: true, trigger: { actions: ['work-part-time'], periods: ['Afternoon'] }, choices: [
    { id: 'keep-shift', label: '照常完成班次', description: '收入照計畫入帳，但讀書時間變少。', requirements: {}, effects: { money: 250, energy: -5, academic: -2, stress: 2 } },
    { id: 'swap-shift', label: '詢問同事能否換班', description: '少賺一點，替課業留出空間。', requirements: { minMoney: 100 }, effects: { money: -100, academic: 2, stress: -1, social: 1 } },
    { id: 'reduce-hours', label: '和主管討論減少工時', description: '短期收入降低，換回較穩定的作息。', requirements: { minMoney: 200 }, effects: { money: -200, energy: 3, stress: -3 } }
  ] },
  { id: 'friend-dinner', category: 'social', title: '朋友問你要不要一起吃飯', description: '同學傳來訊息，說今天想找幾個人一起吃晚餐。', probability: 0.27, oncePerGame: true, trigger: { actions: ['hang-out'] }, choices: [
    { id: 'stay-for-dinner', label: '一起吃晚餐', description: '多花一些生活費，換來放鬆和陪伴。', requirements: { minMoney: 250 }, effects: { money: -250, happiness: 6, social: 6, stress: -3 } },
    { id: 'short-chat', label: '只坐一下聊近況', description: '控制花費與時間，仍能和朋友交流。', requirements: { minMoney: 80 }, effects: { money: -80, social: 3, happiness: 2 } },
    { id: 'go-home', label: '婉拒並回去休息', description: '省下支出，可能有點錯過相聚的惋惜。', requirements: {}, effects: { energy: 5, stress: -2, social: -2 } }
  ] },
  { id: 'deadline-near', category: 'academics', title: '報告截止時間逼近', description: '課程平台提醒你，報告期限就在眼前。', probability: 0.25, oncePerGame: true, trigger: { actions: ['study'], minWeek: 4 }, choices: [
    { id: 'finish-tonight', label: '今晚把報告完成', description: '成果更完整，但會犧牲一些體力。', requirements: { minEnergy: 14 }, effects: { energy: -12, academic: 8, stress: 5, happiness: -2 } },
    { id: 'submit-current', label: '整理現有內容先交出去', description: '準時完成，品質和壓力取得折衷。', requirements: {}, effects: { academic: 3, stress: -1, happiness: 1 } },
    { id: 'ask-extension', label: '詢問是否能延後繳交', description: '承受不確定性，但能多爭取一點時間。', requirements: {}, effects: { stress: 3, academic: 1, social: 1 } }
  ] },
  { id: 'finals-stress', category: 'wellbeing', title: '期末考週壓力累積', description: '考試、報告和其他安排擠在同一週，你感到有些喘不過氣。', probability: 0.3, oncePerGame: true, trigger: { minWeek: 16, minStress: 55 }, choices: [
    { id: 'prioritize', label: '列出優先順序', description: '掌握最重要的任務，仍保留適量休息。', requirements: {}, effects: { stress: -4, academic: 3, happiness: 1 } },
    { id: 'take-evening-off', label: '今晚先休息', description: '心情和體力回穩一些，進度稍微延後。', requirements: {}, effects: { energy: 8, stress: -8, happiness: 5, academic: -1 } },
    { id: 'ask-for-support', label: '找朋友聊聊並一起讀書', description: '獲得陪伴和鼓勵，也更容易回到節奏。', requirements: {}, effects: { social: 4, stress: -5, energy: -3, academic: 2 } }
  ] },
  { id: 'campus-event', category: 'campus_culture', title: '校園活動正在熱鬧進行', description: '校園裡有活動攤位和表演聲，你的朋友也傳訊息問要不要一起去。', probability: 0.25, oncePerGame: true, trigger: { actions: ['join-club-activity', 'hang-out'], periods: ['Afternoon', 'Evening'] }, choices: [
    { id: 'help-at-booth', label: '留下來幫忙顧攤', description: '多花體力，獲得參與感和人際交流。', requirements: {}, effects: { energy: -8, social: 5, happiness: 4 } },
    { id: 'walk-around', label: '逛逛活動攤位', description: '輕鬆感受氣氛，也可能認識新朋友。', requirements: { minMoney: 100 }, effects: { money: -100, social: 3, happiness: 5, energy: -2 } },
    { id: 'keep-plans', label: '照原本計畫去讀書', description: '維持自己的安排，錯過一些活動熱鬧。', requirements: {}, effects: { academic: 3, stress: 1, happiness: -2 } }
  ] }
];
