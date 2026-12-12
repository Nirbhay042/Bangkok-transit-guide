import type { HotelVideoListing } from '../components/HotelVideoDirectory';
import { followupHotelRows } from './hotel-video-listings-followup';
import {
  recordingBatchHotelRows,
  recordingBatchThreeHotelRows,
  recordingBatchTwoHotelRows,
} from './hotel-video-listings-recording-batch';

export type VideoHotelRow = readonly [
  name: string,
  directoryId: string | null,
  starClass: string,
  location: string,
  transit: string,
  nearby: string[] | null,
  finalPrice: number | null,
  originalPrice: number | null,
  discountPercent: number | null,
  tripSavings: number | null,
  couponApplied: number | null,
  perks: string[] | null,
  promoLabels: string[] | null,
  soldOut: boolean,
  bookingActivity: string,
];

// Values, offers and availability are snapshots from the user's recording.
// Guest ratings and review counts are intentionally excluded.
const sourceRows: VideoHotelRow[] = [
  ['Almas Hotel Bangkok','agoda-almashotelbangkok','3-star Hotel','Ratchada, Bangkok - 1.4 km to center','479 m from Airport Rail Link Ramkhamhaeng Station',null,1624,6497,75,210,null,['Prime Location Near Airport Rail','Halal Breakfast'],['Coupon applicable'],false,'Last booked 5 mins ago'],
  ['Palette The Travellers Hotel','agoda-palettethetravellershotel','3-star Hotel','Ratchada, Bangkok - 5.0 km to center','127 m from Ratchadaphisek MRT Station',['2.8 km from Chatuchak Weekend Market'],1932,7726,75,970,null,['2-5 Minute Walk to MRT','On-site Chinese Restaurant'],['Promoted','Boosted','END OF YEAR','Coupon applicable'],false,'Booked 18 times today'],
  ['Sunday Harbour View Sukhumvit 50 Hotel','agoda-sukhumvit50hotel','3.5-star Hotel','Sukhumvit, Bangkok - 1.5 km to center','1.5 km from On Nut BTS Station',null,3250,5966,53,null,null,['Free tuk-tuk shuttle to BTS','Near Ekkamai bus station'],['Promoted'],false,'Booked 12 times today'],
  ['Palette Hi Hotel Bangkok','agoda-palettehihotelbangkok','4-star Hotel','Ratchada, Bangkok - 0.2 km to center','640 m from Airport Rail Link Makkasan Station',['2.8 km from Siam Paragon','3.3 km from MBK Center (Ma Boon Khrong Center)'],3727,7612,51,307,null,null,['Promoted','Boosted','END OF YEAR'],false,'Booked 18 times today'],
  ['Akara Hotel Bangkok','agoda-akarahotelbangkok','5-star Hotel','Pratunam, Bangkok - City center','159 m from Airport Rail Link Ratchaprarop Station',['1.2 km from Siam Paragon','1.6 km from Jim Thompson House'],7157,15772,55,132,null,['2-minute walk to Airport Rail Link','Walking distance to Pratunam market'],['Agoda Preferred','Coupon applicable'],false,'Last booked 10 hrs ago'],
  ['Convenient Grand Plus Hotel','agoda-convenientgrandplushotel','5-star Hotel','Suvarnabhumi Airport, Bangkok - 21.9 km to center','3.5 km from Hua Takhe',null,1577,2686,41,324,null,['Best price for 5-star properties'],['Agoda Preferred','Coupon applicable'],false,'Booked 13 times today'],
  ['Radisson Blu Plaza Bangkok','agoda-radissonbluplazabangkok','5-star Hotel','Sukhumvit, Bangkok - City center','421 m from Sukhumvit MRT Station',['3.4 km from Siam Paragon','3.8 km from MBK Center (Ma Boon Khrong Center)'],null,null,null,null,null,['Prime Central Location','Rooftop Open-Deck Pool'],null,true,''],
  ['Bangkok City Link Hotel','agoda-bangkokcitylinkhotel','3-star Hotel','Pratunam, Bangkok - 0.1 km to center','345 m from Airport Rail Link Ratchaprarop Station',['1.5 km from Siam Paragon','1.8 km from Jim Thompson House'],2760,4228,35,1162,null,['Walking Distance to Pratunam','Large Bathtubs in Rooms'],['Boosted','Agoda Preferred','Coupon applicable'],false,'Booked 11 times today'],
  ['The Home Hotel','agoda-thehomehotel','3.5-star Hotel','Ramkhamhaeng, Bangkok - 5.8 km to center','387 m from Si Kritha MRT Station',null,1437,5749,75,485,null,['Halal Breakfast Value','7-Eleven On-site'],['Agoda Preferred','Hello Asia','Coupon applicable'],false,'Last booked 1 hr ago'],
  ['Marigold Sukhumvit','agoda-marigoldsukhumvit','4.5-star Hotel','Bang Na, Bangkok - 7.1 km to center','786 m from Samrong BTS Station',null,2226,2366,6,140,null,['Easy access to BTS stations','Buffet breakfast under $5'],['Agoda Preferred'],false,'Last booked 25 mins ago'],
  ['Sindhorn Midtown Hotel Bangkok Vignette Collection','agoda-sindhornmidtownhotelbangkokvignettecollection','5-star Hotel','Siam, Bangkok - City center','328 m from Chit Lom BTS Station',['1.1 km from Siam Paragon','1.4 km from MBK Center (Ma Boon Khrong Center)'],11740,36347,68,null,null,['Rooftop Anju Bar','Walking Distance to Chit Lom BTS'],['Promoted'],false,'Last booked 1 hr ago'],
  ['Palette Bangkok Airport Hotel','agoda-bangkokairporthotel','3-star Hotel','Suvarnabhumi Airport, Bangkok - 12.6 km to center','3.0 km from Airport Rail Link Ban Thap Chang Station',null,1189,3247,56,418,null,['Best price for 3-star properties'],['Promoted','Agoda Preferred','END OF YEAR','International Deals'],false,'Last booked 39 mins ago'],
  ['Hotel Ordinary Bangkok','agoda-hotelordinarybangkok','4-star Hotel','Pratunam, Bangkok - City center','251 m from Airport Rail Link Ratchaprarop Station',['1.4 km from Siam Paragon','1.8 km from Jim Thompson House'],2813,8863,68,830,null,['Ratchaprarop Airport Rail Link Access','Unlimited Free Bottled Water'],['Agoda Preferred','Hello Asia','Value Pick','Coupon applicable'],false,'Last booked 45 mins ago'],
  ['Ramada by Wyndham D MA Bangkok','agoda-ramadadmabangkokhotel','4-star Hotel','Pratunam, Bangkok - City center','147 m from Makkasan Train Station',['1.4 km from Siam Paragon','1.9 km from MBK Center (Ma Boon Khrong Center)'],3993,9582,58,null,null,['Walking Distance to Major Malls','City Fireworks Views from Pool'],null,false,'Last booked 35 mins ago'],
  ['Cozy Blu Suvarnabhumi','agoda-cozyblusuvarnabhumi','5-star Hotel','Suvarnabhumi Airport, Bangkok - 14.2 km to center','2.3 km from Soi Wat Lan Boon Station',null,1941,4486,54,null,null,['Regular free airport shuttles','Free bicycles for exploration'],null,false,'Booked 12 times today'],
  ['Le Fenix Sukhumvit 11 Bangkok','agoda-lefenixsukhumvit11','3-star Hotel','Sukhumvit, Bangkok - City center','501 m from Nana BTS Station',['2.3 km from Siam Paragon','2.8 km from MBK Center (Ma Boon Khrong Center)'],2037,8449,75,594,null,['Prime Sukhumvit Location','Rooftop Bar with Skyline Views'],['Agoda Preferred','Coupon applicable'],false,'Booked 18 times today'],
  ['Baiyoke Sky Hotel','agoda-baiyokeskyhotel','4-star Hotel','Pratunam, Bangkok - City center','117 m from Airport Rail Link Ratchaprarop Station',['1.0 km from Siam Paragon','1.4 km from Jim Thompson House'],6055,16382,63,1019,null,['Free observation decks','Rotating Baiyoke Sky Restaurant'],['Hello Asia'],false,'Booked 38 times today'],
  ['Grand Howard Hotel','agoda-grandhowardhotel','5-star Hotel','Sathorn, Bangkok - 1.8 km to center','1.8 km from Saphan Taksin BTS Station',['1.4 km from Asiatique - The Riverfront','5.0 km from MBK Center (Ma Boon Khrong Center)'],2791,10447,72,null,182,['Panoramic Riverfront Views','7th-Floor Pool with Skyline Views'],['Agoda Preferred','River / Lake View','International Deals','Value Pick','Coupon applicable'],false,'Booked 37 times today'],
  ['Novotel Bangkok Impact Hotel',null,'4-star Hotel','Don Mueang International Airport, Bangkok - 17.1 km to center','1.9 km from Si Rat MRT Station',null,null,null,null,null,null,['Indoor Skybridge Access to Events','Exclusive Executive Lounge'],null,true,''],
  ['Queensland Hotel Bangkok',null,'4-star Hotel','Pratunam, Bangkok - City center','370 m from Phaya Thai Train Station',['1.2 km from Siam Paragon','1.4 km from Jim Thompson House'],4701,11692,58,1241,null,['20th-floor restaurant with sunset views','Shuttle to BTS Phaya Thai'],['Agoda Preferred','Festival Season','Coupon applicable'],false,'Booked 37 times today'],
  ['Bangkok Midtown Hotel',null,'4-star Hotel','Siam, Bangkok - 0.2 km to center','261 m from Yommarat',['1.0 km from Jim Thompson House','1.5 km from MBK Center (Ma Boon Khrong Center)'],3260,9309,65,null,482,['Central to Grand Palace','Ample On-site Parking'],['Value Pick','Festival Season','Coupon applicable'],false,'Booked 12 times today'],
  ['Al Meroz Hotel Bangkok',null,'5-star Hotel','Ratchada, Bangkok - 1.5 km to center','526 m from Airport Rail Link Ramkhamhaeng Station',null,4585,18630,75,585,null,['Halal-certified Restaurant','Rooftop Pool with City Views'],['Coupon applicable'],false,'Booked 16 times today'],
  ['Golden Foyer Suvarnabhumi Airport Hotel','agoda-goldenfoyersuvarnabhumiairporthotel','4-star Hotel','Suvarnabhumi Airport, Bangkok - 22.2 km to center','1.6 km from Hua Takhe',null,2396,6446,61,431,null,['Shuttle Service to Suvarnabhumi Airport','10-20 Minutes to Suvarnabhumi'],['Agoda Preferred','River / Lake View','Value Pick','Coupon applicable'],false,'Booked 11 times today'],
  ['Grand Mercure Bangkok Atrium','agoda-grandmercurebangkokatrium','5-star Hotel','Sukhumvit, Bangkok - City center','785 m from Phetchaburi MRT Station',['3.8 km from Siam Paragon','4.3 km from MBK Center (Ma Boon Khrong Center)'],5585,22341,75,null,null,['Benihana Teppanyaki Restaurant','Easy airport access via Rail Link'],['Boosted','Agoda Preferred','Prestige Saving'],false,'Booked 19 times today'],
  ['L42 Hostel Suvarnabhumi Airport',null,'2.5-star Serviced apartment','Suvarnabhumi Airport, Bangkok - 19.1 km to center','1.7 km from Phra Chom Klao',null,1190,4759,75,407,null,null,['Agoda Preferred','Coupon applicable'],false,'Last booked 26 mins ago'],
  ['Top High Airport Link Hotel','agoda-tophighairportlinkhotel','3-star Hotel','Pratunam, Bangkok - City center','170 m from Phaya Thai Train Station',['1.0 km from Siam Paragon','1.1 km from Jim Thompson House'],2292,5755,60,465,null,['Free tuk-tuk to Phaya Thai','Direct walk to Phaya Thai'],['Coupon applicable'],false,'Booked 11 times today'],
  ['Twin Towers Hotel','agoda-twintowershotel','4-star Hotel','Siam, Bangkok - 0.1 km to center','712 m from State Railway of Thailand (SRT)',['973 m from Jim Thompson House','1.1 km from MBK Center (Ma Boon Khrong Center)'],4303,17243,75,null,null,['Shuttle to MBK','Banthat Thong Food District'],['Value Pick','Coupon applicable'],false,'Booked 10 times today'],
  ['College Haus.',null,'','Pratunam, Bangkok - 0.6 km to center','281 m from Victory Monument BTS Station',['1.8 km from Siam Paragon','1.9 km from Jim Thompson House'],3049,5995,49,612,null,['6-10 Minute Walk to BTS','Walking Distance to Shopping Hubs'],['Hello Asia','Coupon applicable'],false,'Booked 24 times today'],
  ['Eastin Thana City Golf Resort','agoda-eastinthanacitygolfresort','4-star Resort','Suvarnabhumi Airport, Bangkok - 18.3 km to center','',null,null,null,null,null,null,['Well-maintained 18-hole Golf Course','On-site Spa and Massage Services'],null,true,''],
  ['Riverside Bangkok Hotel','agoda-riversidebangkokhotel','4-star Hotel','Bangkok Riverside, Bangkok - 3.5 km to center','763 m from Sirindhorn MRT Station',['2.4 km from Khaosan Road','3.3 km from Temple of the Emerald Buddha (Wat Phra Kaew)'],2014,6548,69,null,null,['Rooftop Pool Overlooking River','Rooms from 600 Baht'],['Agoda Preferred','Value Pick','International Deals','Coupon applicable'],false,'Booked 25 times today'],
  ['Chaba Inn Srinakarin','agoda-chabainnsrinakarin','5-star Hotel','Bang Na, Bangkok - 6.8 km to center','751 m from Srinagarindra 38 MRT Station',null,1029,1066,4,37,null,null,['International Deals','Coupon applicable'],false,'Booked 11 times today'],
  ['De Prime Rangnam Hotel',null,'4-star Hotel','Siam, Bangkok - 0.3 km to center','503 m from Victory Monument BTS Station',['1.5 km from Siam Paragon','1.7 km from Jim Thompson House'],4515,18060,75,null,null,['Rooftop Infinity Pool','Victory Monument BTS Access'],['Value Pick','Boosted','Coupon applicable'],false,'Last booked 2 hrs ago'],
  ['Solitaire Bangkok Sukhumvit 11','agoda-solitairebangkoksukhumvit11','4.5-star Hotel','Sukhumvit, Bangkok - City center','569 m from Nana BTS Station',['2.5 km from Siam Paragon','2.9 km from MBK Center (Ma Boon Khrong Center)'],6623,22849,71,402,null,['Walking Distance to BTS Nana','Easy Airport Access via Rail Link'],['Agoda Preferred','Value Pick','Coupon applicable'],false,'Booked 13 times today'],
  ['Full Stop Pool Villa Don Mueang','agoda-fullstoppoolvilladonmueang','4-star Hotel','Don Mueang International Airport, Bangkok - 16.3 km to center','334 m from Kan Kheha SRT Station',null,1415,3444,54,184,null,['Best price for 4-star properties'],['Boosted','Coupon applicable'],false,'Last booked 6 hrs ago'],
  ['Divalux Resort and Spa Bangkok','agoda-divaluxresortandspa','5-star Hotel','Suvarnabhumi Airport, Bangkok - 22.6 km to center','4.0 km from Hua Takhe',null,3816,15262,75,null,null,['Free Shuttle to Suvarnabhumi Airport','On-site Spa with Onsen'],['Value Pick','Coupon applicable'],false,'Booked 38 times today'],
  ['Crystal Suites Suvarnabhumi','agoda-crystalsuitessuvarnabhumi','3.5-star Hotel','Suvarnabhumi Airport, Bangkok - 15.4 km to center','1.6 km from Soi Wat Lan Boon Station',null,2118,8474,75,891,null,['Rooftop Pool and Gym','Hourly Airport Shuttle Service'],['Agoda Preferred','Coupon applicable'],false,'Booked 13 times today'],
  ['Asia Hotel Bangkok','agoda-asiahotelbangkok','4-star Hotel','Siam, Bangkok - City center','62 m from Ratchathewi BTS Station',['389 m from Jim Thompson House','650 m from Siam Paragon'],3779,8848,57,null,494,['Direct walkway to Ratchathewi BTS','5-10 minute walk to shopping'],['Coupon applicable'],false,'Booked 67 times today'],
  ['Baiyoke Suite Hotel','agoda-baiyokesuitehotel','3-star Hotel','Pratunam, Bangkok - City center','271 m from Airport Rail Link Ratchaprarop Station',['858 m from Siam Paragon','1.3 km from Jim Thompson House'],3480,10773,68,354,null,['Walking Distance to Key Malls','5-Minute Walk to Airport Rail Link'],['Boosted','Festival Season','Coupon applicable'],false,'Last booked 1 hr ago'],
  ['COSI Bangkok Nana',null,'3-star Hotel','Sukhumvit, Bangkok - City center','152 m from Nana BTS Station',['2.4 km from Siam Paragon','2.8 km from MBK Center (Ma Boon Khrong Center)'],null,null,null,null,null,['2-5 Minute Walk to Nana BTS','Rooftop Lounge and Co-Working Spaces'],null,true,''],
  ['Royal Benja Hotel','agoda-royalbenjahotel','5-star Hotel','Sukhumvit, Bangkok - City center','516 m from Nana BTS Station',['2.1 km from Siam Paragon','2.6 km from MBK Center (Ma Boon Khrong Center)'],3883,null,null,null,null,['Walk to Nana BTS Station','Buffet breakfast with vegetarian options'],null,false,'Booked 18 times today'],
  ['Arawana Regency Ratchada',null,'3.5-star Hotel','Ratchada, Bangkok - 4.5 km to center','333 m from Sutthisan MRT Station',['2.8 km from Chatuchak Weekend Market'],1950,7861,75,691,null,['5-8 Minute Walk to Sutthisan MRT','Flexible Short-Term Stays'],['Agoda Preferred','Coupon applicable'],false,'Last booked 54 mins ago'],
  ['Clef Hotel Bangkok','agoda-clefhotelbangkok','5-star Hotel','Bang Na, Bangkok - 6.7 km to center','478 m from Bearing BTS Station',null,1731,6925,75,185,null,['Direct BTS access to Siam','Rates shown from 700–900 baht'],['Value Pick','Coupon applicable'],false,'Booked 15 times today'],
  ['Prince Palace Hotel Bangkok','agoda-princepalacehotelbangkok','4-star Hotel','Khaosan, Bangkok - 0.9 km to center','647 m from Urupong Station',['1.5 km from Jim Thompson House','1.9 km from MBK Center (Ma Boon Khrong Center)'],3800,14738,74,70,null,['Rooftop Pool with City Views','Wholesale Clothing Mall Access'],['Coupon applicable'],false,'Booked 39 times today'],
  ['Furama Silom Hotel Bangkok','agoda-furamasilomhotelbangkok','4-star Hotel','Silom, Bangkok - City center','428 m from Saint Louis BTS Station',['2.3 km from MBK Center (Ma Boon Khrong Center)','2.6 km from Siam Paragon'],3421,12229,72,null,null,['5-Minute Walk to Chong Nonsi BTS','Rooftop Pool with Skyline Views'],['Value Pick','International Deals','Coupon applicable'],false,'Booked 12 times today'],
  ['NASA Bangkok Airport Rail Link','agoda-nasabangkokairportraillink','4-star Hotel','Ratchada, Bangkok - 1.2 km to center','162 m from Airport Rail Link Ramkhamhaeng Station',null,1883,6339,70,378,null,null,['Value Pick','Coupon applicable'],false,'Last booked 55 mins ago'],
  ['Woodlands Inn','agoda-woodlandsinn','2-star Inn','Bangkok Riverside, Bangkok - 0.3 km to center','694 m from Charoen Nakhon BTS Station',['2.5 km from MBK Center (Ma Boon Khrong Center)','2.7 km from Jim Thompson House'],1090,4360,75,223,null,['On-site Indian restaurant','Complimentary Iftar/Suhoor'],['Agoda Preferred'],false,'Last booked 58 mins ago'],
  ['Romance Hotel Sukhumvit 97','agoda-romancehotelsukhumvit','3-star Hotel','Sukhumvit, Bangkok - 3.4 km to center','336 m from Bang Chak BTS Station',null,2413,4353,45,361,null,['4-5 Minute Walk to BTS Skytrain','Rooftop Pool with City Views'],['Coupon applicable'],false,'Last booked 12 mins ago'],
  ['Mercure Bangkok Makkasan',null,'4-star Hotel','Ratchada, Bangkok - City center','422 m from Airport Rail Link Makkasan Station',['2.5 km from Siam Paragon','3.0 km from MBK Center (Ma Boon Khrong Center)'],5702,12201,53,null,null,['Complimentary Tuk-Tuk Shuttle','In-room Oil Massage Service'],['Agoda Preferred','PRESTIGE SAVING'],false,''],
  ['AETAS Lumpini',null,'5-star Hotel','Sathorn, Bangkok - 31 m to center','218 m from Lumphini MRT Station',['2.8 km from Siam Paragon','2.9 km from MBK Center (Ma Boon Khrong Center)'],6333,21358,70,1273,null,['Steps from Lumpini MRT','Stylish Club Lounge'],['Value Pick','Coupon applicable'],false,'Last booked 15 mins ago'],
  ['PP Hotel Rangsit','agoda-pphotelrangsit','3-star Hotel','Rangsit, Bangkok - 25.9 km to center','2.6 km from Khlong Rangsit Station',null,null,null,null,null,null,['PP Restaurant Isan Cuisine','Complimentary Motorcycle Shuttle'],null,true,''],
  ['Aira Bangkok Sukhumvit 11 by Kingston Hotels','agoda-airabangkoksukhumvit11bykingstonhotels','4-star Hotel','Sukhumvit, Bangkok - City center','283 m from Nana BTS Station',['2.4 km from Siam Paragon','2.9 km from MBK Center (Ma Boon Khrong Center)'],9146,21299,57,null,987,['Prime Sukhumvit Location','Eight-Floor Pool Bar'],['Coupon applicable'],false,''],
  ['Night Hotel Bangkok - Asoke',null,'4.5-star Hotel','Sukhumvit, Bangkok - City center','360 m from Nana BTS Station',['2.7 km from Siam Paragon','3.1 km from MBK Center (Ma Boon Khrong Center)'],6264,16824,63,1433,null,['Walkable access to Asok BTS','Complimentary tuk-tuk shuttle'],['Boosted','Agoda Preferred','Value Pick'],false,'Booked 11 times today'],
  ['Kingston Suites Bangkok',null,'4-star Hotel','Sukhumvit, Bangkok - City center','340 m from Nana BTS Station',['2.6 km from Siam Paragon','3.1 km from MBK Center (Ma Boon Khrong Center)'],4585,10948,58,538,null,['Sukhumvit Location Near BTS','Hourly Shuttle Service'],['Coupon applicable'],false,'Last booked 1 hr ago'],
  ['Rembrandt Residences Bangkok','agoda-rembrandtresidences','4-star Hotel','Sukhumvit, Bangkok - City center','672 m from Asok BTS Station',['3.5 km from Siam Paragon','3.9 km from MBK Center (Ma Boon Khrong Center)'],5875,12357,52,271,null,['Two-block walk from EmSphere','Buffet breakfast at Rambrant Hotel'],['International Deals','Coupon applicable'],false,'Booked 16 times today'],
  ['Lancaster Bangkok',null,'5-star Hotel','Sukhumvit, Bangkok - City center','458 m from Phetchaburi MRT Station',['3.5 km from Siam Paragon','4.0 km from MBK Center (Ma Boon Khrong Center)'],8969,20668,57,null,null,['Five-minute walk to Makkasan MRT','Free Tik Tuk-style shuttle to metro'],null,false,'Last booked 2 hrs ago'],
  ['Banyan Tree Bangkok',null,'5-star Hotel','Sathorn, Bangkok - 0.2 km to center','655 m from Lumphini MRT Station',['2.7 km from MBK Center (Ma Boon Khrong Center)','2.7 km from Siam Paragon'],20523,41067,50,null,null,['Vertigo and Moon Bar Views','Award-winning Spa Facilities'],['Boosted','Agoda Preferred','Early Booking Saver'],false,'Last booked 1 hr ago'],
  ['Sukhon Hotel','agoda-sukhonhotel','3-star Hotel','Pratunam, Bangkok - City center','41 m from Phaya Thai BTS Station',['1.0 km from Jim Thompson House','1.1 km from Siam Paragon'],null,null,null,null,null,['Direct Airport Rail Link access','Two-minute walk to BTS Exit 2'],null,true,''],
  ['Novotel Bangkok Sukhumvit 4','agoda-novotelbangkoksukhumvit','4-star Hotel','Sukhumvit, Bangkok - City center','288 m from Nana BTS Station',['2.1 km from Siam Paragon','2.5 km from MBK Center (Ma Boon Khrong Center)'],9191,27475,67,null,null,['25th Floor Infinity Pool','25th Floor Red Square Rooftop Bar'],['Boosted'],false,'Last booked 2 hrs ago'],
  ['The Quarter Chaophraya by UHG','agoda-thequarterchaophrayabyuhg','4-star Hostel','Bangkok Riverside, Bangkok - 0.8 km to center','295 m from Khlong San BTS Station',['2.5 km from Wat Phra Chetuphon','2.6 km from Wat Arun'],6996,27984,75,null,null,['Riverside Jetty Access','Large Resort-Style Pool'],null,false,'Last booked 47 mins ago'],
  ['Grande Centre Point Lumphini',null,'5-star Hotel','Sathorn, Bangkok - 21 m to center','166 m from Lumphini MRT Station',['2.7 km from Siam Paragon','2.9 km from MBK Center (Ma Boon Khrong Center)'],13533,24923,46,null,1885,['Onsen facility for authentic experience','Sky-view saltwater pool with expansive views'],['Hello Asia','Coupon applicable'],false,'Booked 26 times today'],
  ['Wyndham Bangkok Queen Convention Centre',null,'4-star Hotel','Sukhumvit, Bangkok - City center','91 m from Queen Sirikit National Convention Centre MRT Station',['3.9 km from Siam Paragon','4.1 km from MBK Center (Ma Boon Khrong Center)'],6410,25642,75,null,null,['Rooftop Infinity Pool','Two-Bedroom Family Suites'],['Value Pick'],false,'Last booked 3 hrs ago'],
  ['Sabai Sathorn Serviced Apartment',null,'4-star Serviced apartment','Sathorn, Bangkok - City center','191 m from Chong Nonsi BTS Station',['2.5 km from MBK Center (Ma Boon Khrong Center)','2.7 km from Siam Paragon'],null,null,null,null,null,['Rooftop Pool Views','In-room Kitchens'],null,true,''],
  ['NANA Hotel Bangkok','agoda-nanahotelbangkok','3.5-star Hotel','Sukhumvit, Bangkok - City center','301 m from Nana BTS Station',['2.0 km from Siam Paragon','2.5 km from MBK Center (Ma Boon Khrong Center)'],3214,3363,3,null,88,['Prime location near Nana Plaza','Rear rooms shielded from noise'],['International Deals','Coupon applicable'],false,'Last booked 2 hrs ago'],
  ['Grande Centre Point Hotel Ratchadamri',null,'5-star Hotel','Siam, Bangkok - City center','337 m from Ratchadamri BTS Station',['855 m from Siam Paragon','1.2 km from MBK Center (Ma Boon Khrong Center)'],9010,30464,70,1255,null,['Chit Lom BTS Access','GT5 Driving Rigs'],['Coupon applicable'],false,'Booked 48 times today'],
  ['Centric Place Hotel','agoda-centricplacehotel','3-star Hotel','Ratchada, Bangkok - 0.6 km to center','132 m from Phra Ram 9 MRT Station',['3.4 km from Siam Paragon','3.9 km from MBK Center (Ma Boon Khrong Center)'],2116,6845,69,null,384,['5-Minute Walk to Phra Ram 9 MRT','Corner Rooms with Two Balconies'],['Best price for 3-star properties','Coupon applicable'],false,'Last booked 1 hr ago'],
  ['Amara Bangkok Hotel',null,'5-star Hotel','Silom, Bangkok - City center','487 m from Sam Yan MRT Station',['1.9 km from MBK Center (Ma Boon Khrong Center)','2.2 km from Siam Paragon'],13139,29468,55,null,1810,['Rooftop infinity pool','Private balcony jacuzzi'],['Coupon applicable'],false,'Last booked 4 hrs ago'],
  ['Maison Hotel Bangkok','agoda-maisonhotelbangkok','5-star Hotel','Sukhumvit, Bangkok - City center','346 m from Nana BTS Station',['2.0 km from Siam Paragon','2.4 km from MBK Center (Ma Boon Khrong Center)'],6436,25743,75,467,null,['Central Sukhumvit Soi 4 Location','Japanese-Style Automatic Toilets'],['Coupon applicable'],false,'Last booked 1 hr ago'],
  ['The Bazaar Hotel Bangkok','agoda-thebazaarhotelbangkok','5-star Hotel','Ratchada, Bangkok - 5.8 km to center','133 m from Lat Phrao MRT Station',['2.8 km from Chatuchak Weekend Market'],3066,12266,75,392,null,['On-site Starbucks and McDonald’s','Walking distance to Lat Phrao MRT'],['Value Pick'],false,'Booked 17 times today'],
  ['Shanghai Mansion Bangkok',null,'4-star Hotel','China Town, Bangkok - 0.9 km to center','320 m from Wat Mangkon MRT Station',['2.1 km from Jim Thompson House','2.1 km from Wat Phra Chetuphon'],null,null,null,null,null,['Heart of Chinatown Location','MRT Wat Mangkon Access'],null,true,''],
  ['INNSIDE by Melia Bangkok Sukhumvit',null,'5-star Hotel','Sukhumvit, Bangkok - 2.2 km to center','172 m from On Nut BTS Station',null,13884,38821,64,null,null,['Rooftop Pool with City Views','Rooftop Restaurant on 33rd Floor'],['Boosted'],false,'Last booked 4 hrs ago'],
  ['Bangkok City Rama 9 Hotel',null,'4-star Hotel','Ratchada, Bangkok - 0.3 km to center','325 m from Phra Ram 9 MRT Station',['3.3 km from Siam Paragon','3.8 km from MBK Center (Ma Boon Khrong Center)'],4162,4962,15,630,null,null,['Coupon applicable'],false,'Last booked 34 mins ago'],
  ['The Berkeley Hotel Pratunam',null,'5-star Hotel','Pratunam, Bangkok - City center','490 m from Airport Rail Link Ratchaprarop Station',['873 m from Siam Paragon','1.4 km from MBK Center (Ma Boon Khrong Center)'],6154,24614,75,null,null,['Walking distance to Platinum Fashion Mall','On-site KidsZone for family fun'],null,false,'Booked 49 times today'],
  ['Away Bangkok Riverside Kene',null,'4-star Hotel','Bangkok Riverside, Bangkok - 1.9 km to center','1.1 km from Krung Thon Buri BTS Station',['761 m from Asiatique - The Riverfront','3.9 km from Wat Arun'],3873,15492,75,1074,null,['Free Shuttle to Iconsiam','Golf-Cart Luggage Delivery'],['Boosted','Festival Season','Coupon applicable'],false,'Booked 10 times today'],
  ['Montraj Continent Sukhumvit Bangkok',null,'5-star Hotel','Sukhumvit, Bangkok - City center','143 m from Asok BTS Station',['3.1 km from Siam Paragon','3.5 km from MBK Center (Ma Boon Khrong Center)'],9206,24983,63,300,null,['Steps from BTS Asok','Axis and Spin Sky Lounge'],['Agoda Preferred','Value Pick','International Deals'],false,'Last booked 1 hr ago'],
  ['Centara Grand at Central Plaza Ladprao Bangkok','agoda-centaragrandatcentralplazaladpraobangkok','5-star Hotel','Chatuchak, Bangkok - 6.9 km to center','274 m from Ha Yaek Lat Phrao BTS Station',['2.4 km from Chatuchak Weekend Market'],13139,29001,55,null,null,['Direct access to Central Plaza Ladprao','Free shuttle service to Chatuchak Market'],['Boosted','Agoda Preferred'],false,'Last booked 2 hrs ago'],
  ['B2 Sukhumvit 89/1 Bang Chak Premier Hotel',null,'4-star Hotel','Sukhumvit, Bangkok - 3.1 km to center','495 m from Bang Chak BTS Station',null,2314,3699,37,null,633,null,['Coupon applicable'],false,'Last booked 19 mins ago'],
  ['Admiral Premier Bangkok',null,'4-star Hotel','Sukhumvit, Bangkok - City center','344 m from Sukhumvit MRT Station',['3.3 km from Siam Paragon','3.7 km from MBK Center (Ma Boon Khrong Center)'],5329,24347,75,null,null,['Clean Rooftop Infinity Pool','Prime Sukhumvit Location'],['Value Pick','International Deals','Coupon applicable'],false,'Last booked 11 mins ago'],
  ['The Landmark Bangkok',null,'5-star Hotel','Sukhumvit, Bangkok - City center','180 m from Nana BTS Station',['2.2 km from Siam Paragon','2.6 km from MBK Center (Ma Boon Khrong Center)'],12104,23670,49,545,null,['Walking Distance to Nana BTS','On-site Fitness First Gym'],['Coupon applicable'],false,'Last booked 43 mins ago'],
  ['Davis Hotel',null,'4-star Hotel','Sukhumvit, Bangkok - City center','716 m from Queen Sirikit National Convention Centre MRT Station',['4.5 km from Siam Paragon','4.7 km from MBK Center (Ma Boon Khrong Center)'],5121,14560,65,null,null,['Prime location near Phrom Phong BTS','On-site Starbucks Café'],null,false,''],
  ['Sofitel Bangkok Sukhumvit Hotel',null,'5-star Hotel','Sukhumvit, Bangkok - City center','294 m from Nana BTS Station',['2.6 km from Siam Paragon','3.0 km from MBK Center (Ma Boon Khrong Center)'],20561,48549,58,null,null,['Covered Skywalk Access to Transit','On-demand Airport Transfer'],['Boosted','Agoda Preferred'],false,'Last booked 4 hrs ago'],
];

function slugify(value: string) {
  return value.toLocaleLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

function formatInr(value: number | null) {
  return value === null ? '' : `₹${value.toLocaleString('en-IN')}`;
}

const combinedRows = new Map<string, VideoHotelRow>();
const rowKey = (row: VideoHotelRow) => row[1] ? `directory:${row[1]}` : `name:${slugify(row[0])}`;
for (const row of sourceRows) combinedRows.set(rowKey(row), row);
for (const row of followupHotelRows) combinedRows.set(rowKey(row), row);
for (const row of recordingBatchHotelRows) combinedRows.set(rowKey(row), row);
for (const row of recordingBatchTwoHotelRows) combinedRows.set(rowKey(row), row);
for (const row of recordingBatchThreeHotelRows) combinedRows.set(rowKey(row), row);

export const hotelVideoListings: HotelVideoListing[] = [...combinedRows.values()].map(([
  name,
  directoryId,
  starClass,
  location,
  transit,
  nearby,
  finalPrice,
  originalPrice,
  discountPercent,
  tripSavings,
  couponApplied,
  perks,
  promoLabels,
  soldOut,
  bookingActivity,
]) => ({
  id: `video-${slugify(name)}`,
  ...(directoryId ? { directoryId } : {}),
  name,
  imageUrl: `/api/storage/public-objects/hotel-photos/cleaned/video/${slugify(name)}.webp`,
  starClass,
  areaName: location.split(',')[0]?.trim() ?? '',
  location,
  transit,
  nearby: nearby ?? [],
  finalPrice: formatInr(finalPrice),
  originalPrice: formatInr(originalPrice),
  discountPercent: discountPercent === null ? '' : `${discountPercent}% off`,
  tripSavings: tripSavings === null ? '' : `${formatInr(tripSavings)} instant discount`,
  couponApplied: couponApplied === null ? '' : `${formatInr(couponApplied)} applied`,
  perks: perks ?? [],
  promoLabels: promoLabels ?? [],
  soldOutText: soldOut ? 'Sold out on your dates!' : '',
  bookingActivity,
}));
