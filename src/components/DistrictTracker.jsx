import React, { useState } from 'react';
import { Check, ChevronDown, ChevronRight, MapPin, Search } from 'lucide-react';

// Use the complete division for progress and the matching districts for the
// filtered list, so a search can never inflate a division's completion rate.
export function groupTrackerDistricts({ districts, divisions, visited, query = '', divisionFilter = 'all', visitFilter = 'all' }) {
    const term = query.trim().toLowerCase();
    return divisions
        .filter(division => divisionFilter === 'all' || division.id === divisionFilter)
        .map(division => {
            const all = districts.filter(d => d.divisionId === division.id);
            const matching = all.filter(d =>
                (visitFilter === 'all' || (visitFilter === 'visited' ? visited.has(d.id) : !visited.has(d.id))) &&
                (!term || d.name.toLowerCase().includes(term) || d.nameBn?.toLowerCase().includes(term))
            ).sort((a, b) => a.name.localeCompare(b.name));
            return { division, total: all.length, visitedCount: all.filter(d => visited.has(d.id)).length, matching };
        })
        .filter(group => group.matching.length > 0);
}

// A filter change remounts this child with matching divisions open. With no
// filters the initial view shows only the eight compact division headers.
export function DivisionTrackerGroups({ groups, visited, lang, onNavigate, initiallyExpanded = false }) {
    const [expanded, setExpanded] = useState(() => new Set(initiallyExpanded ? groups.map(g => g.division.id) : []));
    const t = (en, bn) => lang === 'bn' ? bn : en;
    const name = d => lang === 'bn' ? d.nameBn : d.name;
    const number = n => n.toLocaleString(lang === 'bn' ? 'bn-BD' : 'en-BD');
    const totalMatches = groups.reduce((sum, g) => sum + g.matching.length, 0);
    const allExpanded = groups.length > 0 && groups.every(g => expanded.has(g.division.id));
    function toggle(id) {
        setExpanded(old => {
            const next = new Set(old);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    }
    return <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-slate-500" role="status">{number(totalMatches)} {t('districts', 'জেলা')} · {number(groups.length)} {t('divisions', 'বিভাগ')}</p>
            {groups.length > 0 && <button type="button" onClick={() => setExpanded(allExpanded ? new Set() : new Set(groups.map(g => g.division.id)))} className="text-xs font-semibold text-[#006A4E] px-2 py-1.5 rounded-lg hover:bg-emerald-50 focus-visible:outline-[#006A4E]">
                {allExpanded ? t('Collapse all', 'সব সংকুচিত করুন') : t('Expand all', 'সব প্রসারিত করুন')}
            </button>}
        </div>
        {groups.length === 0 && <p className="rounded-xl bg-slate-50 px-4 py-5 text-center text-sm text-slate-500">{t('No matching districts.', 'কোনো জেলা পাওয়া যায়নি।')}</p>}
        <div className="space-y-2">
            {groups.map(({ division, total, visitedCount, matching }) => {
                const open = expanded.has(division.id);
                const complete = total > 0 && visitedCount === total;
                const percent = total ? Math.round(visitedCount / total * 100) : 0;
                const id = 'tracker-division-' + division.id;
                const divisionLabel = t(name(division) + ' Division', name(division) + ' বিভাগ');
                const progressLabel = t(number(visitedCount) + '/' + number(total) + ' visited', number(visitedCount) + '/' + number(total) + ' ভ্রমণ সম্পন্ন');
                return <article key={division.id} className={'rounded-xl border overflow-hidden transition-colors ' + (open ? 'border-emerald-200 bg-emerald-50/30' : 'border-slate-200 bg-white')}>
                    <h3>
                        <button type="button" aria-expanded={open} aria-controls={id} aria-label={divisionLabel + ', ' + progressLabel} onClick={() => toggle(division.id)} className="w-full grid grid-cols-[auto_minmax(0,1fr)_auto] sm:grid-cols-[auto_minmax(0,1fr)_11rem_auto] items-center gap-x-4 gap-y-2 text-left p-3 sm:p-4 hover:bg-emerald-50/60 focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#006A4E]">
                            <span className={'flex items-center justify-center size-9 shrink-0 rounded-lg ' + (complete ? 'bg-emerald-100 text-[#006A4E]' : 'bg-slate-100 text-slate-500')}>
                                {complete ? <Check className="size-5" aria-hidden="true"/> : <MapPin className="size-5" aria-hidden="true"/>}
                            </span>
                            <span className="min-w-0">
                                <span className="block text-sm font-bold text-slate-900">{divisionLabel}</span>
                                {matching.length !== total && <span className="block text-xs font-normal text-slate-500 mt-0.5">{number(matching.length)} {t('matching districts', 'মিলেছে')}</span>}
                            </span>
                            <span className="flex flex-col gap-1.5 col-start-2 col-span-2 row-start-2 sm:col-start-3 sm:col-span-1 sm:row-start-1">
                                <span className="flex justify-between gap-1 text-xs font-semibold text-[#006A4E] tabular-nums"><span>{progressLabel}</span><span>{number(percent)}%</span></span>
                                <span className="h-2 block rounded-full bg-slate-100 overflow-hidden" aria-hidden="true"><span className="block h-full rounded-full bg-[#006A4E]" style={{ width: percent + '%' }}/></span>
                            </span>
                            <ChevronDown aria-hidden="true" className={'size-5 shrink-0 col-start-3 row-start-1 sm:col-start-4 text-slate-500 transition-transform ' + (open ? 'rotate-180' : '')}/>
                        </button>
                    </h3>
                    <div id={id} hidden={!open}>
                        {open && <div className="border-t border-emerald-100 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2 p-3">
                            {matching.map(d => <button key={d.id} type="button" aria-label={t('Open quest: ', 'চ্যালেঞ্জ খুলুন: ') + name(d) + (visited.has(d.id) ? t(' (visited)', ' (ভ্রমণ সম্পন্ন)') : '')} onClick={() => onNavigate('district', d.id)} className={'text-left flex items-center justify-between gap-2 px-3 py-3 rounded-lg border text-xs font-semibold focus-visible:outline-[#006A4E] ' + (visited.has(d.id) ? 'bg-emerald-100/70 border-emerald-200 text-[#006A4E]' : 'bg-white border-slate-200 text-slate-700 hover:border-emerald-400')}>
                                <span className="break-words min-w-0">{name(d)}</span>
                                {visited.has(d.id) ? <Check className="size-4 shrink-0" aria-hidden="true"/> : <ChevronRight className="size-4 shrink-0 text-slate-400" aria-hidden="true"/>}
                            </button>)}
                        </div>}
                    </div>
                </article>;
            })}
        </div>
    </div>;
}

export function DistrictTracker({ districts, divisions, visited, lang, showTracker, setShowTracker,
    districtQuery, setDistrictQuery, divisionFilter, setDivisionFilter, visitFilter, setVisitFilter, onNavigate }) {
    const t = (en, bn) => lang === 'bn' ? bn : en;
    const name = d => lang === 'bn' ? d.nameBn : d.name;
    const groups = groupTrackerDistricts({ districts, divisions, visited, query: districtQuery, divisionFilter, visitFilter });
    const filterActive = Boolean(districtQuery.trim()) || divisionFilter !== 'all' || visitFilter !== 'all';
    const filterKey = JSON.stringify([districtQuery.trim().toLowerCase(), divisionFilter, visitFilter]);
    return <section id="district-tracker" className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 scroll-mt-24">
        <div className="flex flex-wrap justify-between gap-3 items-center">
            <div>
                <h2 className="text-lg font-bold flex gap-2 items-center"><MapPin className="size-5 text-[#006A4E]"/>{t('District tracker', 'জেলা ট্র্যাকার')}</h2>
                <p className="text-xs text-slate-500 mt-1">{t('Expand a division and open a district quest to complete its checklist.', 'বিভাগ খুলে জেলার চ্যালেঞ্জের তালিকা সম্পন্ন করুন।')}</p>
            </div>
            <button type="button" aria-expanded={showTracker} aria-controls="district-tracker-content" onClick={() => setShowTracker(v => !v)} className="px-3 py-2 rounded-xl border border-[#006A4E]/30 text-[#006A4E] font-semibold text-xs">{showTracker ? t('Hide tracker', 'ট্র্যাকার লুকান') : t('Manage districts', 'জেলা দেখুন')}</button>
        </div>
        <div id="district-tracker-content" hidden={!showTracker}>
            {showTracker && <div className="mt-5 space-y-4">
                <div className="flex flex-wrap gap-2">
                    <div className="relative flex-1 min-w-44">
                        <Search className="absolute left-3 top-2.5 size-4 text-slate-400" aria-hidden="true"/>
                        <input aria-label={t('Search districts', 'জেলা খুঁজুন')} className="w-full rounded-xl border border-slate-200 pl-9 pr-3 py-2 text-sm" value={districtQuery} onChange={e => setDistrictQuery(e.target.value)} placeholder={t('Search districts…', 'জেলা খুঁজুন…')}/>
                    </div>
                    <select aria-label={t('Filter division', 'বিভাগ বাছাই')} value={divisionFilter} onChange={e => setDivisionFilter(e.target.value)} className="rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white">
                        <option value="all">{t('All divisions', 'সব বিভাগ')}</option>{divisions.map(d => <option key={d.id} value={d.id}>{name(d)}</option>)}
                    </select>
                    <select aria-label={t('Filter visit status', 'ভ্রমণের অবস্থা বাছাই')} value={visitFilter} onChange={e => setVisitFilter(e.target.value)} className="rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white">
                        <option value="all">{t('All districts', 'সব জেলা')}</option><option value="visited">{t('Visited', 'ভ্রমণ সম্পন্ন')}</option><option value="remaining">{t('Not visited', 'ভ্রমণ বাকি')}</option>
                    </select>
                </div>
                <DivisionTrackerGroups key={filterKey} groups={groups} visited={visited} lang={lang} onNavigate={onNavigate} initiallyExpanded={filterActive}/>
            </div>}
        </div>
    </section>;
}
