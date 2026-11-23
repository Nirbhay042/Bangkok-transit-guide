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
    eyebrow: 'Premium subscription · Test Mode',
    heading: 'Unlimited Metro route and fare calculations',
    description: 'Premium removes the daily limit of five Metro calculations. Fixed term: 119 weekly charges of US$1.30 (US$154.70 total before applicable taxes).',
    passName: 'Bangkok Transit Guide Premium',
    duration: 'Fixed term · 119 weekly charges',
    oneTime: 'per week',
    benefits: [
      'Premium removes the daily limit of five route or fare calculations.',
      'Free use resets at midnight Bangkok time.',
    ],
    checkout: 'Review subscription',
    notice: 'Test Mode only. Sign in to continue to the secure checkout.',
  },
  hi: {
    pricingNav: 'कीमत',
    aboutNav: 'परिचय',
    eyebrow: 'Premium सदस्यता · टेस्ट मोड',
    heading: 'Metro रूट और किराया गणना असीमित',
    description: 'Premium रोज़ की पाँच Metro गणनाओं की सीमा हटाता है। निश्चित अवधि: US$1.30 की 119 साप्ताहिक किश्तें (लागू कर से पहले कुल US$154.70)।',
    passName: 'Bangkok Transit Guide Premium',
    duration: 'निश्चित अवधि · 119 साप्ताहिक भुगतान',
    oneTime: 'प्रति सप्ताह',
    benefits: [
      'Premium रोज़ की पाँच रूट या किराया गणनाओं की सीमा हटाता है।',
      'मुफ़्त उपयोग बैंकॉक समय के आधी रात को रीसेट होता है।',
    ],
    checkout: 'सदस्यता देखें',
    notice: 'केवल टेस्ट मोड। सुरक्षित चेकआउट के लिए साइन इन करें।',
  },
  de: {
    pricingNav: 'Preise',
    aboutNav: 'Über uns',
    eyebrow: 'Premium-Abo · Testmodus',
    heading: 'Unbegrenzte Metro-Routen- und Fahrpreisberechnungen',
    description: 'Premium hebt das tägliche Limit von fünf Metro-Berechnungen auf. Feste Laufzeit: 119 wöchentliche Zahlungen à 1,30 US-Dollar (insgesamt 154,70 US-Dollar vor anfallenden Steuern).',
    passName: 'Bangkok Transit Guide Premium',
    duration: 'Feste Laufzeit · 119 wöchentliche Zahlungen',
    oneTime: 'pro Woche',
    benefits: [
      'Premium hebt das tägliche Limit von fünf Routen- oder Fahrpreisberechnungen auf.',
      'Das kostenlose Kontingent wird um Mitternacht in Bangkok zurückgesetzt.',
    ],
    checkout: 'Abo ansehen',
    notice: 'Nur im Testmodus. Melden Sie sich für den sicheren Checkout an.',
  },
  th: {
    pricingNav: 'ราคา',
    aboutNav: 'เกี่ยวกับเรา',
    eyebrow: 'สมัคร Premium · โหมดทดสอบ',
    heading: 'คำนวณเส้นทางและค่าโดยสารรถไฟฟ้าได้ไม่จำกัด',
    description: 'Premium ยกเลิกขีดจำกัดการคำนวณ Metro วันละ 5 ครั้ง ระยะเวลาคงที่: ชำระรายสัปดาห์ 119 ครั้ง ครั้งละ US$1.30 (รวม US$154.70 ก่อนภาษีที่เกี่ยวข้อง)',
    passName: 'Bangkok Transit Guide Premium',
    duration: 'ระยะเวลาคงที่ · ชำระรายสัปดาห์ 119 ครั้ง',
    oneTime: 'ต่อสัปดาห์',
    benefits: [
      'Premium ยกเลิกขีดจำกัดการคำนวณเส้นทางหรือค่าโดยสารวันละ 5 ครั้ง',
      'โควตาฟรีจะเริ่มใหม่ตอนเที่ยงคืนตามเวลาของกรุงเทพฯ',
    ],
    checkout: 'ดูแผนสมาชิก',
    notice: 'โหมดทดสอบเท่านั้น ลงชื่อเข้าใช้เพื่อไปยังหน้าชำระเงินที่ปลอดภัย',
  },
  ja: {
    pricingNav: '料金',
    aboutNav: '概要',
    eyebrow: 'Premiumサブスクリプション · テストモード',
    heading: 'Metroのルート・運賃計算が無制限',
    description: 'Premiumでは、Metroの1日5回の計算上限がなくなります。固定期間：週1.30米ドルを119回（税別合計154.70米ドル）。',
    passName: 'Bangkok Transit Guide Premium',
    duration: '固定期間 · 毎週119回の請求',
    oneTime: '週あたり',
    benefits: [
      'Premiumでは、ルートまたは運賃の1日5回の計算上限がなくなります。',
      '無料利用回数はバンコク時間の午前0時にリセットされます。',
    ],
    checkout: 'プランを確認',
    notice: 'テストモードのみ。安全な決済に進むにはサインインしてください。',
  },
  ko: {
    pricingNav: '요금',
    aboutNav: '소개',
    eyebrow: 'Premium 구독 · 테스트 모드',
    heading: 'Metro 경로 및 요금 계산 무제한',
    description: 'Premium은 하루 5회의 Metro 계산 제한을 해제합니다. 고정 기간: 주당 US$1.30 결제 119회 (세금 전 총 US$154.70).',
    passName: 'Bangkok Transit Guide Premium',
    duration: '고정 기간 · 주간 결제 119회',
    oneTime: '주당',
    benefits: [
      'Premium은 하루 5회의 경로 또는 요금 계산 제한을 해제합니다.',
      '무료 이용 횟수는 방콕 시간 자정에 초기화됩니다.',
    ],
    checkout: '구독 내용 확인',
    notice: '테스트 모드 전용입니다. 안전한 결제를 계속하려면 로그인하세요.',
  },
  'zh-CN': {
    pricingNav: '价格',
    aboutNav: '关于',
    eyebrow: 'Premium 订阅 · 测试模式',
    heading: '无限次地铁路线和票价计算',
    description: 'Premium 可取消每日 5 次地铁计算限制。固定期限：每周支付 1.30 美元，共 119 次（适用税费前合计 154.70 美元）。',
    passName: 'Bangkok Transit Guide Premium',
    duration: '固定期限 · 每周扣款 119 次',
    oneTime: '每周',
    benefits: [
      'Premium 可取消每日 5 次路线或票价计算限制。',
      '免费使用次数按曼谷时间午夜重置。',
    ],
    checkout: '查看订阅方案',
    notice: '仅限测试模式。请登录以继续安全结账。',
  },
  'zh-TW': {
    pricingNav: '價格',
    aboutNav: '關於',
    eyebrow: 'Premium 訂閱 · 測試模式',
    heading: '無限次地鐵路線與票價計算',
    description: 'Premium 可取消每日 5 次地鐵計算限制。固定期限：每週支付 1.30 美元，共 119 次（適用稅費前合計 154.70 美元）。',
    passName: 'Bangkok Transit Guide Premium',
    duration: '固定期限 · 每週扣款 119 次',
    oneTime: '每週',
    benefits: [
      'Premium 可取消每日 5 次路線或票價計算限制。',
      '免費使用次數於曼谷時間午夜重置。',
    ],
    checkout: '查看訂閱方案',
    notice: '僅限測試模式。請登入以繼續安全結帳。',
  },
  id: {
    pricingNav: 'Harga',
    aboutNav: 'Tentang',
    eyebrow: 'Langganan Premium · Mode uji coba',
    heading: 'Perhitungan rute dan tarif Metro tanpa batas',
    description: 'Premium menghapus batas lima perhitungan Metro per hari. Jangka tetap: 119 pembayaran mingguan sebesar US$1,30 (total US$154,70 sebelum pajak yang berlaku).',
    passName: 'Bangkok Transit Guide Premium',
    duration: 'Jangka tetap · 119 tagihan mingguan',
    oneTime: 'per minggu',
    benefits: [
      'Premium menghapus batas lima perhitungan rute atau tarif per hari.',
      'Jatah gratis direset pada tengah malam waktu Bangkok.',
    ],
    checkout: 'Tinjau langganan',
    notice: 'Mode uji coba saja. Masuk untuk melanjutkan ke checkout aman.',
  },
  vi: {
    pricingNav: 'Giá',
    aboutNav: 'Giới thiệu',
    eyebrow: 'Gói Premium · Chế độ thử nghiệm',
    heading: 'Tính tuyến đường và giá vé Metro không giới hạn',
    description: 'Premium bỏ giới hạn năm lượt tính Metro mỗi ngày. Thời hạn cố định: 119 khoản thanh toán hằng tuần, mỗi khoản US$1,30 (tổng US$154,70 trước thuế áp dụng).',
    passName: 'Bangkok Transit Guide Premium',
    duration: 'Thời hạn cố định · 119 lần thanh toán hằng tuần',
    oneTime: 'mỗi tuần',
    benefits: [
      'Premium bỏ giới hạn năm lượt tính tuyến đường hoặc giá vé mỗi ngày.',
      'Lượt sử dụng miễn phí được đặt lại vào nửa đêm theo giờ Bangkok.',
    ],
    checkout: 'Xem gói đăng ký',
    notice: 'Chỉ ở chế độ thử nghiệm. Hãy đăng nhập để tiếp tục thanh toán an toàn.',
  },
  ru: {
    pricingNav: 'Цены',
    aboutNav: 'О проекте',
    eyebrow: 'Подписка Premium · Тестовый режим',
    heading: 'Неограниченный расчёт маршрутов и тарифов метро',
    description: 'Premium снимает дневной лимит в пять расчётов метро. Фиксированный срок: 119 еженедельных платежей по 1,30 доллара США (всего 154,70 доллара США до применимых налогов).',
    passName: 'Bangkok Transit Guide Premium',
    duration: 'Фиксированный срок · 119 еженедельных списаний',
    oneTime: 'в неделю',
    benefits: [
      'Premium снимает дневной лимит в пять расчётов маршрута или тарифа.',
      'Бесплатный лимит обновляется в полночь по времени Бангкока.',
    ],
    checkout: 'Посмотреть подписку',
    notice: 'Только тестовый режим. Войдите, чтобы перейти к безопасной оплате.',
  },
};
