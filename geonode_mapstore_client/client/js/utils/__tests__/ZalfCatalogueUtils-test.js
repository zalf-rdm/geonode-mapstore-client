import expect from 'expect';
import {
    enrichCatalogueGroup,
    ensureCatalogueThumbnail,
    filterCatalogueMetadata,
    hasCatalogueMetadataValue
} from '../../../themes/zalf/utils/CatalogueUtils';

describe('ZALF catalogue utilities', () => {
    it('treats zero as a meaningful statistic', () => {
        expect(hasCatalogueMetadataValue({ views: 0 }, 'views')).toBe(true);
    });

    it('hides only metadata configured to disappear when empty', () => {
        const metadata = [
            { path: 'title' },
            { path: 'popular_count', hideIfEmpty: true },
            { path: 'download_count', hideIfEmpty: true },
            { path: 'group.title', hideIfEmpty: true }
        ];
        expect(filterCatalogueMetadata(metadata, {
            title: 'Dataset',
            popular_count: null,
            download_count: 0,
            group: { title: '' }
        })).toEqual([
            { path: 'title' },
            { path: 'download_count', hideIfEmpty: true }
        ]);
    });

    it('maps the API thumbnail into the resource card information', () => {
        expect(ensureCatalogueThumbnail({
            thumbnail_url: '/uploaded/thumb.jpg',
            '@extras': { info: { icon: { glyph: 'file' } } }
        })).toEqual({
            thumbnail_url: '/uploaded/thumb.jpg',
            '@extras': {
                info: {
                    icon: { glyph: 'file' },
                    thumbnailUrl: '/uploaded/thumb.jpg'
                }
            }
        });
    });

    it('merges the group profile title and logo into the resource group stub', () => {
        expect(enrichCatalogueGroup({
            pk: 1,
            group: { pk: 7, name: 'soil-team' }
        }, {
            7: { title: 'Soil Team', logo: 'https://example.org/soil.png' }
        })).toEqual({
            pk: 1,
            group: {
                pk: 7,
                name: 'soil-team',
                title: 'Soil Team',
                logo: 'https://example.org/soil.png'
            }
        });
    });

    it('keeps the resource unchanged when its group profile is not loaded', () => {
        const resource = { pk: 1, group: { pk: 7, name: 'soil-team' } };
        expect(enrichCatalogueGroup(resource, {})).toBe(resource);
    });

    it('adds the group logo to the group.title card entry', () => {
        expect(filterCatalogueMetadata([{ path: 'group.title' }], {
            group: { title: 'Soil Team', logo: 'https://example.org/soil.png' }
        })).toEqual([{
            path: 'group.title',
            image: { value: 'https://example.org/soil.png' }
        }]);
    });
});
