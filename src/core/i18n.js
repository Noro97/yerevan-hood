/**
 * Single-language localization store (Armenian default, plus Russian and English).
 * Ensures every screen, HUD element, popup, and dialogue renders in ONE language at a time
 * with zero duplicated bilingual strings. Pure JS (no Pixi/DOM dependency).
 */

const STORAGE_KEY = "yerevan_hood_lang_v1";

export const LANGS = ["hy", "ru", "en"];
export const LANG_LABELS = { hy: "ՀԱՅ", ru: "РУС", en: "ENG" };

const STRINGS = {
  hy: {
    gameTitle: "ԵՐԵՎԱՆ ՀՈՒԴ",
    gameSubtitle: "ԿՈՆԴԻ ՓՈՂՈՑԱՅԻՆ ՄԱՐՏ",
    gameTagline: "Վերադարձրու պապիկի մեդալը տուն",
    play: "ԽԱՂԱԼ",
    coopBtn: "👥 2 ԽԱՂԱՑՈՂ",
    p2Name: "ՀԱՅԿ",
    reviveTag: "+ ՕԳՆԵԼ",
    revivedShout: "ՈՏՔԻ՛ ԵԼ!",
    coopHint: "P1՝ WASD + J/K/SPACE/E/L/U   ·   P2՝ Հեռախոս / Ջոյստիկ կամ ↑↓←→ + . / RShift ; ' [",
    bossRushBtn: "⚡ ԲՈՍ ՌԱՇ",
    bossRushRound: "ԲՈՍ {n}/3",
    bossRushBest: "⚡ ԲՈՍ ՌԱՇ՝ {time}",
    bossRushVictory: "ԲՈՍ ՌԱՇԸ ՀԱՂԹՎԱԾ Է",
    bossRushVictorySub: "ԺԱՄԱՆԱԿ՝ {time}  ·  ՀԱՇԻՎ՝ {score}",
    bossRushOverSub: "ԲՈՍ {n}/3  ·  ԺԱՄԱՆԱԿ՝ {time}",
    bossRushInfo: "Կոնդի բոլոր 3 բոսերը տապալված են",
    newBestTime: "★ ՆՈՐ ՌԵԿՈՐԴ ԺԱՄԱՆԱԿ ★",
    continueBtn: "ՇԱՐՈՒՆԱԿԵԼ",
    restartBtn: "ՍԿՍԵԼ ՆՈՐԻՑ",
    endlessBtn: "ԱՆՎԵՐՋ ՌԵԺԻՄ",
    menuBtn: "ԳԼԽԱՎՈՐ ՄԵՆՅՈՒ",
    controlsBtn: "ՀՐԱՀԱՆԳՆԵՐ",
    trainingBtn: "🥊 ՄԱՐԶՈՒՄ",
    trainingTitle: "ԿՈՆԴԻ ՄԱՐԶԱԴԱՇՏ",
    trainingSub: "ՓՈՐՁԻՐ ՀՈՒԿԵՐԸ, ԲԼԻՑԸ ԵՎ ԿԱՓԱԿԻ ՊԱՐՐԻՆ",
    trainingHud: "ՄԱՐԶՈՒՄ · ԿՈՄԲՈ ×{combo} · ՎՆԱՍ {dmg} · ՊԱՐՐԻ {parries} · Esc ԵԼՔ",
    selectHero: "ԸՆՏՐԻՐ ՄԱՐՏԻԿԻՆ",
    heroes: {
      davo: { name: "ԴԱՎՈ", tag: "Բալանս" },
      hayk: { name: "ՀԱՅԿ", tag: "Արագ" },
      vardan: { name: "ՎԱՐԴԱՆ", tag: "Ուժեղ" },
    },
    backBtn: "ՓԱԿԵԼ",
    selectChapter: "ԸՆՏՐԻՐ ԳԼՈՒԽԸ",
    selectDifficulty: "ԲԱՐԴՈՒԹՅՈՒՆ",
    diffEasy: "ՀԵՇՏ",
    diffNormal: "ՆՈՐՄԱԼ",
    diffHard: "ԲԱՐԴ",
    rankLabel: "ԿԱՐԳ",
    statKos: "ՆՈԿԱՈՒՏ",
    statMaxCombo: "ՄԱՔՍ ԿՈՄԲՈ",
    statDamageTaken: "ՍՏԱՑՎԱԾ ՎՆԱՍ",
    statTime: "ԺԱՄԱՆԱԿ",
    touchThrow: "ՆԵՏԵԼ",
    touchRoll: "ԳԼՈՐՎԻՐ",
    touchJump: "ԹՌԻՉՔ",
    touchKick: "ՈՏՔ",
    touchPunch: "ՀԱՐՎԱԾ",
    touchSuper: "ԿԱՅԾԱԿ",
    touchPause: "Դադար",
    touchRestart: "Սկսել նորից",
    touchSound: "Ձայն",
    touchMusic: "Երաժշտություն",
    padConnected: "ՄԻԱՑՎԱԾ Է",
    padWaiting: "ՍՊԱՍՈՒՄ Է",
    padOffline: "ԱՆՋԱՏՎԱԾ",
    padRotate: "Շրջիր հեռախոսը հորիզոնական",
    padDpad: "ԽԱՉ",
    padStick: "ՍՏԻԿ",
    padIosFullscreen: "iPhone՝ Կիսվել → «Գլխավոր էկրանին»՝ լիաէկրան ռեժիմի համար",
    padBtn: "📱 ՀԵՌԱԽՈՍ",
    padBtnLinked: "📱 ՄԻԱՑՎԱԾ Է",
    padModalTitle: "ՀԵՌԱԽՈՍ-ՋՈՅՍՏԻԿ",
    padScanHint: "Սկանավորիր QR կոդը հեռախոսի տեսախցիկով\n(նույն Wi-Fi-ով՝ նվազագույն ուշացում)",
    padLocalHint: "Տեղական ռեժիմ՝ բացիր Hood Pad-ը հեռախոսում → QR\nկամ մուտքագրիր կոդը (կամ գործարկիր npm run pad)",
    padRoomLabel: "ՍԵՆՅԱԿԻ ԿՈԴ",
    padStatusWait: "ՍՊԱՍՈՒՄ Է ՀԵՌԱԽՈՍԻՆ…",
    padStatusConnecting: "ՄԻԱՑՈՒՄ Է…",
    padStatusReady: "✓ ՀԵՌԱԽՈՍԸ ՄԻԱՑՎԱԾ Է",
    padEnterCode: "Մուտքագրիր խաղի էկրանի 6-նիշ կոդը",
    padConnectBtn: "ՄԻԱՆԱԼ",
    padScanQrBtn: "📷 ՍԿԱՆԱՎՈՐԵԼ QR",
    padQrTitle: "ՈՒՂՂԻՐ ՏԵՍԱԽՑԻԿԸ ԽԱՂԻ QR ԿՈԴԻ ՎՐԱ",
    padQrNoCam: "Տեսախցիկը հասանելի չէ — մուտքագրիր կոդը ձեռքով",
    padQrNeedHttps: "Տեսախցիկը աշխատում է միայն HTTPS-ով",
    padQrUseGameQr: "Սկանավորիր խաղի էկրանի 📱 QR կոդը",
    padOrCode: "ԿԱՄ ՄՈՒՏՔԱԳՐԻՐ ԿՈԴԸ",
    bestScore: "ԼԱՎԱԳՈՒՅՆ ՀԱՇԻՎ՝ {score} (ԱԼԻՔ {wave})",
    topScores: "ԼԱՎԱԳՈՒՅՆ ԱՐԴՅՈՒՆՔՆԵՐ",
    newRecord: "★ ՆՈՐ ՌԵԿՈՐԴ ★",
    sfxOn: "ՁԱՅՆ՝ ՄԻԱՑ.",
    sfxOff: "ՁԱՅՆ՝ ԱՆՋ.",
    musicOn: "ԵՐԱԺՇՏ.՝ ՄԻԱՑ.",
    musicOff: "ԵՐԱԺՇՏ.՝ ԱՆՋ.",
    paused: "ԴԱԴԱՐ",
    pausedSub: "ԽԱՂԸ ԿԱՆԳՆԵՑՎԱԾ Է",
    gameOver: "ԽԱՂՆ ԱՎԱՐՏՎԵՑ",
    gameOverSub: "ՀԱՇԻՎ՝ {score}  ·  ԱԼԻՔ {wave}",
    gameOverInfo: "Թաղը դեռ սպասում է քեզ",
    victory: "ՀԱՂԹԱՆԱԿ",
    victorySub: "ՎԵՐՋՆԱԿԱՆ ՀԱՇԻՎ՝ {score}",
    victoryInfo: "Մեդալը տանն է, Կոնդը՝ ազատ",
    waveShort: "ԱԼԻՔ {n}",
    waveTitle: "ԱԼԻՔ {n}",
    endlessSub: "ԱՆՎԵՐՋ ՌԵԺԻՄ",
    scoreLabel: "ՀԱՇԻՎ",
    playerName: "ԴԱՎՈ",
    superLabel: "ԿԱՅԾԱԿ · U",
    mutedBadge: "ՁԱՅՆԸ ԱՆՋ. · M",
    musicMutedBadge: "ԵՐԱԺՇՏ. ԱՆՋ. · B",
    goPrompt: "ԱՌԱՋ →",
    grabPrompt: "J՝ ծունկ · K / ←J՝ նետիր · SPACE՝ թռիր",
    controlsHint: "WASD/←→↑↓ (2× վազք) · J/Z հարված · K/X ոտք · SPACE թռիչք · E նետիր · L/Shift գլորվիր · U ԿԱՅԾԱԿ · Esc դադար · M ձայն · B երաժ. · F լիաէկրան",
    weaponMelee: "{label} ×{uses} · E՝ նետիր",
    weaponGun: "{label} ×{ammo} · J՝ կրակիր · E՝ նետիր",
    buffSpeed: "ԹԱՆ {s}վ",
    buffRage: "ԿՈՆՅԱԿ ×2 {s}վ",
    combo: "×{n} ԿՈՄԲՈ",
    styleTier1: "ՏԱՔԱՑԱՎ!",
    styleTier2: "ԿՈՆԴԻ ԿՐԱԿ!",
    styleTier3: "ԱՆԿԱՍԵԼԻ!",
    pickupMedalObj: "ՎԵՐՑՐՈՒ ՄԵԴԱԼԸ",
    clang: "ԿԼԱՆԿ!",
    parryShout: "ՓԱՅԼՈՒՆ ԲԼՈԿ!",
    parryRicochet: "ՌԻԿՈՇԵՏ!",
    enraged: "ԿԱՏԱՂԵՑ!",
    bossGagoCrew: "ՏՂԵ՛ՐՔ, ՇՐՋԱՊԱՏԵ՛Ք!",
    bossMadoFury: "ՀԻՄԱ ԿՏԵՍՆԵՍ ՇՈՒԿԱՆ!",
    bossVachoAim: "ՉԵՍ ՓԱԽՉԻ, ԴԱՎՈ!",
    bossBarkGago: "Արա, հերիք ա խաղանք… ՏՂԵ՛ՐՔ, ԿՈՂՔԵՐԻՑ ՇՐՋԱՊԱՏԵ՛Ք!",
    bossBarkMado: "Շուկան ԻՄՆ ա։ Տաք շիշ ու մանգալ՝ ստացի՛ր։",
    bossBarkVacho: "Դու դեռ ոտքի վրա՞ ես, Դավո… Հիմա տես՝ ինչ ա կրակը։",
    mangalSizzle: "🔥 ՏԱՔ ՄԱՆԳԱԼ!",
    hydrantGeyser: "💦 ՋՐԱՇԻԹ!",
    perkTitle: "ԿՈՆԴԻ ԱՆԿՅՈՒՆ",
    perkSubtitle: "ԸՆՏՐԻՐ 1 ԱՆՎՃԱՐ ԲԱՐԵԼԱՎՈՒՄ ԱՅՍ ԽԱՂԻ ՀԱՄԱՐ",
    perkSubtitleExtra: "ՈՒՆԵՍ {coins} ՄԵՏԱՂԱԴՐԱՄ · ԳՆԻՐ 2-ՐԴԸ ({cost} 🪙) ԿԱՄ ՇԱՐՈՒՆԱԿԻՐ",
    perkFree: "ԱՆՎՃԱՐ",
    perkCoinCost: "{cost} 🪙",
    perkCoinsOwned: "ՄԵՏԱՂԱԴՐԱՄ՝ {coins} 🪙",
    perkHint: "← / →  կամ  1–3  ·  ENTER / J — ընտրել",
    perks: {
      ironFist: { name: "ԵՐԿԱԹԵ ՀՈՒԿ", desc: "Հուկը, Բլիցը և Նետումը՝ +35% վնաս" },
      craftsman: { name: "ՎԱՐՊԵՏԻ ՁԵՌՔ", desc: "+2 հարված/փամփուշտ բոլոր զենքերին" },
      spark: { name: "ԿՈՆԴԻ ԿԱՅԾ", desc: "+40% ԿԱՅԾԱԿ լիցք · +35% հիմա" },
      parryMaster: { name: "ՊՈՂՊԱՏԵ ԿԱՓԱԿ", desc: "+4 կադր պարրի · +50% ռիկոշետ + կափակ" },
      alleyRunner: { name: "ԹԱՂԻ ՔԱՅԼ", desc: "Արագ գլորում · +12% արագություն" },
      ironBelly: { name: "ՏԱՏԻԿԻ ՃԱՇ", desc: "+25 մաքս. HP, լիքը բուժում · +35% ուտելիք" },
    },
    maxHpUp: "ԱՌԱՎ. ԿՅԱՆՔ +10",
    fullHpBonus: "+{bonus} ԼԻՔԸ ԿՅԱՆՔ",
    khorovatsFull: "ԽՈՐՈՎԱԾ · ԼԻՔԸ ԿՅԱՆՔ",
    tanPickup: "ԹԱՆ · ԱՐԱԳՈՒԹՅՈՒՆ",
    cognacPickup: "ԿՈՆՅԱԿ · ՈՒԺ ×2",
    medalPickup: "ՄԵԴԱԼԸ! +{score}",
    superShout: "ԿԱՅԾԱԿ!",
    dialogueHint: "J / ENTER ▸   պահիր՝ բաց թողնել",
    movesTitle: "ՄԱՐՏԱԿԱՆ ՀՆԱՐՔՆԵՐ",
    movesCol1: [
      "WASD / Սլաքներ — Շարժում",
      "2× ← / → — Վազք (Սպրինտ)",
      "J / Z — Հարված (J·J·J Հուկ)",
      "Վազք + J — Ուսի հարված (Բլից)",
      "K / X — Ոտքի հարված",
    ],
    movesCol2: [
      "SPACE + J / K — Օդային հարված",
      "Մոտեցիր անզեն — Բռնում (J ծունկ ×3, K նետում)",
      "E — Նետել զենքը · L / Shift — Գլորվել",
      "U — ԿԱՅԾԱԿ սուպեր հարված",
      "Esc — Դադար · M — Ձայն · B — Երաժշտ. · F — Լիաէկրան",
    ],
    chapters: { 1: "ԲԱԿԸ", 2: "ՇՈՒԿԱՆ", 3: "ՁՈՐԸ" },
    weapons: { stick: "ՓԱՅՏ", bottle: "ՇԻՇ", pistol: "ՄԱԿԱՐՈՎ", lid: "ԿԱՓԱԿ" },
    bosses: { gago: "ԳԱԳՈ", mado: "ՄԱԴՈ", vacho: "ՍԵՎ ՎԱՉՈ", generic: "ԲՈՍ" },
    speakers: { davo: "ԴԱՎՈ", tatik: "ՏԱՏԻԿ", armo: "ԱՐՄՈ", gago: "ԳԱԳՈ", mado: "ՄԱԴՈ", vacho: "ՍԵՎ ՎԱՉՈ" },
    story: {
      intro: [
        ["tatik", "Դավո ջա՜ն, Սև Վաչոյի տղերքը ձորի կողմից եկան… Պապիկի մեդալը տարան ու ամբողջ թոշակս էլ հետը։"],
        ["armo", "Հեծանիվս էլ, ախպե՛ր։ Գագոն խլեց ու ծիծաղելով գնաց։"],
        ["davo", "Արա, հանգստացեք երկուսդ էլ։ Հաց կերեք, ես դուրս եմ գալիս՝ մի քիչ «զրուցեմ»։"],
        ["tatik", "Զգույշ եղիր, բալե՛ս։ Ամբողջ թաղը լիքն է իրենցով։"],
      ],
      pre3: [
        ["gago", "Օօօ, Դավոն ի՜նքն է եկել։ Բարի գալուստ ԻՄ բակ։ Լավ երեկո է ծեծի համար, չէ՞։"],
        ["davo", "Հեծանիվը տուր, Գագո։ Տուր ու հանգիստ տուն գնա։"],
        ["gago", "Խելոք չես, արա… ՏՎԵ՛Ք ՍՐԱՆ։"],
      ],
      post3: [
        ["davo", "Հեծանիվը վերադարձավ Արմոյին։ Հիմա շուկա՝ Մադոն տատիկի թոշակի վրա է նստած։"],
      ],
      pre6: [
        ["mado", "Կանգնի՛ր, հերոս։ Այս շուկան հիմա ՄԵԶ է վճարում՝ ամեն դրամ, նույնիսկ լավաշը։"],
        ["davo", "Տատիկի թոշակը տուր, Մադո։ Ամբողջը։ Երկրորդ անգամ չեմ ասելու։"],
        ["mado", "Դե արի ինքդ հաշվիր։"],
      ],
      post6: [
        ["davo", "Թոշակը տեղում է։ Մնաց մեկ բան՝ պապիկի մեդալը։ Վաչո… գալիս եմ ձոր։"],
      ],
      pre9: [
        ["vacho", "Հայտնի Դավոն։ Ամբողջ թիմս ջարդեցիր, ախպեր։ Ինչի՞ համար՝ մի ծերուկի մեդալի՞։"],
        ["davo", "Այդ մեդալը քո ամբողջ «կայսրությունից» թանկ է, Վաչո։"],
        ["vacho", "Կոնդը հիմա ԻՄՆ է։"],
        ["davo", "Կոնդը ոչ մեկինը չէ։ Կոնդը ԿՈՆԴ է։"],
      ],
      ending: [
        ["tatik", "Մեդալը… Դավո ջան, տուն բերեցիր։ Պապիկդ քեզնով կհպարտանար։"],
        ["armo", "ԱԽՊԵ՛Ր, լեգենդ ես։ Ամբողջ թաղը քո մասին է խոսում։"],
        ["davo", "Խորովածի կրակը վառեք։ Այսօր ամբողջ թաղով ենք ուտում։"],
      ],
    },
  },
  ru: {
    gameTitle: "ЕРЕВАН ХУД",
    gameSubtitle: "УЛИЧНЫЙ БОЙ В КОНДЕ",
    gameTagline: "Верни дедушкину медаль домой",
    play: "ИГРАТЬ",
    coopBtn: "👥 2 ИГРОКА",
    p2Name: "ГАЙК",
    reviveTag: "+ ПОДНЯТЬ",
    revivedShout: "В СТРОЮ!",
    coopHint: "P1: WASD + J/K/SPACE/E/L/U   ·   P2: Телефон / Геймпад или ↑↓←→ + . / RShift ; ' [",
    bossRushBtn: "⚡ БОСС-РАШ",
    bossRushRound: "БОСС {n}/3",
    bossRushBest: "⚡ БОСС-РАШ: {time}",
    bossRushVictory: "БОСС-РАШ ПРОЙДЕН",
    bossRushVictorySub: "ВРЕМЯ: {time}  ·  СЧЁТ: {score}",
    bossRushOverSub: "БОСС {n}/3  ·  ВРЕМЯ: {time}",
    bossRushInfo: "Все 3 босса Конда повержены",
    newBestTime: "★ НОВЫЙ РЕКОРД ВРЕМЕНИ ★",
    continueBtn: "ПРОДОЛЖИТЬ",
    restartBtn: "ЗАНОВО",
    endlessBtn: "БЕСКОНЕЧНЫЙ",
    menuBtn: "В МЕНЮ",
    controlsBtn: "ПРИЁМЫ",
    trainingBtn: "🥊 ТРЕНИРОВКА",
    trainingTitle: "ТРЕНИРОВОЧНЫЙ ДВОР",
    trainingSub: "ОТТОЧИ J·J·J, БЛИЦ И ПАРРИ КРЫШКОЙ",
    trainingHud: "ДОДЗЁ · КОМБО ×{combo} · УРОН {dmg} · ПАРРИ {parries} · Esc ВЫХОД",
    selectHero: "ВЫБЕРИ БОЙЦА",
    heroes: {
      davo: { name: "ДАВО", tag: "Баланс" },
      hayk: { name: "ГАЙК", tag: "Быстрый" },
      vardan: { name: "ВАРДАН", tag: "Тяж" },
    },
    backBtn: "ЗАКРЫТЬ",
    selectChapter: "ВЫБЕРИ ГЛАВУ",
    selectDifficulty: "СЛОЖНОСТЬ",
    diffEasy: "ЛЁГКО",
    diffNormal: "НОРМА",
    diffHard: "ХАРД",
    rankLabel: "РАНГ",
    statKos: "НОКАУТЫ",
    statMaxCombo: "МАКС. КОМБО",
    statDamageTaken: "УРОН ПОЛУЧЕН",
    statTime: "ВРЕМЯ",
    touchThrow: "БРОСОК",
    touchRoll: "КУВЫРОК",
    touchJump: "ПРЫЖОК",
    touchKick: "НОГА",
    touchPunch: "УДАР",
    touchSuper: "СУПЕР",
    touchPause: "Пауза",
    touchRestart: "Заново",
    touchSound: "Звук",
    touchMusic: "Музыка",
    padConnected: "ПОДКЛЮЧЁН",
    padWaiting: "ЖДЁТ ИГРУ",
    padOffline: "НЕТ СВЯЗИ",
    padRotate: "Поверни телефон горизонтально",
    padDpad: "КРЕСТ",
    padStick: "СТИК",
    padIosFullscreen: "iPhone: Поделиться → «На экран Домой» для полного экрана",
    padBtn: "📱 ДЖОЙСТИК",
    padBtnLinked: "📱 ПОДКЛЮЧЁН",
    padModalTitle: "ТЕЛЕФОН-ДЖОЙСТИК",
    padScanHint: "Отсканируй QR камерой телефона\n(в одном Wi-Fi — без задержек)",
    padLocalHint: "Локальный запуск: открой Hood Pad на телефоне → QR\nили введи код ниже (либо запусти npm run pad)",
    padRoomLabel: "КОД КОМНАТЫ",
    padStatusWait: "ОЖИДАНИЕ ТЕЛЕФОНА…",
    padStatusConnecting: "ПОДКЛЮЧЕНИЕ…",
    padStatusReady: "✓ ТЕЛЕФОН ПОДКЛЮЧЁН",
    padEnterCode: "Введи 6-значный код с экрана игры",
    padConnectBtn: "ПОДКЛЮЧИТЬ",
    padScanQrBtn: "📷 СКАНИРОВАТЬ QR",
    padQrTitle: "НАВЕДИ КАМЕРУ НА QR-КОД В ИГРЕ",
    padQrNoCam: "Нет доступа к камере — введи код вручную",
    padQrNeedHttps: "Камера работает только по HTTPS",
    padQrUseGameQr: "Отсканируй QR именно с кнопки 📱 в игре",
    padOrCode: "ИЛИ ВВЕДИ КОД ВРУЧНУЮ",
    bestScore: "РЕКОРД: {score} (ВОЛНА {wave})",
    topScores: "ЛУЧШИЕ РЕЗУЛЬТАТЫ",
    newRecord: "★ НОВЫЙ РЕКОРД ★",
    sfxOn: "ЗВУК: ВКЛ",
    sfxOff: "ЗВУК: ВЫКЛ",
    musicOn: "МУЗЫКА: ВКЛ",
    musicOff: "МУЗЫКА: ВЫКЛ",
    paused: "ПАУЗА",
    pausedSub: "ИГРА ПРИОСТАНОВЛЕНА",
    gameOver: "ИГРА ОКОНЧЕНА",
    gameOverSub: "СЧЁТ: {score}  ·  ВОЛНА {wave}",
    gameOverInfo: "Район всё ещё ждёт тебя",
    victory: "ПОБЕДА",
    victorySub: "ИТОГОВЫЙ СЧЁТ: {score}",
    victoryInfo: "Медаль дома, Конд свободен",
    waveShort: "ВОЛНА {n}",
    waveTitle: "ВОЛНА {n}",
    endlessSub: "БЕСКОНЕЧНЫЙ РЕЖИМ",
    scoreLabel: "СЧЁТ",
    playerName: "ДАВО",
    superLabel: "МОЛНИЯ · U",
    mutedBadge: "ЗВУК ВЫКЛ · M",
    musicMutedBadge: "МУЗЫКА ВЫКЛ · B",
    goPrompt: "ВПЕРЁД →",
    grabPrompt: "J — колено · K / ←J — бросок · SPACE — прыжок",
    controlsHint: "WASD/←→↑↓ (2× бег) · J/Z удар · K/X нога · SPACE прыжок · E бросок · L/Shift кувырок · U супер · Esc пауза · M звук · B муз. · F экран",
    weaponMelee: "{label} ×{uses} · E — бросить",
    weaponGun: "{label} ×{ammo} · J — огонь · E — бросить",
    buffSpeed: "ТАН {s}с",
    buffRage: "КОНЬЯК ×2 {s}с",
    combo: "×{n} КОМБО",
    styleTier1: "РАЗОГРЕВ!",
    styleTier2: "ОГОНЬ КОНДА!",
    styleTier3: "НЕУДЕРЖИМЫЙ!",
    pickupMedalObj: "ПОДБЕРИ МЕДАЛЬ",
    clang: "КЛАНК!",
    parryShout: "ПАРИРОВАНИЕ!",
    parryRicochet: "РИКОШЕТ!",
    enraged: "ЯРОСТЬ!",
    bossGagoCrew: "ПАЦАНЫ, ОКРУЖАЙ!",
    bossMadoFury: "ПОПРОБУЙ МОЙ МАНГАЛ!",
    bossVachoAim: "НЕ УЙДЁШЬ, ДАВО!",
    bossBarkGago: "Хватит шуток, ара… ПАЦАНЫ, БЕРИТЕ С ФЛАНГОВ!",
    bossBarkMado: "Этот рынок МОЙ! Лови бутылки прямо с мангала!",
    bossBarkVacho: "Всё ещё стоишь, Даво? Посмотрим, как поймаешь очередь.",
    mangalSizzle: "🔥 ГОРЯЧО!",
    hydrantGeyser: "💦 ФОНТАН!",
    perkTitle: "УГОЛ КОНДА",
    perkSubtitle: "ВЫБЕРИ 1 БЕСПЛАТНОЕ УЛУЧШЕНИЕ НА ЗАБЕГ",
    perkSubtitleExtra: "МОНЕТ: {coins} · КУПИ 2-Е ({cost} 🪙) ИЛИ ПРОДОЛЖИ",
    perkFree: "БЕСПЛАТНО",
    perkCoinCost: "{cost} 🪙",
    perkCoinsOwned: "МОНЕТЫ: {coins} 🪙",
    perkHint: "← / →  или  1–3  ·  ENTER / J — выбрать",
    perks: {
      ironFist: { name: "ЖЕЛЕЗНЫЙ ХУК", desc: "Хук, Блиц и бросок: +35% урона" },
      craftsman: { name: "КРЕПКИЙ ХВАТ", desc: "+2 прочности / патронов любому оружию" },
      spark: { name: "ИСКРА КОНДА", desc: "+40% заряд Молнии · +35% сразу" },
      parryMaster: { name: "СТАЛЬНОЙ ПАРРИ", desc: "Шире окно парри · +50% рикошет + крышка" },
      alleyRunner: { name: "БЫСТРЫЙ ШАГ", desc: "Быстрый кувырок · +12% скорости" },
      ironBelly: { name: "УЖИН БАБУШКИ", desc: "+25 макс. HP, полный хил · +35% от еды" },
    },
    maxHpUp: "МАКС. HP +10",
    fullHpBonus: "+{bonus} ПОЛНОЕ HP",
    khorovatsFull: "ХОРОВАЦ · ПОЛНОЕ HP",
    tanPickup: "ТАН · СКОРОСТЬ",
    cognacPickup: "КОНЬЯК · СИЛА ×2",
    medalPickup: "МЕДАЛЬ! +{score}",
    superShout: "МОЛНИЯ!",
    dialogueHint: "J / ENTER ▸   удерживай — пропустить",
    movesTitle: "БОЕВЫЕ ПРИЁМЫ",
    movesCol1: [
      "WASD / Стрелки — Движение",
      "2× ← / → — Бег (Спринт)",
      "J / Z — Удар (J·J·J Хук)",
      "Бег + J — Таран плечом (Блиц)",
      "K / X — Удар ногой",
    ],
    movesCol2: [
      "SPACE + J / K — Удар в прыжке",
      "Подойти без оружия — Захват (J колено ×3, K бросок)",
      "E — Бросить оружие · L / Shift — Кувырок",
      "U — Суперудар «Молния»",
      "Esc — Пауза · M — Звук · B — Музыка · F — Полный экран",
    ],
    chapters: { 1: "ДВОР", 2: "РЫНОК", 3: "УЩЕЛЬЕ" },
    weapons: { stick: "БИТА", bottle: "БУТЫЛКА", pistol: "МАКАРОВ", lid: "КРЫШКА" },
    bosses: { gago: "ГАГО", mado: "МАДО", vacho: "ЧЁРНЫЙ ВАЧО", generic: "БОСС" },
    speakers: { davo: "ДАВО", tatik: "БАБУШКА", armo: "АРМО", gago: "ГАГО", mado: "МАДО", vacho: "ЧЁРНЫЙ ВАЧО" },
    story: {
      intro: [
        ["tatik", "Даво джан! Люди Чёрного Вачо пришли из ущелья… Забрали дедушкину боевую медаль. И всю мою пенсию!"],
        ["armo", "И мой велик, ахпер! Гаго отобрал и рассмеялся мне в лицо!"],
        ["davo", "Ара, успокойтесь оба. Поешьте спокойно. Я выйду на улицу — немного «поговорю»."],
        ["tatik", "Береги себя, сынок. Весь район кишит ими!"],
      ],
      pre3: [
        ["gago", "Ооо, сам Даво пожаловал! Добро пожаловать в МОЙ двор. Отличный вечер для драки, да?"],
        ["davo", "Велик, Гаго. Верни по-хорошему, и уйдёшь на своих двоих."],
        ["gago", "Дерзкий, ара… ВЗЯТЬ ЕГО!"],
      ],
      post3: [
        ["davo", "Велик вернётся к Армо. Теперь на рынок — Мадо сидит на бабушкиной пенсии."],
      ],
      pre6: [
        ["mado", "Стоять, герой. Этот рынок теперь платит НАМ. Каждый драм. Даже лаваш."],
        ["davo", "Пенсию бабушки, Мадо. Всю до драма. Второй раз просить не буду."],
        ["mado", "Ну так подойди и пересчитай сам."],
      ],
      post6: [
        ["davo", "Пенсия спасена. Осталось одно дело — дедушкина медаль. Вачо… я иду в ущелье."],
      ],
      pre9: [
        ["vacho", "Знаменитый Даво. Разнёс всю мою команду, ахпер. Ради чего — старой медали?"],
        ["davo", "Эта медаль стоит больше всей твоей «империи», Вачо."],
        ["vacho", "Конд теперь МОЙ."],
        ["davo", "Конд никому не принадлежит. Конд — это КОНД."],
      ],
      ending: [
        ["tatik", "Медаль… Даво джан, ты принёс её домой. Дедушка бы тобой гордился."],
        ["armo", "АХПЕР! Ты легенда! Весь район только о тебе говорит!"],
        ["davo", "Разжигайте мангал. Сегодня весь двор ест вместе."],
      ],
    },
  },
  en: {
    gameTitle: "YEREVAN HOOD",
    gameSubtitle: "KOND STREET BRAWLER",
    gameTagline: "Bring grandpa's medal home",
    play: "PLAY",
    coopBtn: "👥 2P CO-OP",
    p2Name: "HAYK",
    reviveTag: "+ REVIVE",
    revivedShout: "BACK UP!",
    coopHint: "P1: WASD + J/K/SPACE/E/L/U   ·   P2: Phone / Gamepad or ↑↓←→ + . / RShift ; ' [",
    bossRushBtn: "⚡ BOSS RUSH",
    bossRushRound: "BOSS {n}/3",
    bossRushBest: "⚡ BOSS RUSH: {time}",
    bossRushVictory: "BOSS RUSH CLEAR",
    bossRushVictorySub: "TIME: {time}  ·  SCORE: {score}",
    bossRushOverSub: "BOSS {n}/3  ·  TIME: {time}",
    bossRushInfo: "All 3 Kond bosses defeated",
    newBestTime: "★ NEW BEST TIME ★",
    continueBtn: "CONTINUE",
    restartBtn: "RESTART",
    endlessBtn: "ENDLESS MODE",
    menuBtn: "MAIN MENU",
    controlsBtn: "MOVES",
    trainingBtn: "🥊 DOJO",
    trainingTitle: "KOND TRAINING YARD",
    trainingSub: "PRACTICE J·J·J CANCELS, BLITZ & LID PARRY",
    trainingHud: "DOJO · MAX ×{combo} · DMG {dmg} · PARRIES {parries} · Esc EXIT",
    selectHero: "SELECT FIGHTER",
    heroes: {
      davo: { name: "DAVO", tag: "Balanced" },
      hayk: { name: "HAYK", tag: "Speed" },
      vardan: { name: "VARDAN", tag: "Heavy" },
    },
    backBtn: "CLOSE",
    selectChapter: "SELECT CHAPTER",
    selectDifficulty: "DIFFICULTY",
    diffEasy: "EASY",
    diffNormal: "NORMAL",
    diffHard: "HARD",
    rankLabel: "RANK",
    statKos: "KOs",
    statMaxCombo: "MAX COMBO",
    statDamageTaken: "DMG TAKEN",
    statTime: "TIME",
    touchThrow: "THROW",
    touchRoll: "ROLL",
    touchJump: "JUMP",
    touchKick: "KICK",
    touchPunch: "PUNCH",
    touchSuper: "SUPER",
    touchPause: "Pause",
    touchRestart: "Restart",
    touchSound: "Sound",
    touchMusic: "Music",
    padConnected: "CONNECTED",
    padWaiting: "WAITING",
    padOffline: "OFFLINE",
    padRotate: "Rotate phone to landscape",
    padDpad: "D-PAD",
    padStick: "STICK",
    padIosFullscreen: "iPhone: Share → Add to Home Screen for true fullscreen",
    padBtn: "📱 PHONE PAD",
    padBtnLinked: "📱 PAD LINKED",
    padModalTitle: "PHONE GAMEPAD",
    padScanHint: "Scan the QR code with your phone camera\n(same Wi-Fi for lowest latency)",
    padLocalHint: "Localhost mode: open Hood Pad on phone → QR\nor enter the code below (or run npm run pad)",
    padRoomLabel: "ROOM CODE",
    padStatusWait: "WAITING FOR PHONE…",
    padStatusConnecting: "CONNECTING…",
    padStatusReady: "✓ PHONE CONNECTED",
    padEnterCode: "Enter the 6-character code from the game screen",
    padConnectBtn: "CONNECT",
    padScanQrBtn: "📷 SCAN QR CODE",
    padQrTitle: "POINT CAMERA AT THE GAME QR CODE",
    padQrNoCam: "Camera unavailable — enter the room code manually",
    padQrNeedHttps: "Camera requires HTTPS",
    padQrUseGameQr: "Scan the 📱 QR code from inside the game",
    padOrCode: "OR ENTER CODE MANUALLY",
    bestScore: "BEST: {score} (WAVE {wave})",
    topScores: "TOP SCORES",
    newRecord: "★ NEW HIGH SCORE ★",
    sfxOn: "SFX: ON",
    sfxOff: "SFX: OFF",
    musicOn: "MUSIC: ON",
    musicOff: "MUSIC: OFF",
    paused: "PAUSED",
    pausedSub: "GAME PAUSED",
    gameOver: "GAME OVER",
    gameOverSub: "SCORE: {score}  ·  WAVE {wave}",
    gameOverInfo: "The hood is still counting on you",
    victory: "VICTORY",
    victorySub: "FINAL SCORE: {score}",
    victoryInfo: "The medal is home, Kond is free",
    waveShort: "WAVE {n}",
    waveTitle: "WAVE {n}",
    endlessSub: "ENDLESS MODE",
    scoreLabel: "SCORE",
    playerName: "DAVO",
    superLabel: "LIGHTNING · U",
    mutedBadge: "SFX MUTED · M",
    musicMutedBadge: "MUSIC MUTED · B",
    goPrompt: "GO →",
    grabPrompt: "J knee · K / ←J throw · SPACE jump",
    controlsHint: "WASD/←→↑↓ (2× run) · J/Z punch · K/X kick · SPACE jump · E throw · L/Shift roll · U super · Esc pause · M sfx · B music · F full",
    weaponMelee: "{label} ×{uses} · E throw",
    weaponGun: "{label} ×{ammo} · J fire · E throw",
    buffSpeed: "TAN {s}s",
    buffRage: "COGNAC ×2 {s}s",
    combo: "×{n} COMBO",
    styleTier1: "HEATING UP!",
    styleTier2: "KOND FURY!",
    styleTier3: "UNSTOPPABLE!",
    pickupMedalObj: "PICK UP THE MEDAL",
    clang: "CLANG!",
    parryShout: "PERFECT PARRY!",
    parryRicochet: "RICOCHET!",
    enraged: "ENRAGED!",
    bossGagoCrew: "BOYS, FLANK HIM!",
    bossMadoFury: "TASTE THE MARKET!",
    bossVachoAim: "NOWHERE TO RUN, DAVO!",
    bossBarkGago: "Enough games, ara… BOYS, HIT HIM FROM BOTH SIDES!",
    bossBarkMado: "This market is MINE! Catch a bottle fresh off the grill!",
    bossBarkVacho: "Still standing, Davo? Let's see you dodge a full burst.",
    mangalSizzle: "🔥 SIZZLE!",
    hydrantGeyser: "💦 GEYSER!",
    perkTitle: "KOND CORNER",
    perkSubtitle: "CHOOSE 1 FREE RUN UPGRADE",
    perkSubtitleExtra: "COINS: {coins} · BUY A 2ND ({cost} 🪙) OR CONTINUE",
    perkFree: "FREE",
    perkCoinCost: "{cost} 🪙",
    perkCoinsOwned: "COINS: {coins} 🪙",
    perkHint: "← / →  or  1–3  ·  ENTER / J — pick",
    perks: {
      ironFist: { name: "IRON HOOK", desc: "Hook, Blitz & Grab Throw deal +35% dmg" },
      craftsman: { name: "STREET CRAFT", desc: "+2 uses / ammo on every weapon pickup" },
      spark: { name: "KOND SPARK", desc: "+40% faster Lightning charge · +35% now" },
      parryMaster: { name: "STEEL PARRY", desc: "+4f parry window · +50% ricochet + lid" },
      alleyRunner: { name: "ALLEY RUNNER", desc: "Faster roll recovery · +12% move speed" },
      ironBelly: { name: "TATIK'S FEAST", desc: "+25 max HP, full heal · +35% food heal" },
    },
    maxHpUp: "MAX HP +10",
    fullHpBonus: "+{bonus} FULL HP",
    khorovatsFull: "KHOROVATS · FULL HP",
    tanPickup: "TAN · SPEED",
    cognacPickup: "COGNAC · RAGE ×2",
    medalPickup: "MEDAL! +{score}",
    superShout: "LIGHTNING!",
    dialogueHint: "J / ENTER ▸   hold to skip",
    movesTitle: "COMBAT MOVES",
    movesCol1: [
      "WASD / Arrows — Move",
      "2× ← / → — Sprint",
      "J / Z — Punch (J·J·J Hook)",
      "Run + J — Blitz Shoulder Tackle",
      "K / X — Kick",
    ],
    movesCol2: [
      "SPACE + J / K — Flying Air Kick",
      "Walk in unarmed — Grab (J knee ×3, K throw)",
      "E — Throw Weapon · L / Shift — Roll",
      "U — Lightning Super",
      "Esc — Pause · M — SFX · B — Music · F — Fullscreen",
    ],
    chapters: { 1: "THE YARD", 2: "THE MARKET", 3: "THE GORGE" },
    weapons: { stick: "BAT", bottle: "BOTTLE", pistol: "MAKAROV", lid: "LID" },
    bosses: { gago: "GAGO", mado: "MADO", vacho: "SEV VACHO", generic: "BOSS" },
    speakers: { davo: "DAVO", tatik: "TATIK", armo: "ARMO", gago: "GAGO", mado: "MADO", vacho: "SEV VACHO" },
    story: {
      intro: [
        ["tatik", "Davo jan! Sev Vacho's crew came from across the gorge… They took grandpa's war medal. And my whole pension!"],
        ["armo", "And my bike, axper! Gago grabbed it and laughed in my face!"],
        ["davo", "Ara, calm down. Both of you. Eat something. I'm going out for a little… conversation."],
        ["tatik", "Be careful, bales. The whole hood is crawling with them!"],
      ],
      pre3: [
        ["gago", "Oooo, Davo himself! Welcome to MY yard now. Nice evening for a beating, che?"],
        ["davo", "The bike, Gago. Hand it over and you can still walk home."],
        ["gago", "Khelok ches, ara… GET HIM!"],
      ],
      post3: [
        ["davo", "The bike goes home to Armo. Now the market — Mado is sitting on Tatik's pension."],
      ],
      pre6: [
        ["mado", "Stop right there, hero. This market pays US now. Every dram. Even the lavash."],
        ["davo", "Tatik's pension, Mado. All of it. I'm not asking twice."],
        ["mado", "Then come and count it yourself."],
      ],
      post6: [
        ["davo", "Pension's safe. One thing left — grandpa's medal. Vacho… I'm coming to the gorge."],
      ],
      pre9: [
        ["vacho", "The famous Davo. You broke my whole crew, axper. For what — an old man's medal?"],
        ["davo", "That medal is worth more than your entire 'empire', Vacho."],
        ["vacho", "Kond is MINE now."],
        ["davo", "Kond belongs to nobody. Kond IS Kond."],
      ],
      ending: [
        ["tatik", "The medal… Davo jan, you brought it home. Grandpa would be proud of you."],
        ["armo", "AXPER! You're a legend! The whole hood is talking about it!"],
        ["davo", "Fire up the khorovats. Tonight the whole hood eats together."],
      ],
    },
  },
};

function getStorage() {
  if (typeof globalThis.window === "undefined") return null;
  try {
    return globalThis.window.localStorage ?? null;
  } catch {
    return null;
  }
}

function readStoredLang() {
  try {
    const saved = getStorage()?.getItem(STORAGE_KEY);
    if (saved && LANGS.includes(saved)) return saved;
  } catch { /* ignore private-mode storage errors */ }
  return "hy";
}

let currentLang = readStoredLang();
const listeners = new Set();

export function getLang() {
  return currentLang;
}

export function setLang(lang) {
  if (!LANGS.includes(lang) || lang === currentLang) return currentLang;
  currentLang = lang;
  try {
    getStorage()?.setItem(STORAGE_KEY, lang);
  } catch { /* ignore */ }
  for (const fn of listeners) fn(lang);
  return currentLang;
}

export function onLangChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Translates a UI key in the active language with `{param}` interpolation. */
export function t(key, params = null, lang = currentLang) {
  const dict = STRINGS[lang] ?? STRINGS.hy;
  let val = dict[key] ?? STRINGS.hy[key] ?? key;
  if (typeof val === "string" && params) {
    for (const [k, v] of Object.entries(params)) {
      val = val.replaceAll(`{${k}}`, String(v));
    }
  }
  return val;
}

export function chapterName(ch, lang = currentLang) {
  const dict = STRINGS[lang] ?? STRINGS.hy;
  return dict.chapters[ch] ?? STRINGS.hy.chapters[ch] ?? "";
}

export function difficultyName(id = "normal", lang = currentLang) {
  const key = id === "easy" ? "diffEasy" : id === "hard" ? "diffHard" : "diffNormal";
  return t(key, null, lang);
}

export function weaponLabel(kind, fallback = "", lang = currentLang) {
  const dict = STRINGS[lang] ?? STRINGS.hy;
  return dict.weapons[kind] ?? fallback ?? kind;
}

export function heroInfo(heroId = "davo", lang = currentLang) {
  const dict = STRINGS[lang] ?? STRINGS.hy;
  return dict.heroes?.[heroId] ?? STRINGS.hy.heroes?.[heroId] ?? { name: heroId, tag: "" };
}

export function perkInfo(perkId, lang = currentLang) {
  const dict = STRINGS[lang] ?? STRINGS.hy;
  return dict.perks?.[perkId] ?? STRINGS.hy.perks?.[perkId] ?? { name: perkId, desc: "" };
}

export function bossLabel(bossId, fallback = "", lang = currentLang) {
  const dict = STRINGS[lang] ?? STRINGS.hy;
  if (bossId && dict.bosses[bossId]) return dict.bosses[bossId];
  if (fallback && fallback !== "BOSS") return fallback;
  return dict.bosses.generic;
}

/** Builds a localized dialogue array `[{ name, face, text }, ...]` for a story scene key. */
export function getStory(key, lang = currentLang) {
  const dict = STRINGS[lang] ?? STRINGS.hy;
  const rows = dict.story[key] ?? STRINGS.hy.story[key] ?? [];
  return rows.map(([face, text]) => ({
    face,
    name: dict.speakers[face] ?? face,
    text,
  }));
}
