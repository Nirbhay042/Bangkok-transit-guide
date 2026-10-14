export type CatalogPlace = {
  id: string;
  name: string;
  category: string;
  area: string;
  detail: string;
  station: string;
};

export const guideCatalog: CatalogPlace[] = [
  { id: "mandarin-oriental", name: "Mandarin Oriental, Bangkok", category: "Hotels", area: "Bang Rak · Chao Phraya riverfront", detail: "Storied riverside stay with a river shuttle and boat access to the old city.", station: "BTS Saphan Taksin + hotel boat" },
  { id: "sala-rattanakosin", name: "sala rattanakosin", category: "Hotels", area: "Rattanakosin · Wat Pho riverside", detail: "Small design-led base overlooking Wat Arun across the river and close to the old quarter.", station: "MRT Sanam Chai" },
  { id: "the-sukhothai", name: "The Sukhothai Bangkok", category: "Hotels", area: "Sathorn · embassy quarter", detail: "Quiet garden-like city retreat near Lumphini Park and the business district.", station: "MRT Lumphini" },
  { id: "kimpton-maa-lai", name: "Kimpton Maa-Lai Bangkok", category: "Hotels", area: "Langsuan · Chidlom", detail: "Contemporary hotel near Lumphini Park and central shopping.", station: "BTS Chit Lom" },
  { id: "ad-lib", name: "Ad Lib Bangkok", category: "Hotels", area: "Nana · Sukhumvit Soi 1", detail: "Green, tucked-away hotel close to the Sukhumvit corridor.", station: "BTS Nana / Phloen Chit" },
  { id: "jay-fai", name: "Raan Jay Fai", category: "Food & drink", area: "Samran Rat · Old Town", detail: "Open-front wok kitchen known for crab omelette and seafood.", station: "MRT Sam Yot" },
  { id: "thip-samai", name: "Thip Samai", category: "Food & drink", area: "Maha Chai Road · Old Town", detail: "Famous pad thai institution; takeaway can be faster than the busy dining room.", station: "MRT Sam Yot" },
  { id: "yaowarat-food", name: "Yaowarat after dark", category: "Food & drink", area: "Chinatown · Yaowarat Road", detail: "Evening street-food crawl from seafood grills to sweets and herbal drinks.", station: "MRT Wat Mangkon" },
  { id: "nang-loeng", name: "Nang Loeng Market", category: "Food & drink", area: "Nang Loeng · historic market", detail: "Historic lunch market for Thai curries, noodles and traditional sweets.", station: "MRT Sam Yot + short ride" },
  { id: "somtum-der", name: "Somtum Der", category: "Food & drink", area: "Silom · Sala Daeng", detail: "Isan comfort food including papaya salad, grilled chicken and sticky rice.", station: "BTS Sala Daeng / MRT Silom" },
  { id: "bo-lan", name: "Bo.lan", category: "Food & drink", area: "Sukhumvit Soi 53 · Thong Lo", detail: "Thai tasting menus built around heritage recipes and seasonal ingredients.", station: "BTS Thong Lo" },
  { id: "bts-sukhumvit", name: "BTS Sukhumvit Line", category: "Metro & transit", area: "Mo Chit ↔ Kheha", detail: "Elevated rail for Siam, Chatuchak, Sukhumvit and the east side.", station: "Interchanges: Siam · Asok · Mo Chit" },
  { id: "bts-silom", name: "BTS Silom Line", category: "Metro & transit", area: "National Stadium ↔ Bang Wa", detail: "Connects Siam, the river at Saphan Taksin, Silom and western neighborhoods.", station: "Interchanges: Siam · Sala Daeng / Si Lom" },
  { id: "mrt-blue", name: "MRT Blue Line", category: "Metro & transit", area: "Central Bangkok loop", detail: "Useful for Chinatown, the Grand Palace area, Chatuchak and rail connections.", station: "Interchanges: Sukhumvit · Si Lom · Bang Sue" },
  { id: "bts-interchanges", name: "The easy changeovers", category: "Metro & transit", area: "Siam · Asok/Sukhumvit · Sala Daeng/Si Lom", detail: "Siam changes BTS lines; Asok links BTS to MRT; Sala Daeng links to Si Lom.", station: "BTS ↔ MRT" },
  { id: "river-boat", name: "Chao Phraya Express Boat", category: "Metro & transit", area: "Central river piers", detail: "Scenic link between Sathorn, Wat Arun, Tha Tien and the Grand Palace area.", station: "Sathorn Pier · BTS Saphan Taksin" },
  { id: "yaowarat", name: "Yaowarat Road & Chinatown", category: "Streets & neighborhoods", area: "Samphanthawong · old trading lanes", detail: "Gold shops, shrines, narrow alleys and memorable night eating.", station: "MRT Wat Mangkon" },
  { id: "sukhumvit", name: "Sukhumvit Road & side sois", category: "Streets & neighborhoods", area: "Asok · Phrom Phong · Thong Lo", detail: "Long corridor of malls, hotels, restaurants and connected side streets.", station: "BTS Asok / MRT Sukhumvit" },
  { id: "khao-san", name: "Khao San Road & Banglamphu", category: "Streets & neighborhoods", area: "Phra Nakhon · old town", detail: "Backpacker energy, guesthouses and street food near temples and the river.", station: "MRT Sam Yot + short ride" },
  { id: "charoen-krung", name: "Charoen Krung Road", category: "Streets & neighborhoods", area: "Bang Rak · river to Talat Noi", detail: "Old shophouses, galleries, coffee counters, temples and riverfront warehouses.", station: "MRT Hua Lamphong / BTS Saphan Taksin" },
  { id: "grand-palace", name: "The Grand Palace", category: "Places to see", area: "Rattanakosin · old city", detail: "Royal complex and home to Wat Phra Kaew, the Temple of the Emerald Buddha.", station: "MRT Sanam Chai" },
  { id: "wat-pho", name: "Wat Pho", category: "Places to see", area: "Rattanakosin · old city", detail: "Temple complex famous for the Reclining Buddha and traditional massage school.", station: "MRT Sanam Chai" },
  { id: "wat-arun", name: "Wat Arun", category: "Places to see", area: "Thonburi · west bank", detail: "Porcelain-clad riverside temple approached by ferry from Tha Tien Pier.", station: "MRT Itsaraphap + ferry" },
  { id: "chatuchak", name: "Chatuchak Weekend Market", category: "Places to see", area: "Chatuchak · north of the center", detail: "Large weekend market for clothes, ceramics, housewares, plants and snacks.", station: "BTS Mo Chit / MRT Chatuchak Park" },
  { id: "lumphini", name: "Lumphini Park", category: "Places to see", area: "Pathum Wan · central green space", detail: "Shaded lakeside paths and paddle boats, a break from the busy city.", station: "MRT Lumphini / Si Lom" },
];

export const catalogById = new Map(
  guideCatalog.map((place) => [place.id, place] as const),
);
