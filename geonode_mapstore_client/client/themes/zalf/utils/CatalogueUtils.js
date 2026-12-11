import get from 'lodash/get';

export const hasCatalogueMetadataValue = (resource, path) => {
    const value = get(resource, path);
    return value !== undefined && value !== null && value !== '';
};

export const filterCatalogueMetadata = (metadata = [], resource = {}) => metadata
    .map((entry) => entry.path === 'group.title' && resource.group?.logo
        ? { ...entry, image: { value: resource.group.logo } }
        : entry)
    .filter((entry) => !entry.hideIfEmpty || hasCatalogueMetadataValue(resource, entry.path));

/**
 * Merge the group profile fetched from /api/v2/groups/ into the resource group
 * stub. The resource API only embeds `{ pk, name }`, while the card needs the
 * display title and the logo (zalf-rdm/geonode#812).
 */
export const enrichCatalogueGroup = (resource = {}, groupProfilesByPk = {}) => {
    const groupPk = resource.group?.pk;
    const profile = groupPk && groupProfilesByPk[groupPk];
    if (!profile) {
        return resource;
    }
    return {
        ...resource,
        group: {
            ...resource.group,
            title: profile.title || resource.group.name,
            logo: profile.logo || null
        }
    };
};

export const ensureCatalogueThumbnail = (resource = {}) => {
    const resourceInfo = resource?.['@extras']?.info || {};
    const thumbnailUrl = resource.thumbnail_url || resourceInfo.thumbnailUrl;
    if (!thumbnailUrl) {
        return resource;
    }
    return {
        ...resource,
        '@extras': {
            ...resource['@extras'],
            info: {
                ...resourceInfo,
                thumbnailUrl
            }
        }
    };
};
