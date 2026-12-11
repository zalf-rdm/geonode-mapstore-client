/**
 * CUSTOM PATH: themes/zalf/plugins/ZalfSharePlugin.jsx
 * REASON: Adds a share action for the stable /landing/<uuid>/ link to the
 * catalogue details panel (zalf-rdm/geonode#812). The card share pill is
 * rendered by ZalfResourcesContainer; both use the same ShareLinkButton.
 * The upstream share action shares the viewer URL and builds embed code,
 * which is not the DOI target.
 */

import { createPlugin } from '@mapstore/framework/utils/PluginsUtils';
import ShareLinkButton from '../components/common/ShareLinkButton';

export default createPlugin('ZalfShare', {
    component: () => null,
    containers: {
        ResourceDetails: {
            name: 'ZalfShareToolbarButton',
            target: 'toolbar',
            position: 1,
            Component: ShareLinkButton,
            doNotHide: true
        }
    }
});
