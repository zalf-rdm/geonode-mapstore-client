/**
 * CUSTOM PATH: themes/zalf/components/common/CatalogueShareButton.jsx
 * REASON: Visible share action on catalogue cards. It replaces the three-dot
 * card menu (zalf-rdm/geonode#812) and shares the stable /landing/<uuid>/ link.
 * It renders the same pill as the landing page share button.
 *
 * Uses React.createElement — themes/ is outside babel-loader include.
 */

import React from 'react';
import ShareLinkButton from './ShareLinkButton';

const ce = React.createElement;

export default function CatalogueShareButton({ resource, className }) {
    return ce(ShareLinkButton, { resource, className });
}
