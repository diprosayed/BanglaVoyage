import React, { useEffect, useState } from 'react';
import { CalendarDays, CloudSun, CloudRain, CloudLightning, Cloud, Sun, Waves, Wind, Droplets, ShieldAlert, RefreshCw, ExternalLink } from 'lucide-react';
import { EmergencyContacts } from './EmergencyContacts.jsx';

const fallbackSources = [
    { kind: 'weather', name: 'Bangladesh Meteorological Department', url: 'https://www.bmd.gov.bd/' },
    { kind: 'flood', name: 'Flood Forecasting and Warning Centre', url: 'https://www.ffwc.gov.bd/' },
    { kind: 'marine', name: 'Bangladesh Inland Water Transport Authority', url: 'https://biwta.gov.bd/' },
];
const sourceLabels = {
    weather: ['Cyclone & weather bulletins', 'ঘূর্ণিঝড় ও আবহাওয়ার সতর্কতা'],
    flood: ['Flood forecasts & warnings', 'বন্যার পূর্বাভাস ও সতর্কতা'],
    marine: ['Waterway & navigation notices', 'নৌপথের সতর্কতা'],
};
const cautionLabels = {
    rain: ['Heavy rain forecast; check local flood and road conditions.', 'ভারী বৃষ্টির পূর্বাভাস; বন্যা ও সড়কের অবস্থা যাচাই করুন।'],
    wind: ['Strong wind gusts forecast; check official weather warnings.', 'প্রবল বাতাসের পূর্বাভাস; সরকারি আবহাওয়া সতর্কতা দেখুন।'],
    thunder: ['Thunderstorms forecast; avoid exposed outdoor activities.', 'বজ্রঝড়ের পূর্বাভাস; খোলা স্থানে কার্যক্রম এড়িয়ে চলুন।'],
    waves: ['Elevated offshore waves forecast; check maritime notices and local guidance.', 'সমুদ্রে উঁচু ঢেউয়ের পূর্বাভাস; নৌ সতর্কতা ও স্থানীয় নির্দেশনা দেখুন।'],
};
function describe(code, bn) {
    if (code === 0) return [Sun, bn ? 'পরিষ্কার' : 'Clear'];
    if ([1, 2].includes(code)) return [CloudSun, bn ? 'আংশিক মেঘলা' : 'Partly cloudy'];
    if (code === 3) return [Cloud, bn ? 'মেঘলা' : 'Cloudy'];
    if ([45, 48].includes(code)) return [Cloud, bn ? 'কুয়াশা' : 'Fog'];
    if ([95, 96, 99].includes(code)) return [CloudLightning, bn ? 'বজ্রঝড়' : 'Thunderstorm'];
    if ([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return [CloudRain, bn ? 'বৃষ্টি' : 'Rain'];
    return [Cloud, bn ? 'অজানা' : 'Unknown'];
}
const measure = (value, unit = '') => Number.isFinite(value) ? Math.round(value * 10) / 10 + unit : '—';
const formatDate = (date, lang) => new Intl.DateTimeFormat(lang === 'bn' ? 'bn-BD' : 'en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Asia/Dhaka' }).format(new Date(date + 'T12:00:00+06:00'));

export function LiveConditions({ record, district = record, type = 'districts', lang = 'en' }) {
    const [state, setState] = useState({ key: '', data: null, loading: true });
    const [attempt, setAttempt] = useState(0);
    const key = type + '/' + record.id;
    useEffect(() => {
        const controller = new AbortController();
        setState({ key, data: null, loading: true });
        fetch('/api/' + type + '/' + encodeURIComponent(record.id) + '/conditions', { signal: controller.signal })
            .then(response => {
                if (!response.ok) throw Error('Conditions unavailable');
                return response.json();
            })
            .then(data => { if (!controller.signal.aborted) setState({ key, data, loading: false }); })
            .catch(() => { if (!controller.signal.aborted) setState({ key, data: null, loading: false }); });
        return () => controller.abort();
    }, [key, attempt, record.id, type]);
    const data = state.key === key ? state.data : null;
    const loading = state.key !== key || state.loading;
    return <ConditionsPanel data={data} loading={loading} record={record} district={district} lang={lang} onRetry={() => setAttempt(n => n + 1)}/>;
}

// Separate view for testing loading, forecast, and failure states.
export function ConditionsPanel({ data, loading, record, district, lang = 'en', onRetry }) {
    const bn = lang === 'bn';
    const weather = data?.weather;
    const current = weather?.current;
    const [WeatherIcon, weatherText] = describe(current?.code, bn);
    return <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-7 space-y-5" aria-label={bn ? 'আবহাওয়া ও নিরাপত্তা' : 'Live conditions and safety'}>
        <div className="flex items-start justify-between gap-3">
            <div><h2 className="text-xl font-bold text-slate-900 flex items-center gap-2"><CloudSun className="w-6 h-6 text-[#006A4E]"/>{bn ? 'আবহাওয়া ও নিরাপত্তা' : 'Live conditions & safety'}</h2>
                <p className="text-xs text-slate-500 mt-1">{bn ? 'যাওয়ার আগে বর্তমান পরিস্থিতি দেখে নিন।' : 'Know before you go.'}</p></div>
            <button type="button" disabled={loading} onClick={onRetry} className="flex items-center gap-1.5 border border-slate-200 rounded-lg px-3 py-2 text-xs font-semibold disabled:opacity-50"><RefreshCw className="w-4 h-4"/>{bn ? 'আপডেট' : 'Refresh'}</button>
        </div>
        <div role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
            <div className="font-semibold flex items-center gap-2"><ShieldAlert className="w-5 h-5 shrink-0"/>{bn ? 'সরকারি সতর্কতা যাচাই করা হয়নি' : 'Official alert status not automatically verified'}</div>
            <p className="mt-1 text-xs leading-relaxed">{bn ? 'এটি নিরাপদ থাকার নিশ্চয়তা নয়। বন্যা, ঘূর্ণিঝড় ও জোয়ার-ভাটার জন্য সরকারি বিজ্ঞপ্তি দেখুন।' : 'This does not mean conditions are safe. Check official flood, cyclone and tide notices before travel.'}</p>
            {!!data?.cautions?.length && <ul className="mt-3 space-y-1 border-t border-amber-200 pt-3 list-disc pl-4">
                {data.cautions.map(c => <li key={c.kind + c.date}><span className="font-semibold">{formatDate(c.date, lang)}:</span> {cautionLabels[c.kind]?.[bn ? 1 : 0]}</li>)}
            </ul>}
            {!!data?.cautions?.length && <p className="text-xs mt-2">{bn ? 'মডেলভিত্তিক পরামর্শ, সরকারি সতর্কতা নয়।' : 'Forecast-based planning cautions, not official warnings.'}</p>}
        </div>
        <div className="flex items-start gap-3 bg-emerald-50 rounded-xl p-4">
            <CalendarDays className="w-5 h-5 text-[#006A4E] shrink-0 mt-0.5"/>
            <div><div className="text-xs font-semibold text-[#006A4E]">{bn ? 'ভ্রমণের সেরা সময়' : 'Best season to visit'}</div><p className="font-semibold text-slate-900">{data?.bestTime || record.bestTime || (bn ? 'তথ্য নেই' : 'Not listed')}</p></div>
        </div>
        {loading ? <p role="status" className="rounded-xl bg-slate-50 p-4 text-sm text-slate-600">{bn ? 'আবহাওয়ার পূর্বাভাস লোড হচ্ছে…' : 'Loading weather forecast…'}</p> : !current ? <p role="status" className="rounded-xl bg-slate-50 p-4 text-sm text-slate-600">{bn ? 'আবহাওয়ার তথ্য এখন পাওয়া যাচ্ছে না। সরকারি উৎস দেখুন বা আবার চেষ্টা করুন।' : 'Weather forecast is unavailable right now. Check the official sources below or try again.'}</p> :
        <div className="space-y-3">
            <div className="rounded-xl border border-slate-200 p-4 flex gap-4 flex-wrap items-center justify-between">
                <div className="flex items-center gap-4"><WeatherIcon className="w-12 h-12 text-amber-600"/><div><div className="text-xs text-slate-500">{bn ? 'বর্তমান মডেল পূর্বাভাস' : 'Current model conditions'}</div><div className="text-3xl font-bold text-slate-900">{measure(current.temp, '°C')}</div><p className="text-sm text-slate-600">{weatherText}</p></div></div>
                <div className="text-sm text-slate-700 space-y-1"><p>{bn ? 'অনুভূত তাপমাত্রা' : 'Feels like'}: {measure(current.feelsLike, '°C')}</p><p className="flex items-center gap-1"><Droplets className="w-4 h-4 text-sky-600"/>{bn ? 'আর্দ্রতা' : 'Humidity'}: {measure(current.humidity, '%')}</p><p className="flex items-center gap-1"><Wind className="w-4 h-4"/>{bn ? 'বাতাস' : 'Wind'}: {measure(current.windKmh, ' km/h')}</p></div>
            </div>
            <h3 className="font-semibold text-sm">{bn ? '৫ দিনের পূর্বাভাস' : '5-day forecast'}</h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
                {weather.days.map(day => { const [Icon, description] = describe(day.code, bn); return <div key={day.date} className="rounded-xl border border-slate-200 p-3 text-sm space-y-1">
                    <div className="font-semibold text-slate-700">{formatDate(day.date, lang)}</div><Icon className="w-7 h-7 text-amber-600"/><div className="text-xs text-slate-600">{description}</div><p className="font-bold">{measure(day.high, '°')} / <span className="font-normal text-slate-500">{measure(day.low, '°')}</span></p><p className="text-xs text-sky-800">{bn ? 'বৃষ্টির সম্ভাবনা' : 'Rain chance'}: {measure(day.rainChance, '%')}</p><p className="text-xs text-slate-600">{bn ? 'দমকা বাতাস' : 'Gusts'}: {measure(day.gustKmh, ' km/h')}</p>
                </div>; })}
            </div>
        </div>}
        {data?.marineApplicable && <div className="space-y-2">
            <h3 className="font-bold text-slate-900 flex gap-2 items-center"><Waves className="w-5 h-5 text-sky-600"/>{bn ? 'সামুদ্রিক পূর্বাভাস' : 'Coastal marine forecast'}</h3>
            {data.marine?.length ? <div className="grid sm:grid-cols-3 gap-2">{data.marine.map(day => <div key={day.date} className="p-3 rounded-xl border border-slate-200 text-sm"><p className="font-semibold">{formatDate(day.date, lang)}</p><p>{bn ? 'সমুদ্রপৃষ্ঠের মডেল পরিসর' : 'Modeled sea level range'}: {measure(day.minSeaM, ' m')} – {measure(day.maxSeaM, ' m')}</p><p>{bn ? 'সর্বোচ্চ ঢেউ' : 'Max wave'}: {measure(day.maxWaveM, ' m')}</p></div>)}</div> : <p className="text-sm text-slate-600">{bn ? 'সামুদ্রিক পূর্বাভাস পাওয়া যায়নি।' : 'Marine forecast unavailable.'}</p>}
            <p className="text-xs text-slate-500">{bn ? 'এটি স্থানীয় জোয়ার-ভাটার সময়সূচি নয়; নৌযাত্রার জন্য ব্যবহার করবেন না।' : 'Offshore model estimates, relative to mean sea level (MSL). Not a local tide table; do not use for navigation.'}</p>
        </div>}
        <div className="space-y-2">
            <h3 className="font-semibold text-sm">{bn ? 'সরকারি সতর্কতার উৎস' : 'Official warning sources'}</h3>
            <div className="grid sm:grid-cols-3 gap-2">{(data?.warningSources || fallbackSources).map(source => <a key={source.kind} href={source.url} target="_blank" rel="noreferrer" className="rounded-xl border border-slate-200 p-3 hover:border-[#006A4E] text-sm">
                <span className="flex items-center justify-between gap-2 font-semibold text-[#006A4E]">{sourceLabels[source.kind]?.[bn ? 1 : 0]}<ExternalLink className="w-3 h-3 shrink-0"/></span><span className="text-xs text-slate-500 block mt-1">{source.name}</span>
            </a>)}</div>
        </div>
        <EmergencyContacts district={district} lang={lang}/>
        {data?.fetchedAt && current && <p className="text-xs text-slate-500">{bn ? 'উৎস:' : 'Source:'} <a className="underline" href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a> · {bn ? 'তথ্য সংগ্রহ:' : 'Retrieved:'} {new Date(data.fetchedAt).toLocaleString(bn ? 'bn-BD' : 'en-GB', { timeZone: 'Asia/Dhaka' })} (BDT). {bn ? 'এটি মডেল পূর্বাভাস।' : 'Model estimates, not on-site observations.'}</p>}
    </section>;
}
