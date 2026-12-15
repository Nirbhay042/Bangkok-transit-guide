import { useState } from 'react';
import { motion } from 'framer-motion';
import { useSceneTimer } from '@/lib/video';

export type GuideSceneKind = 'home' | 'metro' | 'directories' | 'planner' | 'community' | 'finale';

const route = <svg viewBox="0 0 1000 560" preserveAspectRatio="none" aria-hidden="true">
  <path d="M-30 400 C115 400 130 130 305 130 S438 440 590 400 735 110 1040 120" />
  <path d="M-30 400 C115 400 130 130 305 130 S438 440 590 400 735 110 1040 120" className="route" />
  <circle className="map-dot" cx="305" cy="130" r="12" /><circle className="map-dot" cx="590" cy="400" r="12" />
  <circle className="map-dot" cx="790" cy="132" r="12" />
</svg>;

function Header({ page, slug }: { page: string; slug: string }) {
  return <div className="site-window__bar"><i className="site-window__dot" /><i className="site-window__dot" /><i className="site-window__dot" /><span className="site-window__name">bangkoktransitguide.com{slug}</span><span className="mini-label" style={{ marginLeft: 'auto' }}>{page}</span></div>;
}

export function GuideScene({ kind }: { kind: GuideSceneKind }) {
  const [phase, setPhase] = useState(0);
  useSceneTimer([
    { time: 1050, callback: () => setPhase(1) },
    { time: 2200, callback: () => setPhase(2) },
    { time: 3350, callback: () => setPhase(3) },
    { time: 4300, callback: () => setPhase(4) },
  ]);

  return (
    <motion.section className={`film ${kind === 'metro' || kind === 'community' ? 'film--dark' : ''} ${kind === 'finale' ? 'film--deep' : ''}`}
      initial={{ opacity: 0, scale: 1.045, y: 9 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 1.06, y: -7 }}
      transition={{ duration: .48, ease: [.22, 1, .36, 1] }}>
      {kind === 'home' && <>
        <div className="film__contours" />
        <div className="film__rail" style={{ left: '4%', top: '77%', width: phase > 0 ? '63%' : '14%', transform: 'rotate(-23deg)', transition: 'width .7s cubic-bezier(.2,.8,.2,1)' }} />
        <span className="film__eyebrow" style={{ position: 'absolute', left: '7%', top: '18%' }}>A FIELD GUIDE TO THE CITY</span>
        <h1 className="film__title" style={{ position: 'absolute', left: '6%', top: '27%', fontSize: '12vmin' }}>Bangkok,<br /><em>made easier.</em></h1>
        <p className="film__sub" style={{ position: 'absolute', left: '7%', top: '57%' }}>Bangkok ko asaani se explore karein.</p>
        <div className="site-window" style={{ right: '7%', top: '19%', width: '44%', height: '63%', transform: phase > 1 ? 'rotate(0deg) translateY(0)' : 'rotate(4deg) translateY(5%)', transition: 'transform .75s cubic-bezier(.2,.8,.2,1)' }}>
          <Header page="HOME" slug="/" />
          <div className="site-window__body">
            <span className="mini-label">BANGKOK TRANSIT GUIDE</span>
            <h2 className="mini-heading" style={{ fontSize: '5vmin', maxWidth: '38vmin' }}>Explore the city,<br />one stop at a time.</h2>
            <p className="mini-copy">Mohalle ki jaankari, transit routes aur dekhne layak jagah—sab ek guide mein.</p>
            <div className="mini-nav"><span>Metro planner</span><span>Places to explore</span><span>Trip plans</span></div>
          </div>
          <div className="map-graphic" style={{ opacity: .72, top: '42%', left: '36%', width: '68%', height: '70%' }}>{route}</div>
        </div>
        <span className="floating-stamp" style={{ right: '3%', bottom: '9%' }}>13°45′N<br />100°30′E</span>
        <span className="film__slug" style={{ position: 'absolute', left: '7%', bottom: '10%' }}>/ &nbsp; HOME</span>
      </>}

      {kind === 'metro' && <>
        <div className="film__contours" />
        <div className="map-graphic" style={{ inset: '0 0 0 -5%', width: '82%', opacity: .92 }}>{route}</div>
        <div className="film__rail" style={{ left: '8%', top: '75%', width: '70%', transform: 'rotate(-30deg)' }} />
        <span className="film__eyebrow" style={{ position: 'absolute', left: '7%', top: '15%' }}>GETTING AROUND</span>
        <h1 className="film__title" style={{ position: 'absolute', left: '7%', top: '22%', fontSize: '13vmin', color: '#f5eedf' }}>Ride<br />the <em>city.</em></h1>
        <span className="route-label" style={{ left: '18%', top: '51%' }}>Siam</span><span className="route-label" style={{ left: '44%', top: '67%' }}>Asok</span>
        <div className="site-window" style={{ right: '6%', top: '20%', width: '32%', height: '61%' }}>
          <Header page="METRO" slug="/guide/metro" />
          <div className="site-window__body">
            <span className="mini-label">ROUTE PLANNER</span><h2 className="mini-heading">Choose a start.<br />Pick a stop.</h2>
            <div className="day-row"><i /><b>FROM</b><span>Siam</span></div>
            <div className="day-row"><i /><b>TO</b><span>Asok</span></div>
            <div className="day-row"><i /><b>ROUTE</b><span>BTS Sukhumvit Line</span></div>
            <p className="mini-copy" style={{ marginTop: '1vmin' }}>Route · time · fare ek nazar mein.</p>
          </div>
        </div>
        <span className="film__slug" style={{ position: 'absolute', left: '7%', bottom: '10%', color: '#aab9bf' }}>/guide/metro</span>
      </>}

      {kind === 'directories' && <>
        <div className="film__contours" />
        <span className="film__eyebrow" style={{ position: 'absolute', left: '7%', top: '13%' }}>SEARCH, FILTER, EXPLORE</span>
        <h1 className="film__title" style={{ position: 'absolute', left: '7%', top: '19%', fontSize: '7vmin' }}>Find your kind<br />of <em>Bangkok.</em></h1>
        <p className="film__sub" style={{ position: 'absolute', left: '7%', top: '37%', fontSize: '2vmin' }}>Hotel, khana, bazaar ya sights—chunein.</p>
        <div className="directory-tile directory-tile--hotels" style={{ left: phase > 0 ? '8%' : '-18%', top: '55%', transform: 'rotate(-6deg)', transition: 'left .55s cubic-bezier(.2,.8,.2,1)' }}><i /><b>Hotels</b><small>/guide/hotels</small></div>
        <div className="directory-tile directory-tile--food" style={{ left: phase > 0 ? '31%' : '112%', top: '47%', transform: 'rotate(3deg)', transition: 'left .55s cubic-bezier(.2,.8,.2,1) .12s' }}><i /><b>Restaurants</b><small>/guide/restaurants</small></div>
        <div className="directory-tile directory-tile--markets" style={{ left: phase > 1 ? '55%' : '-15%', top: '55%', transform: 'rotate(-2deg)', transition: 'left .55s cubic-bezier(.2,.8,.2,1) .12s' }}><i /><b>Markets</b><small>/guide/markets</small></div>
        <div className="directory-tile directory-tile--places" style={{ left: phase > 1 ? '76%' : '112%', top: '45%', transform: 'rotate(5deg)', transition: 'left .55s cubic-bezier(.2,.8,.2,1) .2s' }}><i /><b>Attractions</b><small>/guide/attractions</small></div>
        <div className="film__rail" style={{ left: '9%', top: '84%', width: phase > 2 ? '77%' : '16%', transform: 'rotate(0deg)', transition: 'width .55s ease' }} />
        <span className="film__slug" style={{ position: 'absolute', left: '7%', bottom: '8%' }}>FOUR WAYS INTO THE CITY</span>
      </>}

      {kind === 'planner' && <>
        <div className="film__contours" />
        <div className="map-graphic" style={{ left: '-12%', top: '4%', width: '62%', height: '92%', opacity: .82 }}>{route}</div>
        <span className="film__eyebrow" style={{ position: 'absolute', left: '7%', top: '15%' }}>LOCAL NOTES, THEN YOUR OWN ROUTE</span>
        <h1 className="film__title" style={{ position: 'absolute', left: '7%', top: '22%', fontSize: '9vmin' }}>Make the<br /><em>days yours.</em></h1>
        <div className="site-window" style={{ left: '8%', bottom: '12%', width: '37%', height: '24%' }}>
          <Header page="AREAS" slug="/guide/areas" />
          <div className="site-window__body" style={{ padding: '1.1vmin 1.8vmin' }}><span className="mini-label">NEIGHBORHOOD GUIDE</span><h2 className="mini-heading" style={{ fontSize: '3.4vmin', marginBottom: '.4vmin' }}>Know the neighborhood.</h2><span className="film__slug">Mohalla samjhein, phir din plan karein.</span></div>
        </div>
        <div className="site-window" style={{ right: '7%', top: '16%', width: '42%', height: '69%', transform: phase > 1 ? 'rotate(0deg) scale(1)' : 'rotate(3deg) scale(.94)', transition: 'transform .6s cubic-bezier(.2,.8,.2,1)' }}>
          <Header page="TRIP BUILDER" slug="/plan-a-trip" />
          <div className="site-window__body">
            <span className="mini-label">YOUR BANGKOK ITINERARY</span><h2 className="mini-heading" style={{ fontSize: '4.3vmin' }}>Stops into days.</h2>
            <div className="day-row"><b>DAY 01</b><i /><span>Riverside → Old Town</span></div>
            <div className="day-row"><b>DAY 02</b><i /><span>Siam → Chatuchak</span></div>
            <p className="mini-copy" style={{ marginTop: '1.1vmin' }}>Har din ka editable plan, aapke tareeqe se.</p>
          </div>
        </div>
        <span className="film__slug" style={{ position: 'absolute', left: '8%', bottom: '7%' }}>/guide/areas &nbsp; · &nbsp; /plan-a-trip</span>
      </>}

      {kind === 'community' && <>
        <div className="film__contours" />
        <span className="film__eyebrow" style={{ position: 'absolute', left: '7%', top: '14%' }}>TRAVEL IS BETTER SHARED</span>
        <h1 className="film__title" style={{ position: 'absolute', left: '7%', top: '22%', fontSize: '8vmin', color: '#f5eedf' }}>Ask.<br /><em>Share.</em><br />Learn.</h1>
        <p className="film__sub" style={{ position: 'absolute', left: '7%', top: '61%', fontSize: '1.9vmin' }}>Sawaal poochhein. Kaam ke tips baantein.</p>
        <div className="post-card" style={{ left: '35%', top: phase > 0 ? '23%' : '115%', transform: 'rotate(-4deg)', transition: 'top .62s cubic-bezier(.2,.8,.2,1)' }}>
          <div className="post-card__meta">COMMUNITY · GETTING AROUND</div><h2 className="post-card__title">Which pier for the old town?</h2>
          <div className="post-card__line" /><div className="post-card__line" />
          <div className="mini-nav"><span>3 replies</span><span>Traveler note</span></div>
        </div>
        <div className="memory-grid" style={{ right: '8%', bottom: '14%', opacity: phase > 1 ? 1 : 0, transform: phase > 1 ? 'rotate(4deg) scale(1)' : 'rotate(0deg) scale(.72)', transition: 'transform .65s cubic-bezier(.2,.8,.2,1), opacity .4s' }}>
          <span /><span /><span /><span />
        </div>
        <div style={{ position: 'absolute', left: '35%', bottom: '16%', width: '35%' }}>
          <span className="film__eyebrow" style={{ color: '#d8a95e' }}>PHOTOS</span>
          <h2 className="film__title" style={{ fontSize: '5.6vmin', color: '#f5eedf', marginTop: '.7vmin' }}>Bangkok,<br /><em>as it happened.</em></h2>
          <span className="film__slug" style={{ color: '#aab9bf' }}>Travelers ki Bangkok yaadein</span><br /><span className="film__slug" style={{ color: '#aab9bf' }}>/community &nbsp; · &nbsp; /photos</span>
        </div>
        <span className="floating-stamp" style={{ right: '5%', top: '11%', borderColor: '#678174', color: '#e2a367' }}>SHARED<br />BY YOU</span>
      </>}

      {kind === 'finale' && <>
        <div className="film__contours" />
        <svg className="final-route" viewBox="0 0 1000 620" aria-hidden="true">
          <circle cx="500" cy="290" r="226" />
          <path d="M100 492 C265 468 254 158 495 83 C704 20 764 391 908 390" />
          <path d="M100 492 C265 468 254 158 495 83 C704 20 764 391 908 390" style={{ strokeDasharray: 1000, strokeDashoffset: phase > 0 ? 0 : 1000, transition: 'stroke-dashoffset 1s ease' }} />
          <circle cx="100" cy="492" r="9" fill="#df7048" stroke="none" />
        </svg>
        <div className="brand-lockup" style={{ opacity: phase > 0 ? 1 : 0, transform: phase > 0 ? 'translate(-50%,-50%) scale(1)' : 'translate(-50%,-50%) scale(.65)', transition: 'transform .7s cubic-bezier(.2,.8,.2,1),opacity .45s' }}>
          <img src={`${import.meta.env.BASE_URL}images/bangkok-transit-guide-logo.png`} alt="Bangkok Transit Guide" />
        </div>
        <div className="final-copy">
          <h1 className="film__title" style={{ fontSize: '5.3vmin', color: '#f5eedf' }}>Your Bangkok, connected.</h1>
          <p style={{ margin: '.9vmin 0', color: '#c5d3cf', fontSize: '1.8vmin' }}>Ghoomein · safar karein · plan banayein · share karein</p>
          <span className="film__slug" style={{ color: '#aab9bf' }}>/guide/metro · /guide/areas · /plan-a-trip</span>
        </div>
      </>}
    </motion.section>
  );
}
