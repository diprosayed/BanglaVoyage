import React, { useMemo } from 'react';
import { destinationCollection } from '../../data/landingContent.js';
import { SectionHeading, EditorialLink, SectionIndex } from '../Editorial.jsx';
import { Reveal } from '../Reveal.jsx';
import { SafeImage } from '../SafeImage.jsx';

/**
 * Binds an editorial destination entry to a live API record when one exists,
 * so the card opens the real guide instead of a dead link.
 */
const useBoundDestinations = (destinations) => {
    return useMemo(() => {
        if (!destinations?.length) {
            return destinationCollection.map((entry) => ({ ...entry, record: null }));
        }
        return destinationCollection.map((entry) => {
            const token = entry.match.toLowerCase();
            const record = destinations.find((dest) => {
                const haystack = [
                    dest.name,
                    dest.nameBn,
                    dest.upazila,
                    dest.districtName,
                    dest.districtNameBn,
                    dest.category,
                ]
                    .filter(Boolean)
                    .join(' ')
                    .toLowerCase();
                return haystack.includes(token);
            });
            return { ...entry, record };
        });
    }, [destinations]);
};

/**
 * The editorial destination collection.
 *
 * Alternate square and 4:6 portrait frames in a checkerboard pattern.
 * Each new row reverses the sizes; card widths and grid rows stay aligned.
 */
export const DestinationsSection = ({ lang, t, destinations, onNavigate }) => {
    const items = useBoundDestinations(destinations);
    const isBn = lang === 'bn';

    const open = (item) => {
        if (item.record) {
            onNavigate('destination', item.record.id);
            return;
        }
        // Fall back to the district search rather than a broken destination page.
        onNavigate('explore', '', item.name);
    };

    // In a two- or four-column grid reverse the starting size each row.
    // Keep mobile cards a comfortable, consistent portrait size.
    const frameClass = (index) => {
        const isLarge = (columns) => (Math.floor(index / columns) + index % columns) % 2 === 1;
        return [
            'aspect-[4/5]',
            isLarge(2) ? 'sm:aspect-[4/6]' : 'sm:aspect-square',
            isLarge(4) ? 'lg:aspect-[4/6]' : 'lg:aspect-square',
        ].join(' ');
    };

    return (
        <section id="destinations" className="bg-cream-50 py-20 lg:py-28">
            <div className="editorial-shell">
                <div className="flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
                    <Reveal>
                        <SectionHeading
                            eyebrow={t.destinationsEyebrow}
                            title={t.destinationsTitle}
                            intro={t.destinationsIntro}
                        />
                    </Reveal>
                    <Reveal delay={1}>
                        <EditorialLink onClick={() => onNavigate('explore')}>
                            {t.destinationsCta}
                        </EditorialLink>
                    </Reveal>
                </div>

                <div className="mt-14 grid auto-rows-auto grid-cols-1 items-start gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-4 lg:gap-x-8 lg:gap-y-14">
                    {items.map((item, index) => (
                        <Reveal
                            key={item.key}
                            delay={(index % 4) + 1}
                            className="group"
                        >
                            <article className="flex flex-col">
                                <button
                                    type="button"
                                    onClick={() => open(item)}
                                    className={`relative block w-full shrink-0 overflow-hidden bg-cream-200 text-left ${frameClass(index)}`}
                                >
                                    <SafeImage
                                        src={item.image}
                                        alt={`${isBn ? item.nameBn : item.name} — ${isBn ? item.districtBn : item.district}`}
                                        className="frame-img frame-img--slow"
                                    />
                                    <span
                                        aria-hidden="true"
                                        className="absolute inset-0 bg-gradient-to-t from-forest-950/55 via-transparent to-transparent opacity-70 transition-opacity duration-500 group-hover:opacity-95"
                                    />
                                    <span className="absolute left-4 top-4">
                                        <span className="eyebrow inline-block bg-forest-950/55 px-2.5 py-1.5 text-cream-100 backdrop-blur-sm">
                                            {isBn ? item.districtBn : item.district}
                                        </span>
                                    </span>
                                </button>

                                <div className="flex flex-col pt-4">
                                    <div className="flex items-baseline gap-3">
                                        <SectionIndex>{String(index + 1).padStart(2, '0')}</SectionIndex>
                                        <h3 className="display-heading heading-card text-charcoal-900">
                                            {isBn ? item.nameBn : item.name}
                                        </h3>
                                    </div>
                                    <p className="mt-2.5 max-w-md text-[0.9rem] leading-[1.8] text-charcoal-600">
                                        {isBn ? item.descriptionBn : item.description}
                                    </p>
                                    <div className="mt-4">
                                        <EditorialLink onClick={() => open(item)} tone="dark">
                                            {t.destinationsExplore}
                                        </EditorialLink>
                                    </div>
                                </div>
                            </article>
                        </Reveal>
                    ))}
                </div>
            </div>
        </section>
    );
};
