import type { AppLocale } from './LanguageProvider';

type PricingCopy = {
  pricingNav: string;
  aboutNav: string;
  eyebrow: string;
  heading: string;
  description: string;
  passName: string;
  duration: string;
  oneTime: string;
  benefits: string[];
  checkout: string;
  notice: string;
};

export const homePricingTranslations: Record<AppLocale, PricingCopy> = {
  'en-GB': {
    pricingNav: 'Pricing',
    aboutNav: 'About',
    eyebrow: 'Premium · weekly renewal',
    heading: 'Access all website features',
    description: 'Premium unlocks all current Bangkok Transit Guide features. Billed at US$1.30 per week and renewed automatically until cancelled.',
    passName: 'Bangkok Transit Guide Premium',
    duration: 'Weekly membership · cancel anytime',
    oneTime: 'per week',
    benefits: [
      'Use all website features while Premium is active.',
      'Cancel anytime; access remains until the current paid week ends.',
    ],
    checkout: 'Review subscription',
    notice: 'Sign in to review the secure checkout.',
  },
  hi: {
    pricingNav: 'कीमत',
    aboutNav: 'परिचय',
    eyebrow: 'Premium · साप्ताहिक नवीनीकरण',
    heading: 'वेबसाइट की सभी सुविधाएँ इस्तेमाल करें',
    description: 'Premium सक्रिय रहने पर Bangkok Transit Guide की सभी मौजूदा सुविधाएँ मिलेंगी। US$1.30 प्रति सप्ताह; रद्द करने तक हर सप्ताह अपने-आप नवीनीकरण होगा।',
    passName: 'Bangkok Transit Guide Premium',
    duration: 'साप्ताहिक सदस्यता · कभी भी रद्द करें',
    oneTime: 'प्रति सप्ताह',
    benefits: [
      'Premium सक्रिय रहने पर वेबसाइट की सभी सुविधाएँ इस्तेमाल करें।',
      'कभी भी रद्द करें; मौजूदा भुगतान अवधि के अंत तक पहुँच बनी रहेगी।',
    ],
    checkout: 'सदस्यता देखें',
    notice: 'सुरक्षित चेकआउट देखने के लिए साइन इन करें।',
  },
  de: {
    pricingNav: 'Preise',
    aboutNav: 'Über uns',
    eyebrow: 'Premium · wöchentliche Verlängerung',
    heading: 'Zugriff auf alle Website-Funktionen',
    description: 'Premium schaltet alle aktuellen Funktionen des Bangkok Transit Guide frei. 1,30 US-Dollar pro Woche, automatische Verlängerung bis zur Kündigung.',
    passName: 'Bangkok Transit Guide Premium',
    duration: 'Wöchentliches Abo · jederzeit kündbar',
    oneTime: 'pro Woche',
    benefits: [
      'Nutzen Sie alle Website-Funktionen, solange Premium aktiv ist.',
      'Jederzeit kündbar; der Zugriff bleibt bis zum Ende der bezahlten Woche bestehen.',
    ],
    checkout: 'Abo ansehen',
    notice: 'Melden Sie sich an, um den sicheren Checkout zu prüfen.',
  },
  th: {
    pricingNav: 'ราคา',
    aboutNav: 'เกี่ยวกับเรา',
    eyebrow: 'Premium · ต่ออายุรายสัปดาห์',
    heading: 'ใช้ฟีเจอร์ทั้งหมดของเว็บไซต์',
    description: 'Premium ปลดล็อกฟีเจอร์ปัจจุบันทั้งหมดของ Bangkok Transit Guide คิด US$1.30 ต่อสัปดาห์และต่ออายุอัตโนมัติจนกว่าจะยกเลิก',
    passName: 'Bangkok Transit Guide Premium',
    duration: 'สมาชิกแบบรายสัปดาห์ · ยกเลิกได้ทุกเมื่อ',
    oneTime: 'ต่อสัปดาห์',
    benefits: [
      'ใช้ฟีเจอร์ทั้งหมดของเว็บไซต์ได้ขณะที่ Premium ยังใช้งานอยู่',
      'ยกเลิกได้ทุกเมื่อ และยังใช้ได้จนถึงวันสิ้นสุดรอบที่ชำระแล้ว',
    ],
    checkout: 'ดูแผนสมาชิก',
    notice: 'ลงชื่อเข้าใช้เพื่อตรวจสอบการชำระเงินที่ปลอดภัย',
  },
  ja: {
    pricingNav: '料金',
    aboutNav: '概要',
    eyebrow: 'Premium · 毎週更新',
    heading: 'ウェブサイトの全機能を利用',
    description: 'PremiumではBangkok Transit Guideの現在の全機能を利用できます。週US$1.30で、解約するまで毎週自動更新されます。',
    passName: 'Bangkok Transit Guide Premium',
    duration: '週払い · いつでも解約可能',
    oneTime: '週あたり',
    benefits: [
      'Premiumが有効な間、ウェブサイトの全機能を利用できます。',
      'いつでも解約でき、支払い済みの週の終了まで利用できます。',
    ],
    checkout: 'プランを確認',
    notice: '安全な決済内容を確認するにはサインインしてください。',
  },
  ko: {
    pricingNav: '요금',
    aboutNav: '소개',
    eyebrow: 'Premium · 매주 자동 갱신',
    heading: '웹사이트의 모든 기능 이용',
    description: 'Premium은 Bangkok Transit Guide의 현재 모든 기능을 제공합니다. 주당 US$1.30이며 취소할 때까지 매주 자동 갱신됩니다.',
    passName: 'Bangkok Transit Guide Premium',
    duration: '주간 구독 · 언제든 취소 가능',
    oneTime: '주당',
    benefits: [
      'Premium이 활성화된 동안 웹사이트의 모든 기능을 이용할 수 있습니다.',
      '언제든 취소할 수 있으며, 결제한 주가 끝날 때까지 이용할 수 있습니다.',
    ],
    checkout: '구독 내용 확인',
    notice: '안전한 결제를 확인하려면 로그인하세요.',
  },
  'zh-CN': {
    pricingNav: '价格',
    aboutNav: '关于',
    eyebrow: 'Premium · 每周续订',
    heading: '使用网站的全部功能',
    description: 'Premium 解锁 Bangkok Transit Guide 当前的全部功能。每周 US$1.30，取消前会自动按周续订。',
    passName: 'Bangkok Transit Guide Premium',
    duration: '每周订阅 · 可随时取消',
    oneTime: '每周',
    benefits: [
      'Premium 有效期间可使用网站的全部功能。',
      '可随时取消；已付款周结束前仍可使用。',
    ],
    checkout: '查看订阅方案',
    notice: '请登录以查看安全结账内容。',
  },
  'zh-TW': {
    pricingNav: '價格',
    aboutNav: '關於',
    eyebrow: 'Premium · 每週續訂',
    heading: '使用網站的所有功能',
    description: 'Premium 解鎖 Bangkok Transit Guide 目前的所有功能。每週 US$1.30，取消前會自動按週續訂。',
    passName: 'Bangkok Transit Guide Premium',
    duration: '每週訂閱 · 可隨時取消',
    oneTime: '每週',
    benefits: [
      'Premium 有效期間可使用網站的所有功能。',
      '可隨時取消；已付款週期結束前仍可使用。',
    ],
    checkout: '查看訂閱方案',
    notice: '請登入以查看安全結帳內容。',
  },
  id: {
    pricingNav: 'Harga',
    aboutNav: 'Tentang',
    eyebrow: 'Premium · diperpanjang mingguan',
    heading: 'Akses semua fitur situs',
    description: 'Premium membuka semua fitur Bangkok Transit Guide yang tersedia saat ini. US$1,30 per minggu dan diperpanjang otomatis sampai dibatalkan.',
    passName: 'Bangkok Transit Guide Premium',
    duration: 'Langganan mingguan · bisa dibatalkan kapan saja',
    oneTime: 'per minggu',
    benefits: [
      'Gunakan semua fitur situs selama Premium aktif.',
      'Batalkan kapan saja; akses tetap tersedia hingga akhir minggu yang sudah dibayar.',
    ],
    checkout: 'Tinjau langganan',
    notice: 'Masuk untuk meninjau checkout yang aman.',
  },
  vi: {
    pricingNav: 'Giá',
    aboutNav: 'Giới thiệu',
    eyebrow: 'Premium · gia hạn hằng tuần',
    heading: 'Truy cập tất cả tính năng của trang web',
    description: 'Premium mở khóa tất cả tính năng hiện có của Bangkok Transit Guide. US$1,30 mỗi tuần và tự động gia hạn cho đến khi hủy.',
    passName: 'Bangkok Transit Guide Premium',
    duration: 'Gói hằng tuần · có thể hủy bất cứ lúc nào',
    oneTime: 'mỗi tuần',
    benefits: [
      'Sử dụng mọi tính năng của trang web khi Premium còn hiệu lực.',
      'Có thể hủy bất cứ lúc nào; quyền truy cập còn đến hết tuần đã thanh toán.',
    ],
    checkout: 'Xem gói đăng ký',
    notice: 'Hãy đăng nhập để xem lại trang thanh toán an toàn.',
  },
  ru: {
    pricingNav: 'Цены',
    aboutNav: 'О проекте',
    eyebrow: 'Premium · еженедельное продление',
    heading: 'Доступ ко всем функциям сайта',
    description: 'Premium открывает все текущие функции Bangkok Transit Guide. 1,30 доллара США в неделю с автоматическим продлением до отмены.',
    passName: 'Bangkok Transit Guide Premium',
    duration: 'Еженедельная подписка · отмена в любое время',
    oneTime: 'в неделю',
    benefits: [
      'Пользуйтесь всеми функциями сайта, пока Premium активен.',
      'Отменить можно в любое время; доступ сохранится до конца оплаченной недели.',
    ],
    checkout: 'Посмотреть подписку',
    notice: 'Войдите, чтобы проверить безопасное оформление подписки.',
  },
};
