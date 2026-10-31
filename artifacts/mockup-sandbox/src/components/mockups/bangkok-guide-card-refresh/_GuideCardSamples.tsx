import { ArrowUpRight, BedDouble, Landmark, MapPin, Utensils } from 'lucide-react';

const cards = [
  {
    category: 'Hotels',
    icon: BedDouble,
    title: 'Mandarin Oriental, Bangkok',
    location: 'Bang Rak · Chao Phraya riverfront',
    detail: 'A storied riverside stay with teak details, a river shuttle and easy boat access to the old city.',
    advice: 'Choose a river-facing room if the view is part of the occasion.',
  },
  {
    category: 'Food & drink',
    icon: Utensils,
    title: 'Raan Jay Fai',
    location: 'Samran Rat · Old Town',
    detail: 'Legendary open-front wok kitchen known for crab omelette and fiery seafood dishes.',
    advice: 'Queues can be long; check current booking and opening information first.',
    price: 'Splurge · ฿฿฿',
  },
  {
    category: 'Attractions',
    icon: Landmark,
    title: 'Wat Arun',
    location: 'Thonburi · Chao Phraya river',
    detail: 'Riverside temple known for its porcelain-covered central prang and broad river views.',
    advice: 'Visit earlier in the day for a quieter walk around the temple grounds.',
  },
  {
    category: 'Markets',
    icon: MapPin,
    title: 'Chatuchak Weekend Market',
    location: 'Chatuchak · Kamphaeng Phet',
    detail: 'A sprawling weekend market with clothing, homeware, plants and local food stalls.',
    advice: 'Go in the morning, carry water and save the nearest MRT or BTS station for your return.',
  },
];

export function GuideCardSamples({ refined = false }: { refined?: boolean }) {
  return (
    <main className={`guide-card-showcase${refined ? ' guide-card-showcase--refined' : ''}`}>
      <header className="showcase-heading">
        <small>Bangkok Transit Guide · Guide pages</small>
        <h1>{refined ? 'Clearer cards, easier to scan' : 'Current guide cards'}</h1>
        <p>Hotels, food, attractions and markets, with the metro route summary below.</p>
      </header>
      <div className="showcase-grid">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <article className="guide-card" key={card.title}>
              <div className="card-top">
                <span className="category-label"><Icon size={12} />{card.category}</span>
                {card.price && <span className="price-tag">{card.price}</span>}
              </div>
              <h3>{card.title}</h3>
              <div className="card-location">{card.location}</div>
              {card.category === 'Hotels' && <small className="mini-label">{refined ? 'About this stay' : 'ABOUT'}</small>}
              <p className="card-detail">{card.detail}</p>
              <p className="card-advice">{card.advice}</p>
              <a className="card-link" href="#details">
                {refined ? card.category === 'Attractions' ? 'Check official visitor information' : 'More information' : 'Official information'}
                <ArrowUpRight size={12} />
              </a>
            </article>
          );
        })}
        <article className="route-card">
          <div>
            <h2>Mo Chit → Siam</h2>
            <p>One direct BTS Sukhumvit Line journey</p>
          </div>
          <div className="route-card__metrics">
            <span>5.7 km</span><span>12 min</span><span>฿28</span>
          </div>
          <div className="route-card__line">From Mo Chit · BTS Sukhumvit Line · To Siam</div>
        </article>
      </div>
    </main>
  );
}
