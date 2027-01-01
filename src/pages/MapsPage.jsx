import React, { useState, useMemo } from 'react';
import { Download, Check, ShieldAlert } from 'lucide-react';
import { EmergencyContacts } from '../components/EmergencyContacts.jsx';
import { BdDistrictMap } from '../components/landing/BdDistrictMap.jsx';
import { calculateTravelStats } from '../utils/tripOptimizer.js';
export const MapsPage = ({ lang, divisions, districts, destinations, user, onNavigate, }) => {
    const [tab, setTab] = useState('explore_map');
    const [selectedDiv, setSelectedDiv] = useState('all');
    const [emergencyDistrictId, setEmergencyDistrictId] = useState('');
    const emergencyDistrict = districts.find(d => d.id === emergencyDistrictId);
    const [selectedCat, setSelectedCat] = useState('All');
    const filteredDestinations = useMemo(() => {
        return destinations.filter((d) => {
            if (selectedDiv !== 'all' && d.divisionId !== selectedDiv)
                return false;
            if (selectedCat !== 'All' && d.category !== selectedCat)
                return false;
            return true;
        });
    }, [destinations, selectedDiv, selectedCat]);
    const visitedDistrictIds = user?.visitedDistrictIds || [];
    const bdStats = useMemo(() => calculateTravelStats(visitedDistrictIds, districts), [visitedDistrictIds, districts]);
    const downloadMapSummaryPng = () => {
        const canvas = document.createElement('canvas');
        canvas.width = 900;
        canvas.height = 480;
        const ctx = canvas.getContext('2d');
        if (!ctx)
            return;
        ctx.fillStyle = '#006A4E';
        ctx.fillRect(0, 0, 900, 480);
        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 36px sans-serif';
        ctx.fillText('BanglaVoyage — My Travel Map', 48, 76);
        ctx.font = '22px sans-serif';
        ctx.fillStyle = '#D1FAE5';
        ctx.fillText(`Traveler: ${user?.name || 'Guest Explorer'}`, 48, 124);
        ctx.font = 'bold 48px monospace';
        ctx.fillStyle = '#FFFFFF';
        ctx.fillText(`${bdStats.visitedCount} / ${bdStats.totalCount} Districts (${bdStats.percentage}%)`, 48, 210);
        ctx.font = '24px sans-serif';
        ctx.fillText(`Divisions Completed: ${bdStats.divisionsCompleted} / ${bdStats.totalDivisions}`, 48, 265);
        ctx.fillText(`Districts remaining: ${bdStats.totalCount - bdStats.visitedCount}`, 48, 310);
        ctx.fillStyle = '#F42A41';
        ctx.beginPath();
        ctx.arc(780, 240, 70, 0, Math.PI * 2);
        ctx.fill();
        const link = document.createElement('a');
        link.download = 'banglavoyage-travel-map.png';
        link.href = canvas.toDataURL('image/png');
        link.click();
    };
    return (<div className="page-shell py-10 pb-24 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold text-slate-900">
            {lang === 'bn' ? 'ইন্টারেক্টিভ ভ্রমণ মানচিত্র' : 'Interactive Travel Maps'}
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            {lang === 'bn' ? 'বাংলাদেশের ৬৪ জেলার দর্শনীয় স্থান ও ভ্রমণের অগ্রগতি দেখুন।' : 'Explore destinations and track your progress across all 64 districts of Bangladesh.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-xl self-start">
          <button type="button" onClick={() => setTab('explore_map')} className={`px-3.5 py-2 text-xs font-semibold rounded-lg cursor-pointer ${tab === 'explore_map' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'}`}>
            Bangladesh Map
          </button>
          <button type="button" onClick={() => setTab('bd_tracker')} className={`px-3.5 py-2 text-xs font-semibold rounded-lg cursor-pointer ${tab === 'bd_tracker' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'}`}>
            64 Districts Tracker
          </button>
          <button type="button" onClick={() => setTab('emergency')} className={`px-3.5 py-2 text-xs font-semibold rounded-lg cursor-pointer flex items-center gap-1.5 ${tab === 'emergency' ? 'bg-white text-red-800 shadow-xs' : 'text-slate-600'}`}>
            <ShieldAlert className="w-4 h-4"/>{lang === 'bn' ? 'জরুরি যোগাযোগ' : 'Emergency contacts'}
          </button>
        </div>
      </div>

      {/* Tab 1: Interactive Bangladesh Destination Map */}
      {tab === 'explore_map' && (<div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <select value={selectedDiv} onChange={(e) => setSelectedDiv(e.target.value)} aria-label="Filter by division" className="px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold">
              <option value="all">All Divisions</option>
              {divisions.map((d) => (<option key={d.id} value={d.id}>
                  {d.name}
                </option>))}
            </select>

            <select value={selectedCat} onChange={(e) => setSelectedCat(e.target.value)} aria-label="Filter by category" className="px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold">
              {['All', 'Beach', 'Hill', 'Forest', 'Waterfall', 'Lake', 'Historical', 'Religious', 'Archaeological'].map((c) => (<option key={c} value={c}>
                    {c}
                  </option>))}
            </select>

            <span className="text-xs text-slate-500 font-mono-tabular">
              Showing {filteredDestinations.length} destinations
            </span>
          </div>

          <div className="h-[clamp(28rem,78vh,52rem)] w-full overflow-hidden rounded-xl border border-slate-200">
            <BdDistrictMap districts={districts} destinations={filteredDestinations} lang={lang}
              onSelect={id => onNavigate('district', id)} onDestination={id => onNavigate('destination', id)} focusSelected={false}/>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#B91C35]"/>{lang === 'bn' ? 'দর্শনীয় স্থানের চিহ্ন নির্বাচন করে খুলুন' : 'Select a tourist spot marker to open its page.'}</span>
            <label className="flex flex-wrap items-center gap-2 text-sm">
              <span>{lang === 'bn' ? 'স্থান খুঁজুন' : 'Find a place'}</span>
              <select value="" onChange={e => { if (e.target.value) onNavigate('destination', e.target.value); }} className="max-w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs">
                <option value="">{lang === 'bn' ? 'স্থান নির্বাচন করুন' : 'Select a tourist spot'}</option>
                {[...filteredDestinations].sort((a,b) => (lang === 'bn' ? a.nameBn || a.name : a.name).localeCompare(lang === 'bn' ? b.nameBn || b.name : b.name)).map(d => <option key={d.id} value={d.id}>{lang === 'bn' ? d.nameBn || d.name : d.name}</option>)}
              </select>
            </label>
          </div>
        </div>)}

      {tab === 'emergency' && <div className="space-y-4">
          <label className="flex flex-wrap items-center gap-2 text-sm font-semibold">
            {lang === 'bn' ? 'জেলা নির্বাচন করুন' : 'Select a district'}
            <select value={emergencyDistrictId} onChange={e => setEmergencyDistrictId(e.target.value)} className="px-3 py-2 bg-white border border-slate-200 rounded-xl text-sm">
              <option value="">{lang === 'bn' ? 'সব জেলা' : 'All districts'}</option>
              {[...districts].sort((a,b) => a.name.localeCompare(b.name)).map(d => <option key={d.id} value={d.id}>{lang === 'bn' ? d.nameBn : d.name}</option>)}
            </select>
          </label>
          <div className="h-[clamp(26rem,70vh,46rem)] w-full overflow-hidden rounded-xl border border-slate-200">
            <BdDistrictMap districts={districts} emergencyDistricts={districts} selectedId={emergencyDistrictId} lang={lang}
              onSelect={setEmergencyDistrictId}/>
          </div>
          <p className="text-xs text-slate-500">{lang === 'bn' ? 'চিহ্নগুলো জেলার কেন্দ্র দেখায়; হাসপাতাল বা থানার সঠিক অবস্থান নয়।' : 'Markers represent district centres, not actual hospitals, police stations or dispatch locations. Select a marker to see its contacts.'}</p>
          <EmergencyContacts district={emergencyDistrict} lang={lang}/>
        </div>}

      {/* Tab 2: 64 Districts Visited Tracker */}
      {tab === 'bd_tracker' && (<div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="text-xs font-semibold text-[#006A4E]">Bangladesh Progress</div>
              <div className="text-2xl font-extrabold font-mono-tabular text-slate-900 mt-0.5">
                Bangladesh: {bdStats.visitedCount} / {bdStats.totalCount} districts visited ({bdStats.percentage}%)
              </div>
              <div className="text-xs text-slate-500 mt-1">
                Divisions completed: {bdStats.divisionsCompleted} / {bdStats.totalDivisions}
              </div>
            </div>

            <button type="button" onClick={downloadMapSummaryPng} className="px-4 py-2.5 bg-[#006A4E] text-white rounded-xl text-xs font-semibold hover:bg-[#00553E] flex items-center gap-1.5 self-start sm:self-auto cursor-pointer">
              <Download className="w-4 h-4"/>
              <span>Download PNG</span>
            </button>
          </div>

          <div className="h-[clamp(26rem,70vh,46rem)] w-full overflow-hidden rounded-xl border border-slate-200">
            <BdDistrictMap districts={districts} visitedIds={visitedDistrictIds} lang={lang}
              onSelect={id => onNavigate('district', id)} focusSelected={false}/>
          </div>
          <div className="flex gap-4 text-xs text-slate-600">
            <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-sm bg-[#16845E]"/>{lang === 'bn' ? 'ভ্রমণ সম্পন্ন' : 'Visited'}</span>
            <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-sm bg-[#A9CDBA]"/>{lang === 'bn' ? 'এখনও ভ্রমণ হয়নি' : 'Not visited yet'}</span>
          </div>
          <p className="text-xs text-slate-500">Select a district to open its travel quest.</p>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
            {districts.map((d) => {
                const visited = visitedDistrictIds.includes(d.id);
                return (<button key={d.id} type="button" onClick={() => onNavigate('district', d.id)} className={`px-3 py-2 rounded-xl text-xs font-medium border text-left flex items-center justify-between cursor-pointer ${visited
                        ? 'bg-[#006A4E] text-white border-[#006A4E]'
                        : 'bg-white text-slate-700 border-slate-200 hover:border-[#006A4E]'}`}>
                  <span className="truncate">{d.name}</span>
                  {visited && <Check className="w-3.5 h-3.5 shrink-0"/>}
                </button>);
            })}
          </div>
        </div>)}

    </div>);
};
