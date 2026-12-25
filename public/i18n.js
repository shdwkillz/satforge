/* SatForge multilingual UI — any language, UTC/RTL aware. Zero dependencies. */
(function (global) {
  'use strict';

  const LANGS = {
    en: { name: 'English', dir: 'ltr', t: {
      tab_mint: 'Mint', tab_tcg: 'TCG Arena', tab_tip: 'Tip Jar', tab_ledger: 'Ledger',
      hero_h1: 'Mint a Proof-of-Stack card with real sats',
      cta_mint: 'Mint for', forge_title: 'Forge a TCG card', forge_sub: 'image → SHA-256 → Bitcoin anchor',
      tcg_name: 'Card name', tcg_owner: 'Owner / handle', tcg_lore: 'Lore (any language)',
      tcg_element: 'Element', tcg_lang: 'Card language', tcg_image: 'Card image (PNG/JPG/WEBP, max 450KB)',
      tcg_price: 'Ask price (sats, P2P)', tcg_ln: 'Your Lightning Address', tcg_custody: 'Custody',
      tcg_create: 'Forge card ⚡', arena_title: 'Battle Arena', arena_sub: 'hash-seeded · P2P wagers',
      battle_btn: 'Battle!', trade_title: 'Peer-to-peer trades', trade_btn: 'Send trade offer',
      market_title: 'Global card market', market_sub: 'Bitcoin-anchored · Lightning-settled · self-custody',
      wallet_title: 'Self-custody wallet', export_wallet: 'Export cards', import_wallet: 'Import cards',
      leaderboard: 'Earned leaderboard', settle_btn: 'Record payment proof', no_image: 'No image selected',
      lightning_hint: 'No keys held by SatForge. Payments go directly to the seller\'s Lightning Address.',
      pow_title: '⚡ Proof-of-Work discount', pow_btn: 'Compute PoW', deck_a: 'Deck A (up to 5)', deck_b: 'Deck B (up to 5)', card_png: 'Card PNG ⬇',
    }},
    es: { name: 'Español', dir: 'ltr', t: {
      tab_mint: 'Acuñar', tab_tcg: 'Arena TCG', tab_tip: 'Propina', tab_ledger: 'Libro',
      hero_h1: 'Acuña una tarjeta Proof-of-Stack con sats reales',
      cta_mint: 'Acuñar por', forge_title: 'Forjar tarjeta TCG', forge_sub: 'imagen → SHA-256 → ancla Bitcoin',
      tcg_name: 'Nombre de la carta', tcg_owner: 'Propietario', tcg_lore: 'Historia (cualquier idioma)',
      tcg_element: 'Elemento', tcg_lang: 'Idioma de la carta', tcg_image: 'Imagen (PNG/JPG/WEBP, máx 450KB)',
      tcg_price: 'Precio (sats, P2P)', tcg_ln: 'Tu dirección Lightning', tcg_custody: 'Custodia',
      tcg_create: 'Forjar carta ⚡', arena_title: 'Arena de batalla', arena_sub: 'semilla hash · apuestas P2P',
      battle_btn: '¡Batallar!', trade_title: 'Intercambios P2P', trade_btn: 'Enviar oferta',
      market_title: 'Mercado global de cartas', market_sub: 'Anclado a Bitcoin · Liquidado por Lightning · autocustodia',
      wallet_title: 'Billetera de autocustodia', export_wallet: 'Exportar cartas', import_wallet: 'Importar cartas',
      leaderboard: 'Clasificación de sats', settle_btn: 'Registrar prueba de pago', no_image: 'Sin imagen',
      lightning_hint: 'SatForge no guarda claves. Los pagos van directo a la dirección Lightning del vendedor.',
      pow_title: '⚡ Descuento Proof-of-Work', pow_btn: 'Calcular PoW', deck_a: 'Mazo A (hasta 5)', deck_b: 'Mazo B (hasta 5)', card_png: 'PNG ⬇',
    }},
    fr: { name: 'Français', dir: 'ltr', t: {
      tab_mint: 'Frapper', tab_tcg: 'Arène TCG', tab_tip: 'Pourboire', tab_ledger: 'Registre',
      hero_h1: 'Frappez une carte Proof-of-Stack avec de vrais sats',
      cta_mint: 'Frapper pour', forge_title: 'Forger une carte TCG', forge_sub: 'image → SHA-256 → ancre Bitcoin',
      tcg_name: 'Nom de la carte', tcg_owner: 'Propriétaire', tcg_lore: 'Lore (toute langue)',
      tcg_element: 'Élément', tcg_lang: 'Langue', tcg_image: 'Image (PNG/JPG/WEBP, max 450KB)',
      tcg_price: 'Prix (sats, P2P)', tcg_ln: 'Votre adresse Lightning', tcg_custody: 'Garde',
      tcg_create: 'Forger la carte ⚡', arena_title: 'Arène', arena_sub: 'graine hash · paris P2P',
      battle_btn: 'Combattre !', trade_title: 'Échanges P2P', trade_btn: 'Envoyer une offre',
      market_title: 'Marché mondial', market_sub: 'Ancré Bitcoin · Réglé Lightning · autocustodie',
      wallet_title: 'Portefeuille autocustodie', export_wallet: 'Exporter', import_wallet: 'Importer',
      leaderboard: 'Classement sats', settle_btn: 'Enregistrer preuve', no_image: 'Aucune image',
      lightning_hint: 'SatForge ne détient aucune clé. Les paiements vont directement à l\'adresse Lightning du vendeur.',
      pow_title: '⚡ Réduction Proof-of-Work', pow_btn: 'Calculer PoW', deck_a: 'Deck A (5 max)', deck_b: 'Deck B (5 max)', card_png: 'PNG ⬇',
    }},
    de: { name: 'Deutsch', dir: 'ltr', t: {
      tab_mint: 'Prägen', tab_tcg: 'TCG-Arena', tab_tip: 'Trinkgeld', tab_ledger: 'Ledger',
      hero_h1: 'Präge eine Proof-of-Stack-Karte mit echten Sats',
      cta_mint: 'Prägen für', forge_title: 'TCG-Karte schmieden', forge_sub: 'Bild → SHA-256 → Bitcoin-Anker',
      tcg_name: 'Kartenname', tcg_owner: 'Besitzer', tcg_lore: 'Geschichte (beliebige Sprache)',
      tcg_element: 'Element', tcg_lang: 'Sprache', tcg_image: 'Bild (PNG/JPG/WEBP, max 450KB)',
      tcg_price: 'Preis (Sats, P2P)', tcg_ln: 'Deine Lightning-Adresse', tcg_custody: 'Verwahrung',
      tcg_create: 'Karte schmieden ⚡', arena_title: 'Kampfarena', arena_sub: 'Hash-Seed · P2P-Wetten',
      battle_btn: 'Kämpfen!', trade_title: 'P2P-Tausche', trade_btn: 'Angebot senden',
      market_title: 'Globaler Kartenmarkt', market_sub: 'Bitcoin-verankert · Lightning · Selbstverwahrung',
      wallet_title: 'Selbstverwahrungs-Wallet', export_wallet: 'Exportieren', import_wallet: 'Importieren',
      leaderboard: 'Sats-Rangliste', settle_btn: 'Zahlungsnachweis', no_image: 'Kein Bild',
      lightning_hint: 'SatForge hält keine Schlüssel. Zahlungen gehen direkt an die Lightning-Adresse des Verkäufers.',
      pow_title: '⚡ Proof-of-Work-Rabatt', pow_btn: 'PoW berechnen', deck_a: 'Deck A (bis 5)', deck_b: 'Deck B (bis 5)', card_png: 'Karten-PNG ⬇',
    }},
    pt: { name: 'Português', dir: 'ltr', t: {
      tab_mint: 'Cunhar', tab_tcg: 'Arena TCG', tab_tip: 'Gorjeta', tab_ledger: 'Livro',
      hero_h1: 'Cunhe um cartão Proof-of-Stack com sats reais',
      cta_mint: 'Cunhar por', forge_title: 'Forjar carta TCG', forge_sub: 'imagem → SHA-256 → âncora Bitcoin',
      tcg_name: 'Nome da carta', tcg_owner: 'Dono', tcg_lore: 'Lore (qualquer idioma)',
      tcg_element: 'Elemento', tcg_lang: 'Idioma', tcg_image: 'Imagem (PNG/JPG/WEBP, máx 450KB)',
      tcg_price: 'Preço (sats, P2P)', tcg_ln: 'Seu endereço Lightning', tcg_custody: 'Custódia',
      tcg_create: 'Forjar carta ⚡', arena_title: 'Arena de batalha', arena_sub: 'semente hash · apostas P2P',
      battle_btn: 'Batalhar!', trade_title: 'Trocas P2P', trade_btn: 'Enviar oferta',
      market_title: 'Mercado global', market_sub: 'Ancorado no Bitcoin · Lightning · autocustódia',
      wallet_title: 'Carteira autocustódia', export_wallet: 'Exportar', import_wallet: 'Importar',
      leaderboard: 'Ranking de sats', settle_btn: 'Registrar prova', no_image: 'Sem imagem',
      lightning_hint: 'SatForge não guarda chaves. Pagamentos vão direto ao endereço Lightning do vendedor.',
      pow_title: '⚡ Desconto Proof-of-Work', pow_btn: 'Calcular PoW', deck_a: 'Baralho A (até 5)', deck_b: 'Baralho B (até 5)', card_png: 'PNG ⬇',
    }},
    ja: { name: '日本語', dir: 'ltr', t: {
      tab_mint: 'ミント', tab_tcg: 'TCGアリーナ', tab_tip: 'チップ', tab_ledger: '台帳',
      hero_h1: '本物のサッツで Proof-of-Stack カードを鋳造',
      cta_mint: '鋳造する', forge_title: 'TCGカードを鍛造', forge_sub: '画像 → SHA-256 → Bitcoinアンカー',
      tcg_name: 'カード名', tcg_owner: '所有者', tcg_lore: '設定（任意の言語）',
      tcg_element: '属性', tcg_lang: 'カード言語', tcg_image: '画像 (PNG/JPG/WEBP、最大450KB)',
      tcg_price: '価格 (sats, P2P)', tcg_ln: 'Lightningアドレス', tcg_custody: '保管',
      tcg_create: 'カードを鍛造 ⚡', arena_title: 'バトルアリーナ', arena_sub: 'ハッシュ乱数 · P2P賭け',
      battle_btn: 'バトル！', trade_title: 'P2Pトレード', trade_btn: '交換を申し込む',
      market_title: 'グローバルカード市場', market_sub: 'Bitcoinアンカー · Lightning決済 · 自己管理',
      wallet_title: '自己管理ウォレット', export_wallet: '書き出し', import_wallet: '読み込み',
      leaderboard: '獲得サッツ榜', settle_btn: '支払い証明を記録', no_image: '画像なし',
      lightning_hint: 'SatForgeは鍵を保管しません。支払いは売り手のLightningアドレスへ直接送られます。',
      pow_title: '⚡ PoW 割引', pow_btn: 'PoW を計算', deck_a: 'デッキ A（最大5）', deck_b: 'デッキ B（最大5）', card_png: 'カード PNG ⬇',
    }},
    zh: { name: '中文', dir: 'ltr', t: {
      tab_mint: '铸造', tab_tcg: 'TCG竞技场', tab_tip: '打赏', tab_ledger: '账本',
      hero_h1: '用真实聪铸造 Proof-of-Stack 卡片',
      cta_mint: '铸造价格', forge_title: '锻造 TCG 卡牌', forge_sub: '图片 → SHA-256 → 比特币锚定',
      tcg_name: '卡牌名称', tcg_owner: '持有者', tcg_lore: '背景故事（任意语言）',
      tcg_element: '属性', tcg_lang: '卡牌语言', tcg_image: '图片 (PNG/JPG/WEBP，最大450KB)',
      tcg_price: '售价（聪，点对点）', tcg_ln: '你的 Lightning 地址', tcg_custody: '托管方式',
      tcg_create: '锻造卡牌 ⚡', arena_title: '对战竞技场', arena_sub: '哈希种子 · P2P 赌注',
      battle_btn: '开始对战！', trade_title: '点对点交易', trade_btn: '发送交易提议',
      market_title: '全球卡牌市场', market_sub: '比特币锚定 · Lightning 结算 · 自托管',
      wallet_title: '自托管钱包', export_wallet: '导出卡牌', import_wallet: '导入卡牌',
      leaderboard: '收益排行榜', settle_btn: '登记支付凭证', no_image: '未选择图片',
      lightning_hint: 'SatForge 不保管任何密钥，付款直达卖家的 Lightning 地址。',
      pow_title: '⚡ 工作量证明折扣', pow_btn: '计算 PoW', deck_a: '卡组 A（最多5张）', deck_b: '卡组 B（最多5张）', card_png: '卡片 PNG ⬇',
    }},
    ko: { name: '한국어', dir: 'ltr', t: {
      tab_mint: '민트', tab_tcg: 'TCG 아레나', tab_tip: '팁', tab_ledger: '원장',
      hero_h1: '실제 sats로 Proof-of-Stack 카드 발행',
      cta_mint: '발행 가격', forge_title: 'TCG 카드 제작', forge_sub: '이미지 → SHA-256 → 비트코인 앵커',
      tcg_name: '카드 이름', tcg_owner: '소유자', tcg_lore: '설명 (모든 언어)',
      tcg_element: '속성', tcg_lang: '카드 언어', tcg_image: '이미지 (PNG/JPG/WEBP, 최대 450KB)',
      tcg_price: '가격 (sats, P2P)', tcg_ln: 'Lightning 주소', tcg_custody: '보관',
      tcg_create: '카드 제작 ⚡', arena_title: '배틀 아레나', arena_sub: '해시 시드 · P2P 내기',
      battle_btn: '배틀!', trade_title: 'P2P 거래', trade_btn: '거래 제안 보내기',
      market_title: '글로벌 카드 마켓', market_sub: '비트코인 앵커 · Lightning 정산 · 자체 보관',
      wallet_title: '자체 보관 지갑', export_wallet: '내보내기', import_wallet: '가져오기',
      leaderboard: '수익 순위', settle_btn: '결제 증명 기록', no_image: '이미지 없음',
      lightning_hint: 'SatForge는 키를 보관하지 않습니다. 결제는 판매자의 Lightning 주소로 직접 전송됩니다.',
      pow_title: '⚡ PoW 할인', pow_btn: 'PoW 계산', deck_a: '덱 A (최대 5)', deck_b: '덱 B (최대 5)', card_png: '카드 PNG ⬇',
    }},
    ru: { name: 'Русский', dir: 'ltr', t: {
      tab_mint: 'Чеканка', tab_tcg: 'TCG Арена', tab_tip: 'Чаевые', tab_ledger: 'Реестр',
      hero_h1: 'Чеканьте карту Proof-of-Stack за реальные саты',
      cta_mint: 'Чеканить за', forge_title: 'Создать TCG-карту', forge_sub: 'изображение → SHA-256 → якорь Bitcoin',
      tcg_name: 'Название', tcg_owner: 'Владелец', tcg_lore: 'Описание (любой язык)',
      tcg_element: 'Стихия', tcg_lang: 'Язык карты', tcg_image: 'Изображение (PNG/JPG/WEBP, до 450КБ)',
      tcg_price: 'Цена (саты, P2P)', tcg_ln: 'Ваш Lightning-адрес', tcg_custody: 'Хранение',
      tcg_create: 'Создать карту ⚡', arena_title: 'Арена', arena_sub: 'хеш-сид · P2P пари',
      battle_btn: 'Битва!', trade_title: 'P2P обмены', trade_btn: 'Отправить предложение',
      market_title: 'Глобальный рынок', market_sub: 'Якорь Bitcoin · Lightning · самохранение',
      wallet_title: 'Кошелёк самохранения', export_wallet: 'Экспорт', import_wallet: 'Импорт',
      leaderboard: 'Рейтинг сатов', settle_btn: 'Записать доказательство', no_image: 'Нет изображения',
      lightning_hint: 'SatForge не хранит ключи. Оплата идёт напрямую на Lightning-адрес продавца.',
      pow_title: '⚡ Скидка за PoW', pow_btn: 'Вычислить PoW', deck_a: 'Колода A (до 5)', deck_b: 'Колода B (до 5)', card_png: 'PNG карты ⬇',
    }},
    ar: { name: 'العربية', dir: 'rtl', t: {
      tab_mint: 'سكّ', tab_tcg: 'ساحة TCG', tab_tip: 'إكرامية', tab_ledger: 'السجل',
      hero_h1: 'اسكك بطاقة Proof-of-Stack بساتوشي حقيقي',
      cta_mint: 'اسكك مقابل', forge_title: 'اصنع بطاقة TCG', forge_sub: 'صورة ← SHA-256 ← ربط ببيتكوين',
      tcg_name: 'اسم البطاقة', tcg_owner: 'المالك', tcg_lore: 'الوصف (أي لغة)',
      tcg_element: 'العنصر', tcg_lang: 'لغة البطاقة', tcg_image: 'الصورة (PNG/JPG/WEBP، حتى 450KB)',
      tcg_price: 'السعر (سات، نظير إلى نظير)', tcg_ln: 'عنوان Lightning الخاص بك', tcg_custody: 'الحفظ',
      tcg_create: 'اصنع البطاقة ⚡', arena_title: 'ساحة المعركة', arena_sub: 'بذرة التجزئة · رهانات P2P',
      battle_btn: 'قاتل!', trade_title: 'مبادلات نظير إلى نظير', trade_btn: 'إرسال عرض مقايضة',
      market_title: 'السوق العالمي للبطاقات', market_sub: 'مرتبط ببيتكوين · تسوية Lightning · حفظ ذاتي',
      wallet_title: 'محفظة الحفظ الذاتي', export_wallet: 'تصدير', import_wallet: 'استيراد',
      leaderboard: 'لوحة الأرباح', settle_btn: 'تسجيل إثبات الدفع', no_image: 'لم تُختر صورة',
      lightning_hint: 'لا يحتفظ SatForge بأي مفاتيح. تذهب المدفوعات مباشرة إلى عنوان Lightning للبائع.',
      pow_title: '⚡ خصم إثاث العمل', pow_btn: 'حساب PoW', deck_a: 'مجموعة A (حتى 5)', deck_b: 'مجموعة B (حتى 5)', card_png: 'بطاقة PNG ⬇',
    }},
    hi: { name: 'हिन्दी', dir: 'ltr', t: {
      tab_mint: 'मिंट', tab_tcg: 'TCG अखाड़ा', tab_tip: 'टिप', tab_ledger: 'लेखा',
      hero_h1: 'असली सैट्स के साथ Proof-of-Stack कार्ड बनाएँ',
      cta_mint: 'मिंट मूल्य', forge_title: 'TCG कार्ड बनाएँ', forge_sub: 'छवि → SHA-256 → बिटकॉइन एंकर',
      tcg_name: 'कार्ड का नाम', tcg_owner: 'मालिक', tcg_lore: 'कहानी (कोई भी भाषा)',
      tcg_element: 'तत्व', tcg_lang: 'कार्ड भाषा', tcg_image: 'छवि (PNG/JPG/WEBP, अधिकतम 450KB)',
      tcg_price: 'मूल्य (सैट्स, P2P)', tcg_ln: 'आपका Lightning पता', tcg_custody: 'कस्टडी',
      tcg_create: 'कार्ड बनाएँ ⚡', arena_title: 'युद्ध अखाड़ा', arena_sub: 'हैश सीड · P2P दांव',
      battle_btn: 'लड़ें!', trade_title: 'P2P विनिमय', trade_btn: 'विनिमय प्रस्ताव भेजें',
      market_title: 'वैश्विक कार्ड बाज़ार', market_sub: 'बिटकॉइन एंकर · Lightning · स्व-कस्टडी',
      wallet_title: 'स्व-कस्टडी वॉलेट', export_wallet: 'निर्यात', import_wallet: 'आयात',
      leaderboard: 'सैट्स लीडरबोर्ड', settle_btn: 'भुगतान प्रमाण दर्ज करें', no_image: 'कोई छवि नहीं',
      lightning_hint: 'SatForge कोई कुंजी नहीं रखता। भुगतान सीधे विक्रेता के Lightning पते पर जाता है।',
      pow_title: '⚡ प्रूफ़-ऑफ़-वर्क छूट', pow_btn: 'PoW हल करें', deck_a: 'डेक A (अधिकतम 5)', deck_b: 'डेक B (अधिकतम 5)', card_png: 'कार्ड PNG ⬇',
    }},
    it: { name: 'Italiano', dir: 'ltr', t: {
      tab_mint: 'Conia', tab_tcg: 'Arena TCG', tab_tip: 'Mancia', tab_ledger: 'Registro',
      hero_h1: 'Conia una carta Proof-of-Stack con veri sats',
      cta_mint: 'Conia per', forge_title: 'Forgia una carta TCG', forge_sub: 'immagine → SHA-256 → ancora Bitcoin',
      tcg_name: 'Nome carta', tcg_owner: 'Proprietario', tcg_lore: 'Lore (qualsiasi lingua)',
      tcg_element: 'Elemento', tcg_lang: 'Lingua', tcg_image: 'Immagine (PNG/JPG/WEBP, max 450KB)',
      tcg_price: 'Prezzo (sats, P2P)', tcg_ln: 'Il tuo indirizzo Lightning', tcg_custody: 'Custodia',
      tcg_create: 'Forgia carta ⚡', arena_title: 'Arena di battaglia', arena_sub: 'seed hash · scommesse P2P',
      battle_btn: 'Battaglia!', trade_title: 'Scambi P2P', trade_btn: 'Invia offerta',
      market_title: 'Mercato globale', market_sub: 'Ancorata a Bitcoin · Lightning · autocustodia',
      wallet_title: 'Portafoglio autocustodia', export_wallet: 'Esporta', import_wallet: 'Importa',
      leaderboard: 'Classifica sats', settle_btn: 'Registra prova', no_image: 'Nessuna immagine',
      lightning_hint: 'SatForge non custodisce chiavi. I pagamenti vanno diretti all\'indirizzo Lightning del venditore.',
      pow_title: '⚡ Sconto Proof-of-Work', pow_btn: 'Calcola PoW', deck_a: 'Mazzo A (fino a 5)', deck_b: 'Mazzo B (fino a 5)', card_png: 'Carta PNG ⬇',
    }},
  };

  const current = () => {
    const q = new URLSearchParams(location.search).get('lang');
    return LANGS[q] ? q : (localStorage.getItem('satforge_lang') || 'en');
  };

  function apply(lang) {
    const code = LANGS[lang] ? lang : 'en';
    const dict = LANGS[code];
    document.documentElement.lang = code;
    document.documentElement.dir = dict.dir;
    localStorage.setItem('satforge_lang', code);
    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const val = dict.t[el.dataset.i18n];
      if (val) el.textContent = val;
    });
    const sel = document.getElementById('lang-select');
    if (sel) sel.value = code;
    if (window.SatForgeTcg) window.SatForgeTcg.renderStatic();
  }

  function init() {
    const sel = document.getElementById('lang-select');
    if (sel) {
      sel.innerHTML = Object.entries(LANGS)
        .map(([code, v]) => `<option value="${code}">${v.name}</option>`).join('');
      sel.value = current();
      sel.addEventListener('change', () => apply(sel.value));
    }
    apply(current());
  }

  global.SatForgeI18n = { LANGS, apply, init, t: (key) => LANGS[current()].t[key] || LANGS.en.t[key] || key };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(window);
