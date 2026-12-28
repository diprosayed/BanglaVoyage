import React, { useEffect, useRef, useState } from 'react';
import { BookOpen, CalendarDays, Camera, Lock, MapPin, Pencil, Plus, Search, Star, Trash2, X } from 'lucide-react';
import { bangladeshDate } from '../utils/tripOptimizer.js';

const ENDPOINT = '/api/user/journal';
const MAX_PHOTOS = 3;
const MAX_BYTES = 2 * 1024 * 1024;
const fieldClass = 'w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm focus:border-[#006A4E] focus:outline-none';
const buttonClass = 'rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-slate-50 disabled:opacity-50';
const primaryClass = 'rounded-xl bg-[#006A4E] px-4 py-2.5 text-sm font-semibold text-white flex items-center justify-center gap-2 hover:bg-[#00543d] disabled:opacity-50';
const blank = () => ({ title: '', districtId: '', visitDate: bangladeshDate(), notes: '', expenseBdt: '', rating: '' });

async function request(endpoint, method = 'GET', body, contentType = 'application/json') {
    const response = await fetch(ENDPOINT + endpoint, {
        method, credentials: 'same-origin', cache: 'no-store',
        ...(body === undefined ? {} : { headers: { 'Content-Type': contentType }, body: contentType === 'application/json' ? JSON.stringify(body) : body }),
    });
    const data = await response.json();
    if (!response.ok) throw Error(data.error || 'Journal request failed.');
    return data;
}

function photoUrl(entryId, photoId) {
    return ENDPOINT + '/' + encodeURIComponent(entryId) + '/photos/' + encodeURIComponent(photoId);
}

// Resize in the browser and re-encode to JPEG, stripping embedded EXIF/GPS
// metadata before the normal authenticated upload. The server enforces limits too.
async function preparePhoto(file) {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 20 * 1024 * 1024)
        throw Error('Select a JPEG, PNG or WebP photo under 20 MB.');
    const url = URL.createObjectURL(file);
    try {
        const image = new Image();
        image.src = url;
        await image.decode();
        const scale = Math.min(1, 1600 / Math.max(image.naturalWidth, image.naturalHeight));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) throw Error('Photo processing is unavailable in this browser.');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
        for (const quality of [0.84, 0.7, 0.5]) {
            const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', quality));
            if (blob?.type === 'image/jpeg' && blob.size <= MAX_BYTES) return blob;
        }
        throw Error('This photo is too large. Please choose a smaller image.');
    } finally {
        URL.revokeObjectURL(url);
    }
}
const sortEntries = entries => [...entries].sort((a, b) =>
    b.visitDate.localeCompare(a.visitDate) || b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id));

export function TravelJournal({ districts, lang }) {
    const bn = lang === 'bn';
    const t = (en, bengali) => bn ? bengali : en;
    const [entries, setEntries] = useState([]);
    const [status, setStatus] = useState('loading');
    const [reload, setReload] = useState(0);
    const [error, setError] = useState('');
    const [editor, setEditor] = useState(null);
    const [form, setForm] = useState(blank);
    const [busy, setBusy] = useState(false);
    const [query, setQuery] = useState('');
    const [districtFilter, setDistrictFilter] = useState('');
    const [limit, setLimit] = useState(6);
    const formRef = useRef(null);
    useEffect(() => {
        let active = true;
        setStatus('loading');
        setError('');
        request('').then(data => {
            if (active) { setEntries(sortEntries(data)); setStatus('ready'); }
        }).catch(err => {
            if (active) { setError(err.message); setStatus('error'); }
        });
        return () => { active = false; };
    }, [reload]);
    useEffect(() => {
        if (editor !== null) formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, [editor]);

    const sortedDistricts = [...districts].sort((a, b) => a.name.localeCompare(b.name));
    const districtName = id => {
        const district = districts.find(d => d.id === id);
        return district ? (bn ? district.nameBn : district.name) : id;
    };
    const districtOptions = sortedDistricts.map(d => <option key={d.id} value={d.id}>{bn ? d.nameBn : d.name}</option>);
    const matching = entries.filter(e =>
        (!districtFilter || e.districtId === districtFilter) &&
        (!query.trim() || [e.title, e.notes, districtName(e.districtId)].some(s => s.toLowerCase().includes(query.trim().toLowerCase()))));
    const expenses = entries.filter(e => e.expenseBdt !== null);
    const total = expenses.reduce((sum, e) => sum + e.expenseBdt, 0);
    const number = n => n.toLocaleString(bn ? 'bn-BD' : 'en-BD');
    const dateLabel = date => new Date(date + 'T00:00:00Z').toLocaleDateString(bn ? 'bn-BD' : 'en-GB', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' });
    const setField = (key, value) => setForm(old => ({ ...old, [key]: value }));

    function startEditor(entry) {
        setError('');
        setForm(entry ? { title: entry.title, districtId: entry.districtId, visitDate: entry.visitDate, notes: entry.notes, expenseBdt: entry.expenseBdt ?? '', rating: entry.rating ?? '' } : blank());
        setEditor(entry?.id || 'new');
    }
    async function perform(action) {
        setBusy(true);
        setError('');
        try { await action(); } catch (err) {
            setError(err.message);
            requestAnimationFrame(() => document.getElementById('travel-journal')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
        } finally { setBusy(false); }
    }
    async function save(event) {
        event.preventDefault();
        await perform(async () => {
            const payload = { ...form, expenseBdt: form.expenseBdt === '' ? null : Number(form.expenseBdt), rating: form.rating === '' ? null : Number(form.rating) };
            const entry = await request(editor === 'new' ? '' : '/' + editor, editor === 'new' ? 'POST' : 'PATCH', payload);
            const next = sortEntries([...entries.filter(e => e.id !== entry.id), entry]);
            setEntries(next);
            setEditor(null);
            setDistrictFilter('');
            setQuery('');
            setLimit(old => Math.max(old, next.findIndex(e => e.id === entry.id) + 1));
            requestAnimationFrame(() => document.getElementById('journal-' + entry.id)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }));
        });
    }
    async function removeEntry(entry) {
        if (!window.confirm(t('Delete this memory and its photos?', 'এই স্মৃতি ও ছবিগুলো মুছে ফেলবেন?'))) return;
        await perform(async () => {
            await request('/' + entry.id, 'DELETE');
            setEntries(old => old.filter(e => e.id !== entry.id));
            if (editor === entry.id) setEditor(null);
        });
    }
    async function addPhotos(entry, event) {
        const files = Array.from(event.target.files || []);
        event.target.value = '';
        if (!files.length) return;
        const remaining = MAX_PHOTOS - entry.photos.length;
        if (files.length > remaining) {
            setError(t('Choose at most ' + remaining + ' more photos.', 'আর সর্বোচ্চ ' + remaining + 'টি ছবি বেছে নিন।'));
            return;
        }
        await perform(async () => {
            for (const file of files) {
                const photo = await preparePhoto(file);
                const saved = await request('/' + entry.id + '/photos', 'POST', photo, photo.type);
                setEntries(old => old.map(e => e.id === entry.id ? { ...e, photos: [...e.photos, saved] } : e));
            }
        });
    }
    async function removePhoto(entry, photo) {
        if (!window.confirm(t('Remove this photo?', 'এই ছবিটি মুছে ফেলবেন?'))) return;
        await perform(async () => {
            await request('/' + entry.id + '/photos/' + photo.id, 'DELETE');
            setEntries(old => old.map(e => e.id === entry.id ? { ...e, photos: e.photos.filter(p => p.id !== photo.id) } : e));
        });
    }

    return <section id="travel-journal" className="scroll-mt-24 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
                <h2 className="flex items-center gap-2 text-lg font-bold"><BookOpen className="size-5 text-[#006A4E]"/>{t('My travel journal', 'আমার ভ্রমণ দিনলিপি')}</h2>
                <p className="mt-1 text-xs text-slate-500 flex items-center gap-1.5"><Lock className="size-3.5"/>{t('Private to your account · Keep your travel memories in one place.', 'শুধু আপনার অ্যাকাউন্টের জন্য · ভ্রমণের স্মৃতি সংরক্ষণ করুন।')}</p>
            </div>
            <button type="button" disabled={busy || status !== 'ready' || entries.length >= 200} onClick={() => startEditor()} className={primaryClass}><Plus className="size-4"/>{t('New memory', 'নতুন স্মৃতি')}</button>
        </div>
        {error && <div role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-800 flex items-start justify-between gap-3">{error}<button type="button" onClick={() => setError('')} aria-label={t('Dismiss error', 'বার্তা বন্ধ করুন')}><X className="size-4"/></button></div>}
        {busy && <p role="status" className="text-xs text-[#006A4E]">{t('Saving changes…', 'পরিবর্তন সংরক্ষণ হচ্ছে…')}</p>}
        {status === 'loading' && <p role="status" className="text-sm text-slate-500">{t('Loading journal…', 'দিনলিপি লোড হচ্ছে…')}</p>}
        {status === 'error' && <button type="button" className={buttonClass} onClick={() => setReload(v => v + 1)}>{t('Try again', 'আবার চেষ্টা করুন')}</button>}
        {status === 'ready' && <>
            {entries.length >= 200 && <p className="text-xs text-slate-600">{t('Journal limit reached. Delete a memory to add another.', 'দিনলিপির সীমা পূর্ণ। নতুন স্মৃতি যোগ করতে একটি মুছে ফেলুন।')}</p>}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div className="rounded-xl bg-emerald-50 px-4 py-3"><p className="text-xl font-bold text-[#006A4E]">{number(entries.length)}</p><p className="text-xs text-slate-600">{t('Memories', 'স্মৃতি')}</p></div>
                <div className="rounded-xl bg-slate-50 px-4 py-3"><p className="text-xl font-bold">{number(new Set(entries.map(e => e.districtId)).size)}</p><p className="text-xs text-slate-600">{t('Districts in journal', 'দিনলিপির জেলা')}</p></div>
                <div className="rounded-xl bg-slate-50 px-4 py-3 col-span-2 sm:col-span-1"><p className="text-xl font-bold break-words">{expenses.length ? '৳' + number(total) : '—'}</p><p className="text-xs text-slate-600">{t('Recorded expenses', 'লিপিবদ্ধ খরচ')}{expenses.length > 0 && ' · ' + number(expenses.length) + '/' + number(entries.length)}</p></div>
            </div>
            {editor !== null && <form ref={formRef} onSubmit={save} className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4 sm:p-5 space-y-4">
                <div className="flex justify-between items-center gap-2"><h3 className="font-bold">{editor === 'new' ? t('New travel memory', 'নতুন ভ্রমণ স্মৃতি') : t('Edit memory', 'স্মৃতি সম্পাদনা')}</h3><button type="button" disabled={busy} onClick={() => setEditor(null)} aria-label={t('Close editor', 'সম্পাদনা বন্ধ করুন')}><X className="size-5"/></button></div>
                <fieldset disabled={busy} className="space-y-4">
                    <label className="block text-xs font-semibold space-y-1.5">{t('Title', 'শিরোনাম')}<input required maxLength={120} className={fieldClass} value={form.title} onChange={e => setField('title', e.target.value)} placeholder={t('A weekend in Sylhet', 'সিলেটে এক সপ্তাহান্ত')}/></label>
                    <div className="grid sm:grid-cols-2 gap-3">
                        <label className="block text-xs font-semibold space-y-1.5">{t('District', 'জেলা')}<select required className={fieldClass} value={form.districtId} onChange={e => setField('districtId', e.target.value)}><option value="">{t('Choose a district', 'জেলা বেছে নিন')}</option>{districtOptions}</select></label>
                        <label className="block text-xs font-semibold space-y-1.5">{t('Visit date', 'ভ্রমণের তারিখ')}<input type="date" required min="1900-01-01" max={bangladeshDate()} className={fieldClass} value={form.visitDate} onChange={e => setField('visitDate', e.target.value)}/></label>
                        <label className="block text-xs font-semibold space-y-1.5">{t('Actual expense (৳, optional)', 'প্রকৃত খরচ (৳, ঐচ্ছিক)')}<input type="number" min={0} max={10000000} step={1} className={fieldClass} value={form.expenseBdt} onChange={e => setField('expenseBdt', e.target.value)} placeholder="0"/></label>
                        <label className="block text-xs font-semibold space-y-1.5">{t('Personal rating (optional)', 'ব্যক্তিগত রেটিং (ঐচ্ছিক)')}<select className={fieldClass} value={form.rating} onChange={e => setField('rating', e.target.value)}><option value="">{t('Not rated', 'রেটিং নেই')}</option>{[1,2,3,4,5].map(n => <option key={n} value={n}>{n}/5 {'★'.repeat(n)}</option>)}</select></label>
                    </div>
                    <label className="block text-xs font-semibold space-y-1.5">{t('Notes & memories', 'নোট ও স্মৃতি')}<textarea rows={4} maxLength={5000} className={fieldClass} value={form.notes} onChange={e => setField('notes', e.target.value)} placeholder={t('What did you enjoy, discover or learn?', 'আপনি কী উপভোগ করেছেন, দেখেছেন বা শিখেছেন?')}/></label>
                </fieldset>
                <div className="flex flex-wrap justify-between items-center gap-3"><p className="text-xs text-slate-500">{t('Save your memory first, then add up to 3 photos.', 'স্মৃতি সংরক্ষণ করে সর্বোচ্চ ৩টি ছবি যোগ করুন।')}</p><button type="submit" disabled={busy} className={primaryClass}>{t('Save memory', 'স্মৃতি সংরক্ষণ')}</button></div>
            </form>}
            {entries.length > 0 && <div className="flex flex-wrap gap-3">
                <label className="relative min-w-40 flex-1"><Search className="absolute top-3 left-3 size-4 text-slate-400"/><input aria-label={t('Search memories', 'স্মৃতি খুঁজুন')} placeholder={t('Search memories…', 'স্মৃতি খুঁজুন…')} className={fieldClass + ' pl-9'} value={query} onChange={e => { setQuery(e.target.value); setLimit(6); }}/></label>
                <select aria-label={t('Filter journal by district', 'জেলা অনুযায়ী স্মৃতি দেখুন')} className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm max-w-full" value={districtFilter} onChange={e => { setDistrictFilter(e.target.value); setLimit(6); }}><option value="">{t('All districts', 'সব জেলা')}</option>{districtOptions}</select>
            </div>}
            {!entries.length && editor === null && <div className="rounded-xl border border-dashed border-emerald-200 bg-emerald-50/40 p-8 text-center">
                <BookOpen className="size-8 mx-auto text-[#006A4E] mb-3"/><p className="text-sm font-semibold">{t('Your first memory is waiting.', 'আপনার প্রথম স্মৃতি অপেক্ষায় আছে।')}</p><p className="text-sm text-slate-500 mt-1">{t('Record a district visit, your favorite moments and actual travel costs.', 'জেলা ভ্রমণ, প্রিয় মুহূর্ত ও প্রকৃত খরচ লিখে রাখুন।')}</p>
            </div>}
            {entries.length > 0 && !matching.length && <p className="text-sm text-slate-500">{t('No matching memories.', 'কোনো স্মৃতি পাওয়া যায়নি।')}</p>}
            <div className="grid gap-4 lg:grid-cols-2">{matching.slice(0, limit).map(entry => <article id={'journal-' + entry.id} key={entry.id} className="min-w-0 scroll-mt-24 border border-slate-200 rounded-2xl p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0"><h3 className="font-bold text-slate-900 break-words">{entry.title}</h3><p className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-500"><span className="flex gap-1 items-center"><MapPin className="size-3.5"/>{districtName(entry.districtId)}</span><span className="flex gap-1 items-center"><CalendarDays className="size-3.5"/>{dateLabel(entry.visitDate)}</span></p></div>
                    <div className="flex shrink-0 gap-1"><button type="button" disabled={busy} aria-label={t('Edit ', 'সম্পাদনা ') + entry.title} onClick={() => startEditor(entry)} className="p-2 rounded-lg hover:bg-emerald-50 text-[#006A4E] disabled:opacity-50"><Pencil className="size-4"/></button><button type="button" disabled={busy} aria-label={t('Delete ', 'মুছুন ') + entry.title} onClick={() => removeEntry(entry)} className="p-2 rounded-lg hover:bg-rose-50 text-slate-500 hover:text-rose-600 disabled:opacity-50"><Trash2 className="size-4"/></button></div>
                </div>
                {entry.photos.length > 0 && <div className="grid grid-cols-3 gap-2">{entry.photos.map((photo, index) => <div key={photo.id} className="relative min-w-0">
                    <a href={photoUrl(entry.id, photo.id)} target="_blank" rel="noreferrer"><img src={photoUrl(entry.id, photo.id)} alt={entry.title + ' · ' + t('Photo ', 'ছবি ') + (index + 1)} loading="lazy" className="aspect-square w-full rounded-xl object-cover bg-slate-100"/></a>
                    <button type="button" disabled={busy} aria-label={t('Remove photo ', 'ছবি মুছুন ') + (index + 1)} onClick={() => removePhoto(entry, photo)} className="absolute top-1 right-1 rounded-full bg-white shadow p-1.5 text-slate-700 hover:text-rose-600 disabled:opacity-50"><X className="size-3.5"/></button>
                </div>)}</div>}
                {entry.notes && <p className="text-sm leading-relaxed whitespace-pre-wrap break-words text-slate-700">{entry.notes}</p>}
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
                    {entry.expenseBdt !== null && <span className="text-[#006A4E] font-semibold">৳{number(entry.expenseBdt)}</span>}
                    {entry.rating !== null && <span className="flex gap-1 items-center text-amber-700"><Star className="size-4 fill-amber-400 stroke-amber-500"/>{number(entry.rating)}/5</span>}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                    <label className={buttonClass + (busy || entry.photos.length >= MAX_PHOTOS ? ' opacity-50 cursor-not-allowed' : ' cursor-pointer focus-within:ring-2 focus-within:ring-emerald-500')}>
                        <Camera className="size-4"/>{t('Add photos', 'ছবি যোগ করুন')}
                        <input className="sr-only" type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={busy || entry.photos.length >= MAX_PHOTOS} onChange={e => addPhotos(entry, e)} aria-label={t('Add photos to ', 'ছবি যোগ করুন ') + entry.title}/>
                    </label><span className="text-xs text-slate-500">{number(entry.photos.length)}/{number(MAX_PHOTOS)} {t('photos', 'ছবি')}</span>
                </div>
            </article>)}</div>
            {matching.length > limit && <button type="button" onClick={() => setLimit(v => v + 6)} className={buttonClass + ' mx-auto'}>{t('Show more memories', 'আরও স্মৃতি দেখুন')}</button>}
        </>}
    </section>;
}
