import React, { useState } from 'react';
import { Lock, Sparkles, ChevronRight } from 'lucide-react';

export function DistrictStickerBook({ districts, divisions, user, lang, onNavigate }) {
    const [division, setDivision] = useState('all');
    const [filter, setFilter] = useState('all');
    const [showAll, setShowAll] = useState(false);
    const bn = lang === 'bn';
    const tr = (en, bangla) => bn ? bangla : en;
    const name = d => bn ? d.nameBn : d.name;
    const progress = user.districtQuestProgress || {};
    const earned = d => Boolean(progress[d.id]?.completedAt);
    const collected = districts.filter(earned).length;
    const visible = districts.filter(d => (division === 'all' || d.divisionId === division) &&
        (filter === 'all' || (filter === 'collected' ? earned(d) : !earned(d))))
        .sort((a,b) => Number(earned(b)) - Number(earned(a)) || name(a).localeCompare(name(b)));
    const shown = showAll ? visible : visible.slice(0, 12);
    const select = 'rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white';
    return <section id="district-stickers" className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5 scroll-mt-24">
        <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
                <h2 className="text-lg sm:text-xl font-bold flex items-center gap-2"><Sparkles className="size-5 text-[#006A4E]"/>{tr('My District Sticker Book', 'আমার জেলার স্টিকার বই')}</h2>
                <p className="text-xs text-slate-500 mt-1">{tr('Complete each district travel quest to collect its unique sticker.', 'প্রতিটি জেলার ভ্রমণ চ্যালেঞ্জ সম্পন্ন করে বিশেষ স্টিকার সংগ্রহ করুন।')}</p>
            </div>
            <span className="bg-emerald-50 rounded-full px-3 py-1.5 text-xs font-bold text-[#006A4E]">{collected}/{districts.length} {tr('collected', 'সংগৃহীত')}</span>
        </div>
        <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden" role="progressbar" aria-label={tr('Stickers collected','সংগৃহীত স্টিকার')} aria-valuemin={0} aria-valuemax={districts.length || 64} aria-valuenow={collected}>
            <div className="h-full rounded-full bg-[#006A4E]" style={{ width: (districts.length ? collected/districts.length*100 : 0) + '%' }}/>
        </div>
        <div className="flex flex-wrap gap-2">
            <select aria-label={tr('Filter sticker division', 'বিভাগ বাছাই')} className={select} value={division} onChange={e => {setDivision(e.target.value); setShowAll(false);}}>
                <option value="all">{tr('All divisions','সব বিভাগ')}</option>
                {divisions.map(d => <option key={d.id} value={d.id}>{name(d)}</option>)}
            </select>
            <select aria-label={tr('Filter sticker status','স্টিকারের অবস্থা')} className={select} value={filter} onChange={e => {setFilter(e.target.value); setShowAll(false);}}>
                <option value="all">{tr('All stickers','সব স্টিকার')}</option>
                <option value="collected">{tr('Collected','সংগৃহীত')}</option>
                <option value="locked">{tr('Locked','লক করা')}</option>
            </select>
        </div>
        {shown.length === 0 && <p className="text-sm text-slate-500 py-4">{tr('No stickers match this filter.', 'এই ফিল্টারে কোনো স্টিকার নেই।')}</p>}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {shown.map(d => {
                const complete = earned(d);
                const date = progress[d.id]?.completedAt?.slice(0,10);
                const n = progress[d.id]?.completedTaskIds?.length || 0;
                return <button key={d.id} type="button" onClick={() => onNavigate('district', d.id)} className={'text-center border rounded-2xl p-2.5 flex flex-col items-center gap-1 hover:border-[#006A4E] focus-visible:outline-[#006A4E] transition-colors ' + (complete ? 'bg-[#F5FAF5] border-emerald-200' : 'border-slate-100 bg-slate-50')}>
                    <div className="w-full relative">
                        <img src={'/public/images/district-stickers/' + d.id + '.webp'} loading="lazy" alt={name(d) + ' sticker'} className={'w-full aspect-square object-contain ' + (complete ? '' : 'grayscale opacity-45')}/>
                        {!complete && <span className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 grid place-items-center rounded-full bg-slate-900/80 text-white size-8"><Lock className="size-4"/></span>}
                    </div>
                    <span className="text-sm font-bold leading-tight">{name(d)}</span>
                    <span className={'text-[11px] ' + (complete ? 'text-[#006A4E]' : 'text-slate-500')}>{complete ? date : n ? tr(n + '/3 tasks complete', n + '/৩ কাজ সম্পন্ন') : tr('Locked','লক করা')}</span>
                    <span className="text-[11px] font-semibold text-[#006A4E] flex items-center gap-0.5">{complete ? tr('View district','জেলা দেখুন') : tr('Open quest','চ্যালেঞ্জ খুলুন')}<ChevronRight className="size-3"/></span>
                </button>;
            })}
        </div>
        {visible.length > 12 && <button type="button" onClick={() => setShowAll(v => !v)} aria-expanded={showAll} className="text-sm font-semibold text-[#006A4E] rounded-xl border border-emerald-200 py-2.5 px-4">
            {showAll ? tr('Show fewer','কম দেখান') : tr('Show all ' + visible.length + ' stickers','সব ' + visible.length + 'টি স্টিকার দেখান')}
        </button>}
    </section>;
}
