import expect from 'expect';
import {
    getCategoryFilterHref,
    getContributorGroups,
    getKeywordItems,
    getLandingHref,
    getLandingShareUrl,
    getMetadataDownloadFilename,
    getMetadataDownloadOptions,
    getMetadataDownloadUrl,
    getResourceDates,
    getRestrictionLabels,
    getThesaurusKeywordGroups,
    getProjectLabels,
    getRegionLabels,
    getResearchDomainLabels,
    parseSupplementalInformation
} from '../ZalfLandingPageUtils';

describe('ZALF landing-page metadata helpers', () => {
    it('orders structured research domains and ignores empty entries', () => {
        expect(getResearchDomainLabels({
            research_domains: [
                { name: 'Remote Sensing', order_id: 2 },
                { name: '', order_id: 0 },
                { name: 'Soil Science', order_id: 1 }
            ]
        })).toEqual(['Soil Science', 'Remote Sensing']);
    });

    it('renders grouped research-domain names as separate labels', () => {
        expect(getResearchDomainLabels({
            research_domains: [{
                name: 'Crop Production, Plant Nutrition, Agricultural Engineering',
                order_id: 3
            }]
        })).toEqual([
            'Crop Production',
            'Plant Nutrition',
            'Agricultural Engineering'
        ]);
    });

    it('uses the display name for each related project', () => {
        expect(getProjectLabels({
            related_projects: [
                { display_name: 'BonaRes - DiControl', label: 'DiControl' },
                { label: 'Legacy project' },
                'Project supplied as text',
                null
            ]
        })).toEqual([
            'BonaRes - DiControl',
            'Legacy project',
            'Project supplied as text'
        ]);
    });

    it('splits supplemental information into label and value rows', () => {
        expect(parseSupplementalInformation(
            'Submission reference: 202606051868\nResearch question: What is the background?'
        )).toEqual([
            { label: 'Submission reference', value: '202606051868' },
            { label: 'Research question', value: 'What is the background?' }
        ]);
    });

    it('keeps supplemental values containing colons intact', () => {
        expect(parseSupplementalInformation('Source: https://example.org/data')).toEqual([
            { label: 'Source', value: 'https://example.org/data' }
        ]);
    });

    it('prefers geo keywords ordered by hierarchy level', () => {
        expect(getRegionLabels({
            geo_keywords: [
                { name: 'Lagoa Grande', level: 2 },
                { name: 'Brazil', level: 0 },
                { name: 'Pernambuco', level: 1 }
            ],
            regions: [{ name: 'Legacy region' }]
        })).toEqual(['Brazil', 'Pernambuco', 'Lagoa Grande']);
    });

    it('falls back to legacy regions when geo keywords are absent', () => {
        expect(getRegionLabels({
            geo_keywords: [],
            regions: [{ name: 'Brazil' }]
        })).toEqual(['Brazil']);
    });
});

describe('ZALF landing-page links and grouped metadata (#823)', () => {
    it('builds landing links from the resource type, including tabular datasets', () => {
        expect(getLandingHref({ pk: 1, resource_type: 'dataset', subtype: 'tabular', detail_url: '/catalogue/#/tabular/1' }))
            .toBe('/catalogue/#/landing/dataset/1');
        expect(getLandingHref({ pk: 2, resource_type: 'dataset', subtype: 'vector' })).toBe('/catalogue/#/landing/dataset/2');
        expect(getLandingHref({ pk: 3, resource_type: 'map' })).toBe('/catalogue/#/landing/map/3');
        expect(getLandingHref({ pk: 4, resource_type: 'map', subtype: 'tabular-collection' }))
            .toBe('/catalogue/#/landing/tabular-collection/4');
        expect(getLandingHref({ pk: 5, resource_type: 'document' })).toBe('/catalogue/#/landing/document/5');
        expect(getLandingHref({ pk: 6, resource_type: 'geostory', detail_url: '/catalogue/#/geostory/6' }))
            .toBe('/catalogue/#/geostory/6');
        expect(getLandingHref({})).toBe(null);
    });

    it('lists every non-empty contributor role once, authors first', () => {
        const groups = getContributorGroups({
            metadata_author: [{ username: 'a' }],
            author: [{ username: 'a' }],
            publisher: [{ username: 'p' }],
            sponsor: [],
            rights_holder: null
        });
        expect(groups.map((group) => group.key)).toEqual(['author', 'publisher']);
        expect(groups[0].label).toBe('Authors');
    });

    it('links a category to the catalogue category filter', () => {
        expect(getCategoryFilterHref({ identifier: 'farming' }))
            .toBe('/catalogue/#/?filter%7Bcategory.identifier.in%7D=farming');
        expect(getCategoryFilterHref(null)).toBe(null);
    });

    it('sorts keywords and links them to the keyword filter', () => {
        expect(getKeywordItems({ keywords: [{ name: 'soil', slug: 'soil' }, { name: 'Crop' }, 'yield'] })).toEqual([
            { name: 'Crop', href: '/catalogue/#/?q=Crop' },
            { name: 'soil', href: '/catalogue/#/?filter%7Bkeywords.slug.in%7D=soil' },
            { name: 'yield', href: '/catalogue/#/?q=yield' }
        ]);
    });

    it('groups thesaurus keywords by thesaurus', () => {
        expect(getThesaurusKeywordGroups({
            tkeywords: [
                { name: 'Soil', uri: 'http://x/soil', thesaurus: { name: 'GEMET' } },
                { name: 'Agriculture', thesaurus: { name: 'GEMET' } },
                { name: '' }
            ]
        })).toEqual([{
            thesaurus: 'GEMET',
            keywords: [{ name: 'Agriculture', uri: null }, { name: 'Soil', uri: 'http://x/soil' }]
        }]);
    });

    it('returns only the dates that are set, in DataCite order', () => {
        expect(getResourceDates({ date_available: '2026-01-02', date_created: '2025-05-01', date_valid: null })
            .map((date) => date.key)).toEqual(['date_created', 'date_available']);
    });

    it('reads restriction identifiers from objects or plain values', () => {
        expect(getRestrictionLabels([{ identifier: 'license' }, 'copyright', null])).toEqual(['license', 'copyright']);
        expect(getRestrictionLabels(undefined)).toEqual([]);
    });

    it('builds metadata download URLs for a resource', () => {
        expect(getMetadataDownloadUrl(42, 'iso')).toBe('/api/v2/metadata_download/42/iso/');
        expect(getMetadataDownloadUrl(42, 'dublin-core')).toBe('/api/v2/metadata_download/42/dublin-core/');
        expect(getMetadataDownloadUrl(null, 'iso')).toBe(null);
        expect(getMetadataDownloadUrl(42, '')).toBe(null);
    });

    it('offers the metadata formats present in the resource links', () => {
        const options = getMetadataDownloadOptions({
            pk: 42,
            links: [
                { name: 'ISO', link_type: 'metadata' },
                { name: 'BonaRes', link_type: 'metadata' },
                { name: 'Dublin Core', link_type: 'metadata' },
                { name: 'Original', link_type: 'uploaded' }
            ]
        });

        expect(options.map((option) => option.key)).toEqual(['iso', 'bonares', 'dublin-core']);
        expect(options[0].href).toBe('/api/v2/metadata_download/42/iso/');
        expect(options[1].href).toBe('/api/v2/metadata_download/42/bonares/');
        expect(options[2].href).toBe('/api/v2/metadata_download/42/dublin-core/');
    });

    it('always keeps ISO and BonaRes even when the metadata links omit them', () => {
        const options = getMetadataDownloadOptions({
            pk: 42,
            links: [{ name: 'DataCite', link_type: 'metadata' }]
        });

        expect(options.map((option) => option.key)).toEqual(['iso', 'bonares', 'datacite']);
    });

    it('offers all metadata formats when the resource API returns no links', () => {
        const options = getMetadataDownloadOptions({ pk: 42 });

        expect(options.map((option) => option.key)).toEqual(['iso', 'bonares', 'datacite', 'dublin-core']);
    });

    it('derives a download filename from the resource title', () => {
        expect(getMetadataDownloadFilename({ pk: 42, title: 'Böden & Wasser: 2026' }, 'iso'))
            .toBe('boden-wasser-2026-iso.xml');
        expect(getMetadataDownloadFilename({ pk: 42, title: '' }, 'datacite'))
            .toBe('resource-42-datacite.xml');
    });

    it('builds the stable landing share URL from the resource UUID', () => {
        expect(getLandingShareUrl('abc-123')).toBe(window.location.origin + '/landing/abc-123/');
        expect(getLandingShareUrl('')).toBe(null);
        expect(getLandingShareUrl()).toBe(null);
    });
});
