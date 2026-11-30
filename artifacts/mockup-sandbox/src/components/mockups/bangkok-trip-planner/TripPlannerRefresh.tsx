import { useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronDown,
  CircleHelp,
  Clock3,
  Compass,
  Info,
  MapPin,
  Menu,
  Minus,
  Plus,
  TrainFront,
  UserRound,
  X,
} from 'lucide-react';
import brandMark from './bangkok-transit-guide-symbol.png';
import './_group.css';

type Stop = {
  time: string;
  name: string;
  area: string;
  reason: string;
  transport: string;
  icon: 'train' | 'boat' | 'walk';
};

const destinationOptions = ['Old Town & Rattanakosin', 'Chinatown & Talat Noi', 'Chatuchak & Ari', 'Siam & Pathum Wan', 'Riverside & Thonburi'];
const daySets: Stop[][] = [
  [
    { time: '09:00', name: 'Grand Palace', area: 'Rattanakosin', reason: 'A first look at the city’s royal history and intricate temple craft.', transport: 'Take the MRT Blue Line to Sanam Chai, then walk about 12 min.', icon: 'train' },
    { time: '12:00', name: 'Wat Pho', area: 'Tha Tien', reason: 'A quieter pause among shaded courtyards and the Reclining Buddha.', transport: 'Walk 10 min from the Grand Palace; keep water handy in the heat.', icon: 'walk' },
    { time: '15:30', name: 'Tha Tien riverside', area: 'Chao Phraya riverfront', reason: 'A gentle riverfront finish with a view across to Wat Arun.', transport: 'Use the Tha Tien cross-river ferry if continuing to Wat Arun.', icon: 'boat' },
  ],
  [
    { time: '09:30', name: 'Talat Noi lanes', area: 'Talat Noi', reason: 'Old shophouses, small shrines and creative corners reward an unhurried walk.', transport: 'MRT Blue Line to Hua Lamphong, then walk around 12 min.', icon: 'train' },
    { time: '12:30', name: 'Chinatown lunch', area: 'Yaowarat', reason: 'A good neighborhood for sampling classic Bangkok street food.', transport: 'Walk between Talat Noi and Yaowarat; expect busy pavements.', icon: 'walk' },
    { time: '16:00', name: 'Pak Khlong Talat', area: 'Flower Market', reason: 'Colorful flower stalls make a lively late-afternoon stop.', transport: 'MRT to Sanam Chai, then walk about 8 min.', icon: 'train' },
  ],
  [
    { time: '09:00', name: 'Chatuchak Weekend Market', area: 'Chatuchak', reason: 'A sprawling market with crafts, vintage finds and local snacks.', transport: 'BTS to Mo Chit or MRT to Chatuchak Park; check operating days.', icon: 'train' },
    { time: '13:30', name: 'Ari neighborhood', area: 'Phaya Thai', reason: 'A relaxed change of pace with independent cafés and leafy side streets.', transport: 'BTS from Mo Chit to Ari; follow local station signage.', icon: 'train' },
    { time: '16:00', name: 'Siam Square', area: 'Siam', reason: 'Finish near central transit connections, shops and easy dinner options.', transport: 'BTS Sukhumvit Line from Ari to Siam; interchange at Siam station.', icon: 'train' },
  ],
  [
    { time: '09:30', name: 'Jim Thompson House', area: 'Siam', reason: 'A compact introduction to Thai silk, architecture and a lush garden setting.', transport: 'BTS to National Stadium, then walk about 5 min.', icon: 'train' },
    { time: '12:30', name: 'Siam food halls', area: 'Pathum Wan', reason: 'An easy, air-conditioned lunch stop with plenty of choice.', transport: 'Walk between Siam and nearby shopping centers.', icon: 'walk' },
    { time: '15:30', name: 'Lumphini Park', area: 'Silom', reason: 'Open green space for a slower end to a full day in the city.', transport: 'MRT Blue Line to Lumphini, then use the park entrances.', icon: 'train' },
  ],
  [
    { time: '09:00', name: 'Wat Arun', area: 'Thonburi riverbank', reason: 'A memorable riverside temple known for its porcelain-covered central prang.', transport: 'Cross by ferry from Tha Tien; confirm current pier operations.', icon: 'boat' },
    { time: '12:00', name: 'Khlong Bang Luang', area: 'Thonburi', reason: 'Canal-side lanes show a more residential, slower-moving side of Bangkok.', transport: 'Taxi or local boat connections may be needed; allow extra travel time.', icon: 'boat' },
    { time: '16:00', name: 'Riverside sunset', area: 'Chao Phraya', reason: 'Leave space to linger by the water rather than rushing between sights.', transport: 'Return by river ferry where available; check the last departure locally.', icon: 'boat' },
  ],
];

const iconFor = (kind: Stop['icon']) => kind === 'boat' ? <ArrowDownRight size={15} /> : kind === 'walk' ? <MapPin size={15} /> : <TrainFront size={15} />;

export function TripPlannerRefresh() {
  const [origin, setOrigin] = useState('Sukhumvit / Asok');
  const [destinations, setDestinations] = useState<string[]>(['Old Town & Rattanakosin', 'Chinatown & Talat Noi']);
  const [days, setDays] = useState(3);
  const [budget, setBudget] = useState<'careful' | 'balanced' | 'comfort'>('balanced');
  const [pace, setPace] = useState<'gentle' | 'balanced' | 'full'>('balanced');
  const [built, setBuilt] = useState(true);
  const [menuOpen, setMenuOpen] = useState(false);
  const [notice, setNotice] = useState('');

  const activeAreas = useMemo(() => destinations, [destinations]);

  const buildPlan = () => {
    setBuilt(true);
    setNotice('Your route preview has been refreshed. Nothing is saved in this prototype.');
  };

  const addDestination = () => {
    const next = destinationOptions.find((place) => !destinations.includes(place));
    if (next) setDestinations((current) => [...current, next]);
  };

  const editDestination = (index: number, value: string) => {
    setDestinations((current) => current.map((place, placeIndex) => placeIndex === index ? value : place));
    setBuilt(false);
  };

  const itinerary = Array.from({ length: days }, (_, index) => {
    const areaName = activeAreas[index] ?? destinationOptions[index % destinationOptions.length];
    const normalizedArea = areaName.toLowerCase();
    const planIndex = normalizedArea.includes('old town') ? 0
      : normalizedArea.includes('chinatown') || normalizedArea.includes('talat noi') ? 1
      : normalizedArea.includes('chatuchak') || normalizedArea.includes('ari') ? 2
      : normalizedArea.includes('siam') || normalizedArea.includes('pathum') ? 3
      : normalizedArea.includes('riverside') || normalizedArea.includes('thonburi') ? 4
      : index % daySets.length;
    const stops = daySets[planIndex];
    const stopCount = pace === 'gentle' ? 2 : pace === 'full' ? 3 : index === 0 ? 3 : 2;
    return { day: index + 1, areaName, stops: stops.slice(0, stopCount) };
  });

  const budgetCopy = budget === 'careful' ? 'Mostly local transit & casual eats' : budget === 'comfort' ? 'Room for comfort rides & sit-down meals' : 'A mix of transit, local meals & a few treats';

  return (
    <div className="trip-refresh">
      <style>{`
        .trip-refresh {
          --tr-ink: #173a37;
          --tr-ink-soft: #45605d;
          --tr-muted: #73847e;
          --tr-paper: #f5f4ec;
          --tr-white: #fffefa;
          --tr-line: #dce3d8;
          --tr-jade: #187b69;
          --tr-jade-dark: #12594f;
          --tr-saffron: #e4a842;
          --tr-coral: #d9765b;
          min-height: 100dvh;
          background: var(--tr-paper);
          color: var(--tr-ink);
          font-family: 'Plus Jakarta Sans', sans-serif;
          overflow: hidden;
        }
        .trip-refresh * { box-sizing: border-box; }
        .trip-refresh button, .trip-refresh input, .trip-refresh select { font: inherit; }
        .tr-topbar { min-height: 76px; padding: 0 clamp(22px, 6vw, 88px); display:flex; align-items:center; gap:32px; border-bottom:1px solid #e2e5dc; background:rgba(249,248,241,.92); }
        .tr-brand { display:flex; align-items:center; gap:11px; min-width:220px; color:var(--tr-ink); text-decoration:none; }
        .tr-brand img { width:39px; height:39px; object-fit:contain; }
        .tr-brand span { font-size:13px; font-weight:800; letter-spacing:-.035em; line-height:1.15; max-width:110px; }
        .tr-nav { display:flex; align-items:center; gap:clamp(15px,2.5vw,34px); margin:auto; }
        .tr-nav a { color:#62736d; text-decoration:none; font-size:12px; transition:color .2s; }
        .tr-nav a:hover,.tr-nav a.current { color:var(--tr-jade-dark); }
        .tr-account { display:flex; align-items:center; gap:9px; color:#536962; font-size:11px; font-weight:700; white-space:nowrap; }
        .tr-account-mark { width:33px;height:33px;border:1px solid #d8dfd7;border-radius:50%;background:#fffefa;display:grid;place-items:center; }
        .tr-mobile-menu { display:none; border:0; background:transparent; color:var(--tr-ink); }
        .tr-wrap { width:min(1220px, calc(100% - 52px)); margin:0 auto; padding:42px 0 78px; }
        .tr-eyebrow { display:flex; gap:9px; align-items:center; color:var(--tr-jade); font:500 10px 'DM Mono',monospace; letter-spacing:.12em; text-transform:uppercase; }
        .tr-eyebrow:before { content:''; width:24px; height:1px; background:var(--tr-saffron); }
        .tr-hero { display:grid; grid-template-columns:minmax(0,1fr) auto; gap:36px; align-items:end; margin-bottom:28px; }
        .tr-hero h1 { margin:11px 0 10px; max-width:780px; color:var(--tr-ink); font:600 clamp(38px,5.2vw,66px)/1.02 'Lora',serif; letter-spacing:-.052em; }
        .tr-hero p { max-width:620px; margin:0; color:var(--tr-ink-soft); font-size:14px; line-height:1.75; }
        .tr-stamp { width:118px; height:118px; position:relative; border:1px solid #cbd8ce; border-radius:50%; display:flex; flex-direction:column; justify-content:center; align-items:center; color:var(--tr-jade); transform:rotate(8deg); }
        .tr-stamp:before { content:''; position:absolute; inset:7px; border:1px dashed #cbd8ce; border-radius:50%; }
        .tr-stamp strong { z-index:1; font:600 28px/1 'Lora',serif; }
        .tr-stamp span { z-index:1; margin-top:6px; font:500 8px 'DM Mono',monospace; letter-spacing:.13em; text-transform:uppercase; }
        .tr-progress { display:flex; align-items:center; gap:13px; padding:13px 18px; margin-bottom:23px; border:1px solid var(--tr-line); border-radius:12px; background:#eeefe5; }
        .tr-progress-item { display:flex; align-items:center; gap:9px; color:#87928a; font-size:10px; font-weight:700; white-space:nowrap; }
        .tr-progress-item.active { color:var(--tr-jade-dark); }
        .tr-progress-item.done { color:var(--tr-jade); }
        .tr-progress-num { width:24px;height:24px;display:grid;place-items:center;border:1px solid #d1d9cf;border-radius:50%;font:10px 'DM Mono',monospace; }
        .tr-progress-item.active .tr-progress-num { background:var(--tr-jade);border-color:var(--tr-jade);color:#fff; }
        .tr-progress-item.done .tr-progress-num { background:#d9e9dd;border-color:#c0d7c8; }
        .tr-progress-line { height:1px; width:min(90px,10vw); background:#d0d8ce; }
        .tr-columns { display:grid; grid-template-columns:minmax(355px,.82fr) minmax(0,1.3fr); align-items:start; gap:20px; }
        .tr-panel { border:1px solid var(--tr-line); border-radius:17px; background:var(--tr-white); box-shadow:0 12px 32px rgba(34,60,51,.045); }
        .tr-form-panel { padding:22px; }
        .tr-panel-head { display:flex; align-items:flex-start; justify-content:space-between; gap:18px; margin-bottom:22px; }
        .tr-kicker { color:var(--tr-muted); font:500 9px 'DM Mono',monospace; letter-spacing:.12em; text-transform:uppercase; }
        .tr-panel-head h2 { margin:6px 0 0; color:var(--tr-ink); font:600 22px/1.2 'Lora',serif; letter-spacing:-.025em; }
        .tr-field { display:grid; gap:7px; margin-bottom:17px; }
        .tr-field label,.tr-field-label { color:#566b63; font:600 10px 'DM Mono',monospace; letter-spacing:.05em; text-transform:uppercase; }
        .tr-input-wrap { position:relative; }
        .tr-input-wrap svg { position:absolute; left:12px;top:50%; transform:translateY(-50%); color:var(--tr-jade); }
        .tr-input { width:100%;height:43px;padding:0 12px 0 38px;border:1px solid #d6dfd6;border-radius:9px;background:#fffefa;color:var(--tr-ink);font-size:12px;outline:none;transition:border .2s,box-shadow .2s; }
        .tr-input:focus,.tr-select:focus { border-color:var(--tr-jade);box-shadow:0 0 0 3px rgba(24,123,105,.1); }
        .tr-input::placeholder { color:#9ba69f; }
        .tr-destination-title { display:flex;align-items:center;justify-content:space-between;margin-bottom:8px; }
        .tr-row-list { display:grid; gap:8px; }
        .tr-dest-row { display:grid;grid-template-columns:23px minmax(0,1fr) 32px;align-items:center;gap:8px; }
        .tr-dest-index { width:21px;height:21px;display:grid;place-items:center;border-radius:50%;background:#f3e9d4;color:#966e28;font:10px 'DM Mono',monospace; }
        .tr-dest-row .tr-input { padding-left:12px; }
        .tr-icon-button { display:grid;place-items:center;width:32px;height:32px;border:1px solid transparent;border-radius:8px;background:transparent;color:#8c9991;cursor:pointer;transition:background .2s,color .2s; }
        .tr-icon-button:hover { background:#f8e9e3;color:#a84f3d; }
        .tr-add { display:inline-flex;align-items:center;gap:6px;padding:7px 0;border:0;background:none;color:var(--tr-jade);font-size:10px;font-weight:800;cursor:pointer; }
        .tr-add:disabled { opacity:.45;cursor:not-allowed; }
        .tr-form-divider { height:1px;margin:18px 0;background:#e7ebe4; }
        .tr-control-grid { display:grid;grid-template-columns:1fr 1fr;gap:14px; }
        .tr-select { width:100%;height:42px;padding:0 11px;border:1px solid #d6dfd6;border-radius:9px;background:#fffefa;color:var(--tr-ink);font-size:11px;outline:none; }
        .tr-budget { display:grid;grid-template-columns:repeat(3,1fr);gap:5px;padding:4px;border:1px solid #dce3d8;border-radius:10px;background:#f7f7f0; }
        .tr-budget button { min-height:36px;border:0;border-radius:7px;background:transparent;color:#65766f;font-size:9px;font-weight:700;cursor:pointer; }
        .tr-budget button.selected { background:var(--tr-jade);color:#fff;box-shadow:0 3px 8px rgba(24,123,105,.16); }
        .tr-budget-caption { min-height:29px;margin:7px 0 0;color:#809087;font-size:9px;line-height:1.5; }
        .tr-button-primary { width:100%;min-height:46px;display:flex;align-items:center;justify-content:center;gap:10px;margin-top:18px;border:1px solid var(--tr-jade);border-radius:9px;background:var(--tr-jade);color:#fff;font-size:12px;font-weight:800;cursor:pointer;transition:background .2s,transform .2s; }
        .tr-button-primary:hover { background:var(--tr-jade-dark);transform:translateY(-1px); }
        .tr-footnote { display:flex;gap:8px;align-items:flex-start;margin:12px 0 0;color:#87948d;font-size:9px;line-height:1.55; }
        .tr-footnote svg { flex:none;color:#c18d38; }
        .tr-preview { overflow:hidden; }
        .tr-preview-top { position:relative;display:flex;justify-content:space-between;align-items:flex-start;gap:22px;overflow:hidden;padding:22px 24px 20px;background:#e5eee5; }
        .tr-preview-top:after { content:'';position:absolute;right:-26px;top:-88px;width:230px;height:230px;border:1px solid rgba(24,123,105,.13);border-radius:50%;box-shadow:0 0 0 24px rgba(24,123,105,.035),0 0 0 53px rgba(24,123,105,.025); }
        .tr-preview-title { position:relative;z-index:1; }
        .tr-preview-title h2 { margin:7px 0 6px;color:var(--tr-ink);font:600 27px/1.13 'Lora',serif;letter-spacing:-.04em; }
        .tr-preview-title p { margin:0;color:#526c61;font-size:10px;line-height:1.6; }
        .tr-route-badge { position:relative;z-index:1;display:flex;align-items:center;gap:7px;padding:8px 10px;border:1px solid #ccdacc;border-radius:999px;background:rgba(255,254,250,.75);color:var(--tr-jade-dark);font:500 9px 'DM Mono',monospace;white-space:nowrap; }
        .tr-preview-body { padding:19px 22px 22px; }
        .tr-plan-meta { display:flex;gap:16px;align-items:center;flex-wrap:wrap;margin-bottom:18px;color:#77867f;font-size:9px; }
        .tr-plan-meta span { display:inline-flex;align-items:center;gap:5px; }
        .tr-plan-meta svg { color:var(--tr-jade); }
        .tr-day-list { display:grid;gap:11px; }
        .tr-day { display:grid;grid-template-columns:83px minmax(0,1fr);gap:13px; }
        .tr-day-label { border-right:1px solid #e4e9e2;padding:3px 13px 0 0; }
        .tr-day-label span { display:block;color:var(--tr-muted);font:500 8px 'DM Mono',monospace;letter-spacing:.08em;text-transform:uppercase; }
        .tr-day-label strong { display:block;margin-top:5px;color:var(--tr-ink);font:600 13px 'Lora',serif; }
        .tr-day-label small { display:block;margin-top:4px;color:#8a9890;font-size:8px;line-height:1.4; }
        .tr-stop-list { display:grid;gap:7px; }
        .tr-stop { display:grid;grid-template-columns:53px minmax(0,1fr);gap:10px;padding:0 0 8px;border-bottom:1px solid #edf0e9; }
        .tr-stop:last-child { padding-bottom:3px;border-bottom:0; }
        .tr-stop-time { padding-top:2px;color:#8a9690;font:500 9px 'DM Mono',monospace; }
        .tr-stop-main { min-width:0; }
        .tr-stop-name { display:flex;align-items:baseline;gap:7px;flex-wrap:wrap; }
        .tr-stop-name strong { color:var(--tr-ink);font-size:11px;font-weight:800; }
        .tr-stop-name span { color:#86948d;font-size:9px; }
        .tr-stop-reason { margin:3px 0 4px;color:#6b7e75;font-size:9px;line-height:1.5; }
        .tr-transport { display:flex;gap:6px;align-items:flex-start;color:#477266;font-size:8px;line-height:1.5; }
        .tr-transport svg { flex:none;margin-top:1px;color:var(--tr-jade); }
        .tr-preview-note { display:flex;gap:9px;align-items:flex-start;margin-top:17px;padding:11px 12px;border:1px solid #eadcb9;border-radius:9px;background:#fbf5e5;color:#806e48;font-size:9px;line-height:1.55; }
        .tr-preview-note svg { flex:none;margin-top:1px;color:#ba8c36; }
        .tr-preview-note strong { color:#66542f; }
        .tr-below { display:grid;grid-template-columns:1fr auto;align-items:center;gap:20px;margin-top:20px;padding:15px 18px;border:1px solid #dce3d8;border-radius:13px;background:#eef0e6; }
        .tr-below-copy { display:flex;align-items:flex-start;gap:10px; }
        .tr-below-copy svg { flex:none;margin-top:2px;color:var(--tr-jade); }
        .tr-below-copy strong { display:block;color:var(--tr-ink);font-size:10px; }
        .tr-below-copy p { margin:3px 0 0;color:#718078;font-size:9px;line-height:1.5; }
        .tr-signin { display:flex;align-items:center;gap:8px;padding:10px 13px;border:1px solid #cbd8cc;border-radius:8px;background:#fffefa;color:var(--tr-jade-dark);font-size:10px;font-weight:800;white-space:nowrap;cursor:pointer; }
        .tr-signin:hover { border-color:var(--tr-jade); }
        .tr-secondary-actions { display:flex;gap:11px;align-items:center;margin-top:14px; }
        .tr-blank { display:inline-flex;align-items:center;gap:7px;padding:5px 0;border:0;background:none;color:#697b73;font-size:10px;font-weight:700;cursor:pointer; }
        .tr-blank:hover { color:var(--tr-jade-dark); }
        .tr-local-message { color:#8b7164;font-size:9px; }
        .tr-footer { display:flex;justify-content:space-between;align-items:center;gap:20px;padding:20px clamp(22px,6vw,88px);border-top:1px solid #e0e4db;color:#74827b;font-size:9px; }
        .tr-footer strong { color:#45645a;font-size:10px; }
        .tr-footer-right { display:flex;gap:17px;align-items:center; }
        .tr-footer a { color:#6b7b73;text-decoration:none; }
        .tr-footer a:hover { color:var(--tr-jade); }
        .tr-refresh :is(button,a,input,select):focus-visible { outline:3px solid rgba(24,123,105,.48);outline-offset:3px; }
        @keyframes tr-rise { from { opacity:0;transform:translateY(9px); } to { opacity:1;transform:translateY(0); } }
        .tr-hero,.tr-progress,.tr-columns,.tr-below { animation:tr-rise .5s both; }
        .tr-progress { animation-delay:.06s; }.tr-columns { animation-delay:.12s; }.tr-below { animation-delay:.18s; }
        @media(max-width:900px) {
          .tr-topbar { gap:18px; }.tr-brand { min-width:180px; }.tr-nav { gap:14px; }.tr-nav a { font-size:10px; }
          .tr-columns { grid-template-columns:minmax(300px,.9fr) minmax(0,1.1fr);gap:13px; }
          .tr-form-panel { padding:17px; }.tr-preview-top { padding:19px; }.tr-preview-body { padding:16px; }
          .tr-day { grid-template-columns:71px minmax(0,1fr);gap:10px; }
        }
        @media(max-width:720px) {
          .tr-topbar { min-height:64px;padding:0 17px;justify-content:space-between; }
          .tr-brand { min-width:0; }.tr-brand img { width:34px;height:34px; }.tr-brand span { font-size:12px;max-width:none; }
          .tr-mobile-menu { display:grid;place-items:center;width:38px;height:38px;cursor:pointer; }
          .tr-nav { display:none;position:absolute;z-index:5;top:59px;left:12px;right:12px;align-items:stretch;flex-direction:column;gap:0;padding:8px;border:1px solid var(--tr-line);border-radius:12px;background:var(--tr-white);box-shadow:0 15px 35px rgba(34,60,51,.12); }
          .tr-nav.open { display:flex; }.tr-nav a { padding:12px;font-size:12px;border-bottom:1px solid #edf0e9; }.tr-nav a:last-child { border:0; }
          .tr-account { margin-left:auto;font-size:0; }.tr-account-mark { width:31px;height:31px; }
          .tr-wrap { width:calc(100% - 30px);padding:29px 0 52px; }
          .tr-hero { grid-template-columns:1fr;gap:15px;margin-bottom:23px; }.tr-hero h1 { font-size:clamp(39px,10vw,56px); }.tr-hero p { font-size:13px; }
          .tr-stamp { display:none; }
          .tr-progress { gap:7px;padding:10px;justify-content:space-between; }.tr-progress-item { gap:6px;font-size:0; }.tr-progress-num { width:23px;height:23px; }.tr-progress-line { width:auto;flex:1; }
          .tr-columns { grid-template-columns:1fr; }.tr-form-panel { padding:19px; }.tr-preview-top { padding:21px; }
          .tr-below { grid-template-columns:1fr; }.tr-signin { width:100%;justify-content:center; }.tr-secondary-actions { flex-wrap:wrap; }
          .tr-footer { align-items:flex-start;flex-direction:column;padding:18px 20px; }.tr-footer-right { flex-wrap:wrap;gap:10px 16px; }
        }
        @media(max-width:420px) {
          .tr-control-grid { gap:9px; }.tr-form-panel { padding:15px; }.tr-preview-title h2 { font-size:23px; }.tr-route-badge { font-size:0;padding:8px; }
          .tr-day { grid-template-columns:60px minmax(0,1fr);gap:8px; }.tr-stop { grid-template-columns:43px minmax(0,1fr);gap:6px; }
          .tr-stop-name { gap:4px; }.tr-stop-name strong { font-size:10px; }.tr-stop-reason { font-size:8px; }
        }
      `}</style>

      <header className="tr-topbar">
        <a className="tr-brand" href="#top" onClick={(event) => event.preventDefault()} aria-label="Bangkok Transit Guide home">
          <img src={brandMark} alt="" />
          <span>Bangkok<br />Transit Guide</span>
        </a>
        <nav className={`tr-nav${menuOpen ? ' open' : ''}`} aria-label="Main navigation">
          {['Map', 'Hotels', 'Eat', 'Metro', 'Markets', 'Attractions', 'Plan a trip'].map((item) => (
            <a key={item} href="#planner" className={item === 'Plan a trip' ? 'current' : ''} onClick={(event) => event.preventDefault()}>{item}</a>
          ))}
        </nav>
        <div className="tr-account"><span className="tr-account-mark"><UserRound size={16} /></span><span>Traveler access</span></div>
        <button className="tr-mobile-menu" type="button" onClick={() => setMenuOpen((open) => !open)} aria-label={menuOpen ? 'Close navigation' : 'Open navigation'} aria-expanded={menuOpen}>
          {menuOpen ? <X size={20} /> : <Menu size={20} />}
        </button>
      </header>

      <main className="tr-wrap" id="top">
        <section className="tr-hero">
          <div>
            <div className="tr-eyebrow">Your city, one clear day at a time</div>
            <h1>Make Bangkok<br />feel within reach.</h1>
            <p>Start with where you are and what you want to see. We’ll shape it into a practical neighborhood route you can adjust as you go.</p>
          </div>
          <div className="tr-stamp" aria-label="Bangkok guide"><strong>13°</strong><span>Bangkok guide</span></div>
        </section>

        <div className="tr-progress" aria-label="Trip planning progress">
          <div className="tr-progress-item done"><span className="tr-progress-num"><Check size={12} /></span>Set your route</div>
          <span className="tr-progress-line" />
          <div className="tr-progress-item active"><span className="tr-progress-num">02</span>Shape your days</div>
          <span className="tr-progress-line" />
          <div className="tr-progress-item"><span className="tr-progress-num">03</span>Review your plan</div>
        </div>

        <div className="tr-columns" id="planner">
          <section className="tr-panel tr-form-panel" aria-labelledby="route-title">
            <div className="tr-panel-head">
              <div><div className="tr-kicker">Trip setup · local preview</div><h2 id="route-title">Where are you headed?</h2></div>
              <Compass size={21} color="#187b69" strokeWidth={1.6} />
            </div>

            <div className="tr-field">
              <label htmlFor="trip-origin">Starting from</label>
              <div className="tr-input-wrap"><MapPin size={16} /><input id="trip-origin" className="tr-input" value={origin} onChange={(event) => { setOrigin(event.target.value); setBuilt(false); }} placeholder="Hotel, station or neighborhood" /></div>
            </div>

            <div className="tr-destination-title">
              <span className="tr-field-label">Places you want to see</span>
              <button className="tr-add" type="button" onClick={addDestination} disabled={destinations.length >= 5}><Plus size={14} />Add area</button>
            </div>
            <div className="tr-row-list">
              {destinations.map((destination, index) => (
                <div className="tr-dest-row" key={index}>
                  <span className="tr-dest-index">{String(index + 1).padStart(2, '0')}</span>
                  <input className="tr-input" aria-label={`Destination ${index + 1}`} list="bangkok-areas" value={destination} onChange={(event) => editDestination(index, event.target.value)} />
                  <button className="tr-icon-button" type="button" aria-label={`Remove destination ${index + 1}`} onClick={() => { setDestinations((current) => current.filter((_, placeIndex) => placeIndex !== index)); setBuilt(false); }}><Minus size={16} /></button>
                </div>
              ))}
              {destinations.length === 0 && <p className="tr-footnote"><Info size={13} />Add an area to guide your suggested stops.</p>}
            </div>
            <datalist id="bangkok-areas">{destinationOptions.map((place) => <option key={place} value={place} />)}</datalist>

            <div className="tr-form-divider" />
            <div className="tr-control-grid">
              <div className="tr-field">
                <label htmlFor="trip-days">How many days?</label>
                <select className="tr-select" id="trip-days" value={days} onChange={(event) => { setDays(Number(event.target.value)); setBuilt(false); }}>
                  {Array.from({ length: 14 }, (_, index) => index + 1).map((number) => <option key={number} value={number}>{number} {number === 1 ? 'day' : 'days'}</option>)}
                </select>
              </div>
              <div className="tr-field">
                <label htmlFor="trip-style">Your pace</label>
                <select className="tr-select" id="trip-style" value={pace} onChange={(event) => { setPace(event.target.value as 'gentle' | 'balanced' | 'full'); setBuilt(false); }}>
                  <option value="gentle">Take it slow</option><option value="balanced">A bit of both</option><option value="full">See more each day</option>
                </select>
              </div>
            </div>
            <div className="tr-field" style={{ marginBottom: 0 }}>
              <span className="tr-field-label">Budget feel</span>
              <div className="tr-budget" role="group" aria-label="Budget feel">
                <button type="button" className={budget === 'careful' ? 'selected' : ''} aria-pressed={budget === 'careful'} onClick={() => { setBudget('careful'); setBuilt(false); }}>Careful</button>
                <button type="button" className={budget === 'balanced' ? 'selected' : ''} aria-pressed={budget === 'balanced'} onClick={() => { setBudget('balanced'); setBuilt(false); }}>Balanced</button>
                <button type="button" className={budget === 'comfort' ? 'selected' : ''} aria-pressed={budget === 'comfort'} onClick={() => { setBudget('comfort'); setBuilt(false); }}>Comfort</button>
              </div>
              <p className="tr-budget-caption">{budgetCopy}</p>
            </div>
            <button className="tr-button-primary" type="button" onClick={buildPlan}>{built ? 'Refresh this route' : 'Build my route'}<ArrowRight size={16} /></button>
            <p className="tr-footnote"><CircleHelp size={13} />A flexible first draft, built to be changed. No trip is saved here.</p>
          </section>

          <section className="tr-panel tr-preview" aria-labelledby="preview-title">
            <div className="tr-preview-top">
              <div className="tr-preview-title">
                <div className="tr-kicker">Your draft · ready to explore</div>
                <h2 id="preview-title">{days} days, thoughtfully<br className="tr-desktop-break" /> around Bangkok.</h2>
                <p>Neighborhoods grouped to keep your day moving without rushing.</p>
              </div>
              <span className="tr-route-badge"><Check size={13} />Locally informed route</span>
            </div>
            <div className="tr-preview-body">
              <div className="tr-plan-meta">
                <span><MapPin size={13} />From {origin.trim() || 'your starting point'}</span>
                <span><Clock3 size={13} />{budgetCopy}</span>
              </div>
              <div className="tr-day-list">
                {itinerary.map(({ day, areaName, stops }) => (
                  <article className="tr-day" key={day}>
                    <div className="tr-day-label"><span>Day {String(day).padStart(2, '0')}</span><strong>{day <= 3 ? ['Old Town', 'Chinatown', 'North & Siam'][day - 1] : ['Riverside', 'Local life', 'Central Bangkok', 'Slow morning'][day % 4]}</strong><small>{areaName}</small></div>
                    <div className="tr-stop-list">
                      {stops.slice(0, day === 1 ? 3 : 2).map((stop) => (
                        <div className="tr-stop" key={`${day}-${stop.name}`}>
                          <div className="tr-stop-time">{stop.time}</div>
                          <div className="tr-stop-main">
                            <div className="tr-stop-name"><strong>{stop.name}</strong><span>{stop.area}</span></div>
                            <p className="tr-stop-reason">{stop.reason}</p>
                            <div className="tr-transport">{iconFor(stop.icon)}<span>{stop.transport}</span></div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </article>
                ))}
              </div>
              <div className="tr-preview-note"><Info size={15} /><span><strong>Not live-verified:</strong> fares, ticket prices, opening hours and schedules can change. Confirm details with operators and venues before you travel.</span></div>
            </div>
          </section>
        </div>

        <section className="tr-below" aria-label="Saving and blank trip options">
          <div className="tr-below-copy"><Check size={16} /><div><strong>Your plan stays flexible.</strong><p>Preview the route here. Sign-in is required on the guide to save or manage a real trip.</p></div></div>
          <button className="tr-signin" type="button" onClick={() => setNotice('Sign-in is part of the Bangkok Transit Guide. This visual prototype does not open an account flow.')}>Sign in to save a trip<UserRound size={14} /></button>
        </section>
        <div className="tr-secondary-actions">
          <button className="tr-blank" type="button" onClick={() => setNotice('A blank itinerary is created after signing in on Bangkok Transit Guide. No trip was created in this preview.')}>Start with a blank trip<ArrowUpRight size={13} /></button>
          {notice && <span className="tr-local-message" role="status">{notice}</span>}
        </div>
      </main>

      <footer className="tr-footer">
        <strong>Bangkok Transit Guide</strong>
        <span>Practical neighborhood guidance, made easier to follow.</span>
        <div className="tr-footer-right"><a href="#planner" onClick={(event) => event.preventDefault()}>Explore the guide</a><span>·</span><a href="#planner" onClick={(event) => event.preventDefault()}>Transit notes</a><ChevronDown size={12} /></div>
      </footer>
    </div>
  );
}
