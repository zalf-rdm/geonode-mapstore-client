/**
 * CUSTOM PATH: themes/zalf/components/common/ShareLinkButton.jsx
 * REASON: Reusable share action for the catalogue cards and the details panel
 * (zalf-rdm/geonode#812). It shares the stable /landing/<uuid>/ link, the same
 * target as the landing page share button (zalf-rdm/geonode#823), instead of
 * the viewer or catalogue URL.
 *
 * Uses React.createElement — themes/ is outside babel-loader include.
 */

import React, { useEffect, useRef, useState } from 'react';
import { Glyphicon } from 'react-bootstrap';
import Message from '@mapstore/framework/components/I18N/Message';
import { getLandingShareUrl } from '../../../../js/utils/ZalfLandingPageUtils';

const ce = React.createElement;

export default function ShareLinkButton({
    resource,
    component,
    ...props
}) {
    const [copied, setCopied] = useState(false);
    const timeoutRef = useRef();
    const url = getLandingShareUrl(resource?.uuid);

    useEffect(() => () => clearTimeout(timeoutRef.current), []);

    if (!url) {
        return null;
    }

    function markCopied() {
        setCopied(true);
        clearTimeout(timeoutRef.current);
        timeoutRef.current = setTimeout(() => setCopied(false), 1600);
    }

    function copyLink() {
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(url)
                .then(markCopied)
                .catch((error) => console.error('Failed to copy landing link: ', error));
        } else {
            console.warn('Clipboard API not available');
        }
    }

    function handleShare(event) {
        if (event && event.preventDefault) {
            event.preventDefault();
        }
        if (event && event.stopPropagation) {
            event.stopPropagation();
        }
        if (navigator.share) {
            // A cancelled share dialog rejects; only fall back on real errors.
            navigator.share({ title: resource?.title, url }).catch((error) => {
                if (error && error.name !== 'AbortError') {
                    copyLink();
                }
            });
        } else {
            copyLink();
        }
    }

    const Component = component;
    if (Component) {
        return ce(Component, {
            ...props,
            glyph: copied ? 'check' : 'share-alt',
            labelId: copied
                ? 'zalfTheme.catalogue.resourceLinkCopied'
                : 'zalfTheme.catalogue.shareResourceLink',
            square: true,
            onClick: handleShare
        });
    }

    // Same visual language as the landing page share button (zalf-rdm/geonode#823):
    // a compact white pill with a green border and the share label.
    return ce('button', {
        ...props,
        type: 'button',
        className: 'zalf-catalogue-share-pill' + (copied ? ' is-copied' : '')
            + (props.className ? ` ${props.className}` : ''),
        onClick: handleShare
    },
    ce(Glyphicon, { glyph: copied ? 'ok' : 'share-alt', 'aria-hidden': 'true' }),
    ce('span', { className: 'zalf-catalogue-share-pill-label' },
        ce(Message, { msgId: copied ? 'zalfTheme.landing.linkCopied' : 'zalfTheme.landing.share' })
    )
    );
}
