export type CatalogPlace = {
  id: string;
  name: string;
  category: string;
  area: string;
  detail: string;
  station: string;
  coordinates: [number, number];
};

export const guideCatalog: CatalogPlace[] = [
  { id: "mandarin-oriental", name: "Mandarin Oriental, Bangkok", category: "Hotels", area: "Bang Rak · Chao Phraya riverfront", detail: "Storied riverside stay with a river shuttle and boat access to the old city.", station: "BTS Saphan Taksin + hotel boat", coordinates: [13.7237, 100.5135] },
  { id: "sala-rattanakosin", name: "sala rattanakosin", category: "Hotels", area: "Rattanakosin · Wat Pho riverside", detail: "Small design-led base overlooking Wat Arun across the river and close to the old quarter.", station: "MRT Sanam Chai", coordinates: [13.7444, 100.4914] },
  { id: "the-sukhothai", name: "The Sukhothai Bangkok", category: "Hotels", area: "Sathorn · embassy quarter", detail: "Quiet garden-like city retreat near Lumphini Park and the business district.", station: "MRT Lumphini", coordinates: [13.7258, 100.5395] },
  { id: "kimpton-maa-lai", name: "Kimpton Maa-Lai Bangkok", category: "Hotels", area: "Langsuan · Chidlom", detail: "Contemporary hotel near Lumphini Park and central shopping.", station: "BTS Chit Lom", coordinates: [13.7404, 100.5417] },
  { id: "ad-lib", name: "Ad Lib Bangkok", category: "Hotels", area: "Nana · Sukhumvit Soi 1", detail: "Green, tucked-away hotel close to the Sukhumvit corridor.", station: "BTS Nana / Phloen Chit", coordinates: [13.7473, 100.5518] },
  { id: "jay-fai", name: "Raan Jay Fai", category: "Food & drink", area: "Samran Rat · Old Town", detail: "Open-front wok kitchen known for crab omelette and seafood.", station: "MRT Sam Yot", coordinates: [13.7538, 100.5011] },
  { id: "thip-samai", name: "Thip Samai", category: "Food & drink", area: "Maha Chai Road · Old Town", detail: "Famous pad thai institution; takeaway can be faster than the busy dining room.", station: "MRT Sam Yot", coordinates: [13.7518, 100.5027] },
  { id: "yaowarat-food", name: "Yaowarat after dark", category: "Food & drink", area: "Chinatown · Yaowarat Road", detail: "Evening street-food crawl from seafood grills to sweets and herbal drinks.", station: "MRT Wat Mangkon", coordinates: [13.7395, 100.509] },
  { id: "nang-loeng", name: "Nang Loeng Market", category: "Food & drink", area: "Nang Loeng · historic market", detail: "Historic lunch market for Thai curries, noodles and traditional sweets.", station: "MRT Sam Yot + short ride", coordinates: [13.7592, 100.5109] },
  { id: "somtum-der", name: "Somtum Der", category: "Food & drink", area: "Silom · Sala Daeng", detail: "Isan comfort food including papaya salad, grilled chicken and sticky rice.", station: "BTS Sala Daeng / MRT Silom", coordinates: [13.7268, 100.5333] },
  { id: "bo-lan", name: "Bo.lan", category: "Food & drink", area: "Sukhumvit Soi 53 · Thong Lo", detail: "Thai tasting menus built around heritage recipes and seasonal ingredients.", station: "BTS Thong Lo", coordinates: [13.7333, 100.5784] },
  { id: "bts-sukhumvit", name: "BTS Sukhumvit Line", category: "Metro & transit", area: "Mo Chit ↔ Kheha", detail: "Elevated rail for Siam, Chatuchak, Sukhumvit and the east side.", station: "Interchanges: Siam · Asok · Mo Chit", coordinates: [13.7458, 100.5345] },
  { id: "bts-silom", name: "BTS Silom Line", category: "Metro & transit", area: "National Stadium ↔ Bang Wa", detail: "Connects Siam, the river at Saphan Taksin, Silom and western neighborhoods.", station: "Interchanges: Siam · Sala Daeng / Si Lom", coordinates: [13.7198, 100.5147] },
  { id: "mrt-blue", name: "MRT Blue Line", category: "Metro & transit", area: "Central Bangkok loop", detail: "Useful for Chinatown, the Grand Palace area, Chatuchak and rail connections.", station: "Interchanges: Sukhumvit · Si Lom · Bang Sue", coordinates: [13.7379, 100.5173] },
  { id: "bts-interchanges", name: "The easy changeovers", category: "Metro & transit", area: "Siam · Asok/Sukhumvit · Sala Daeng/Si Lom", detail: "Siam changes BTS lines; Asok links BTS to MRT; Sala Daeng links to Si Lom.", station: "BTS ↔ MRT", coordinates: [13.7458, 100.5345] },
  { id: "river-boat", name: "Chao Phraya Express Boat", category: "Metro & transit", area: "Central river piers", detail: "Scenic link between Sathorn, Wat Arun, Tha Tien and the Grand Palace area.", station: "Sathorn Pier · BTS Saphan Taksin", coordinates: [13.7198, 100.5147] },
  { id: "yaowarat", name: "Yaowarat Road & Chinatown", category: "Streets & neighborhoods", area: "Samphanthawong · old trading lanes", detail: "Gold shops, shrines, narrow alleys and memorable night eating.", station: "MRT Wat Mangkon", coordinates: [13.739, 100.5075] },
  { id: "sukhumvit", name: "Sukhumvit Road & side sois", category: "Streets & neighborhoods", area: "Asok · Phrom Phong · Thong Lo", detail: "Long corridor of malls, hotels, restaurants and connected side streets.", station: "BTS Asok / MRT Sukhumvit", coordinates: [13.7375, 100.56] },
  { id: "khao-san", name: "Khao San Road & Banglamphu", category: "Streets & neighborhoods", area: "Phra Nakhon · old town", detail: "Backpacker energy, guesthouses and street food near temples and the river.", station: "MRT Sam Yot + short ride", coordinates: [13.758, 100.4973] },
  { id: "charoen-krung", name: "Charoen Krung Road", category: "Streets & neighborhoods", area: "Bang Rak · river to Talat Noi", detail: "Old shophouses, galleries, coffee counters, temples and riverfront warehouses.", station: "MRT Hua Lamphong / BTS Saphan Taksin", coordinates: [13.7273, 100.5169] },
  { id: "grand-palace", name: "The Grand Palace", category: "Places to see", area: "Rattanakosin · old city", detail: "Royal complex and home to Wat Phra Kaew, the Temple of the Emerald Buddha.", station: "MRT Sanam Chai", coordinates: [13.75, 100.4913] },
  { id: "wat-pho", name: "Wat Pho", category: "Places to see", area: "Rattanakosin · old city", detail: "Temple complex famous for the Reclining Buddha and traditional massage school.", station: "MRT Sanam Chai", coordinates: [13.7465, 100.4927] },
  { id: "wat-arun", name: "Wat Arun", category: "Places to see", area: "Thonburi · west bank", detail: "Porcelain-clad riverside temple approached by ferry from Tha Tien Pier.", station: "MRT Itsaraphap + ferry", coordinates: [13.7437, 100.4889] },
  { id: "chatuchak", name: "Chatuchak Weekend Market", category: "Places to see", area: "Chatuchak · north of the center", detail: "Large weekend market for clothes, ceramics, housewares, plants and snacks.", station: "BTS Mo Chit / MRT Chatuchak Park", coordinates: [13.8002, 100.5506] },
  { id: "lumphini", name: "Lumphini Park", category: "Places to see", area: "Pathum Wan · central green space", detail: "Shaded lakeside paths and paddle boats, a break from the busy city.", station: "MRT Lumphini / Si Lom", coordinates: [13.7309, 100.541] },
];

export const catalogById = new Map(
  guideCatalog.map((place) => [place.id, place] as const),
);
