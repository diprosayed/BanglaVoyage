import React, { useState } from 'react';
import { CheckCircle2, ClipboardList, Lock, Sparkles } from 'lucide-react';

export function DistrictQuest({ district, lang, user, onUpdateTask, onComplete, onNavigate }) {
    const [pending, setPending] = useState(false);
    const [error, setError] = useState('');
    const quest = district.quest;
    if (!quest) return null;
    const bn = lang === 'bn';
    const tr = (en, bangla) => bn ? bangla : en;
    const progress = user?.districtQuestProgress?.[district.id] || {};
    const selected = new Set(progress.completedTaskIds || []);
    const count = quest.tasks.filter(task => selected.has(task.id)).length;
    const earned = Boolean(progress.completedAt);
    const run = async (action) => {
        if (pending) return;
        setPending(true);
        setError('');
        try { await action(); }
        catch (err) { setError(bn ? 'আপডেট করা যায়নি। আবার চেষ্টা করুন।' : err.message || 'Unable to update the quest. Try again.'); }
        finally { setPending(false); }
    };

    return <section id="district-quest" className="rounded-2xl border border-emerald-200 bg-white overflow-hidden scroll-mt-24">
        <div className="grid gap-6 p-5 sm:p-7 md:grid-cols-[1fr_220px]">
            <div className="space-y-4">
                <div className="flex items-center gap-3">
                    <div className="grid place-items-center size-11 rounded-xl bg-emerald-50 text-[#006A4E]"><ClipboardList className="size-6"/></div>
                    <div>
                        <h2 className="text-lg sm:text-xl font-extrabold">{tr('District travel quest', 'জেলা ভ্রমণ চ্যালেঞ্জ')}</h2>
                        <p className="text-xs text-slate-600">{tr('Complete all activities to mark this district visited and collect its sticker.', 'জেলাটি ভ্রমণ করেছেন হিসেবে চিহ্নিত করতে ও স্টিকার পেতে সব কাজ সম্পন্ন করুন।')}</p>
                    </div>
                </div>
                <div>
                    <div className="flex justify-between text-xs font-semibold mb-2">
                        <span>{tr('Quest progress', 'চ্যালেঞ্জের অগ্রগতি')}</span>
                        <span className="text-[#006A4E]">{count}/{quest.tasks.length}</span>
                    </div>
                    <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden" role="progressbar" aria-label={tr('Completed tasks', 'সম্পন্ন কাজ')} aria-valuemin={0} aria-valuemax={quest.tasks.length} aria-valuenow={count}>
                        <div className="h-full bg-[#006A4E] transition-all" style={{ width: (count / quest.tasks.length * 100) + '%' }}/>
                    </div>
                </div>
                <div className="space-y-2">
                    {quest.tasks.map(task => <label key={task.id} className={'flex gap-3 items-start p-3 border rounded-xl text-sm ' + (selected.has(task.id) ? 'bg-emerald-50 border-emerald-200 text-emerald-900' : 'bg-white border-slate-200 text-slate-700')}>
                        <input type="checkbox" checked={selected.has(task.id)} disabled={!user || pending || earned} className="size-4 mt-0.5 shrink-0 accent-[#006A4E]" onChange={e => run(() => onUpdateTask(district.id, task.id, e.target.checked))}/>
                        <span>{bn ? task.bn : task.en}</span>
                    </label>)}
                </div>
                <p className="text-xs text-slate-500">{tr('Only check activities you have actually completed. Respect opening hours, weather, access rules and religious customs. Visits are self-reported.', 'শুধু সম্পন্ন করা কাজগুলো চিহ্নিত করুন। সময়সূচি, আবহাওয়া, প্রবেশের নিয়ম ও ধর্মীয় রীতিনীতি মেনে চলুন। ভ্রমণ স্ব-প্রতিবেদিত।')}</p>
                {error && <p role="alert" className="text-xs text-red-700">{error}</p>}
                {!user ? <button type="button" onClick={() => onNavigate('profile')} className="px-4 py-2.5 bg-[#006A4E] text-white font-semibold text-sm rounded-xl">{tr('Sign in to start quest', 'চ্যালেঞ্জ শুরু করতে সাইন ইন করুন')}</button>
                    : <button type="button" disabled={pending || earned || count !== quest.tasks.length} onClick={() => run(() => onComplete(district.id))} className="inline-flex gap-2 items-center bg-[#006A4E] text-white rounded-xl px-4 py-3 text-sm font-bold disabled:bg-slate-200 disabled:text-slate-500">
                        {earned ? <CheckCircle2 className="size-4"/> : <Sparkles className="size-4"/>}
                        {earned ? tr('Visited · Sticker collected', 'ভ্রমণ সম্পন্ন · স্টিকার সংগৃহীত') : pending ? tr('Saving…', 'সংরক্ষণ হচ্ছে…') : tr('Mark district as visited', 'জেলা ভ্রমণ সম্পন্ন করুন')}
                    </button>}
            </div>
            <div className="bg-[#F4F7F3] rounded-2xl flex flex-col justify-center items-center p-4 text-center">
                <div className="relative w-40 sm:w-48">
                    <img src={quest.stickerUrl} alt={tr(district.name + ' collectible sticker', district.nameBn + ' সংগ্রহযোগ্য স্টিকার')} className={'w-full aspect-square object-contain ' + (earned ? '' : 'grayscale opacity-55')}/>
                    {!earned && <div className="absolute inset-0 grid place-items-center"><span className="bg-slate-900/85 rounded-full p-2.5 text-white"><Lock className="size-5"/></span></div>}
                </div>
                <div className="font-bold text-sm">{earned ? tr('Sticker unlocked!', 'স্টিকার আনলক হয়েছে!') : tr('District sticker', 'জেলার স্টিকার')}</div>
                <p className="text-xs text-slate-500 mt-1">{earned ? tr('Added to your travel sticker book.', 'আপনার স্টিকার বইয়ে যোগ হয়েছে।') : tr('Complete the quest to unlock it.', 'চ্যালেঞ্জ সম্পন্ন করে সংগ্রহ করুন।')}</p>
                {earned && <button type="button" onClick={() => onNavigate(user?.role === 'ADMIN' ? 'travelerDashboard' : 'profile')} className="mt-3 text-xs font-semibold text-[#006A4E] underline">{tr('Open sticker book', 'স্টিকার বই খুলুন')}</button>}
            </div>
        </div>
    </section>;
}
