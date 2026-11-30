import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { LANGUAGE_OPTIONS, useLanguage, type AppLocale } from './LanguageProvider';

const countryNames: Record<AppLocale, string[]> = {
  'zh-CN': ['中国', '印度', '俄罗斯', '越南', '韩国', '台湾', '印度尼西亚', '日本', '英国', '德国', '泰国'],
  hi: ['चीन', 'भारत', 'रूस', 'वियतनाम', 'दक्षिण कोरिया', 'ताइवान', 'इंडोनेशिया', 'जापान', 'यूनाइटेड किंगडम', 'जर्मनी', 'थाईलैंड'],
  ru: ['Китай', 'Индия', 'Россия', 'Вьетнам', 'Южная Корея', 'Тайвань', 'Индонезия', 'Япония', 'Великобритания', 'Германия', 'Таиланд'],
  vi: ['Trung Quốc', 'Ấn Độ', 'Nga', 'Việt Nam', 'Hàn Quốc', 'Đài Loan', 'Indonesia', 'Nhật Bản', 'Vương quốc Anh', 'Đức', 'Thái Lan'],
  ko: ['중국', '인도', '러시아', '베트남', '대한민국', '대만', '인도네시아', '일본', '영국', '독일', '태국'],
  'zh-TW': ['中國', '印度', '俄羅斯', '越南', '韓國', '台灣', '印尼', '日本', '英國', '德國', '泰國'],
  id: ['Tiongkok', 'India', 'Rusia', 'Vietnam', 'Korea Selatan', 'Taiwan', 'Indonesia', 'Jepang', 'Britania Raya', 'Jerman', 'Thailand'],
  ja: ['中国', 'インド', 'ロシア', 'ベトナム', '韓国', '台湾', 'インドネシア', '日本', 'イギリス', 'ドイツ', 'タイ'],
  'en-GB': ['China', 'India', 'Russia', 'Vietnam', 'South Korea', 'Taiwan', 'Indonesia', 'Japan', 'United Kingdom', 'Germany', 'Thailand'],
  de: ['China', 'Indien', 'Russland', 'Vietnam', 'Südkorea', 'Taiwan', 'Indonesien', 'Japan', 'Vereinigtes Königreich', 'Deutschland', 'Thailand'],
  th: ['จีน', 'อินเดีย', 'รัสเซีย', 'เวียดนาม', 'เกาหลีใต้', 'ไต้หวัน', 'อินโดนีเซีย', 'ญี่ปุ่น', 'สหราชอาณาจักร', 'เยอรมนี', 'ประเทศไทย'],
};

export function LanguageMenu({ onSelection }: { onSelection?: () => void } = {}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const { locale, setLocale, languageLabel } = useLanguage();
  const selected = LANGUAGE_OPTIONS.find((option) => option.locale === locale) ?? LANGUAGE_OPTIONS[8];

  useEffect(() => {
    if (!open) return;
    const closeOnOutsidePress = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const closeWhenWindowLosesFocus = () => setOpen(false);
    document.addEventListener('pointerdown', closeOnOutsidePress, true);
    window.addEventListener('blur', closeWhenWindowLosesFocus);
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsidePress, true);
      window.removeEventListener('blur', closeWhenWindowLosesFocus);
    };
  }, [open]);

  return (
    <div
      className={`language-menu${open ? ' is-open' : ''}`}
      ref={rootRef}
      onKeyDown={(event) => {
        if (event.key === 'Escape') setOpen(false);
      }}
    >
      <button
        type="button"
        className="language-menu-trigger"
        aria-label={`${languageLabel}: ${selected.nativeName}`}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-controls="language-menu-options"
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          setOpen((value) => !value);
        }}
        data-testid="button-language-menu"
      >
        <span>{languageLabel}</span>
        <span className="language-menu-current">{selected.nativeName}</span>
        <ChevronDown size={13} aria-hidden="true" />
      </button>
      {open && (
        <div className="language-menu-list" id="language-menu-options" role="listbox" aria-label={languageLabel}>
          {LANGUAGE_OPTIONS.map((option, index) => (
            <button
              type="button"
              role="option"
              aria-selected={locale === option.locale}
              className="language-menu-option"
              key={option.locale}
              onClick={(event) => {
                event.preventDefault();
                event.stopPropagation();
                setLocale(option.locale);
                setOpen(false);
                onSelection?.();
              }}
              data-testid={`button-language-${option.locale}`}
            >
              <span>
                <b>{countryNames[locale][index] ?? option.country}</b>
                <small>{option.nativeName}</small>
              </span>
              {locale === option.locale && <Check size={15} aria-hidden="true" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
