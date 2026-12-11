const EVENT_DEFINITIONS_RAW = [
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
  { id: 'low-budget', category: 'life', title: '月底生活費有點緊', description: '看了看錢包，你開始盤點接下來幾天的支出。', probability: 0.35, oncePerGame: true, trigger: { maxMoney: 2500 }, choices: [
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
  ] },
  { id: 'course-announcement', category: 'academics', title: '課堂公布新的小作業', description: '下課前老師補充了一項短作業，你得決定何時安排進度。', probability: 0.2, oncePerGame: true, trigger: { actions: ['attend-class'], periods: ['Morning', 'Afternoon'] }, choices: [
    { id: 'start-outline', label: '先列出作業大綱', description: '趁記憶清楚先整理方向，之後比較好接續。', requirements: { minEnergy: 8 }, effects: { energy: -4, academic: 3, stress: -1 } },
    { id: 'ask-classmate', label: '和同學確認要求', description: '釐清細節，也多建立一點課堂互動。', requirements: {}, effects: { social: 2, academic: 1, stress: -1 } },
    { id: 'schedule-later', label: '先記進行事曆', description: '保留現在的安排，但要記得之後回來處理。', requirements: {}, effects: { stress: 1, happiness: 1 } }
  ] },
  { id: 'cafeteria-sold-out', category: 'food', title: '想吃的餐點剛好賣完', description: '走到熟悉的攤位才發現招牌餐點售完了，你重新看看其他選擇。', probability: 0.2, oncePerGame: true, trigger: { actions: ['eat'] }, choices: [
    { id: 'choose-set-meal', label: '改買店家的套餐', description: '多花一點錢，至少能好好吃一餐。', requirements: { minMoney: 150 }, effects: { money: -150, energy: 10, happiness: 3 } },
    { id: 'buy-bread', label: '買份簡單麵包', description: '快速補充體力，省下部分生活費。', requirements: { minMoney: 40 }, effects: { money: -40, energy: 4, happiness: -1 } },
    { id: 'try-another-shop', label: '多走幾步找其他店', description: '可能找到合胃口的餐點，但得多花一些力氣。', requirements: { minEnergy: 8, minMoney: 100 }, effects: { money: -100, energy: -3, happiness: 4, social: 1 } }
  ] },
  { id: 'club-room-booking', category: 'social', title: '社團教室臨時需要調整', description: '原本預定的活動空間有變，你和夥伴得快速想出替代安排。', probability: 0.2, oncePerGame: true, trigger: { actions: ['join-club-activity'] }, choices: [
    { id: 'move-outdoors', label: '改到戶外集合', description: '活動照常進行，也讓大家多一點交流。', requirements: {}, effects: { social: 4, happiness: 2, energy: -3 } },
    { id: 'use-common-area', label: '改用公共空間', description: '順利找到地方，但需要大家一起整理。', requirements: { minEnergy: 8 }, effects: { social: 2, academic: 1, energy: -4 } },
    { id: 'reschedule-activity', label: '和夥伴另約時間', description: '今天先休息，活動延期讓人有些可惜。', requirements: {}, effects: { energy: 3, stress: -2, happiness: -1 } }
  ] },
  { id: 'campus-cat-detour', category: 'campus_life', title: '路邊的小動物吸引了注意', description: '途中有人停下腳步看著一隻校園常見的小動物，你也稍微放慢了速度。', probability: 0.18, oncePerGame: true, trigger: { actions: ['attend-class', 'exercise', 'hang-out'] }, choices: [
    { id: 'take-a-breath', label: '停一下看看再繼續', description: '短暫轉換心情，步調也跟著慢下來。', requirements: {}, effects: { happiness: 4, stress: -2, academic: -1 } },
    { id: 'keep-distance', label: '保持距離繼續行程', description: '不打擾動物，照原本安排前進。', requirements: {}, effects: { academic: 1, stress: -1 } },
    { id: 'share-the-moment', label: '和身旁同學聊幾句', description: '從小插曲開啟話題，認識彼此多一點。', requirements: {}, effects: { social: 3, happiness: 2 } }
  ] },
  { id: 'study-group-chat', category: 'academics', title: '讀書群組突然熱鬧起來', description: '同學在群組分享考試重點與疑問，你得決定要不要加入討論。', probability: 0.2, oncePerGame: true, trigger: { actions: ['study'], periods: ['Afternoon', 'Evening', 'Night'] }, choices: [
    { id: 'join-discussion', label: '加入討論整理重點', description: '交換觀念後更有方向，但注意力消耗不少。', requirements: { minEnergy: 12 }, effects: { energy: -6, academic: 4, social: 2, stress: 2 } },
    { id: 'read-only', label: '先閱讀同學整理的內容', description: '吸收部分資訊，保留自己的讀書節奏。', requirements: {}, effects: { academic: 2, stress: -1 } },
    { id: 'mute-for-now', label: '暫時關閉群組通知', description: '把注意力留給手邊進度，避免被訊息打斷。', requirements: {}, effects: { academic: 2, happiness: -1, stress: 1 } }
  ] },
  { id: 'energy-crash', kind: 'special', category: 'wellbeing', title: '身心都在提醒你該休息了', description: '近期疲勞和壓力同時累積，繼續硬撐可能讓接下來更難安排。', probability: 1, oncePerGame: true, trigger: { maxEnergy: 15, minStress: 70 }, choices: [
    { id: 'take-real-break', label: '先休息並補充水分', description: '暫停一下，讓體力和壓力回到比較穩定的狀態。', requirements: {}, effects: { energy: 20, stress: -10, happiness: 3 } },
    { id: 'ask-friend-for-help', label: '找朋友一起整理待辦', description: '把事情拆小，也得到一些陪伴與支持。', requirements: {}, effects: { energy: 8, stress: -8, social: 3 } },
    { id: 'drop-one-task', label: '先放下一件非急迫的事', description: '進度稍微延後，換取喘息空間。', requirements: {}, effects: { energy: 12, stress: -12, academic: -2 } }
  ] },
  { id: 'empty-wallet', kind: 'special', category: 'life', title: '可用生活費快見底了', description: '盤點近期支出後，你發現手邊的生活費已不足以應付接下來幾天。', probability: 1, oncePerGame: true, trigger: { maxMoney: 300 }, choices: [
    { id: 'make-emergency-budget', label: '先安排必要支出', description: '減少非必要花費，讓剩下的錢用得更久。', requirements: {}, effects: { stress: -5, happiness: -2 } },
    { id: 'ask-for-support', label: '向信任的人求助', description: '先取得一筆周轉金，並增加一點人際連結。', requirements: {}, effects: { money: 800, social: 2, stress: 2 } },
    { id: 'look-for-extra-shift', label: '詢問短期打工機會', description: '增加一些收入，也會消耗體力。', requirements: { minEnergy: 20 }, effects: { money: 500, energy: -12, stress: 4 } }
  ] },
  { id: 'random-classmate-greeting', kind: 'random', category: 'social', title: '路上遇到認識的同學', description: '一位同學剛好也在附近，簡短打聲招呼後，你可以決定要不要多聊幾句。', probability: 0.1, oncePerGame: true, trigger: { actions: ['exercise', 'study', 'hang-out'] }, choices: [
    { id: 'chat-briefly', label: '停下來聊近況', description: '多花一點時間，重新連結彼此近況。', requirements: {}, effects: { social: 3, happiness: 2, stress: -1 } },
    { id: 'exchange-greeting', label: '互相問候後繼續行程', description: '短暫互動讓心情好一些，不打亂原本安排。', requirements: {}, effects: { social: 1, happiness: 1 } },
    { id: 'keep-moving', label: '打聲招呼就先離開', description: '保留自己的時間，也沒有忽略對方。', requirements: {}, effects: { energy: 1, social: 1 } }
  ] },
  { id: 'random-open-study-space', kind: 'random', category: 'academics', title: '意外找到安靜的空間', description: '原本以為沒有座位，轉個彎卻發現一處安靜的空間正好空著。', probability: 0.1, oncePerGame: true, trigger: { actions: ['study', 'attend-class'] }, choices: [
    { id: 'use-the-quiet-space', label: '趁空檔整理筆記', description: '安靜環境讓你更容易集中精神。', requirements: { minEnergy: 8 }, effects: { energy: -3, academic: 3, stress: -1 } },
    { id: 'take-a-short-break', label: '先坐下休息一下', description: '短暫歇腳後再繼續今天的安排。', requirements: {}, effects: { energy: 4, stress: -2 } }
  ] },
  { id: 'random-campus-flyer', kind: 'random', category: 'campus_life', title: '收到一張活動傳單', description: '有人遞來一張校園活動傳單，活動內容看起來和你的興趣有些關聯。', probability: 0.08, oncePerGame: true, trigger: { actions: ['attend-class', 'join-club-activity', 'hang-out'] }, choices: [
    { id: 'save-flyer', label: '收下傳單看看時間', description: '留一個未來參加活動的可能。', requirements: {}, effects: { happiness: 1, social: 1 } },
    { id: 'ask-about-event', label: '多問幾句活動內容', description: '了解活動資訊，也和現場的人聊了幾句。', requirements: {}, effects: { social: 2, happiness: 2, energy: -1 } },
    { id: 'politely-decline', label: '婉拒並繼續行程', description: '專注完成原本的安排。', requirements: {}, effects: { academic: 1 } }
  ] },
  { id: 'random-baozhong-tea-festival', legacyMoneyScale: false, kind: 'random', category: 'campus_culture', title: '包種茶節的午後', description: '校園裡飄著茶香，朋友邀你去看看包種茶節的活動。你可以停下手邊安排，感受一下校園節慶的氣氛。', probability: 0.08, oncePerGame: true, tags: ['包種茶節','校園文化'], trigger: {}, choices: [
    { id: 'join-tea-activity', label: '和朋友一起參加活動', description: '多認識一些校園文化，也和朋友留下共同回憶。', requirements: {}, effects: { social: 2, experience: 3, happiness: 3 } },
    { id: 'learn-about-tea', label: '逛逛攤位了解包種茶', description: '花一點時間認識在地茶文化，帶著新話題回到日常。', requirements: {}, effects: { skills: 2, experience: 2, stress: -1 } },
    { id: 'keep-current-plan', label: '先完成原本安排', description: '把活動留待下次，維持自己的步調。', requirements: {}, effects: { academic: 2 } }
  ] },
  { id: 'random-guide-road-lunch', legacyMoneyScale: false, kind: 'random', category: 'food', title: '指南路午餐選擇', description: '午餐時間，你和同學在指南路一帶討論要吃什麼。幾家熟悉的店都有人排隊，最後得在口味、花費和時間之間做決定。', probability: 0.1, oncePerGame: true, tags: ['指南路','日常'], trigger: {}, choices: [
    { id: 'follow-friends-choice', label: '跟著同學挑一家新店', description: '多一次交流，也可能發現新的午餐選擇。', requirements: { minMoney: 2 }, effects: { money: -2, social: 2, experience: 1 } },
    { id: 'choose-familiar-meal', label: '去常吃的店快速解決', description: '熟悉又省心，留一些時間準備下一件事。', requirements: { minMoney: 1 }, effects: { money: -1, stress: -1, happiness: 1 } },
    { id: 'bring-lunch-back', label: '外帶回去和同學一起吃', description: '避開人潮，順便和同學聊聊近況。', requirements: { minMoney: 2 }, effects: { money: -2, social: 2, experience: 1 } }
  ] },
  { id: 'random-dorm-laundry', legacyMoneyScale: false, kind: 'random', category: 'dormitory', title: '洗衣間剛好有人在等', description: '你帶著一袋衣服走到洗衣間，發現幾台洗衣機都有人使用。室友建議你們一起安排接下來的時間。', probability: 0.08, oncePerGame: true, tags: ['宿舍生活'], trigger: {}, choices: [
    { id: 'wait-and-chat', label: '等候時和室友聊天', description: '洗衣多花了一點時間，彼此也多熟悉一些。', requirements: {}, effects: { social: 2, experience: 1, stress: 1 } },
    { id: 'come-back-later', label: '先回去做別的事', description: '把等待時間拿去完成一件小事，再回來處理衣服。', requirements: {}, effects: { academic: 1, stress: -1 } },
    { id: 'coordinate-turns', label: '和大家協調使用順序', description: '幫忙安排輪流，讓等待過程更順暢。', requirements: {}, effects: { skills: 2, social: 1, experience: 2 } }
  ] },
  { id: 'random-campus-ghost-story', legacyMoneyScale: false, kind: 'random', category: 'campus_culture', title: '晚自習後聽見一則校園傳說', description: '晚自習結束後，同學說起一則流傳於學長姐之間的校園怪談。這只是未經證實的傳說，大家便把它當作故事聊聊，沒有把它當成校園事實。', probability: 0.05, oncePerGame: true, tags: ['校園傳說','未經證實'], trigger: {}, choices: [
    { id: 'ask-for-story', label: '請同學把故事說完', description: '聽完一段傳聞故事，和同學笑著走回宿舍。', requirements: {}, effects: { social: 1, experience: 2, happiness: 1 } },
    { id: 'share-another-tale', label: '分享自己聽過的趣聞', description: '大家交換各自聽來的故事，也提醒彼此它們都只是傳聞。', requirements: {}, effects: { social: 2, experience: 2 } },
    { id: 'head-back-early', label: '先回去休息', description: '把夜晚留給休息，改天再聽大家聊天。', requirements: {}, effects: { stress: -2, happiness: 1 } }
  ] }
];

export const EVENT_DEFINITIONS = EVENT_DEFINITIONS_RAW.map((event) => ({
  ...event,
  type: event.kind === 'random' ? 'RANDOM' : event.kind === 'special' ? 'ADVANCED' : 'MAIN',
  tags: event.tags || [],
  eligibleSemesters: event.eligibleSemesters || [1, 2, 3, 4, 5, 6, 7, 8],
  conditions: event.conditions || event.trigger || {},
  repeatable: event.repeatable ?? !event.oncePerGame,
  cooldown: event.cooldown ?? null,
  weight: event.weight ?? event.probability ?? 1,
  choices: event.choices.map((choice) => ({ ...choice, outcome: choice.outcome || choice.description, flags: choice.flags || [] }))
}));
