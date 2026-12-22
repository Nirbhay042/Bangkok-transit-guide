type FareMatrixId = 'blue' | 'purple' | 'pink' | 'yellow' | 'bts' | 'srt';

type EncodedFareMatrix = {
  stations: string;
  fares: string;
};

const BTS_FARE_MATRIX = [
  'ERETFhgbHSAiJScqLC0tLS0+QUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFB',
  'ERETFhgbHSAiJScqLC0tLT5BQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUER',
  'ERMWGBsdICIlJyosLS0+QUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBERET',
  'FhgbHSAiJScqLC0+QUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBERETFhgb',
  'HSAiJScqLD1BQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUERERMWGBsdICIl',
  'Jyo7QUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBERETFhgbHSAiJSc4QUFB',
  'QUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBERETFhgbHSAiJTZBQUFBQUFBQUFB',
  'QUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUERERMWGBsdICIzPkFBQUFBQUFBQUFBQUFBQUFB',
  'QUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBERETFhgbHSAxPEBBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFB',
  'QUFBQUFBQUFBQUFBQUFBERETFhgbHS45PUBBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFB',
  'QUFBQUERERMWGBssNzs+QUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBERETFhgp',
  'NDg7QEFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBERETFicyNjk+QUFBQUFBQUFB',
  'QUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUERERMkLzM2Oz5BQUFBQUFBQUFBQUFBQUFBQUFBQUFB',
  'QUFBQUFBQUFBQUFBQUFBEREiLTE0OTxAQEBAQEBAQEBAQUFBQUFBQUFBQUFBQUFAQEBAQEBAQEBBQUFB',
  'EREcICMoKy8vLy8vLy8vLy9AQUFBQUFBQUFBQUFBQS8vLy8vLy8vL0BBQUERGRwgIygrLy8vLy8vLy8v',
  'QEFBQUFBQUFBQUFBQUEvLy8vLy8vLy9AQUFBEREZHCAjKCsvLy8vLy8vQEFBQUFBQUFBQUFBQUEoKCsv',
  'Ly8vLy9AQUFBEREZHCAjKCsvLy8vLy9AQUFBQUFBQUFBQUFBQSMjKCsvLy8vL0BBQUERERkcICMoKy8v',
  'Ly8vQEFBQUFBQUFBQUFBQUEgICMoKy8vLy9AQUFBEREZHCAjKCsvLy8vQEFBQUFBQUFBQUFBQUEcHCAj',
  'KCsvLy9AQUFBEREZHCAjKCsvLy9AQUFBQUFBQUFBQUFBQRkZHCAjKCsvL0BBQUERERkcICMoKy8vQEFB',
  'QUFBQUFBQUFBQUERERkcICMoKy9AQUFBEREZHCAjKCsvQEFBQUFBQUFBQUFBQUEZGRwgIygrLy9AQUFB',
  'EREZHCAjKCs8PkFBQUFBQUFBQUFBQRwcICMoKy8vL0BBQUERERkcICMoOTs+QEFBQUFBQUFBQUEgICMo',
  'Ky8vLy9AQUFBEREZHCAjNDY5Oz5AQUFBQUFBQUEjIygrLy8vLy9AQUFBEREZHCAxMzY4Oz1AQUFBQUFB',
  'QSgoKy8vLy8vL0BBQUERERkcLS8yNDc5PD5BQUFBQUErKy8vLy8vLy9AQUFBEREZKiwvMTQ2OTs+QEFB',
  'QUEvLy8vLy8vLy9AQUFBEREiJCcpLC4xMzY4Oz0+Pi8vLy8vLy8vL0BBQUERERMWGBsdICIlJyosLS0v',
  'Ly8vLy8vLy9AQUFBERETFhgbHSAiJScqLC1AQEBAQEBAQEBBQUFBERETFhgbHSAiJScqLEFBQUFBQUFB',
  'QUFBQUERERMWGBsdICIlJypBQUFBQUFBQUFBQUFBERETFhgbHSAiJSdBQUFBQUFBQUFBQUFBERETFhgb',
  'HSAiJUFBQUFBQUFBQUFBQUERERMWGBsdICJBQUFBQUFBQUFBQUFBERETFhgbHSBBQUFBQUFBQUFBQUFB',
  'ERETFhgbHUFBQUFBQUFBQUFBQUERERMWGBtBQUFBQUFBQUFBQUFBERETFhhBQUFBQUFBQUFBQUFBERET',
  'FkFBQUFBQUFBQUFBQUERERNBQUFBQUFBQUFBQUFBERFBQUFBQUFBQUFBQUFBEUFBQUFBQUFBQUFBQUER',
  'GRwgIygrLy9AQUFBEREZHCAjKCs8PkFBEREZHCAjKDk7PkARERkcICM0Njk7EREZHCAxMzY4EREZHC0v',
  'MjQREREiJCcpEREiJCcpERETFhgRERMWERETERER',
].join('');

// Adult one-way station-pair fare tables available on 22 December 2026.
// MRTA: https://mrta.gdcatalog.go.th/dataset/fbd-0041
// BTS: https://www.bts.co.th/files/uploads/tickets/pdf/fare_matrix_Eff.1Nov25_SJC.pdf
// SRT: https://www.srtet.co.th/en/fare-information
const ENCODED_MATRICES: Record<FareMatrixId, EncodedFareMatrix> = {
  blue: {
    stations: 'Tha Phra|Charan 13|Fai Chai|Bang Khun Non|Bang Yi Khan|Sirindhorn|Bang Phlat|Bang O|Bang Pho|Tao Poon|Bang Sue|Kamphaeng Phet|Chatuchak Park|Phahon Yothin|Lat Phrao|Ratchadaphisek|Sutthisan|Huai Khwang|Thailand Cultural Centre|Phra Ram 9|Phetchaburi|Sukhumvit|Queen Sirikit National Convention Centre|Khlong Toei|Lumphini|Si Lom|Sam Yan|Hua Lamphong|Wat Mangkon|Sam Yot|Sanam Chai|Itsaraphap|Bang Phai|Bang Wa|Phetkasem 48|Phasi Charoen|Bang Khae|Lak Song',
    fares: 'EREUFhkbHSAiJScqLCwsLCwsLCwsKiclIiAdGxkWFBERFBYZGx0RERQWGRsdICIlJyosLCwsLCwsLCwqJyUiIB0bGRYUFBYZGx0gEREUFhkbHSAiJScqLCwsLCwsLCwsKiclIiAdGxkWFhkbHSAiEREUFhkbHSAiJScqLCwsLCwsLCwsKiclIiAdGxkZGx0gIiURERQWGRsdICIlJyosLCwsLCwsLCwqJyUiIB0bGx0gIiUnEREUFhkbHSAiJScqLCwsLCwsLCwsKiclIiAdHSAiJScqEREUFhkbHSAiJScqLCwsLCwsLCwsKiclIiAgIiUnKiwRERQWGRsdICIlJyosLCwsLCwsLCwqJyUiIiUnKiwsEREUFhkbHSAiJScqLCwsLCwsLCwsKiclJScqLCwsEBEUFhkbHSAiJScqLCwsLCwsLCwsKicnKiwsLCwRERQWGRsdICIlJyosLCwsLCwsLCwqKiwsLCwsEREUFhkbHSAiJScqLCwsLCwsLCwsLCwsLCwsEREUFhkbHSAiJScqLCwsLCwsLCwsLCwsLCwRERQWGRsdICIlJyosLCwsLCwsLCwsLCwsEREUFhkbHSAiJScqLCwsLCwsLCwsLCwsEREUFhkbHSAiJScqLCwsLCwsLCwsLCwRERQWGRsdICIlJyosLCwsLCwsLCwsEREUFhkbHSAiJScqLCwsLCwsLCwsEREUFhkbHSAiJScqLCwsLCwsLCwRERQWGRsdICIlJyosLCwsLCwsEREUFhkbHSAiJScqLCwsLCwsEREUFhkbHSAiJScsLCwsLCwRERQWGRsdICIlKiwsLCwsEREUFhkbHSAiJyosLCwsEREUFhkbHSAlJyosLCwRERQWGRsdIiUnKiwsEREUFhkbICIlJyosEREUFhkdICIlJyoRERQWGx0gIiUnEREUGRsdICIlEREWGRsdICIRFBYZGx0gEREUFhkbEREUFhkRERQWEREUERER',
  },
  purple: {
    stations: 'Khlong Bang Phai|Talad Bang Yai|Sam Yaek Bang Yai|Bang Phlu|Bang Rak Yai|Bang Rak Noi Tha It|Sai Ma|Phra Nang Klao Bridge|Yaek Nonthaburi 1|Bang Krasor|Nonthaburi Civic Center|Ministry of Public Health|Yaek Tiwanon|Wong Sawang|Bang Son|Tao Poon',
    fares: 'DhEUFxkbHiEkJigqKioqKg4RFBYYGx4hIyUoKioqKg4RExUYGx4gIiUnKioqDhASFRgbHR8iJCcqKg4QExYZGx0gIiUoKg4RFBcZGx4gIyYpDhEUFhgbHSAjJg4RExUYGh0gIw4QEhUXGh0gDhATFRgbHg4RExYZHA4QExYZDhEUFw4RFA4REA==',
  },
  pink: {
    stations: 'Nonthaburi Civic Center|Khae Rai|Sanambin Nam|Samakkhi|Royal Irrigation Department|Yaek Pak Kret|Pak Kret Bypass|Chaeng Watthana - Pak Kret 28|Si Rat|Muang Thong Thani|Chaeng Watthana 14|Government Complex|National Telecom|Lak Si|Rajabhat Phranakhon|Wat Phra Sri Mahathat|Ram Inthra 3|Lat Pla Khao|Ram Inthra Kor Mor 4|Maiyalap|Vacharaphol|Ram Inthra Kor Mor 6|Khu Bon|Ram Inthra Kor Mor 9|Outer Ring Road - Ram Inthra|Nopparat|Bang Chan|Setthabutbamphen|Min Buri Market|Min Buri|Impact Muang Thong Thani|Lake Muang Thong Thani',
    fares: 'DxIXHB4iJSksLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0PExkcHiImKSwtLS0tLS0tLS0tLS0tLS0tLS0tLS0tDxUYGh0iJigsLS0tLS0tLS0tLS0tLS0tLS0tLS0tDxIWGR0gJCcpLC0tLS0tLS0tLS0tLS0tLS0tKCsPEhYaHSAkJykrLS0tLS0tLS0tLS0tLS0tLSYoDxIXGx0iJCcpKy0tLS0tLS0tLS0tLS0tLSMlDxMYGh4gJCYoKy0tLS0tLS0tLS0tLS0tHyIPExcaHB8iJCcpLS0tLS0tLS0tLS0tLRsdDxIXGRweICQmKy0tLS0tLS0tLS0tLRgaDxMWGRsdICMoKiwtLS0tLS0tLS0tFRcPEhUXGhweJCcpLC0tLS0tLS0tLRkbDxIVFxocIiUnKiwtLS0tLS0tLRsdDxIVGBoeIiQoKi0tLS0tLS0tHSAPEhUXHB8iJSgqLS0tLS0tLSAjDxIVGh0fIyUoKy0tLS0tLSMlDxEXGhwfIyUpLC0tLS0tJigPFRgaHSAkJystLS0tLScqDxIVGRseIiYqLS0tLSwtDxEWGBseIycsLS0tLS0PExYZHCAlKiwtLS0tDxIWGR0iJiktLS0tDxIWGh4kJiotLS0PExccICQnKi0tDxMYHSAkJy0tDxUZHCAjLS0PFRgbHi0tDxIXGS0tDxMXLS0PEi0tDy0tDxIP',
  },
  yellow: {
    stations: 'Lat Phrao|Phawana|Chok Chai 4|Lat Phrao 71|Lat Phrao 83|Mahat Thai|Lat Phrao 101|Bang Kapi|Yaek Lam Sali|Si Kritha|Hua Mak|Kalantan|Si Nut|Srinagarindra 38|Suan Luang Rama IX|Si Udom|Si Iam|Si La Salle|Si Bearing|Si Dan|Si Thepha|Thipphawan|Samrong',
    fares: 'DxMXGx4hJCcqLS0tLS0tLS0tLS0tLS0PExgaHR8kJyotLS0tLS0tLS0tLS0tDxUXGhwfIycrLS0tLS0tLS0tLS0tDxIWGBseISYqLS0tLS0tLS0tLS0PExYZHB8kKCwtLS0tLS0tLS0tDxIWGRwgJSksLS0tLS0tLS0tDxMXGh4hJyotLS0tLS0tLS0PEhcbHiMmKS0tLS0tLS0tDxMYGx8jJiotLS0tLS0tDxUYHB8jJyotLS0tLS0PExgbHiMmKS0tLS0tDxUYGx8hJiotLS0tDxIWGx0hJiksLS0PEhgaHiMmKS0tDxUXGx8jJiotDxIXGx4hJisPExgcHiQoDxMYGx8kDxMXGyAPEhgcDxUZDxUP',
  },
  bts: {
    stations: 'Khu Khot|Yaek Kor Por Aor|Royal Thai Air Force Museum|Bhumibol Adulyadej Hospital|Saphan Mai|Sai Yud|Phahon Yothin 59|Wat Phra Sri Mahathat|11th Infantry Regiment|Bang Bua|Royal Forest Department|Kasetsart University|Sena Nikhom|Ratchayothin|Phahon Yothin 24|Ha Yaek Lat Phrao|Mo Chit|Saphan Khwai|Ari|Sanam Pao|Victory Monument|Phaya Thai|Ratchathewi|Siam|Chit Lom|Phloen Chit|Nana|Asok|Phrom Phong|Thong Lo|Ekkamai|Phra Khanong|On Nut|Bang Chak|Punnawithi|Udom Suk|Bang Na|Bearing|Samrong|Pu Chao|Chang Erawan|Royal Thai Naval Academy|Pak Nam|Srinagarindra|Phraek Sa|Sai Luat|Kheha|National Stadium|Ratchadamri|Sala Daeng|Chong Nonsi|Saint Louis|Surasak|Saphan Taksin|Krung Thon Buri|Wongwian Yai|Pho Nimit|Talat Phlu|Wutthakat|Bang Wa',
    fares: 'ERETFhgbHSAiJScqLC0tLS0+QUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBERETFhgbHSAiJScqLC0tLT5BQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUERERMWGBsdICIlJyosLS0+QUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBERETFhgbHSAiJScqLC0+QUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBERETFhgbHSAiJScqLD1BQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUERERMWGBsdICIlJyo7QUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBERETFhgbHSAiJSc4QUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBERETFhgbHSAiJTZBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUERERMWGBsdICIzPkFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBERETFhgbHSAxPEBBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBERETFhgbHS45PUBBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUERERMWGBssNzs+QUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBERETFhgpNDg7QEFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBERETFicyNjk+QUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUERERNBQUFBQUFBQUFBQUFBERETFhgbHSBBQUFBQUFBQUFBQUFBERETFhgbHUFBQUFBQUFBQUFBQUERERMWGBsdICIlJyosLS0vLy8vLy8vLy9AQUFBQUFBQUFBQUFBQS8vLy8vLy8vL0BBQUERGRwgIygrLy8vLy8vLy8vQEFBQUFBQUFBQUFBQUEvLy8vLy8vLy9AQUFBEREZHCAjKCsvLy8vLy8vQEFBQUFBQUFBQUFBQUEoKCsvLy8vLy9AQUFBEREZHCAjKCsvLy8vLy9AQUFBQUFBQUFBQUFBQSMjKCsvLy8vL0BBQUERERkcICMoKy8vLy8vQEFBQUFBQUFBQUFBQUEgICMoKy8vLy9AQUFBEREZHCAjKCsvLy8vQEFBQUFBQUFBQUFBQUEcHCAjKCsvLy9AQUFBEREZHCAjKCsvLy9AQUFBQUFBQUFBQUFBQRkZHCAjKCsvL0BBQUERERkcICMoKy8vQEFBQUFBQUFBQUFBQUERERkcICMoKy9AQUFBEREZHCAjKCsvQEFBQUFBQUFBQUFBQUEZGRwgIygrLy9AQUFBEREZHCAjKCs8PkFBQUFBQUFBQUFBQRwcICMoKy8vL0BBQUERERkcICMoOTs+QEFBQUFBQUFBQUEgICMoKy8vLy9AQUFBEREZHCAjNDY5Oz5AQUFBQUFBQUEjIygrLy8vLy9AQUFBEREZHCAxMzY4Oz1AQUFBQUFBQSgoKy8vLy8vL0BBQUERERkcLS8yNDc5PD5BQUFBQUErKy8vLy8vLy9AQUFBEREZKiwvMTQ2OTs+QEFBQUEvLy8vLy8vLy9AQUFBEREiJCcpLC4xMzY4Oz0+Pi8vLy8vLy8vL0BBQUERERMWGBsdICIlJyosLS0vLy8vLy8vLy9AQUFBERETFhgbHSAiJScqLC1AQEBAQEBAQEBBQUFBERETFhgbHSAiJScqLEFBQUFBQUFBQUFBQUERERMWGBsdICIlJypBQUFBQUFBQUFBQUFBERETFhgbHSAiJSdBQUFBQUFBQUFBQUFBERETFhgbHSAiJUFBQUFBQUFBQUFBQUERERMWGBsdICJBQUFBQUFBQUFBQUFBERETFhgbHSBBQUFBQUFBQUFBQUFBERETFhgbHUFBQUFBQUFBQUFBQUERERMWGBtBQUFBQUFBQUFBQUFBERETFhhBQUFBQUFBQUFBQUFBERETFkFBQUFBQUFBQUFBQUERERNBQUFBQUFBQUFBQUFBERFBQUFBQUFBQUFBQUFBEUFBQUFBQUFBQUFBQUERGRwgIygrLy9AQUFBEREZHCAjKCs8PkFBEREZHCAjKDk7PkARERkcICM0Njk7EREZHCAxMzY4EREZHC0vMjQREREiJCcpEREiJCcpERETFhgRERMWERETERER',
  },
  srt: {
    stations: 'Taling Chan|Bang Bumru|Bang Son|Krung Thep Aphiwat|Chatuchak|Wat Samian Nari|Bang Khen|Thung Song Hong|Lak Si|Kan Kheha|Don Mueang|Lak Hok|Rangsit',
    fares: 'DBIdIyYpKioqKioqKgwXHSAjJScqKioqKgwSFhkaHSEkJyoqDBATFBcbHiEqKgwPERMXGh0mKgwOEBQXGiMoDA4TFhkiJgwRFBcgJAwPEhsgDA8YHQwVGgwRDA==',
  },
};

const stationAliases = new Map([
  ['thaphrau', 'thaphra'],
  ['thaphral', 'thaphra'],
  ['qsncc', 'queensirikitnationalconventioncentre'],
  ['krungthepaphiwat', 'bangsue'],
  ['krungthepaphiwatcentralterminal', 'bangsue'],
]);

// Keep the current BTS station subset aligned with the selectable station list.
ENCODED_MATRICES.bts.fares = BTS_FARE_MATRIX;

function normalizeStation(name: string) {
  const normalized = name.normalize('NFD').replace(/\p{Diacritic}/gu, '')
    .toLocaleLowerCase().replace(/[^a-z0-9]/g, '');
  return stationAliases.get(normalized) ?? normalized;
}

function decodeBase64(value: string) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const bytes: number[] = [];
  let buffer = 0;
  let bitCount = 0;
  for (const character of value) {
    if (character === '=') break;
    const digit = alphabet.indexOf(character);
    if (digit < 0) continue;
    buffer = (buffer << 6) | digit;
    bitCount += 6;
    if (bitCount >= 8) {
      bitCount -= 8;
      bytes.push((buffer >> bitCount) & 0xff);
    }
  }
  return bytes;
}

function createFareMap(matrix: EncodedFareMatrix) {
  const stations = matrix.stations.split('|');
  const indexes = new Map(stations.map((station, index) => [normalizeStation(station), index]));
  const bytes = decodeBase64(matrix.fares);
  const expectedLength = (stations.length * (stations.length + 1)) / 2;
  if (bytes.length !== expectedLength) {
    throw new Error(`Invalid adult fare matrix: expected ${expectedLength} values, got ${bytes.length}`);
  }

  const fares = new Map<string, number>();
  let cursor = 0;
  for (let from = 0; from < stations.length; from += 1) {
    for (let to = from; to < stations.length; to += 1) {
      const fare = bytes[cursor++]!;
      fares.set(`${from}:${to}`, fare);
      fares.set(`${to}:${from}`, fare);
    }
  }
  return { indexes, fares };
}

const fareMaps = new Map(
  Object.entries(ENCODED_MATRICES).map(([id, matrix]) => [id, createFareMap(matrix)]),
);

export function findVerifiedMetroFare(
  matrixId: FareMatrixId,
  fromName: string,
  toName: string,
): number | null {
  const matrix = fareMaps.get(matrixId);
  if (!matrix) return null;
  const from = matrix.indexes.get(normalizeStation(fromName));
  const to = matrix.indexes.get(normalizeStation(toName));
  if (from === undefined || to === undefined) return null;
  if (from === to) return 0;
  return matrix.fares.get(`${from}:${to}`) ?? null;
}
