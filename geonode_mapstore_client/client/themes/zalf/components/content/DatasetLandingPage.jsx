/**
 * CUSTOM PATH: themes/zalf/components/content/DatasetLandingPage.jsx
 * REASON: ZALF intermediate dataset landing page — shown between the catalogue
 * grid and the full dataset viewer. Layout inspired by NASA EarthData and the
 * ZALF main-ui metadata panel.
 * NOTE: uses React.createElement (no JSX) — themes/ is outside babel-loader include.
 */

import React, { useEffect, useState } from 'react';
import { connect } from 'react-redux';
import axios from '@mapstore/framework/libs/ajax';
import Message from '@mapstore/framework/components/I18N/Message';
import { formatUsernameFallback } from '../../../../js/utils/SearchUtils';
import { getOrcidId, getOrcidUrl } from '../../../../js/utils/OrcidUtils';
import { bareDoi, doiToUrl } from '../../../../js/utils/DoiUtils';
import { paramsSerializer } from '../../../../js/utils/APIUtils';
import {
    getCategoryFilterHref,
    getContributorGroups,
    getKeywordItems,
    getLandingHref,
    getMetadataDownloadFilename,
    getMetadataDownloadOptions,
    getProjectLabels,
    getRegionLabels,
    getResearchDomainLabels,
    getResourceDates,
    getRestrictionLabels,
    getThesaurusKeywordGroups,
    parseSupplementalInformation
} from '../../../../js/utils/ZalfLandingPageUtils';
import useDetectClickOut from '../../../../js/hooks/useDetectClickOut';
import Portal from '@mapstore/framework/components/misc/Portal';
import ResizableModal from '@mapstore/framework/components/misc/ResizableModal';
import { capitalize, createTranslator, dateLocale, interpolate } from '../../utils/I18nUtils';
import { getResourceTypeLabel } from '../../utils/MetadataViewUtils';
import { downloadPackageUrl, getPackageDownload } from '../../utils/DownloadPackageUtils';
import './datasetlanding.css';

const ce = React.createElement;

/**
 * `t(id, fallback)` reading zalfTheme.landing.<id>, plus the live locale.
 * Provided by the connected page; the plain helpers below take `t` as an argument.
 */
const LandingI18n = React.createContext({ t: (id, fallback) => fallback, locale: 'en-US' });

function useLandingI18n() {
    return React.useContext(LandingI18n);
}

const METADATA_EMBED_PROPS = encodeURIComponent(JSON.stringify({ capitalizeTitle: true }));

/**
 * Same overlay as "View Metadata" in the viewers (js/plugins/MetadataEditor/MetadataViewer.jsx):
 * the read-only metadata record embedded in a dialog, instead of opening the
 * metadata editor (zalf-rdm/geonode#748).
 */
function MetadataViewerDialog({ pk, show, onClose }) {
    const { t } = useLandingI18n();
    return ce(Portal, null,
        ce(ResizableModal, {
            title: ce(Message, { msgId: 'gnviewer.viewMetadata' }),
            show,
            size: 'lg',
            clickOutEnabled: false,
            modalClassName: 'gn-simple-dialog',
            onClose
        },
        show && ce('iframe', {
            title: t('metadata', 'Metadata'),
            style: { border: 'none', position: 'absolute', width: '100%', height: '100%' },
            src: '/metadata/' + pk + '/embed?props=' + METADATA_EMBED_PROPS
        }))
    );
}

/**
 * A person's real name, or null when the profile carries none.
 *
 * Returning null matters: an ORCID login's username *is* the bare iD, and
 * formatUsernameFallback() splits on hyphens and title-cases, so "0000-0002-1825-0097"
 * came out as "0000 0002 1825 0097" and was rendered as though it were a person's
 * name (#702). Callers fall back to the iD itself instead.
 */
function personDisplayName(person) {
    if (!person) return null;
    const explicit = person.full_name
        || [person.first_name, person.last_name].filter(Boolean).join(' ');
    if (explicit) return explicit;
    if (getOrcidId(person)) return null;
    return formatUsernameFallback(person.username) || null;
}

// The official ORCID mark, collected from the GeoNode side into the shared static root.
// ORCID's display guidelines require the official icon beside the iD, so reference the
// vendored file rather than redrawing it.
const ORCID_ICON_SRC = '/static/geonode/img/orcid_id.svg';

/** Official icon + hyperlinked iD, per the ORCID display guidelines. */
function OrcidId({ person, compact }) {
    const { t } = useLandingI18n();
    const id = getOrcidId(person);
    const href = getOrcidUrl(person);
    if (!id || !href) return null;
    const linkProps = {
        className: 'zalf-lp-orcid' + (compact ? ' zalf-lp-orcid--compact' : ''),
        href,
        target: '_blank',
        rel: 'noopener noreferrer',
        title: 'ORCID iD ' + id
    };
    const iconProps = {
        className: 'zalf-lp-orcid-icon',
        src: ORCID_ICON_SRC,
        alt: t('orcidIcon', 'ORCID iD icon'),
        width: 14,
        height: 14
    };
    return ce('a', linkProps,
        ce('img', iconProps),
        ce('span', { className: 'zalf-lp-orcid-id' }, id)
    );
}

function parseValidDate(dateStr) {
    if (!dateStr) return null;
    const d = new Date(dateStr);
    return isNaN(d.getTime()) ? null : d;
}

function formatDateSafe(dateStr, options, locale) {
    const d = parseValidDate(dateStr);
    const tag = dateLocale(locale);
    // An unsupported locale tag throws a RangeError; fall back to the browser default.
    try {
        return d ? d.toLocaleDateString(tag, options) : null;
    } catch (e) {
        return d.toLocaleDateString(undefined, options);
    }
}

function Icon({ name, className, size }) {
    const common = {
        className: className || '',
        viewBox: '0 0 24 24',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: '1.9',
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': 'true',
        style: {
            width: size || '1rem',
            height: size || '1rem',
            flexShrink: 0
        }
    };
    const paths = {
        back: [ce('path', { key: 'p1', d: 'M15 18l-6-6 6-6' })],
        map: [
            ce('path', { key: 'p1', d: 'M9 18l-5 2V6l5-2 6 2 5-2v14l-5 2-6-2z' }),
            ce('path', { key: 'p2', d: 'M9 4v14' }),
            ce('path', { key: 'p3', d: 'M15 6v14' })
        ],
        globe: [
            ce('circle', { key: 'p1', cx: '12', cy: '12', r: '9' }),
            ce('path', { key: 'p2', d: 'M3 12h18' }),
            ce('path', { key: 'p3', d: 'M12 3a14 14 0 010 18' }),
            ce('path', { key: 'p4', d: 'M12 3a14 14 0 000 18' })
        ],
        calendar: [
            ce('rect', { key: 'p1', x: '3', y: '5', width: '18', height: '16', rx: '2' }),
            ce('path', { key: 'p2', d: 'M16 3v4' }),
            ce('path', { key: 'p3', d: 'M8 3v4' }),
            ce('path', { key: 'p4', d: 'M3 10h18' })
        ],
        user: [
            ce('path', { key: 'p1', d: 'M20 21a8 8 0 00-16 0' }),
            ce('circle', { key: 'p2', cx: '12', cy: '8', r: '4' })
        ],
        eye: [
            ce('path', { key: 'p1', d: 'M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6z' }),
            ce('circle', { key: 'p2', cx: '12', cy: '12', r: '2.5' })
        ],
        download: [
            ce('path', { key: 'p1', d: 'M12 4v11' }),
            ce('path', { key: 'p2', d: 'M8 11l4 4 4-4' }),
            ce('path', { key: 'p3', d: 'M4 20h16' })
        ],
        external: [
            ce('path', { key: 'p1', d: 'M14 5h5v5' }),
            ce('path', { key: 'p2', d: 'M10 14L19 5' }),
            ce('path', { key: 'p3', d: 'M19 14v5H5V5h5' })
        ],
        link: [
            ce('path', { key: 'p1', d: 'M10 13a5 5 0 007.07 0l2.12-2.12a5 5 0 00-7.07-7.07L10.9 5' }),
            ce('path', { key: 'p2', d: 'M14 11a5 5 0 00-7.07 0L4.8 13.12a5 5 0 107.07 7.07L13.1 19' })
        ],
        description: [
            ce('path', { key: 'p1', d: 'M14 3H6a2 2 0 00-2 2v14a2 2 0 002 2h12a2 2 0 002-2V9z' }),
            ce('path', { key: 'p2', d: 'M14 3v6h6' }),
            ce('path', { key: 'p3', d: 'M8 13h8' }),
            ce('path', { key: 'p4', d: 'M8 17h6' })
        ],
        purpose: [
            ce('circle', { key: 'p1', cx: '12', cy: '12', r: '8' }),
            ce('circle', { key: 'p2', cx: '12', cy: '12', r: '3' }),
            ce('path', { key: 'p3', d: 'M12 4v2' }),
            ce('path', { key: 'p4', d: 'M20 12h-2' }),
            ce('path', { key: 'p5', d: 'M12 20v-2' })
        ],
        people: [
            ce('path', { key: 'p1', d: 'M16 21v-2a4 4 0 00-4-4H7a4 4 0 00-4 4v2' }),
            ce('circle', { key: 'p2', cx: '9.5', cy: '8', r: '3.5' }),
            ce('path', { key: 'p3', d: 'M21 21v-2a4 4 0 00-3-3.87' }),
            ce('path', { key: 'p4', d: 'M16 4.13a4 4 0 010 7.75' })
        ],
        info: [
            ce('circle', { key: 'p1', cx: '12', cy: '12', r: '9' }),
            ce('path', { key: 'p2', d: 'M12 11v5' }),
            ce('circle', { key: 'p3', cx: '12', cy: '7.5', r: '1' })
        ],
        lock: [
            ce('rect', { key: 'p1', x: '5', y: '11', width: '14', height: '10', rx: '2' }),
            ce('path', { key: 'p2', d: 'M8 11V8a4 4 0 118 0v3' })
        ],
        quote: [
            ce('path', { key: 'p1', d: 'M9 9H6a3 3 0 00-3 3v3h6v-3H6a3 3 0 013-3V6' }),
            ce('path', { key: 'p2', d: 'M21 9h-3a3 3 0 00-3 3v3h6v-3h-3a3 3 0 013-3V6' })
        ],
        tag: [
            ce('path', { key: 'p1', d: 'M20 10l-8 8-9-9V4h5z' }),
            ce('circle', { key: 'p2', cx: '7.5', cy: '7.5', r: '1.2' })
        ],
        pin: [
            ce('path', { key: 'p1', d: 'M12 21s-6-5.2-6-11a6 6 0 1112 0c0 5.8-6 11-6 11z' }),
            ce('circle', { key: 'p2', cx: '12', cy: '10', r: '2.2' })
        ],
        copy: [
            ce('rect', { key: 'p1', x: '9', y: '9', width: '11', height: '11', rx: '2' }),
            ce('path', { key: 'p2', d: 'M6 15H5a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1' })
        ],
        code: [
            ce('path', { key: 'p1', d: 'M8 8l-4 4 4 4' }),
            ce('path', { key: 'p2', d: 'M16 8l4 4-4 4' }),
            ce('path', { key: 'p3', d: 'M14 4l-4 16' })
        ],
        chevron: [ce('path', { key: 'p1', d: 'M9 6l6 6-6 6' })],
        check: [ce('path', { key: 'p1', d: 'M20 6L9 17l-5-5' })],
        share: [
            ce('circle', { key: 'p1', cx: '18', cy: '5', r: '2.5' }),
            ce('circle', { key: 'p2', cx: '6', cy: '12', r: '2.5' }),
            ce('circle', { key: 'p3', cx: '18', cy: '19', r: '2.5' }),
            ce('path', { key: 'p4', d: 'M8.2 10.8l7.6-4.4M8.2 13.2l7.6 4.4' })
        ],
        folder: [
            ce('path', { key: 'p1', d: 'M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V7z' })
        ],
        dots: [
            ce('circle', { key: 'p1', cx: '12', cy: '5', r: '1.3', fill: 'currentColor', stroke: 'none' }),
            ce('circle', { key: 'p2', cx: '12', cy: '12', r: '1.3', fill: 'currentColor', stroke: 'none' }),
            ce('circle', { key: 'p3', cx: '12', cy: '19', r: '1.3', fill: 'currentColor', stroke: 'none' })
        ],
        layer: [
            ce('path', { key: 'p1', d: 'M12 3l9 5-9 5-9-5 9-5z' }),
            ce('path', { key: 'p2', d: 'M3 12l9 5 9-5' }),
            ce('path', { key: 'p3', d: 'M3 16l9 5 9-5' })
        ],
        table: [
            ce('rect', { key: 'p1', x: '3', y: '5', width: '18', height: '14', rx: '2' }),
            ce('path', { key: 'p2', d: 'M3 10h18' }),
            ce('path', { key: 'p3', d: 'M3 14h18' }),
            ce('path', { key: 'p4', d: 'M9 5v14' }),
            ce('path', { key: 'p5', d: 'M15 5v14' })
        ],
        'table-collection': [
            ce('rect', { key: 'p1', x: '6', y: '4', width: '13', height: '10', rx: '1.8' }),
            ce('path', { key: 'p2', d: 'M6 8h13' }),
            ce('path', { key: 'p3', d: 'M10 4v10' }),
            ce('rect', { key: 'p4', x: '3', y: '10', width: '13', height: '10', rx: '1.8' }),
            ce('path', { key: 'p5', d: 'M3 14h13' }),
            ce('path', { key: 'p6', d: 'M7 10v10' })
        ]
    };
    return ce('svg', common, ...(paths[name] || paths.info));
}


function extractPkFromHash() {
    // Matches #/landing/<resource_type>/<pk>
    const match = window.location.hash.match(/#\/landing\/[^/]+\/([^/]+)/);
    return match ? match[1] : null;
}

function extractTypePrefixFromHash() {
    const match = window.location.hash.match(/#\/landing\/([^/]+)\/[^/]+/);
    return match ? match[1] : null;
}

// The landing routes share a component, but resource IDs are global in GeoNode.
// Consequently the type segment is part of the resource identity: /dataset/6 must
// not render a map whose global resource PK happens to be 6.
function getExpectedTypePrefix(r) {
    if (r.resource_type === 'map') return r.subtype === 'tabular-collection' ? 'tabular-collection' : 'map';
    if (r.resource_type === 'document') return 'document';
    return 'dataset';
}

function fetchResource(pk) {
    return axios.get('/api/v2/resources/' + pk + '/')
        .then(({ data }) => data.resource);
}

// ─── Resource-type helpers ────────────────────────────────────────────────────

function getViewerHref(pk, r) {
    const rt = r.resource_type || 'dataset';
    if (rt === 'map') return r.subtype === 'tabular-collection' ? '#/tabular-collection/' + pk : '#/map/' + pk;
    if (rt === 'document') return '#/document/' + pk;
    if (r.subtype === 'tabular') return '#/tabular/' + pk;
    return '#/dataset/' + pk;
}

function getViewerButtonLabel(r, t) {
    const rt = r.resource_type || 'dataset';
    if (rt === 'map' && r.subtype === 'tabular-collection') return t('dataAccess', 'Data Access');
    if (rt === 'map') return t('openMap', 'Open Map');
    if (rt === 'document') return t('viewDocument', 'View Document');
    return t('dataAccess', 'Data Access');
}

function getHeroIconName(r) {
    if (r.subtype === 'tabular-collection') {
        return 'table-collection';
    }
    if (r.subtype === 'tabular' || r.subtype === 'table') {
        return 'table';
    }
    if (r.resource_type === 'map') {
        return 'map';
    }
    return 'layer';
}

function formatFileSize(bytes) {
    if (!bytes) return null;
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1048576) return (bytes / 1024).toFixed(1) + ' KB';
    if (bytes < 1073741824) return (bytes / 1048576).toFixed(1) + ' MB';
    return (bytes / 1073741824).toFixed(2) + ' GB';
}

// ─── Sub-components ───────────────────────────────────────────────────────────

/**
 * Share the stable landing page link /landing/<uuid>/ (the DOI target, zalf-rdm/geonode#823).
 * Opens the system share dialog where available, otherwise copies the link.
 */
function ShareButton({ uuid, title }) {
    const { t } = useLandingI18n();
    const [copied, setCopied] = useState(false);
    if (!uuid) return null;
    const url = window.location.origin + '/landing/' + uuid + '/';

    function copyLink() {
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(url).then(() => {
                setCopied(true);
                setTimeout(() => setCopied(false), 1600);
            }).catch((err) => console.error('Failed to copy link: ', err));
        } else {
            console.warn('Clipboard API not available');
        }
    }

    function share() {
        if (navigator.share) {
            // a cancelled share dialog rejects; only fall back on real errors
            navigator.share({ title, url }).catch((err) => {
                if (err && err.name !== 'AbortError') copyLink();
            });
        } else {
            copyLink();
        }
    }

    return ce('button', {
        type: 'button',
        className: 'zalf-lp-share-btn',
        onClick: share,
        title: t('shareLink', 'Share link') + ': ' + url,
        'aria-label': copied ? t('linkCopied', 'Link copied') : t('shareLinkToPage', 'Share link to this page')
    },
    ce(Icon, { name: copied ? 'check' : 'share', className: 'zalf-lp-inline-icon' }),
    ce('span', { className: 'zalf-lp-share-label' }, copied ? t('linkCopied', 'Link copied') : t('share', 'Share')),
    ce('span', { className: 'zalf-lp-visually-hidden', 'aria-live': 'polite' }, copied ? t('linkCopied', 'Link copied') : '')
    );
}

// ─── Citation card ────────────────────────────────────────────────────────────
// Format generators ported from js/plugins/ResourceDetails/components/DetailsCitation.jsx
// (the "APA ▾" citation widget used in the map/dataset viewer), adapted to the
// resource fields available on this landing page's `r` object.

const CITATION_FORMATS = [
    { key: 'apa', label: 'APA' },
    { key: 'harvard', label: 'Harvard' },
    { key: 'mla', label: 'MLA' },
    { key: 'vancouver', label: 'Vancouver' },
    { key: 'chicago', label: 'Chicago' },
    { key: 'ieee', label: 'IEEE' },
    { key: 'bibtex', label: 'BibTeX' },
    { key: 'ris', label: 'RIS' }
];

function formatPersonName(person, style) {
    if (!person) return '';
    const last = (person.last_name || '').trim();
    const first = (person.first_name || '').trim();
    // Never the mangled username: an ORCID iD run through formatUsernameFallback()
    // becomes "0000 0002 1825 0097", which would be copied into papers as an author.
    const fallbackName = getOrcidId(person) || formatUsernameFallback(person.username);
    const initials = first.split(/\s+/).filter(Boolean).map(n => n[0] + '.').join(' ');
    switch (style) {
    case 'firstInitials': return last && first ? `${last}, ${initials}` : last || first || fallbackName || '';
    case 'firstFull':     return last && first ? `${last}, ${first}` : last || first || fallbackName || '';
    case 'fullNormal':    return last && first ? `${first} ${last}` : last || first || fallbackName || '';
    default:              return last && first ? `${last}, ${first}` : last || first || fallbackName || '';
    }
}

function getCitationAuthors(r) {
    const authors = Array.isArray(r.author) && r.author.length ? r.author : (r.owner ? [r.owner] : []);
    return [...authors].sort((a, b) => {
        if (a.order == null && b.order == null) return 0;
        if (a.order == null) return 1;
        if (b.order == null) return -1;
        return a.order - b.order;
    });
}

function getCitationPublisher(r) {
    return r.attribution || 'Leibniz Centre for Agricultural Landscape Research (ZALF)';
}

function getCitationDistributor(r) {
    const distributors = Array.isArray(r.distributor) ? r.distributor : [];
    if (!distributors.length) return null;
    const dist = distributors[0];
    const fullName = personDisplayName(dist) || [dist.first_name, dist.last_name].filter(Boolean).join(' ');
    // the profile serializer embeds the organization as an object; older forks store a plain name
    const organization = typeof dist.organization === 'string'
        ? dist.organization
        : dist.organization?.organization;
    return fullName || organization || dist.department || dist.username || null;
}

function getCitationYear(r) {
    const d = parseValidDate(r.date);
    return d ? String(d.getFullYear()) : null;
}

function getRawDoi(r) {
    // bareDoi strips any known resolver, not just doi.org: a DOI minted against the
    // DataCite test API is stored as handle.test.datacite.org/... and would otherwise be
    // displayed with the resolver still attached.
    return bareDoi(r.doi);
}

function getCitationUrl(r) {
    if (r.doi) return doiToUrl(r.doi);
    return window.location.origin + window.location.pathname + window.location.hash;
}

function formatAuthorList(authors, style, maxBeforeEtAl) {
    if (authors.length === 0) return '';
    if (maxBeforeEtAl && authors.length > maxBeforeEtAl) {
        return formatPersonName(authors[0], style) + ' et al.';
    }
    const names = authors.map(a => formatPersonName(a, style));
    if (names.length === 1) return names[0];
    if (names.length === 2) return names[0] + ' & ' + names[1];
    return names.slice(0, -1).join(', ') + ', & ' + names[names.length - 1];
}

function sanitizeRisField(value) {
    return (value || '').replace(/[\r\n]+/g, ' ').trim();
}

function sanitizeBibTeXField(value) {
    return (value || '').replace(/[{}\\]/g, '').trim();
}

function generateAPA(r) {
    const authors = getCitationAuthors(r);
    const year = getCitationYear(r);
    const publisher = getCitationPublisher(r);
    const link = getCitationUrl(r);

    const authorStr = formatAuthorList(authors, 'firstInitials', 20);
    const yearStr = year ? ` (${year}).` : '.';
    const titleStr = r.title ? ` ${r.title}.` : '';
    const publisherStr = publisher ? ` ${publisher}.` : '';
    const linkStr = link ? ` ${link}` : '';
    return `${authorStr}${yearStr}${titleStr}${publisherStr}${linkStr}`.trim();
}

function generateHarvard(r) {
    const authors = getCitationAuthors(r);
    const year = getCitationYear(r);
    const publisher = getCitationPublisher(r);
    const link = getCitationUrl(r);

    const authorStr = formatAuthorList(authors, 'firstInitials', 0);
    const yearStr = year ? ` ${year}.` : '.';
    const titleStr = r.title ? ` ${r.title}.` : '';
    const publisherStr = publisher ? ` ${publisher}.` : '';
    const linkStr = link ? ` Available at: ${link}` : '';
    return `${authorStr}${yearStr}${titleStr}${publisherStr}${linkStr}`.trim();
}

function generateMLA(r) {
    const authors = getCitationAuthors(r);
    const year = getCitationYear(r);
    const publisher = getCitationPublisher(r);
    const link = getCitationUrl(r);

    let authorStr = '';
    if (authors.length === 1) {
        authorStr = formatPersonName(authors[0], 'firstFull') + '.';
    } else if (authors.length === 2) {
        authorStr = formatPersonName(authors[0], 'firstFull') + ', and ' + formatPersonName(authors[1], 'fullNormal') + '.';
    } else if (authors.length > 2) {
        authorStr = formatPersonName(authors[0], 'firstFull') + ', et al.';
    }
    const titleStr = r.title ? ` "${r.title}."` : '';
    const publisherStr = publisher ? ` ${publisher},` : '';
    const yearStr = year ? ` ${year}.` : '';
    const linkStr = link ? ` ${link}.` : '';
    return `${authorStr}${titleStr}${publisherStr}${yearStr}${linkStr}`.trim();
}

function generateVancouver(r) {
    const authors = getCitationAuthors(r);
    const year = getCitationYear(r);
    const publisher = getCitationPublisher(r);
    const link = getCitationUrl(r);

    const authorStr = authors.length > 6
        ? authors.slice(0, 6).map(a => formatPersonName(a, 'firstInitials')).join(', ') + ' et al.'
        : authors.map(a => formatPersonName(a, 'firstInitials')).join(', ');
    const yearStr = year ? ` ${year}.` : '.';
    const titleStr = r.title ? ` ${r.title}.` : '';
    const publisherStr = publisher ? ` ${publisher};` : '';
    const linkStr = link ? ` Available from: ${link}` : '';
    return `${authorStr}${yearStr}${titleStr}${publisherStr}${linkStr}`.trim();
}

function generateChicago(r) {
    const authors = getCitationAuthors(r);
    const year = getCitationYear(r);
    const publisher = getCitationPublisher(r);
    const link = getCitationUrl(r);

    let authorStr = '';
    if (authors.length === 1) {
        authorStr = formatPersonName(authors[0], 'firstFull') + '.';
    } else if (authors.length > 1) {
        authorStr = formatPersonName(authors[0], 'firstFull');
        const rest = authors.slice(1).map(a => formatPersonName(a, 'fullNormal'));
        if (rest.length === 1) {
            authorStr += ' and ' + rest[0] + '.';
        } else {
            authorStr += ', ' + rest.slice(0, -1).join(', ') + ', and ' + rest[rest.length - 1] + '.';
        }
    }
    const titleStr = r.title ? ` "${r.title}."` : '';
    const publisherStr = publisher ? ` ${publisher},` : '';
    const yearStr = year ? ` ${year}.` : '';
    const linkStr = link ? ` ${link}.` : '';
    return `${authorStr}${titleStr}${publisherStr}${yearStr}${linkStr}`.trim();
}

function generateIEEE(r) {
    const authors = getCitationAuthors(r);
    const year = getCitationYear(r);
    const publisher = getCitationPublisher(r);
    const link = getCitationUrl(r);

    const authorStr = authors.length > 6
        ? authors.slice(0, 6).map(a => formatPersonName(a, 'firstInitials')).join(', ') + ' et al.,'
        : authors.map(a => formatPersonName(a, 'firstInitials')).join(', ') + (authors.length ? ',' : '');
    const titleStr = r.title ? ` "${r.title},"` : '';
    const publisherStr = publisher ? ` ${publisher},` : '';
    const yearStr = year ? ` ${year}.` : '';
    const linkStr = link ? ` [Online]. Available: ${link}` : '';
    return `${authorStr}${titleStr}${publisherStr}${yearStr}${linkStr}`.trim();
}

function generateBibTeX(r) {
    const authors = getCitationAuthors(r);
    const year = getCitationYear(r);
    const publisher = getCitationPublisher(r);
    const distributor = getCitationDistributor(r);
    const firstAuthorLast = (authors[0]?.last_name || '').replace(/[^a-zA-Z0-9]/g, '');
    const key = firstAuthorLast && year
        ? `${firstAuthorLast}${year}`
        : (r.uuid || String(r.pk || 'unknown')).replace(/-/g, '').slice(0, 12);

    const entries = [];
    entries.push(`  title     = {${sanitizeBibTeXField(r.title)}}`);
    if (authors.length > 0) {
        entries.push(`  author    = {${authors.map(a => sanitizeBibTeXField(formatPersonName(a, 'firstFull'))).join(' and ')}}`);
    }
    if (publisher) entries.push(`  publisher = {${sanitizeBibTeXField(publisher)}}`);
    // BibTeX has no distributor field; @misc carries it as a note
    if (distributor) entries.push(`  note      = {Distributed by ${sanitizeBibTeXField(distributor)}}`);
    if (year) entries.push(`  year      = {${year}}`);
    const doi = getRawDoi(r);
    if (doi) entries.push(`  doi       = {${doi}}`);
    const url = getCitationUrl(r);
    if (url) entries.push(`  url       = {${url}}`);
    return `@misc{${key},\n${entries.join(',\n')}\n}`;
}

function generateRIS(r) {
    const authors = getCitationAuthors(r);
    const year = getCitationYear(r);
    const publisher = getCitationPublisher(r);
    const distributor = getCitationDistributor(r);

    const lines = ['TY  - DATA'];
    lines.push(`TI  - ${sanitizeRisField(r.title)}`);
    authors.forEach(a => lines.push(`AU  - ${sanitizeRisField(formatPersonName(a, 'firstFull'))}`));
    if (publisher) lines.push(`PB  - ${sanitizeRisField(publisher)}`);
    // DP (database/data provider) is the RIS tag reference managers show as the distributor
    if (distributor) lines.push(`DP  - ${sanitizeRisField(distributor)}`);
    if (year) lines.push(`PY  - ${year}`);
    const doi = getRawDoi(r);
    if (doi) lines.push(`DO  - ${doi}`);
    const url = getCitationUrl(r);
    if (url) lines.push(`UR  - ${url}`);
    lines.push('ER  -');
    return lines.join('\n');
}

const CITATION_GENERATORS = {
    apa: generateAPA,
    harvard: generateHarvard,
    mla: generateMLA,
    vancouver: generateVancouver,
    chicago: generateChicago,
    ieee: generateIEEE,
    bibtex: generateBibTeX,
    ris: generateRIS
};

const CITATION_FILE_EXT = {
    bibtex: 'bib',
    ris: 'ris'
};

function buildCitation(r, formatKey) {
    return (CITATION_GENERATORS[formatKey] || generateAPA)(r);
}

/**
 * Hanging indent (in ch) of one BibTeX/RIS line: a wrapped value continues under
 * the value, not under the field name.
 *   "  title     = {" -> after the "{";  "TI  - " -> after the "- "
 */
function citationLineIndent(line, formatKey) {
    if (formatKey === 'bibtex') {
        const brace = line.indexOf('= {');
        return brace >= 0 ? brace + 3 : 0;
    }
    if (formatKey === 'ris') {
        return /^[A-Z0-9]{2} {2}- /.test(line) ? 6 : 0;
    }
    return 0;
}

function CitationText({ citation, formatKey }) {
    if (formatKey !== 'bibtex' && formatKey !== 'ris') {
        return ce('div', { className: 'zalf-lp-citation-text' }, citation);
    }
    return ce('div', { className: 'zalf-lp-citation-text zalf-lp-citation-text--code' },
        ...citation.split('\n').map((line, i) => {
            const indent = citationLineIndent(line, formatKey);
            return ce('div', {
                key: i,
                className: 'zalf-lp-citation-line',
                style: indent ? { paddingLeft: indent + 'ch', textIndent: '-' + indent + 'ch' } : undefined
            }, line);
        })
    );
}

function CitationCard({ r }) {
    const { t } = useLandingI18n();
    const [formatKey, setFormatKey] = useState('apa');
    const [copied, setCopied] = useState(false);
    const citation = buildCitation(r, formatKey);

    function copy() {
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(citation).then(() => {
                setCopied(true);
                setTimeout(() => setCopied(false), 1600);
            }).catch((err) => {
                console.error('Failed to copy citation: ', err);
            });
        } else {
            console.warn('Clipboard API not available');
        }
    }

    function download() {
        const ext = CITATION_FILE_EXT[formatKey] || 'txt';
        const slug = (r.title || 'citation').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') || 'citation';
        const blob = new Blob([citation], { type: 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${slug}-${formatKey}.${ext}`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    }

    return ce('div', { className: 'zalf-lp-card zalf-lp-card--citation' },
        ce('h3', { className: 'zalf-lp-card-title' }, t('citation', 'Citation')),
        ce('p', { className: 'zalf-lp-citation-note' },
            t('citationNote', 'This resource is openly shared. Please cite it when used in publications.')
        ),
        ce('div', { className: 'zalf-lp-citation-style-row' },
            ce('span', { className: 'zalf-lp-citation-style-lbl' }, t('citationStyle', 'Style')),
            ce('select', {
                className: 'zalf-lp-citation-select',
                value: formatKey,
                onChange: (e) => setFormatKey(e.target.value)
            },
            ...CITATION_FORMATS.map((f) => ce('option', { key: f.key, value: f.key }, f.label))
            )
        ),
        ce(CitationText, { citation, formatKey }),
        ce('div', { className: 'zalf-lp-citation-btn-row' },
            ce('button', {
                className: 'zalf-lp-btn zalf-lp-btn--primary zalf-lp-citation-copy',
                onClick: copy
            },
            ce('span', { className: 'zalf-lp-btn-icon' }, ce(Icon, { name: copied ? 'check' : 'quote', className: 'zalf-lp-inline-icon' })),
            copied ? t('copied', 'Copied!') : t('copyCitation', 'Copy Citation')
            ),
            ce('button', {
                className: 'zalf-lp-btn zalf-lp-btn--outline zalf-lp-citation-download',
                onClick: download
            },
            ce('span', { className: 'zalf-lp-btn-icon' }, ce(Icon, { name: 'download', className: 'zalf-lp-inline-icon' })),
            t('download', 'Download')
            )
        )
    );
}

/**
 * Metadata download split button (#385): the main action downloads ISO 19115,
 * the caret opens the other formats the resource exposes. The backend returns a
 * standalone XML record for each format, so no CSW URL is used here.
 */
function MetadataDownload({ r }) {
    const { t } = useLandingI18n();
    const [open, setOpen] = useState(false);
    const options = getMetadataDownloadOptions(r);
    const defaultOption = options.find((option) => option.key === 'iso') || options[0];
    const node = useDetectClickOut({
        disabled: !open,
        onClickOut: () => setOpen(false)
    });

    useEffect(() => {
        function onKeyDown(event) {
            if (event.key === 'Escape') setOpen(false);
        }
        if (!open) {
            return () => {};
        }
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [open]);

    if (!defaultOption) return null;

    const menuId = 'zalf-lp-metadata-menu';
    const mainLabel = interpolate(t('metadataDownloadDefault', 'Download metadata ({format})'), {
        format: t(defaultOption.labelKey, defaultOption.fallbackLabel)
    });

    return ce('div', { className: 'zalf-lp-metadata', ref: node },
        ce('a', {
            className: 'zalf-lp-btn zalf-lp-btn--outline zalf-lp-metadata-main',
            href: defaultOption.href,
            download: getMetadataDownloadFilename(r, defaultOption.key),
            title: mainLabel
        },
        ce('span', { className: 'zalf-lp-btn-icon' }, ce(Icon, { name: 'download', className: 'zalf-lp-inline-icon' })),
        ce('span', { className: 'zalf-lp-metadata-label' },
            ce('span', null, t('metadataDownload', 'Download metadata')),
            ce('span', { className: 'zalf-lp-metadata-format' }, t(defaultOption.labelKey, defaultOption.fallbackLabel))
        )
        ),
        ce('button', {
            type: 'button',
            className: 'zalf-lp-metadata-toggle',
            onClick: () => setOpen((value) => !value),
            'aria-haspopup': 'true',
            'aria-expanded': open ? 'true' : 'false',
            'aria-controls': menuId,
            'aria-label': t('metadataFormatsTitle', 'Metadata formats'),
            title: t('metadataFormatsTitle', 'Metadata formats')
        }, ce(Icon, { name: 'chevron', className: 'zalf-lp-metadata-caret' })),
        ce('ul', { id: menuId, className: 'zalf-lp-metadata-menu', role: 'menu', hidden: !open },
            ...options.map((option) => ce('li', { key: option.key, role: 'none' },
                ce('a', {
                    role: 'menuitem',
                    className: 'zalf-lp-metadata-option'
                        + (option.key === defaultOption.key ? ' zalf-lp-metadata-option--default' : ''),
                    href: option.href,
                    download: getMetadataDownloadFilename(r, option.key),
                    onClick: () => setOpen(false)
                },
                ce('span', null, t(option.labelKey, option.fallbackLabel)),
                option.key === defaultOption.key && ce('span', { className: 'zalf-lp-metadata-option-default' },
                    ce(Icon, { name: 'check', className: 'zalf-lp-inline-icon' }),
                    ce('span', { className: 'zalf-lp-visually-hidden' }, t('metadataDefault', 'Default'))
                )
                )
            ))
        )
    );
}

function Section({ title, icon, children }) {
    return ce('section', { className: 'zalf-lp-section' },
        ce('div', { className: 'zalf-lp-section-header' },
            ce('span', { className: 'zalf-lp-section-icon' }, ce(Icon, { name: icon || 'info', className: 'zalf-lp-inline-icon' })),
            ce('h2', { className: 'zalf-lp-section-title' }, title)
        ),
        children
    );
}

function MetaItem({ label, value, link }) {
    if (!value) return null;
    return ce('div', { className: 'zalf-lp-meta-item' },
        ce('span', { className: 'zalf-lp-meta-label' }, label),
        ce('span', { className: 'zalf-lp-meta-value' },
            link ? ce('a', { href: link, target: '_blank', rel: 'noopener noreferrer' }, value) : value
        )
    );
}

function Badge({ label, href, variant, title }) {
    const cls = 'zalf-lp-badge' + (variant ? ' zalf-lp-badge--' + variant : '') + (href ? ' zalf-lp-badge--link' : '');
    if (href) return ce('a', { className: cls, href, title }, label);
    return ce('span', { className: cls, title }, label);
}

/** Comma separated person names (profile link + ORCID), for one-line places. */
function PeopleInline({ people }) {
    if (!people || !people.length) return null;
    return ce('span', { className: 'zalf-lp-people-inline' },
        ...people.map((person, i) => {
            const name = personDisplayName(person);
            const label = name || getOrcidId(person) || person.username || '—';
            const href = person.username ? '/people/profile/' + person.username : null;
            return ce('span', { key: i, className: 'zalf-lp-people-inline-item' },
                href ? ce('a', { href }, label) : label,
                name && ce(OrcidId, { person, compact: true }),
                i < people.length - 1 ? ', ' : null
            );
        })
    );
}

/** One kind of keyword/category inside the "Keywords & Categories" card, with an explanation. */
function ClassificationBlock({ title, help, children }) {
    return ce('div', { className: 'zalf-lp-class-block' },
        ce('h4', { className: 'zalf-lp-class-title' }, title),
        help && ce('p', { className: 'zalf-lp-class-help' }, help),
        ce('div', { className: 'zalf-lp-badge-cloud' }, children)
    );
}

function CardTitle({ title, icon }) {
    return ce('div', { className: 'zalf-lp-card-title-row' },
        ce('span', { className: 'zalf-lp-card-title-icon' }, ce(Icon, { name: icon || 'info', className: 'zalf-lp-inline-icon' })),
        ce('h3', { className: 'zalf-lp-card-title' }, title)
    );
}

/** Collapsible box inside the Description section (same look as the German abstract). */
function DescriptionBox({ title, icon, children }) {
    return ce('details', { className: 'zalf-lp-details' },
        ce('summary', null,
            ce(Icon, { name: icon || 'description', className: 'zalf-lp-meta-inline-icon' }),
            title,
            ce(Icon, { name: 'chevron', className: 'zalf-lp-summary-chevron' })
        ),
        children
    );
}

function TextBlock({ text }) {
    if (!text) return null;
    return ce('p', { className: 'zalf-lp-text' }, text);
}

function SupplementalInformationList({ text }) {
    const items = parseSupplementalInformation(text);
    if (!items.length) return null;
    return ce('dl', { className: 'zalf-lp-supplemental-list' },
        ...items.map((item, index) => ce('div', {
            className: 'zalf-lp-supplemental-item',
            key: index
        },
        item.label && ce('dt', { className: 'zalf-lp-supplemental-label' }, item.label),
        ce('dd', { className: 'zalf-lp-supplemental-value' }, item.value)
        ))
    );
}

function PersonChip({ person }) {
    if (!person) return null;
    const name = personDisplayName(person);
    const orcidId = getOrcidId(person);
    const href = person.username ? `/people/profile/${person.username}` : null;
    // With no name at all the iD *is* the identity -- better than a placeholder, and far
    // better than the iD mangled into a pseudo-name.
    const label = name || orcidId || '—';
    return ce('div', { className: 'zalf-lp-person' },
        ce('div', { className: 'zalf-lp-person-avatar' }, label.charAt(0).toUpperCase()),
        ce('div', { className: 'zalf-lp-person-body' },
            href
                ? ce('a', { className: 'zalf-lp-person-name', href }, label)
                : ce('span', { className: 'zalf-lp-person-name' }, label),
            // Only alongside a real name: when the iD is already the label, linking it
            // again would just repeat it.
            name && ce(OrcidId, { person: person, compact: true })
        )
    );
}

function ContactRoleBlock({ label, people }) {
    if (!people || !people.length) return null;
    return ce('div', { className: 'zalf-lp-role-block' },
        ce('div', { className: 'zalf-lp-role-label' }, label),
        ce('div', { className: 'zalf-lp-role-people' },
            ...people.map((p, i) => ce(PersonChip, { key: i, person: p }))
        )
    );
}

function FunderCard({ funder }) {
    const { t } = useLandingI18n();
    const org = funder.organization;
    const orgName = org?.organization || org?.name || '—';
    const abbr = org?.abbreviation || null;
    const ror = org?.ror || null;
    return ce('div', { className: 'zalf-lp-funder-card' },
        ce('div', { className: 'zalf-lp-funder-org' },
            abbr && ce('span', { className: 'zalf-lp-funder-abbr' }, abbr),
            ror
                ? ce('a', { href: ror, target: '_blank', rel: 'noopener noreferrer', className: 'zalf-lp-funder-name' }, orgName)
                : ce('span', { className: 'zalf-lp-funder-name' }, orgName)
        ),
        funder.award_title && ce('div', { className: 'zalf-lp-funder-award' },
            ce('span', { className: 'zalf-lp-funder-award-title' }, funder.award_title),
            funder.award_number && ce('span', { className: 'zalf-lp-funder-award-num' }, '#' + funder.award_number)
        ),
        funder.award_uri && ce('a', {
            className: 'zalf-lp-funder-link',
            href: funder.award_uri,
            target: '_blank',
            rel: 'noopener noreferrer'
        }, t('viewGrant', 'View grant') + ' →')
    );
}

function RelatedIdentifierList({ items }) {
    if (!items || !items.length) return null;
    return ce('ul', { className: 'zalf-lp-related-list' },
        ...items.map((ri, i) => {
            const id = String(ri.identifier || ri.related_identifier || '');
            const type = ri.related_identifier_type?.label || ri.related_identifier_type || 'ID';
            const rel = ri.relation_type?.label || ri.relation_type || '';
            const isDoi = type === 'DOI';
            const isUrl = type === 'URL' || id.startsWith('http');
            const href = isDoi ? doiToUrl(id) : (isUrl ? id : null);
            return ce('li', { key: i, className: 'zalf-lp-related-item' },
                rel && ce('span', { className: 'zalf-lp-related-rel' }, rel),
                href
                    ? ce('a', { href, target: '_blank', rel: 'noopener noreferrer' }, id)
                    : ce('span', null, id),
                ce('span', { className: 'zalf-lp-related-type' }, type),
                ri.description && ce('span', { className: 'zalf-lp-related-desc' }, ri.description)
            );
        })
    );
}

// ─── Map layers & linked resources ───────────────────────────────────────────

function subtypeLabel(st, t) {
    if (!st) return null;
    const map = {
        vector: t('subtype.vector', 'Vector'),
        raster: t('subtype.raster', 'Raster'),
        tabular: t('subtype.table', 'Table'),
        table: t('subtype.table', 'Table'),
        remote: t('subtype.remote', 'Remote')
    };
    return map[st] || (st.charAt(0).toUpperCase() + st.slice(1));
}

function pluralLabel(count, singular, plural) {
    return count === 1 ? singular : plural;
}

function MapStatsBar({ items, isCollection }) {
    const { t } = useLandingI18n();
    const total = items.length;
    const totalAttrs = items.reduce((acc, item) => acc + (item.attributes ? item.attributes.length : 0), 0);
    const totalLabel = isCollection
        ? pluralLabel(total, t('count.table', 'table'), t('count.tables', 'tables'))
        : pluralLabel(total, t('count.item', 'item'), t('count.items', 'items'));

    return ce('div', { className: 'zalf-lp-stats-bar' },
        ce('div', { className: 'zalf-lp-stat-item' },
            ce('span', { className: 'zalf-lp-stat-value' }, total),
            ce('span', { className: 'zalf-lp-stat-label' }, capitalize(totalLabel))
        ),
        totalAttrs > 0 && ce('div', { className: 'zalf-lp-stat-item' },
            ce('span', { className: 'zalf-lp-stat-value' }, totalAttrs),
            ce('span', { className: 'zalf-lp-stat-label' }, capitalize(pluralLabel(totalAttrs, t('count.attribute', 'attribute'), t('count.attributes', 'attributes'))))
        )
    );
}

function MapContentsSkeleton() {
    return ce('div', { className: 'zalf-lp-skeleton-block', 'aria-hidden': true },
        ce('div', { className: 'zalf-lp-stats-bar zalf-lp-stats-bar--skeleton' },
            ...[0, 1, 2, 3].map((i) => ce('div', { key: i, className: 'zalf-lp-stat-item' },
                ce('span', { className: 'zalf-lp-skeleton-pill zalf-lp-skeleton-pill--value' }),
                ce('span', { className: 'zalf-lp-skeleton-pill zalf-lp-skeleton-pill--label' })
            ))
        ),
        ce('div', { className: 'zalf-lp-skeleton-tree' },
            ...[0, 1, 2].map((i) => ce('div', { key: i, className: 'zalf-lp-skeleton-row' }))
        )
    );
}

function LayerCard({ layer }) {
    const { t } = useLandingI18n();
    const ds = layer.datasetDetail || layer.dataset || {};
    const title = ds.title || layer.dataset?.title || layer.resourceTitle || t('untitledLayer', 'Untitled Layer');
    const dspk = ds.pk || layer.dataset?.pk;
    const thumb = ds.thumbnail_url || null;
    const subtype = ds.subtype || null;
    const attrs = ds.attribute_set ? ds.attribute_set.length : null;
    const layerHref = dspk ? '/catalogue/#/landing/dataset/' + dspk : null;

    return ce('div', { className: 'zalf-lp-layer-card' },
        thumb
            ? ce('img', { className: 'zalf-lp-layer-thumb', src: thumb, alt: title })
            : ce('div', { className: 'zalf-lp-layer-thumb zalf-lp-layer-thumb--icon' },
                ce('span', { className: 'zalf-lp-layer-icon' }, ce(Icon, { name: 'layer', className: 'zalf-lp-inline-icon' }))
            ),
        ce('div', { className: 'zalf-lp-layer-info' },
            layerHref
                ? ce('a', { className: 'zalf-lp-layer-title', href: layerHref }, title)
                : ce('span', { className: 'zalf-lp-layer-title' }, title),
            ce('div', { className: 'zalf-lp-layer-meta' },
                subtype && ce(Badge, { label: subtypeLabel(subtype, t), variant: 'type' }),
                attrs !== null && ce('span', { className: 'zalf-lp-layer-attrs' },
                    attrs + ' ' + pluralLabel(attrs, t('count.attribute', 'attribute'), t('count.attributes', 'attributes')))
            )
        )
    );
}

function LinkedResourceCard({ res }) {
    const { t } = useLandingI18n();
    const title = res.title || t('untitled', 'Untitled');
    const typeLabel = res.resource_type ? getResourceTypeLabel(res, t) : t('type.resource', 'Resource');
    const href = getLandingHref(res);
    const thumb = res.thumbnail_url || null;

    return ce('div', { className: 'zalf-lp-linked-card' },
        thumb
            ? ce('img', { className: 'zalf-lp-linked-thumb', src: thumb, alt: title })
            : ce('div', { className: 'zalf-lp-linked-thumb zalf-lp-linked-thumb--icon' },
                ce('span', { className: 'zalf-lp-layer-icon' }, ce(Icon, { name: 'layer', className: 'zalf-lp-inline-icon' }))
            ),
        ce('div', { className: 'zalf-lp-linked-info' },
            href
                ? ce('a', { className: 'zalf-lp-linked-title', href }, title)
                : ce('span', { className: 'zalf-lp-linked-title' }, title),
            ce('div', { className: 'zalf-lp-layer-meta' },
                ce(Badge, { label: typeLabel, variant: 'type' })
            )
        )
    );
}

// ─── Attributes (dataset schema) ─────────────────────────────────────────────

function cleanAttrType(t) {
    if (!t) return null;
    return String(t).replace(/^xsd:/, '');
}

function sortAttributes(attrs = []) {
    return [...(attrs || [])].sort((a, b) => (a.display_order || 0) - (b.display_order || 0));
}

function attrTypeCategory(t) {
    const type = (cleanAttrType(t) || '').toLowerCase();
    if (!type) return null;
    if (type.startsWith('gml:') || type.includes('geometry') || type.includes('propertytype')) return 'geom';
    if (['int', 'integer', 'long', 'short', 'byte'].includes(type)) return 'int';
    if (['double', 'float', 'decimal', 'number'].includes(type)) return 'float';
    if (['string', 'char', 'text'].includes(type)) return 'string';
    if (type.includes('date') || type.includes('time')) return 'date';
    if (type === 'boolean') return 'bool';
    return null;
}

function AttrTypeBadge({ type, className }) {
    const cat = attrTypeCategory(type);
    return ce('span', {
        className: (className || 'zalf-lp-attr-type') + (cat ? ' zalf-lp-attr-type--' + cat : '')
    }, cleanAttrType(type) || '—');
}

function AttributeTable({ attributes }) {
    const attrs = sortAttributes(attributes);
    const hasLabel = attrs.some((a) => a.attribute_label && a.attribute_label !== a.attribute);
    const hasDescription = attrs.some((a) => a.description && a.description !== a.attribute_label);
    return ce('div', { className: 'zalf-lp-attr-table-wrap' },
        ce('table', { className: 'zalf-lp-attr-table' },
            ce('thead', null,
                ce('tr', null,
                    ce('th', null, ce(Message, { msgId: 'zalfTheme.datasetAttributes.name' })),
                    hasLabel && ce('th', null, ce(Message, { msgId: 'zalfTheme.datasetAttributes.label' })),
                    ce('th', null, ce(Message, { msgId: 'zalfTheme.datasetAttributes.type' })),
                    ce('th', null, ce(Message, { msgId: 'zalfTheme.datasetAttributes.unit' })),
                    ce('th', null, ce(Message, { msgId: 'zalfTheme.datasetAttributes.method' })),
                    hasDescription && ce('th', null, ce(Message, { msgId: 'zalfTheme.datasetAttributes.description' }))
                )
            ),
            ce('tbody', null,
                ...attrs.map((a) => ce('tr', { key: a.pk || a.attribute },
                    ce('td', { className: 'zalf-lp-attr-name' }, a.attribute),
                    hasLabel && ce('td', null, a.attribute_label || '—'),
                    ce('td', null, ce(AttrTypeBadge, { type: a.attribute_type })),
                    ce('td', { className: 'zalf-lp-attr-unit' }, a.attribute_unit || '—'),
                    ce('td', { className: 'zalf-lp-attr-desc' }, a.attribute_method || '—'),
                    hasDescription && ce('td', { className: 'zalf-lp-attr-desc' }, a.description || '—')
                ))
            )
        )
    );
}

// ─── Map content tree (explorer view) ────────────────────────────────────────

function TreeItemNode({ item, nodeId, expanded, onToggle }) {
    const { t } = useLandingI18n();
    const { title, subtype, badgeLabel, href } = item;
    const attrs = item.attributes || [];
    const hasAttrs = attrs.length > 0;
    const isTable = subtype === 'tabular' || subtype === 'table';
    const iconName = isTable ? 'table' : (item.isLinkedOnly ? 'description' : 'layer');

    return ce('li', { className: 'zalf-lp-tree-node', role: 'treeitem', 'aria-expanded': hasAttrs ? expanded : undefined },
        ce('div', { className: 'zalf-lp-tree-row' },
            hasAttrs
                ? ce('button', {
                    className: 'zalf-lp-tree-chevron' + (expanded ? ' zalf-lp-tree-chevron--open' : ''),
                    onClick: () => onToggle(nodeId),
                    'aria-label': (expanded ? t('collapse', 'Collapse') : t('expand', 'Expand')) + ' ' + title
                }, ce(Icon, { name: 'chevron', className: 'zalf-lp-inline-icon' }))
                : ce('span', { className: 'zalf-lp-tree-chevron zalf-lp-tree-chevron--none' }),
            ce('span', { className: 'zalf-lp-tree-icon' }, ce(Icon, { name: iconName, className: 'zalf-lp-inline-icon' })),
            href
                ? ce('a', { className: 'zalf-lp-tree-title', href }, title)
                : (hasAttrs
                    ? ce('button', {
                        className: 'zalf-lp-tree-title zalf-lp-tree-title--toggle',
                        onClick: () => onToggle(nodeId),
                        'aria-expanded': expanded
                    }, title)
                    : ce('span', { className: 'zalf-lp-tree-title' }, title)),
            badgeLabel && ce(Badge, { label: badgeLabel, variant: 'type' }),
            hasAttrs && ce('span', { className: 'zalf-lp-tree-count' },
                attrs.length + ' ' + pluralLabel(attrs.length, t('count.attribute', 'attribute'), t('count.attributes', 'attributes')))
        ),
        hasAttrs && expanded && ce('ul', { className: 'zalf-lp-tree-children zalf-lp-tree-children--attrs', role: 'group' },
            ...attrs.map((a) => ce('li', { key: a.pk || a.attribute, className: 'zalf-lp-tree-attr', role: 'treeitem' },
                ce('span', { className: 'zalf-lp-tree-attr-name' }, a.attribute),
                a.attribute_label && a.attribute_label !== a.attribute
                    ? ce('span', { className: 'zalf-lp-tree-attr-label' }, a.attribute_label)
                    : null,
                ce(AttrTypeBadge, { type: a.attribute_type, className: 'zalf-lp-tree-attr-type' })
            ))
        )
    );
}

function MapContentTree({ rootTitle, items, isCollection }) {
    const { t } = useLandingI18n();
    const [expanded, setExpanded] = useState({ root: true });
    const toggle = (id) => setExpanded((prev) => ({ ...prev, [id]: !prev[id] }));
    const rootOpen = !!expanded.root;
    const childLabel = isCollection
        ? pluralLabel(items.length, t('count.table', 'table'), t('count.tables', 'tables'))
        : pluralLabel(items.length, t('count.item', 'item'), t('count.items', 'items'));

    return ce('ul', { className: 'zalf-lp-tree', role: 'tree', 'aria-label': isCollection ? t('tablesInCollection', 'Tables in this Collection') : t('mapContents', 'Map contents') },
        ce('li', { className: 'zalf-lp-tree-node', role: 'treeitem', 'aria-expanded': rootOpen },
            ce('div', { className: 'zalf-lp-tree-row zalf-lp-tree-row--root' },
                ce('button', {
                    className: 'zalf-lp-tree-chevron' + (rootOpen ? ' zalf-lp-tree-chevron--open' : ''),
                    onClick: () => toggle('root'),
                    'aria-label': (rootOpen ? t('collapse', 'Collapse') : t('expand', 'Expand')) + ' ' + rootTitle
                }, ce(Icon, { name: 'chevron', className: 'zalf-lp-inline-icon' })),
                ce('span', { className: 'zalf-lp-tree-icon zalf-lp-tree-icon--folder' }, ce(Icon, { name: 'folder', className: 'zalf-lp-inline-icon' })),
                ce('button', {
                    className: 'zalf-lp-tree-title zalf-lp-tree-title--root zalf-lp-tree-title--toggle',
                    onClick: () => toggle('root'),
                    'aria-expanded': rootOpen
                }, rootTitle),
                ce('span', { className: 'zalf-lp-tree-count' },
                    items.length + ' ' + childLabel)
            ),
            rootOpen && ce('ul', { className: 'zalf-lp-tree-children', role: 'group' },
                ...items.map((item, i) => ce(TreeItemNode, {
                    key: item.key || i,
                    item,
                    nodeId: 'item-' + i,
                    expanded: !!expanded['item-' + i],
                    onToggle: toggle
                }))
            )
        )
    );
}

// ─── Main page ────────────────────────────────────────────────────────────────

function DatasetLandingContent() {
    const { t, locale } = useLandingI18n();
    const [resource, setResource] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [mapLayers, setMapLayers] = useState(null);
    const [layersLoading, setLayersLoading] = useState(false);
    const [linkedResources, setLinkedResources] = useState(null);
    const [attributes, setAttributes] = useState(null);
    // the map's download package (zalf-rdm/geonode#659)
    const [downloadPackage, setDownloadPackage] = useState(null);
    const pk = extractPkFromHash();

    useEffect(() => {
        setLoading(true);
        setError(null);
        setResource(null);
        setMapLayers(null);
        setLayersLoading(false);
        setLinkedResources(null);
        setAttributes(null);
        setDownloadPackage(null);
        // Error keys, not texts, so a locale switch re-renders the message in the new language.
        if (!pk) { setError('noIdentifier'); setLoading(false); return; }
        fetchResource(pk)
            .then((res) => { setResource(res); setLoading(false); })
            .catch(() => { setError('loadFailed'); setLoading(false); });
    }, [pk]);

    useEffect(() => {
        if (!resource || !pk || extractTypePrefixFromHash() !== getExpectedTypePrefix(resource)) return;

        // count this visit (zalf-rdm/geonode#823); the backend ignores owner/admins and
        // repeated visits in the same session. A failure must never affect the page.
        axios.post('/api/v2/resources/' + pk + '/view/').catch(() => {});

        axios.get('/api/v2/resources/' + pk + '/linked_resources/')
            .then(({ data }) => setLinkedResources(data))
            .catch(() => setLinkedResources({ linked_to: [], linked_by: [] }));

        if (!resource.resource_type || resource.resource_type === 'dataset') {
            axios.get('/api/v2/datasets/' + pk + '/')
                .then(({ data }) => setAttributes((data.dataset && data.dataset.attribute_set) || []))
                .catch(() => setAttributes([]));
        }

        if (resource.resource_type === 'map') {
            axios.get(downloadPackageUrl(pk))
                .then(({ data }) => setDownloadPackage(data))
                .catch(() => setDownloadPackage(null));
            setLayersLoading(true);
            axios.get('/api/v2/maps/' + pk + '/maplayers/')
                .then(({ data }) => {
                    const dsPks = data.map((l) => l.dataset && l.dataset.pk).filter(Boolean);
                    // the datasets API can serve an empty (untranslated) title;
                    // the resources API reads the raw ResourceBase title instead.
                    const titlesPromise = dsPks.length
                        ? axios.get('/api/v2/resources/', {
                            params: {
                                page_size: dsPks.length,
                                'filter{pk.in}': dsPks
                            },
                            ...paramsSerializer()
                        })
                            .then(({ data: td }) => {
                                const byPk = {};
                                (td.resources || []).forEach((res) => { byPk[res.pk] = res.title; });
                                return byPk;
                            })
                            .catch(() => ({}))
                        : Promise.resolve({});
                    // attribute_set is deferred by default on the datasets list endpoint;
                    // ?include[]=attribute_set opts in and fetches subtype + attributes for
                    // every layer's dataset in a single batched request instead of one per layer
                    const detailsPromise = dsPks.length
                        ? axios.get('/api/v2/datasets/', {
                            params: {
                                page_size: dsPks.length,
                                'filter{pk.in}': dsPks,
                                'include[]': 'attribute_set'
                            },
                            ...paramsSerializer()
                        })
                            .then(({ data: dd }) => {
                                const byPk = {};
                                (dd.datasets || []).forEach((ds) => { byPk[ds.pk] = ds; });
                                return byPk;
                            })
                            .catch(() => ({}))
                        : Promise.resolve({});
                    return Promise.all([titlesPromise, detailsPromise]).then(([titleByPk, detailByPk]) =>
                        data.map((layer) => {
                            const dsPk = layer.dataset && layer.dataset.pk;
                            if (!dsPk) return layer;
                            return { ...layer, datasetDetail: detailByPk[dsPk], resourceTitle: titleByPk[dsPk] };
                        })
                    );
                })
                .then((layers) => { setMapLayers(layers); setLayersLoading(false); })
                .catch(() => { setMapLayers([]); setLayersLoading(false); });
        }
    }, [resource]);

    if (loading) {
        return ce('div', { className: 'zalf-lp-shell' },
            ce('div', { className: 'zalf-lp-state zalf-lp-state--loading' },
                ce('div', { className: 'zalf-lp-spinner' }),
                ce('p', null, t('loading', 'Loading…'))
            )
        );
    }

    if (error || !resource) {
        return ce('div', { className: 'zalf-lp-shell' },
            ce('div', { className: 'zalf-lp-state zalf-lp-state--error' },
                ce('p', null, {
                    noIdentifier: t('noIdentifier', 'No resource identifier found in URL.'),
                    loadFailed: t('loadFailed', 'Could not load resource information.')
                }[error] || t('notFound', 'Resource not found.'))
            )
        );
    }

    // A route is type-specific even though the component is shared. Do not turn a
    // map into a dataset page merely because both paths contain the same global PK.
    if (extractTypePrefixFromHash() !== getExpectedTypePrefix(resource)) {
        return ce('div', { className: 'zalf-lp-shell' },
            ce('div', { className: 'zalf-lp-state zalf-lp-state--error' },
                ce('p', null, interpolate(t('doesNotExist', '{type}: the requested resource does not exist.'), {
                    type: {
                        dataset: t('type.dataset', 'Dataset'),
                        map: t('type.dataCollection', 'Data Collection'),
                        document: t('type.document', 'Document'),
                        'tabular-collection': t('type.tableCollection', 'Table Collection')
                    }[extractTypePrefixFromHash()] || t('type.resource', 'Resource')
                }))
            )
        );
    }

    const r = resource;

    // ── Derived values ──────────────────────────────────────────────────────
    // 'internal' entries are auto-created per maplayer (geonode/maps/models.py) and would
    // otherwise duplicate an entry already covered by mapLayers below — same convention
    // DetailsLinkedResources.jsx uses to split "linkedTo" vs "uses".
    const externalLinkedTo = (linkedResources?.linked_to || []).filter((res) => !res.internal);
    // linked_by is left unfiltered: an 'internal' entry here means another map uses this
    // resource as an actual layer, which is exactly what "Used by" is meant to surface
    // (e.g. on a dataset's page, which maps use it) — unlike linked_to, it's not a
    // duplicate of anything shown elsewhere on this same page.
    const externalLinkedBy = linkedResources?.linked_by || [];

    // "Parts of this data collection" merges the map's real layers with any non-internal
    // linked resources (e.g. supporting documents) not already represented as a layer, so
    // the section reflects everything attached to the map, not just what renders in the viewer.
    const mapLayerPks = new Set((mapLayers || []).map((l) => l.dataset && String(l.dataset.pk)).filter(Boolean));
    const linkedOnlyItems = mapLayers ? externalLinkedTo.filter((res) => !mapLayerPks.has(String(res.pk))) : [];
    const mapContentItems = mapLayers
        ? [
            ...mapLayers.map((layer) => {
                const ds = layer.datasetDetail || layer.dataset || {};
                const subtype = ds.subtype || null;
                const dsPk = ds.pk || layer.dataset?.pk;
                return {
                    key: 'layer-' + (dsPk || layer.name),
                    title: ds.title || layer.dataset?.title || layer.resourceTitle || t('untitledLayer', 'Untitled Layer'),
                    subtype,
                    badgeLabel: subtype ? subtypeLabel(subtype, t) : null,
                    attributes: sortAttributes(ds.attribute_set || []),
                    // every part links to its landing page, layers included
                    href: dsPk ? getLandingHref({ pk: dsPk, resource_type: 'dataset' }) : null,
                    isLinkedOnly: false
                };
            }),
            ...linkedOnlyItems.map((res) => {
                const subtype = res.subtype || null;
                return {
                    key: 'linked-' + res.pk,
                    title: res.title || t('untitled', 'Untitled'),
                    subtype,
                    badgeLabel: subtype ? subtypeLabel(subtype, t) : (res.resource_type ? getResourceTypeLabel(res, t) : null),
                    attributes: [],
                    // built from the type: detail_url of a table is #/tabular/<pk>, which
                    // has no landing route
                    href: getLandingHref(res),
                    isLinkedOnly: true
                };
            })
        ]
        : null;

    const typeLabel = getResourceTypeLabel(r, t);
    const viewerHref = getViewerHref(pk, r);
    const viewerBtnLabel = getViewerButtonLabel(r, t);
    const backHref = '#/';

    const canDownload = (r.perms || []).includes('download_resourcebase');
    const downloadUrls = r.download_urls || [];
    const defaultDownload = downloadUrls.find((d) => d.default) || downloadUrls[0] || null;
    const downloadHref = canDownload && defaultDownload ? defaultDownload.url : null;
    // A map has no download of its own; it offers its package, and only once one exists.
    const isMap = r.resource_type === 'map';
    const packageDownload = isMap ? getPackageDownload(downloadPackage) : null;

    const keywordItems = getKeywordItems(r);
    const thesaurusKeywordGroups = getThesaurusKeywordGroups(r);
    const category = r.category && (r.category.gn_description || r.category.identifier)
        ? { label: r.category.gn_description || r.category.identifier, href: getCategoryFilterHref(r.category) }
        : null;
    const researchDomains = getResearchDomainLabels(r);
    const projects = getProjectLabels(r);
    const projectDescriptions = (r.related_projects || []).map((project) => project && project.description);
    const regions = getRegionLabels(r);
    // shown in the hero instead of "Published by <owner>"; falls back to the owner
    const heroAuthors = getCitationAuthors(r);
    const publishers = (r.publisher || []).filter(Boolean);
    // Role and date labels come from ZalfLandingPageUtils in English; translate them by key.
    const contributorGroups = getContributorGroups(r)
        .map((group) => ({ ...group, label: t('roles.' + group.key, group.label) }));
    // the API embeds licenses as { identifier } only
    const license = r.license?.identifier || null;
    const metadataLicense = r.metadata_license?.identifier || null;
    const spatialType = r.spatial_representation_type?.identifier || (typeof r.spatial_representation_type === 'string' ? r.spatial_representation_type : null);
    const resourceDates = getResourceDates(r)
        .map((d) => ({
            ...d,
            label: t('dates.' + d.key, d.label),
            value: formatDateSafe(d.value, { year: 'numeric', month: 'long', day: 'numeric' }, locale)
        }))
        .filter((d) => d.value);
    const useRestrictions = getRestrictionLabels(r.use_constraint_restrictions);
    const otherRestrictions = getRestrictionLabels(r.restriction_other);
    const useConstraints = r.use_constrains || null;
    const otherConstraints = (r.raw_constraints_other && r.raw_constraints_other !== 'None') ? r.raw_constraints_other : (r.constraints_other || null);
    const hasConstraints = useRestrictions.length || otherRestrictions.length || useConstraints || otherConstraints;
    const methodDescription = r.method_description || null;
    const seriesInformation = r.series_information || null;
    const tableOfContent = r.table_of_content || null;
    const technicalInfo = r.technical_info || null;
    const otherDescription = r.other_description || null;
    const doiUrl = doiToUrl(r.doi);
    const pubDate = formatDateSafe(r.date, { year: 'numeric', month: 'long', day: 'numeric' }, locale);
    const tempStart = formatDateSafe(r.temporal_extent_start, { year: 'numeric', month: 'short' }, locale);
    const tempEnd = formatDateSafe(r.temporal_extent_end, { year: 'numeric', month: 'short' }, locale);
    const dateTypeLabel = r.date_type
        ? t('dateType.' + r.date_type, r.date_type.charAt(0).toUpperCase() + r.date_type.slice(1))
        : t('date', 'Date');
    const fileSizeLabel = formatFileSize(r.file_size);

    const isDataset = !r.resource_type || r.resource_type === 'dataset';

    // abstract_translated is the API field name for the German translation
    const abstractDe = r.abstract_translated || null;

    // Normalise: raw_* fields strip placeholder text GeoNode inserts
    const abstract = (r.raw_abstract && r.raw_abstract !== 'No abstract provided') ? r.raw_abstract : null;
    const supplemental = (r.supplemental_information && r.supplemental_information !== 'No information provided')
        ? r.supplemental_information
        : ((r.raw_supplemental_information && r.raw_supplemental_information !== 'No information provided')
            ? r.raw_supplemental_information
            : null);
    const purpose = (r.raw_purpose && r.raw_purpose !== 'None') ? r.raw_purpose : r.purpose || null;
    const dataQuality = (r.raw_data_quality_statement && r.raw_data_quality_statement !== 'None') ? r.raw_data_quality_statement : r.data_quality_statement || null;
    const dataLineage = r.data_lineage || null;

    const fundings = r.fundings || [];
    const relatedIdentifiers = r.related_identifier || [];

    return ce('div', { className: 'zalf-lp-shell' },

        // ── Breadcrumb ────────────────────────────────────────────────────────
        ce('nav', { className: 'zalf-lp-breadcrumb', 'aria-label': t('breadcrumb', 'Breadcrumb') },
            ce('a', { href: backHref, className: 'zalf-lp-breadcrumb-link' },
                ce(Icon, { name: 'back', className: 'zalf-lp-breadcrumb-icon' }),
                t('catalogue', 'Catalogue')
            ),
            ce('span', { className: 'zalf-lp-breadcrumb-sep' }, '/'),
            ce('span', { className: 'zalf-lp-breadcrumb-current' }, r.title)
        ),

        // ── Hero ──────────────────────────────────────────────────────────────
        ce('div', { className: 'zalf-lp-hero-band' },
            ce('div', { className: 'zalf-lp-hero-inner' },
                ce('div', { className: 'zalf-lp-hero-card' },
                    ce(ShareButton, { uuid: r.uuid, title: r.title }),
                    r.thumbnail_url
                        ? ce('div', { className: 'zalf-lp-hero-thumb' },
                            ce('img', { src: r.thumbnail_url, alt: r.title })
                        )
                        : ce('div', { className: 'zalf-lp-hero-thumb zalf-lp-hero-thumb--placeholder' },
                            ce(Icon, { name: getHeroIconName(r), className: 'zalf-lp-hero-thumb-icon', size: '5rem' })
                        ),
                    ce('div', { className: 'zalf-lp-hero-body' },
                        ce('h1', { className: 'zalf-lp-title' }, r.title),
                        r.subtitle && ce('p', { className: 'zalf-lp-subtitle' }, r.subtitle),
                        r.doi && ce('div', { className: 'zalf-lp-doi-row' },
                            ce('span', { className: 'zalf-lp-doi-label' }, 'DOI'),
                            ce('a', { className: 'zalf-lp-doi-value', href: doiUrl, target: '_blank', rel: 'noopener noreferrer' }, r.doi)
                        ),
                        ce('div', { className: 'zalf-lp-hero-meta' },
                            heroAuthors.length > 0 && ce('span', { className: 'zalf-lp-hero-authors' },
                                ce(Icon, { name: 'user', className: 'zalf-lp-meta-inline-icon' }),
                                ce('span', { className: 'zalf-lp-visually-hidden' }, capitalize(pluralLabel(heroAuthors.length, t('count.author', 'author'), t('count.authors', 'authors'))) + ': '),
                                ce(PeopleInline, { people: heroAuthors })
                            ),
                            pubDate && ce('span', { className: 'zalf-lp-hero-date' },
                                ce(Icon, { name: 'calendar', className: 'zalf-lp-meta-inline-icon' }),
                                dateTypeLabel + ': ', pubDate
                            )
                        ),
                        ce('div', { className: 'zalf-lp-hero-stats' },
                            ce('span', { className: 'zalf-lp-hero-stat', title: t('pageViews', 'Page views') },
                                ce('span', { className: 'zalf-lp-hero-stat-icon' }, ce(Icon, { name: 'eye', className: 'zalf-lp-inline-icon' })),
                                ce('span', { className: 'zalf-lp-hero-stat-value' }, r.popular_count !== null && r.popular_count !== undefined ? r.popular_count : '—'),
                                ce('span', { className: 'zalf-lp-visually-hidden' }, ' ' + t('pageViews', 'Page views'))
                            ),
                            ce('span', { className: 'zalf-lp-hero-stat', title: t('downloads', 'Downloads') },
                                ce('span', { className: 'zalf-lp-hero-stat-icon' }, ce(Icon, { name: 'download', className: 'zalf-lp-inline-icon' })),
                                ce('span', { className: 'zalf-lp-hero-stat-value' }, r.download_count !== null && r.download_count !== undefined ? r.download_count : '—'),
                                ce('span', { className: 'zalf-lp-visually-hidden' }, ' ' + t('downloads', 'Downloads'))
                            )
                        ),
                        ce('div', { className: 'zalf-lp-hero-actions' },
                            ce('a', { className: 'zalf-lp-btn zalf-lp-btn--primary', href: viewerHref },
                                ce('span', { className: 'zalf-lp-btn-icon' }, ce(Icon, { name: 'map', className: 'zalf-lp-inline-icon' })), viewerBtnLabel
                            )
                        )
                    ))
            )
        ),

        // ── Body ──────────────────────────────────────────────────────────────
        ce('div', { className: 'zalf-lp-body' },

            // ── Main column ──────────────────────────────────────────────────
            ce('div', { className: 'zalf-lp-main' },

                // Description: abstract, then every further descriptive text as a
                // collapsible box (zalf-rdm/geonode#823)
                ce(Section, { title: t('section.description', 'Description'), icon: 'description' },
                    ce(TextBlock, { text: abstract || t('noDescription', 'No description available.') }),
                    abstractDe && ce(DescriptionBox, { title: t('box.abstractGerman', 'Description (German)'), icon: 'globe' },
                        ce(TextBlock, { text: abstractDe })
                    ),
                    purpose && ce(DescriptionBox, { title: t('box.purpose', 'Purpose'), icon: 'purpose' },
                        ce(TextBlock, { text: purpose })
                    ),
                    methodDescription && ce(DescriptionBox, { title: t('box.methods', 'Methods'), icon: 'description' },
                        ce(TextBlock, { text: methodDescription })
                    ),
                    seriesInformation && ce(DescriptionBox, { title: t('box.seriesInformation', 'Series Information'), icon: 'layer' },
                        ce(TextBlock, { text: seriesInformation })
                    ),
                    supplemental && ce(DescriptionBox, { title: t('box.supplementalInformation', 'Supplemental Information'), icon: 'info' },
                        ce(SupplementalInformationList, { text: supplemental })
                    ),
                    tableOfContent && ce(DescriptionBox, { title: t('box.tableOfContents', 'Table of Contents'), icon: 'description' },
                        ce(TextBlock, { text: tableOfContent })
                    ),
                    technicalInfo && ce(DescriptionBox, { title: t('box.technicalInformation', 'Technical Information'), icon: 'info' },
                        ce(TextBlock, { text: technicalInfo })
                    ),
                    otherDescription && ce(DescriptionBox, { title: t('box.otherDescription', 'Other Description'), icon: 'description' },
                        ce(TextBlock, { text: otherDescription })
                    )
                ),

                // Contributors: every contact role, named after the DataCite "contributors"
                contributorGroups.length > 0 ? ce(Section, { title: t('section.contributors', 'Contributors'), icon: 'people' },
                    ce('div', { className: 'zalf-lp-roles' },
                        ...contributorGroups.map((group) => ce(ContactRoleBlock, {
                            key: group.key,
                            label: group.label,
                            people: group.people
                        }))
                    )
                ) : null,

                // Temporal Coverage
                (tempStart || tempEnd) ? ce(Section, { title: t('section.temporalCoverage', 'Temporal Coverage'), icon: 'calendar' },
                    ce('div', { className: 'zalf-lp-temporal-bar' },
                        ce('div', { className: 'zalf-lp-temporal-start' },
                            ce('span', { className: 'zalf-lp-temporal-lbl' }, t('start', 'Start')),
                            ce('strong', null, tempStart || '—')
                        ),
                        ce('div', { className: 'zalf-lp-temporal-arrow' }, '→'),
                        ce('div', { className: 'zalf-lp-temporal-end' },
                            ce('span', { className: 'zalf-lp-temporal-lbl' }, t('end', 'End')),
                            ce('strong', null, tempEnd || t('ongoing', 'Ongoing'))
                        )
                    )
                ) : null,

                // Attributes (only for datasets)
                isDataset && attributes && attributes.length > 0
                    ? ce(Section, { title: t('section.attributes', 'Attributes'), icon: 'table' },
                        ce(AttributeTable, { attributes })
                    ) : null,

                // Map contents tree (only for maps / table collections)
                // includes the map's real layers plus any non-internal linked resources
                // (e.g. supporting documents) not already covered by a layer.
                r.resource_type === 'map' && (layersLoading || (mapContentItems && mapContentItems.length > 0))
                    ? ce(Section, {
                        title: r.subtype === 'tabular-collection' ? t('tablesInCollection', 'Tables in this Collection') : t('partsOfCollection', 'Parts of this Data Collection'),
                        icon: r.subtype === 'tabular-collection' ? 'table-collection' : 'map'
                    },
                    layersLoading
                        ? ce(MapContentsSkeleton)
                        : [
                            ce(MapStatsBar, {
                                key: 'stats',
                                items: mapContentItems,
                                isCollection: r.subtype === 'tabular-collection'
                            }),
                            ce(MapContentTree, {
                                key: 'tree',
                                rootTitle: r.title,
                                items: mapContentItems,
                                isCollection: r.subtype === 'tabular-collection'
                            })
                        ]
                    ) : null,

                // Related Identifiers
                relatedIdentifiers.length > 0 ? ce(Section, { title: t('section.relatedIdentifiers', 'Related Identifiers'), icon: 'external' },
                    ce(RelatedIdentifierList, { items: relatedIdentifiers })
                ) : null,

                // Funders
                fundings.length > 0 ? ce(Section, { title: t('section.funding', 'Funding'), icon: 'info' },
                    ce('div', { className: 'zalf-lp-funders' },
                        ...fundings.map((f, i) => ce(FunderCard, { key: i, funder: f }))
                    )
                ) : null,

                // Use Constraints
                hasConstraints ? ce(Section, { title: t('section.useConstraints', 'Use Constraints'), icon: 'lock' },
                    ce('div', { className: 'zalf-lp-meta-list' },
                        ce(MetaItem, { label: t('meta.restrictions', 'Restrictions'), value: useRestrictions.join(', ') }),
                        ce(MetaItem, { label: t('meta.otherRestrictions', 'Other Restrictions'), value: otherRestrictions.join(', ') }),
                        ce(MetaItem, { label: t('meta.useConstraints', 'Use Constraints'), value: useConstraints }),
                        ce(MetaItem, { label: t('meta.otherConstraints', 'Other Constraints'), value: otherConstraints })
                    )
                ) : null,

                // Data Quality
                dataQuality ? ce(Section, { title: t('section.dataQuality', 'Data Quality Statement'), icon: 'info' },
                    ce(TextBlock, { text: dataQuality })
                ) : null,

                // Data Lineage
                dataLineage ? ce(Section, { title: t('section.dataLineage', 'Data Lineage'), icon: 'layer' },
                    ce(TextBlock, { text: dataLineage })
                ) : null,

                // linked resources are listed under "Parts of this Data Collection";
                // the separate "Linked Resources" section was removed (zalf-rdm/geonode#823)
                (externalLinkedBy.length > 0)
                    ? ce(Section, { title: t('section.usedBy', 'Used by'), icon: 'link' },
                        ce('div', { className: 'zalf-lp-linked-grid' },
                            ...externalLinkedBy.map((res, i) => ce(LinkedResourceCard, { key: i, res }))
                        )
                    ) : null
            ),

            // ── Sidebar ──────────────────────────────────────────────────────
            ce('aside', { className: 'zalf-lp-sidebar' },

                // Resource Details card
                ce('div', { className: 'zalf-lp-card' },
                    ce('div', { className: 'zalf-lp-card-header' },
                        ce(CardTitle, { title: t('card.resourceDetails', 'Resource Details'), icon: 'info' })
                    ),
                    ce('div', { className: 'zalf-lp-meta-list' },
                        ce(MetaItem, { label: t('meta.type', 'Type'), value: typeLabel }),
                        publishers.length > 0 && ce(MetaItem, {
                            label: t('meta.publisher', 'Publisher'),
                            value: ce(PeopleInline, { people: publishers })
                        }),
                        ce(MetaItem, { label: t('meta.attribution', 'Attribution'), value: r.attribution }),
                        ce(MetaItem, { label: dateTypeLabel, value: pubDate }),
                        ce(MetaItem, { label: t('meta.version', 'Version'), value: r.edition }),
                        ce(MetaItem, { label: t('meta.language', 'Language'), value: r.language }),
                        isDataset && ce(MetaItem, { label: t('meta.spatialType', 'Spatial Type'), value: spatialType }),
                        isDataset && ce(MetaItem, { label: t('meta.srid', 'SRID'), value: r.srid }),
                        isDataset && ce(MetaItem, { label: t('meta.updateFrequency', 'Update Freq.'), value: r.maintenance_frequency }),
                        r.subtype === 'remote' && r.ows_url && ce(MetaItem, { label: t('meta.serviceUrl', 'Service URL'), value: r.ows_url, link: r.ows_url }),
                        r.resource_type === 'document' && r.extension && ce(MetaItem, { label: t('meta.format', 'Format'), value: r.extension.toUpperCase() }),
                        r.resource_type === 'document' && fileSizeLabel && ce(MetaItem, { label: t('meta.fileSize', 'File Size'), value: fileSizeLabel }),
                        ce(MetaItem, { label: t('meta.license', 'License'), value: license }),
                        ce(MetaItem, { label: t('meta.metadataLicense', 'Metadata License'), value: metadataLicense })
                    )
                ),

                // Access card
                ce('div', { className: 'zalf-lp-card zalf-lp-card--access' },
                    ce(CardTitle, { title: t('card.access', 'Access'), icon: 'lock' }),
                    ce('p', { className: 'zalf-lp-access-desc' },
                        t('accessDescription', 'Explore and interact with this resource in the viewer.')
                    ),
                    ce('a', { className: 'zalf-lp-btn zalf-lp-btn--primary zalf-lp-btn--full', href: viewerHref },
                        ce('span', { className: 'zalf-lp-btn-icon' }, ce(Icon, { name: 'map', className: 'zalf-lp-inline-icon' })), viewerBtnLabel
                    ),
                    packageDownload && ce('a', {
                        className: 'zalf-lp-btn zalf-lp-btn--outline zalf-lp-btn--full',
                        href: packageDownload.href
                    },
                    ce('span', { className: 'zalf-lp-btn-icon' }, ce(Icon, { name: 'download', className: 'zalf-lp-inline-icon' })),
                    t('downloadAll', 'Download all') + ' (ZIP' + (packageDownload.size ? ', ' + formatFileSize(packageDownload.size) : '') + ')'
                    ),
                    isMap ? null : downloadHref
                        ? ce('a', {
                            className: 'zalf-lp-btn zalf-lp-btn--outline zalf-lp-btn--full',
                            href: downloadHref
                        }, ce('span', { className: 'zalf-lp-btn-icon' }, ce(Icon, { name: 'download', className: 'zalf-lp-inline-icon' })), t('download', 'Download'))
                        : ce('span', { className: 'zalf-lp-btn zalf-lp-btn--disabled zalf-lp-btn--full' },
                            ce('span', { className: 'zalf-lp-btn-icon' }, ce(Icon, { name: 'download', className: 'zalf-lp-inline-icon' })), t('downloadLoginRequired', 'Download (login required)')
                        ),
                    ce(MetadataDownload, { r })
                ),

                // Dates (DataCite date types)
                resourceDates.length > 0 ? ce('div', { className: 'zalf-lp-card' },
                    ce(CardTitle, { title: t('card.dates', 'Dates'), icon: 'calendar' }),
                    ce('div', { className: 'zalf-lp-meta-list' },
                        ...resourceDates.map((d) => ce(MetaItem, { key: d.key, label: d.label, value: d.value }))
                    )
                ) : null,

                // Citation card
                ce(CitationCard, { r }),

                // Keywords & Categories: one card, broad to specific, each block explained
                (category || keywordItems.length || thesaurusKeywordGroups.length || researchDomains.length
                    || regions.length || projects.length) ? ce('div', { className: 'zalf-lp-card' },
                        ce(CardTitle, { title: t('card.keywordsCategories', 'Keywords & Categories'), icon: 'tag' }),
                        category && ce(ClassificationBlock, {
                            title: t('class.category', 'Category'),
                            help: t('class.categoryHelp', 'ISO 19115 topic category. Opens all resources of this category.')
                        },
                        ce(Badge, { label: category.label, href: category.href, variant: 'category' })
                        ),
                        keywordItems.length > 0 && ce(ClassificationBlock, {
                            title: t('class.keywords', 'Keywords'),
                            help: t('class.keywordsHelp', 'Free keywords given by the authors. Opens all resources with this keyword.')
                        },
                        ...keywordItems.map((kw) => ce(Badge, { key: 'kw-' + kw.name, label: kw.name, href: kw.href }))
                        ),
                        ...thesaurusKeywordGroups.map((group) => ce(ClassificationBlock, {
                            key: 'thesaurus-' + group.thesaurus,
                            title: group.thesaurus,
                            help: interpolate(t('class.thesaurusHelp', 'Terms from the controlled vocabulary "{thesaurus}".'), { thesaurus: group.thesaurus })
                        },
                        ...group.keywords.map((kw) => ce(Badge, { key: 'tk-' + kw.name, label: kw.name, title: kw.uri || undefined }))
                        )),
                        researchDomains.length > 0 && ce(ClassificationBlock, {
                            title: t('class.researchDomains', 'Research Domains'),
                            help: t('class.researchDomainsHelp', 'Scientific disciplines the data belongs to.')
                        },
                        ...researchDomains.map((domain) => ce(Badge, { key: 'domain-' + domain, label: domain }))
                        ),
                        regions.length > 0 && ce(ClassificationBlock, {
                            title: t('class.regions', 'Regions'),
                            help: t('class.regionsHelp', 'Administrative areas (GADM) covered by the data.')
                        },
                        ...regions.map((rg, index) => ce(Badge, { key: 'region-' + index + '-' + rg, label: rg }))
                        ),
                        projects.length > 0 && ce(ClassificationBlock, {
                            title: t('class.projects', 'Projects'),
                            help: t('class.projectsHelp', 'Research projects in which the data was produced.')
                        },
                        ...projects.map((project, index) => ce(Badge, {
                            key: 'project-' + index + '-' + project,
                            label: project,
                            title: projectDescriptions[index] || undefined
                        }))
                        )
                    ) : null
            )
        )
    );
}

function DatasetLandingPage({ messages = {}, currentLocale = 'en-US' }) {
    const i18n = React.useMemo(
        () => ({ t: createTranslator(messages, 'zalfTheme.landing'), locale: currentLocale }),
        [messages, currentLocale]
    );
    return ce(LandingI18n.Provider, { value: i18n }, ce(DatasetLandingContent));
}

export default connect((state) => ({
    messages: state?.locale?.messages || {},
    currentLocale: state?.locale?.current || 'en-US'
}))(DatasetLandingPage);
