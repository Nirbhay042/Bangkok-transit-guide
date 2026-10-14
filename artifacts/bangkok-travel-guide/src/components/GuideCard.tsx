import {
  ArrowUpRight,
  BedDouble,
  MapPin,
  TrainFront,
  Utensils,
  Waves,
  Landmark,
} from 'lucide-react';
import type { GuideEntry } from '../data/guide';

const categoryIcons = {
  Hotels: BedDouble,
  'Food & drink': Utensils,
  'Metro & transit': TrainFront,
  'Streets & neighborhoods': MapPin,
  'Places to see': Landmark,
};

export function GuideCard({ entry, index }: { entry: GuideEntry; index: number }) {
  const Icon = categoryIcons[entry.category];
  return (
    <article className="guide-card" style={{ animationDelay: `${(index % 6) * 45}ms` }} data-testid={`card-guide-${entry.id}`}>
      <div className="card-top">
        <span className="category-label"><Icon size={13} strokeWidth={1.8} />{entry.category}</span>
        {entry.price && <span className="price-tag">{entry.price}</span>}
      </div>
      <h3>{entry.name}</h3>
      <div className="card-location">{entry.location}</div>
      <p className="card-detail">{entry.detail}</p>
      <p className="card-advice">{entry.advice}</p>
      {entry.station && <span className="station-pill"><Waves size={12} />{entry.station}</span>}
      {entry.link && (
        <a className="card-link" href={entry.link} target="_blank" rel="noreferrer" data-testid={`link-guide-${entry.id}`}>
          Official / more details <ArrowUpRight size={13} />
        </a>
      )}
    </article>
  );
}
