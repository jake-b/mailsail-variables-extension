/**
 * Mainsail Variables Extension - Sidebar Injection Script
 * Injects a "Variables" menu item into mainsail's Vuetify navigation drawer.
 * When clicked, shows an iframe in the main content area instead of navigating away.
 */
(function() {
    'use strict';

    const ITEM_ID = 'mainsail-variables-nav-item';
    const IFRAME_ID = 'mainsail-variables-iframe';
    const STYLE_ID = 'mainsail-variables-style';
    const ROUTE_PATH = '/variables';
    const TARGET_URL = '/variables.html';
    const SVG_ICON = `<svg xmlns="http://www.w3.org/2000/svg" xml:space="preserve" width="24" height="24" class="v-icon__svg" viewBox="0 0 24 24"><path d="M938.607 859.592v-78.116c0-58.221 18.92-86.847 71.807-96.065 34.45-6.308 49.974-30.568 49.974-70.838 0-42.695-16.495-64.044-49.974-69.866-52.398-9.704-71.807-37.844-71.807-96.066v-77.63c0-126.632-61.133-180.973-188.252-180.973-14.07 0-26.685 1.455-36.389 4.851-27.655 8.249-39.784 27.17-39.784 49.004 0 24.745 11.159 39.785 33.962 46.093 5.337 1.455 11.16 2.425 17.467 3.396 55.796 5.822 77.63 29.111 77.63 94.126v98.977c0 69.867 44.636 111.592 127.117 120.81v15.527c-82.48 8.733-127.117 50.459-127.117 120.81v99.463c0 64.53-21.834 88.303-77.63 94.126-5.822.485-11.645 1.455-16.981 2.915-23.29 6.306-34.448 21.341-34.448 46.092 0 23.282 13.585 42.69 43.666 50.456 9.218 2.423 20.377 3.883 32.507 3.883 127.119 0 188.252-54.339 188.252-180.975m-625.286 0c0 126.636 60.648 180.975 187.766 180.975 12.615 0 23.29-1.46 32.507-3.883 30.567-7.766 44.152-27.174 44.152-50.456 0-24.75-11.644-39.786-34.933-46.092-4.852-1.46-10.674-2.43-16.982-2.915-55.796-5.823-77.629-29.596-77.629-94.126v-99.463c0-70.351-44.637-112.077-127.118-120.81v-15.526c82.481-9.219 127.118-50.944 127.118-120.811v-98.977c0-65.015 21.833-88.304 77.63-94.126 6.307-.97 12.13-1.94 17.466-3.396 23.29-6.308 34.448-21.348 34.448-46.093 0-21.833-12.614-40.755-39.785-49.004-10.189-3.396-22.319-4.851-36.874-4.851-127.118 0-187.766 54.34-187.766 180.973v77.63c0 58.222-19.893 86.362-72.292 96.066-33.478 5.822-49.49 27.17-49.49 69.866 0 40.27 15.526 64.53 49.49 70.838 53.37 9.218 72.292 37.844 72.292 96.065zM258.59-168.943C16.864-166.59-178.98 30.344-176.592 268.659l7.101 708.842c2.388 238.316 202.138 431.396 443.863 429.042l718.981-7.001c241.727-2.354 437.572-199.286 435.185-437.602l-7.102-708.842c-2.387-238.315-202.14-431.396-443.866-429.043Zm1.58 157.805 718.982-7.001c155.093-1.51 280.69 119.892 282.222 272.795l7.101 708.842c1.532 152.905-121.609 276.728-276.702 278.238l-718.98 7.001c-155.091 1.51-280.688-119.89-282.22-272.795L-16.529 267.1C-18.061 114.197 105.079-9.628 260.17-11.138" style="fill-rule:nonzero;stroke-width:.84417" transform="rotate(.566 -328.13 368.697)scale(.01387 .01407)"/></svg>`;

    let isActive = false;
    let mainContent = null;

    function normalizePathname(pathname) {
        if (!pathname) return '/';
        return pathname.length > 1 && pathname.endsWith('/')
            ? pathname.slice(0, -1)
            : pathname;
    }

    function isVariablesRoute(pathname) {
        return normalizePathname(pathname || window.location.pathname) === ROUTE_PATH;
    }

    function updateHistoryForVariables(replace) {
        if (isVariablesRoute()) return;
        const method = replace ? 'replaceState' : 'pushState';
        window.history[method](null, '', ROUTE_PATH);
    }

    // Inject a <style> element to override the blue bar when Variables is active
    // and handle theme-aware coloring for our nav item
    function ensureStyle() {
        if (document.getElementById(STYLE_ID)) return;
        const style = document.createElement('style');
        style.id = STYLE_ID;
        style.textContent = `
            body.mainsail-variables-active .v-navigation-drawer .active-nav-item {
                border-right-color: transparent !important;
            }
            #${ITEM_ID}.v-list-item--active {
                border-right: 4px solid var(--v-primary-base);
            }
            .theme--light #${ITEM_ID} {
                color: rgba(0, 0, 0, 0.87);
            }
            .theme--dark #${ITEM_ID} {
                color: rgba(255, 255, 255, 0.87);
            }
        `;
        document.head.appendChild(style);
    }

    function getMainContent() {
        return document.querySelector('.v-main');
    }

    function showVariables(options) {
        const opts = options || {};
        mainContent = getMainContent();
        if (!mainContent) return;

        isActive = true;
        document.body.classList.add('mainsail-variables-active');

        if (opts.updateHistory !== false) {
            updateHistoryForVariables(!!opts.replaceHistory);
        }

        for (const child of mainContent.children) {
            if (child.id !== IFRAME_ID) {
                child.dataset.mvHidden = child.style.display;
                child.style.display = 'none';
            }
        }

        let iframe = document.getElementById(IFRAME_ID);
        if (!iframe) {
            iframe = document.createElement('iframe');
            iframe.id = IFRAME_ID;
            iframe.src = TARGET_URL;
            iframe.style.cssText = 'width:100%;height:100%;border:none;display:block;';
            mainContent.appendChild(iframe);
        } else {
            iframe.style.display = 'block';
        }

        updateActiveState();
        deactivateOtherNavItems();
    }

    function hideVariables() {
        if (!mainContent) return;

        isActive = false;
        document.body.classList.remove('mainsail-variables-active');

        const iframe = document.getElementById(IFRAME_ID);
        if (iframe) {
            iframe.style.display = 'none';
        }

        for (const child of mainContent.children) {
            if (child.id !== IFRAME_ID && child.dataset.mvHidden !== undefined) {
                child.style.display = child.dataset.mvHidden;
                delete child.dataset.mvHidden;
            }
        }

        updateActiveState();
    }

    function syncRouteState(options) {
        if (isVariablesRoute()) {
            showVariables({
                updateHistory: false,
                replaceHistory: options && options.replaceHistory
            });
            return;
        }
        if (isActive) {
            hideVariables();
        }
    }

    function updateActiveState() {
        const item = document.getElementById(ITEM_ID);
        if (!item) return;
        if (isActive) {
            item.classList.add('v-list-item--active');
        } else {
            item.classList.remove('v-list-item--active');
        }
    }

    function deactivateOtherNavItems() {
        const navDrawer = document.querySelector('.v-navigation-drawer');
        if (!navDrawer) return;
        const items = navDrawer.querySelectorAll('.v-list-item');
        for (const el of items) {
            if (el.id !== ITEM_ID && el.classList.contains('v-list-item--active')) {
                el.classList.remove('v-list-item--active');
            }
        }
    }

    function createNavItem(templateItem) {
        const item = document.createElement('div');
        item.id = ITEM_ID;

        const baseClass = templateItem.className
            .replace(/v-list-item--active/g, '')
            .replace(/v-list-item--variant-[^\s]*/g, '')
            .replace(/active-nav-item/g, '')
            .replace(/router-link-active/g, '')
            .replace(/router-link-exact-active/g, '')
            .replace(/\s+/g, ' ')
            .trim();
        item.className = baseClass;
        item.style.cursor = 'pointer';

        const prependEl = templateItem.querySelector('.v-list-item__prepend');
        const contentEl = templateItem.querySelector('.v-list-item__content');

        if (prependEl && contentEl) {
            item.innerHTML = `
                <div class="${prependEl.className}">
                    <div class="v-icon" style="display:inline-flex;align-items:center;justify-content:center;">
                        ${SVG_ICON}
                    </div>
                </div>
                <div class="${contentEl.className}">
                    <div class="v-list-item-title">Variables</div>
                </div>
            `;
        } else {
            item.innerHTML = `
                <div class="v-list-item__icon" style="margin-right:16px;display:inline-flex;align-items:center;">
                    ${SVG_ICON}
                </div>
                <div class="v-list-item__content">
                    <div class="v-list-item__title">Variables</div>
                </div>
            `;
        }

        item.addEventListener('click', function(e) {
            e.preventDefault();
            e.stopPropagation();
            if (isActive) return;
            showVariables();
        });

        return item;
    }

    // Core injection logic
    // We inject OUTSIDE the v-list (which Vue owns and re-patches),
    // appending to the overlay-scrollbars container instead.
    // This prevents Vue's virtual DOM diffing from removing our element.
    function ensureInjected() {
        const navDrawer = document.querySelector('.v-navigation-drawer');
        if (!navDrawer) return;

        const navList = navDrawer.querySelector('.v-list');
        if (!navList) return;

        // The scrollbar container is the v-list's parent — Vue doesn't
        // manage its children list, so our element won't be removed by patching.
        const scrollContainer = navList.parentElement;
        if (!scrollContainer) return;

        // Check if already injected in this container
        const ourItem = scrollContainer.querySelector('#' + ITEM_ID);
        if (ourItem) return;

        // If we're re-injecting after reconnect, keep Variables active only
        // when the browser is still on /variables.
        if (isActive && !isVariablesRoute()) {
            hideVariables();
        }

        // Need a template item to copy classes from
        const existingItems = navList.querySelectorAll('.v-list-item');
        if (existingItems.length === 0) return;

        let templateItem = existingItems[0];
        for (const el of existingItems) {
            if (!el.classList.contains('v-list-item--active')) {
                templateItem = el;
                break;
            }
        }

        const item = createNavItem(templateItem);
        // Append after the v-list, inside the scroll container
        scrollContainer.appendChild(item);

        updateActiveState();

        if (isVariablesRoute()) {
            showVariables({ updateHistory: false, replaceHistory: true });
        }

        // Listen for clicks on nav items inside the v-list to deactivate us
        navList.addEventListener('click', function(e) {
            const clickedItem = e.target.closest('.v-list-item');
            if (clickedItem && clickedItem.id !== ITEM_ID && isActive) {
                hideVariables();
            }
        });
    }

    // Use MutationObserver with throttling to re-inject when Vue
    // replaces DOM during reconnects/state changes.
    function startWatching() {
        ensureStyle();
        ensureInjected();

        syncRouteState({ replaceHistory: true });

        window.addEventListener('popstate', function() {
            syncRouteState();
        });

        let pending = false;
        const observer = new MutationObserver(function() {
            if (pending) return;
            if (document.getElementById(ITEM_ID)) return;
            pending = true;
            requestAnimationFrame(function() {
                pending = false;
                ensureInjected();
            });
        });
        observer.observe(document.body, { childList: true, subtree: true });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', startWatching);
    } else {
        startWatching();
    }
})();
