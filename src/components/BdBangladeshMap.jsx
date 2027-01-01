import React from 'react';
import { BdDistrictMap } from './landing/BdDistrictMap.jsx';

// Detail views keep the entire country in frame and highlight their district,
// but render the exact same map as the home page and the Maps tabs.
export const BdBangladeshMap = ({
    districtId, district, destinations = [], foods = [], lang = 'en',
    onSelectPlace, onSelectDistrict, showLabels = true, showMarkers = true,
    className = '', aspectRatio = '13 / 18',
}) => <div className={`w-full ${className}`} data-testid="bd-bangladesh-map">
    <div className="relative w-full overflow-hidden" style={{ aspectRatio }}>
        <BdDistrictMap
            districts={district ? [district] : []}
            selectedId={districtId}
            destinations={showMarkers ? destinations : []}
            foods={showMarkers ? foods : []}
            lang={lang}
            showLabels={showLabels}
            focusSelected={false}
            onSelect={onSelectDistrict}
            onDestination={onSelectPlace}
        />
    </div>
    {showMarkers && (destinations.length > 0 || foods.length > 0) && <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
        {destinations.length > 0 && <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#B91C35]"/>{lang === 'bn' ? 'দর্শনীয় স্থান (খুলতে নির্বাচন করুন)' : 'Tourist spots (select to open)'}</span>}
        {foods.length > 0 && <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#B66A15]"/>{lang === 'bn' ? 'খাবার ও পণ্য (আনুমানিক অবস্থান)' : 'Food & products (approximate locations)'}</span>}
    </div>}
</div>;

export default BdBangladeshMap;
