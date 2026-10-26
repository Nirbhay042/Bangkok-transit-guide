export type BangkokRailStation = {
  code?: string;
  name: string;
};

export type BangkokRailLine = {
  id: string;
  name: string;
  color: string;
  stations: BangkokRailStation[];
};

const stations = (records: string): BangkokRailStation[] => records
  .trim()
  .split('\n')
  .map((record) => {
    const separator = record.indexOf('|');
    if (separator < 0) return { name: record.trim() };
    return {
      code: record.slice(0, separator).trim(),
      name: record.slice(separator + 1).trim(),
    };
  });

export const bangkokRailLines: BangkokRailLine[] = [
  {
    id: 'sukhumvit',
    name: 'Sukhumvit Line',
    color: '#83b735',
    stations: stations(`
      N24|Khu Khot
      N23|Yaek Kor Por Aor
      N22|Royal Thai Air Force Museum
      N21|Bhumibol Adulyadej Hospital
      N20|Saphan Mai
      N19|Sai Yud
      N18|Phahon Yothin 59
      N17|Wat Phra Sri Mahathat
      N16|11th Infantry Regiment
      N15|Bang Bua
      N14|Royal Forest Department
      N13|Kasetsart University
      N12|Sena Nikhom
      N11|Ratchayothin
      N10|Phahon Yothin 24
      N9|Ha Yaek Lat Phrao
      N8|Mo Chit
      N7|Saphan Khwai
      N5|Ari
      N4|Sanam Pao
      N3|Victory Monument
      N2|Phaya Thai
      N1|Ratchathewi
      CEN|Siam
      E1|Chit Lom
      E2|Phloen Chit
      E3|Nana
      E4|Asok
      E5|Phrom Phong
      E6|Thong Lo
      E7|Ekkamai
      E8|Phra Khanong
      E9|On Nut
      E10|Bang Chak
      E11|Punnawithi
      E12|Udom Suk
      E13|Bang Na
      E14|Bearing
      E15|Samrong
      E16|Pu Chao
      E17|Chang Erawan
      E18|Royal Thai Naval Academy
      E19|Pak Nam
      E20|Srinagarindra
      E21|Phraek Sa
      E22|Sai Luat
      E23|Kheha
    `),
  },
  {
    id: 'silom',
    name: 'Silom Line',
    color: '#16805a',
    stations: stations(`
      CEN|Siam
      W1|National Stadium
      S1|Ratchadamri
      S2|Sala Daeng
      S3|Chong Nonsi
      S4|Saint Louis
      S5|Surasak
      S6|Saphan Taksin
      S7|Krung Thon Buri
      S8|Wongwian Yai
      S9|Pho Nimit
      S10|Talat Phlu
      S11|Wutthakat
      S12|Bang Wa
    `),
  },
  {
    id: 'gold',
    name: 'Gold Line',
    color: '#d3a800',
    stations: stations(`
      G1|Krung Thon Buri (Gold Line)
      G2|Charoen Nakhon
      G3|Khlong San
    `),
  },
  {
    id: 'yellow',
    name: 'Yellow Line',
    color: '#d0a500',
    stations: stations(`
      YL01|Lat Phrao
      YL02|Phawana
      YL03|Chok Chai 4
      YL04|Lat Phrao 71
      YL05|Lat Phrao 83
      YL06|Mahat Thai
      YL07|Lat Phrao 101
      YL08|Bang Kapi
      YL09|Yaek Lam Sali
      YL10|Si Kritha
      YL11|Hua Mak
      YL12|Kalantan
      YL13|Si Nut
      YL14|Srinagarindra 38
      YL15|Suan Luang Rama IX
      YL16|Si Udom
      YL17|Si lam
      YL18|Si La Salle
      YL19|Si Bearing
      YL20|Si Dan
      YL21|Si Thepha
      YL22|Thipphawan
      YL23|Samrong
    `),
  },
  {
    id: 'pink',
    name: 'Pink Line',
    color: '#dc4e9a',
    stations: stations(`
      PK01|Nonthaburi Civic Center
      PK02|Khae Rai
      PK03|Sanambin Nam
      PK04|Samakkhi
      PK05|Royal Irrigation Department
      PK06|Yaek Pak Kret
      PK07|Pak Kret Bypass
      PK08|Chaeng Watthana-Pak Kret 28
      PK09|Si Rat
      PK10|Muang Thong Thani
      PK11|Chaeng Watthana 14
      PK12|Government Complex
      PK13|National Telecom
      PK14|Lak Si
      PK15|Rajabhat Phranakhon
      PK16|Wat Phra Sri Mahathat
      PK17|Ram Inthra 3
      PK18|Lat Pla Khao
      PK19|Ram Inthra Kor Mor 4
      PK20|Maiyalap
      PK21|Vacharaphol
      PK22|Ram Inthra Kor Mor 6
      PK23|Khu Bon
      PK24|Ram Inthra Kor Mor 9
      PK25|Outer Ring Road-Ram Inthra
      PK26|Nopparat
      PK27|Bang Chan
      PK28|Setthabutbamphen
      PK29|Min Buri Market
      PK30|Min Buri
    `),
  },
  {
    id: 'blue',
    name: 'Blue Line',
    color: '#1671b8',
    stations: stations(`
      BL01|Tha Phra
      BL02|Charan 13
      BL03|Fai Chai
      BL04|Bang Khun Non
      BL05|Bang Yi Khan
      BL06|Sirindhorn
      BL07|Bang Phlat
      BL08|Bang O
      BL09|Bang Pho
      BL10|Tao Poon
      BL11|Bang Sue
      BL12|Kamphaeng Phet
      BL13|Chatuchak Park
      BL14|Phahon Yothin
      BL15|Lat Phrao
      BL16|Ratchadaphisek
      BL17|Sutthisan
      BL18|Huai Khwang
      BL19|Thailand Cultural Centre
      BL20|Phra Ram 9
      BL21|Phetchaburi
      BL22|Sukhumvit
      BL23|Queen Sirikit National Convention Centre
      BL24|Khlong Toei
      BL25|Lumphini
      BL26|Si Lom
      BL27|Sam Yan
      BL28|Hua Lamphong
      BL29|Wat Mangkon
      BL30|Sam Yot
      BL31|Sanam Chai
      BL32|Itsaraphap
      BL33|Bang Phai
      BL34|Bang Wa
      BL35|Phetkasem 48
      BL36|Phasi Charoen
      BL37|Bang Khae
      BL38|Lak Song
    `),
  },
  {
    id: 'purple',
    name: 'Purple Line',
    color: '#8252a2',
    stations: stations(`
      PP01|Khlong Bang Phai
      PP02|Talad Bang Yai
      PP03|Sam Yaek Bang Yai
      PP04|Bang Phlu
      PP05|Bang Rak Yai
      PP06|Bang Rak Noi Tha It
      PP07|Sai Ma
      PP08|Phra Nang Klao Bridge
      PP09|Yaek Nonthaburi 1
      PP10|Bang Krasor
      PP11|Nonthaburi Civic Center
      PP12|Ministry of Public Health
      PP13|Yaek Tiwanon
      PP14|Wong Sawang
      PP15|Bang Son
      PP16|Tao Poon
    `),
  },
  {
    id: 'dark-red',
    name: 'SRT Dark Red Line',
    color: '#bd3446',
    stations: stations(`
      Krung Thep Aphiwat
      Chatuchak
      Wat Samian Nari
      Bang Khen
      Thung Song Hong
      Lak Si
      Kan Kheha
      Don Mueang
      Lak Hok
      Rangsit
    `),
  },
  {
    id: 'light-red',
    name: 'SRT Light Red Line',
    color: '#d87575',
    stations: stations(`
      Krung Thep Aphiwat
      Bang Son
      Bang Bumru
      Taling Chan
    `),
  },
  {
    id: 'arl',
    name: 'Airport Rail Link',
    color: '#bd3446',
    stations: stations(`
      Suvarnabhumi
      Lat Krabang
      Ban Thap Chang
      Hua Mak
      Ramkhamhaeng
      Makkasan
      Ratchaprarop
      Phaya Thai
    `),
  },
];

export type BangkokRailInterchange = {
  first: { lineId: string; stationName: string };
  second: { lineId: string; stationName: string };
};

export const bangkokRailInterchanges: BangkokRailInterchange[] = [
  { first: { lineId: 'sukhumvit', stationName: 'Siam' }, second: { lineId: 'silom', stationName: 'Siam' } },
  { first: { lineId: 'sukhumvit', stationName: 'Phaya Thai' }, second: { lineId: 'arl', stationName: 'Phaya Thai' } },
  { first: { lineId: 'sukhumvit', stationName: 'Mo Chit' }, second: { lineId: 'blue', stationName: 'Chatuchak Park' } },
  { first: { lineId: 'sukhumvit', stationName: 'Ha Yaek Lat Phrao' }, second: { lineId: 'blue', stationName: 'Phahon Yothin' } },
  { first: { lineId: 'sukhumvit', stationName: 'Asok' }, second: { lineId: 'blue', stationName: 'Sukhumvit' } },
  { first: { lineId: 'silom', stationName: 'Sala Daeng' }, second: { lineId: 'blue', stationName: 'Si Lom' } },
  { first: { lineId: 'silom', stationName: 'Bang Wa' }, second: { lineId: 'blue', stationName: 'Bang Wa' } },
  { first: { lineId: 'silom', stationName: 'Krung Thon Buri' }, second: { lineId: 'gold', stationName: 'Krung Thon Buri (Gold Line)' } },
  { first: { lineId: 'purple', stationName: 'Tao Poon' }, second: { lineId: 'blue', stationName: 'Tao Poon' } },
  { first: { lineId: 'purple', stationName: 'Nonthaburi Civic Center' }, second: { lineId: 'pink', stationName: 'Nonthaburi Civic Center' } },
  { first: { lineId: 'pink', stationName: 'Wat Phra Sri Mahathat' }, second: { lineId: 'sukhumvit', stationName: 'Wat Phra Sri Mahathat' } },
  { first: { lineId: 'pink', stationName: 'Lak Si' }, second: { lineId: 'dark-red', stationName: 'Lak Si' } },
  { first: { lineId: 'yellow', stationName: 'Lat Phrao' }, second: { lineId: 'blue', stationName: 'Lat Phrao' } },
  { first: { lineId: 'yellow', stationName: 'Hua Mak' }, second: { lineId: 'arl', stationName: 'Hua Mak' } },
  { first: { lineId: 'yellow', stationName: 'Samrong' }, second: { lineId: 'sukhumvit', stationName: 'Samrong' } },
  { first: { lineId: 'blue', stationName: 'Bang Sue' }, second: { lineId: 'dark-red', stationName: 'Krung Thep Aphiwat' } },
  { first: { lineId: 'blue', stationName: 'Bang Sue' }, second: { lineId: 'light-red', stationName: 'Krung Thep Aphiwat' } },
];

export const pinkLineBranch = {
  from: 'PK10|Muang Thong Thani',
  stations: stations(`
    MT01|Impact Muang Thong Thani
    MT02|Lake Muang Thong Thani
  `),
};
