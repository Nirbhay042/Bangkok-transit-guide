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
    pricingNav: 'Premium',
    aboutNav: 'About',
    eyebrow: 'Premium · one-time 7-day pass',
    heading: 'Access all website features for 7 days',
    description: 'One-time payment for seven days, with no automatic renewal. Choose the India payment option at checkout to see its local price.',
    passName: 'Bangkok Transit Guide Premium 7-Day Pass',
    duration: 'One-time payment · 7-day access',
    oneTime: 'one-time',
    benefits: [
      'Use all website features while Premium is active.',
      'No recurring charges; Premium access expires automatically after seven days.',
    ],
    checkout: 'Get the 7-day pass',
    notice: 'Sign in to review the secure checkout.',
  },
  hi: {
    pricingNav: 'Premium',
    aboutNav: 'परिचय',
    eyebrow: 'Premium · एक बार का 7-दिन पास',
    heading: '7 दिनों तक वेबसाइट की सभी सुविधाएँ इस्तेमाल करें',
    description: '7 दिनों के लिए एक बार भुगतान; अपने-आप नवीनीकरण नहीं होगा। स्थानीय कीमत देखने के लिए चेकआउट पर India payment चुनें।',
    passName: 'Bangkok Transit Guide Premium 7-Day Pass',
    duration: 'एक बार भुगतान · 7 दिन की पहुँच',
    oneTime: 'एक बार',
    benefits: [
      'Premium सक्रिय रहने पर वेबसाइट की सभी सुविधाएँ इस्तेमाल करें।',
      'बार-बार शुल्क नहीं कटेगा; Premium पहुँच 7 दिनों बाद अपने-आप समाप्त होगी।',
    ],
    checkout: '7-दिन पास लें',
    notice: 'सुरक्षित चेकआउट देखने के लिए साइन इन करें।',
  },
  de: {
    pricingNav: 'Premium',
    aboutNav: 'Über uns',
    eyebrow: 'Premium · einmaliger 7-Tage-Pass',
    heading: 'Zugriff auf alle Website-Funktionen für 7 Tage',
    description: 'Einmalige Zahlung für sieben Tage, ohne automatische Verlängerung. Wählen Sie beim Checkout die Indien-Zahlung, um den lokalen Preis zu sehen.',
    passName: 'Bangkok Transit Guide Premium 7-Tage-Pass',
    duration: 'Einmalige Zahlung · 7 Tage Zugriff',
    oneTime: 'einmalig',
    benefits: [
      'Nutzen Sie alle Website-Funktionen, solange Premium aktiv ist.',
      'Keine wiederkehrenden Abbuchungen; Premium-Zugriff endet automatisch nach sieben Tagen.',
    ],
    checkout: '7-Tage-Pass erhalten',
    notice: 'Melden Sie sich an, um den sicheren Checkout zu prüfen.',
  },
  th: {
    pricingNav: 'Premium',
    aboutNav: 'เกี่ยวกับเรา',
    eyebrow: 'Premium · บัตรใช้งาน 7 วัน ชำระครั้งเดียว',
    heading: 'ใช้ฟีเจอร์ทั้งหมดของเว็บไซต์ได้นาน 7 วัน',
    description: 'ชำระครั้งเดียวเพื่อใช้งานเจ็ดวัน ไม่มีการต่ออายุอัตโนมัติ เลือกการชำระเงินในอินเดียที่หน้าเช็คเอาต์เพื่อดูราคาในประเทศ',
    passName: 'Bangkok Transit Guide Premium 7-Day Pass',
    duration: 'ชำระครั้งเดียว · ใช้ได้ 7 วัน',
    oneTime: 'ครั้งเดียว',
    benefits: [
      'ใช้ฟีเจอร์ทั้งหมดของเว็บไซต์ได้ขณะที่ Premium ยังใช้งานอยู่',
      'ไม่มีการเรียกเก็บเงินซ้ำ สิทธิ์ Premium จะหมดอายุอัตโนมัติหลัง 7 วัน',
    ],
    checkout: 'รับบัตร 7 วัน',
    notice: 'ลงชื่อเข้าใช้เพื่อตรวจสอบการชำระเงินที่ปลอดภัย',
  },
  ja: {
    pricingNav: 'Premium',
    aboutNav: '概要',
    eyebrow: 'Premium · 7日間パス（1回払い）',
    heading: '7日間、ウェブサイトの全機能を利用',
    description: '7日間利用できる1回払いで、自動更新はありません。現地価格を表示するには、決済時にインド向けの支払いを選んでください。',
    passName: 'Bangkok Transit Guide Premium 7-Day Pass',
    duration: '1回払い · 7日間利用',
    oneTime: '1回のみ',
    benefits: [
      'Premiumが有効な間、ウェブサイトの全機能を利用できます。',
      '継続課金はなく、Premiumアクセスは7日後に自動的に終了します。',
    ],
    checkout: '7日間パスを購入',
    notice: '安全な決済内容を確認するにはサインインしてください。',
  },
  ko: {
    pricingNav: 'Premium',
    aboutNav: '소개',
    eyebrow: 'Premium · 7일 이용권(1회 결제)',
    heading: '7일 동안 웹사이트의 모든 기능 이용',
    description: '7일 이용권은 한 번만 결제하며 자동 갱신되지 않습니다. 현지 가격을 보려면 결제 화면에서 인도 결제를 선택하세요.',
    passName: 'Bangkok Transit Guide Premium 7-Day Pass',
    duration: '1회 결제 · 7일 이용',
    oneTime: '1회',
    benefits: [
      'Premium이 활성화된 동안 웹사이트의 모든 기능을 이용할 수 있습니다.',
      '반복 청구는 없으며 Premium 이용 권한은 7일 후 자동으로 종료됩니다.',
    ],
    checkout: '7일 이용권 받기',
    notice: '안전한 결제를 확인하려면 로그인하세요.',
  },
  'zh-CN': {
    pricingNav: 'Premium',
    aboutNav: '关于',
    eyebrow: 'Premium · 一次性购买 7 天通行证',
    heading: '7 天内使用网站全部功能',
    description: '一次付款即可使用七天，不会自动续费。结账时选择印度付款选项即可查看当地价格。',
    passName: 'Bangkok Transit Guide Premium 7-Day Pass',
    duration: '一次性付款 · 使用 7 天',
    oneTime: '一次性',
    benefits: [
      'Premium 有效期间可使用网站的全部功能。',
      '不会重复扣费；Premium 权限将在七天后自动结束。',
    ],
    checkout: '购买 7 天通行证',
    notice: '请登录以查看安全结账内容。',
  },
  'zh-TW': {
    pricingNav: 'Premium',
    aboutNav: '關於',
    eyebrow: 'Premium · 一次購買 7 天通行證',
    heading: '7 天內使用網站的所有功能',
    description: '一次付款即可使用七天，不會自動續費。結帳時選擇印度付款選項即可查看當地價格。',
    passName: 'Bangkok Transit Guide Premium 7-Day Pass',
    duration: '一次付款 · 使用 7 天',
    oneTime: '一次性',
    benefits: [
      'Premium 有效期間可使用網站的所有功能。',
      '不會重複扣款；Premium 權限將在七天後自動結束。',
    ],
    checkout: '購買 7 天通行證',
    notice: '請登入以查看安全結帳內容。',
  },
  id: {
    pricingNav: 'Premium',
    aboutNav: 'Tentang',
    eyebrow: 'Premium · akses 7 hari, bayar sekali',
    heading: 'Akses semua fitur situs selama 7 hari',
    description: 'Bayar satu kali untuk akses tujuh hari, tanpa perpanjangan otomatis. Pilih pembayaran India saat checkout untuk melihat harga lokal.',
    passName: 'Bangkok Transit Guide Premium 7-Day Pass',
    duration: 'Pembayaran sekali · akses 7 hari',
    oneTime: 'sekali bayar',
    benefits: [
      'Gunakan semua fitur situs selama Premium aktif.',
      'Tidak ada tagihan berulang; akses Premium berakhir otomatis setelah tujuh hari.',
    ],
    checkout: 'Dapatkan akses 7 hari',
    notice: 'Masuk untuk meninjau checkout yang aman.',
  },
  vi: {
    pricingNav: 'Premium',
    aboutNav: 'Giới thiệu',
    eyebrow: 'Premium · gói 7 ngày, thanh toán một lần',
    heading: 'Truy cập mọi tính năng trong 7 ngày',
    description: 'Thanh toán một lần để dùng trong bảy ngày, không tự động gia hạn. Chọn thanh toán tại Ấn Độ ở bước thanh toán để xem giá địa phương.',
    passName: 'Bangkok Transit Guide Premium 7-Day Pass',
    duration: 'Thanh toán một lần · dùng trong 7 ngày',
    oneTime: 'một lần',
    benefits: [
      'Sử dụng mọi tính năng của trang web khi Premium còn hiệu lực.',
      'Không thu phí định kỳ; quyền Premium tự kết thúc sau bảy ngày.',
    ],
    checkout: 'Mua gói 7 ngày',
    notice: 'Hãy đăng nhập để xem lại trang thanh toán an toàn.',
  },
  ru: {
    pricingNav: 'Premium',
    aboutNav: 'О проекте',
    eyebrow: 'Premium · разовый доступ на 7 дней',
    heading: 'Все функции сайта доступны 7 дней',
    description: 'Одноразовая оплата за семь дней, без автоматического продления. Выберите оплату в Индии при оформлении, чтобы увидеть местную цену.',
    passName: 'Bangkok Transit Guide Premium 7-Day Pass',
    duration: 'Разовый платёж · доступ на 7 дней',
    oneTime: 'один раз',
    benefits: [
      'Пользуйтесь всеми функциями сайта, пока Premium активен.',
      'Повторных списаний нет; доступ Premium автоматически закончится через семь дней.',
    ],
    checkout: 'Получить доступ на 7 дней',
    notice: 'Войдите, чтобы проверить безопасное оформление подписки.',
  },
};
