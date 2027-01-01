import React from 'react';
import { Phone, ShieldAlert } from 'lucide-react';

export function EmergencyContacts({ district, lang = 'en' }) {
    const bn = lang === 'bn';
    return <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
        <h3 className="flex items-center gap-2 font-bold text-slate-900"><ShieldAlert className="w-4 h-4 text-red-600"/>{bn ? 'জরুরি যোগাযোগ' : 'Emergency contacts'}{district ? ' · ' + (bn ? district.nameBn || district.name : district.name) : ''}</h3>
        <a className="flex items-center justify-between gap-2 rounded-lg bg-red-50 px-3 py-3 text-red-900 font-semibold" href="tel:999">
            <span className="flex items-center gap-2 text-sm"><Phone className="w-4 h-4"/>{bn ? 'পুলিশ, ফায়ার সার্ভিস ও অ্যাম্বুলেন্স' : 'Police, fire and ambulance'}</span>
            <span className="text-lg">999</span>
        </a>
        {district?.emergency && <p className="text-xs text-slate-600 leading-relaxed">{bn ? 'জেলার তথ্যভান্ডারের যোগাযোগ (অন্যান্য নম্বর যাচাই করে নিন):' : 'District catalogue contacts (confirm other numbers before use):'} {district.emergency}</p>}
        <p className="text-xs text-slate-500">{bn ? '৯৯৯ সারা বাংলাদেশে জাতীয় জরুরি সেবা।' : '999 is the national emergency service throughout Bangladesh.'}</p>
    </div>;
}
