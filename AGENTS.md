# Mainsail Variables Extension

## Overview

This project adds a "Variables" page to the Mainsail web interface (Klipper's web frontend). It injects a sidebar navigation item into Mainsail's Vue/Vuetify UI and displays all printer object variables from Klipper in a searchable, filterable table with inline editing capabilities.

## Architecture

Mainsail is a **pre-built static Vue SPA** served by nginx. It has no plugin/extension API. This extension works by:

1. **nginx `sub_filter`** — Injects a `<script>` tag into Mainsail's `index.html` at serve time
2. **DOM injection** — The script uses a MutationObserver to detect Mainsail's Vuetify navigation drawer rendering, then appends a "Variables" nav item
3. **history-aware iframe embedding** — Clicking the nav item updates the browser URL to `/variables`, hides Mainsail's main content, and shows an iframe containing the variables page, preserving the sidebar/topbar shell
4. **Moonraker API** — The variables page queries Klipper's printer objects via Moonraker's REST API

## File Structure

```
~/mainsail-variables-extension/
├── AGENTS.md                          # This file
├── install.sh                         # Install/uninstall script
├── mainsail-variables-extension.js    # Sidebar injection script (loaded into mainsail)
├── mainsail-variables-extension.conf  # nginx sub_filter snippet
└── variables.html                     # Standalone variables page (shown in iframe)
```

## How It's Installed

`install.sh` does the following:

**Install:**
- Symlinks `variables.html` → `~/mainsail/variables.html`
- Symlinks `mainsail-variables-extension.js` → `~/mainsail/mainsail-variables-extension.js`
- Adds one `include` line to `/etc/nginx/sites-enabled/mainsail` pointing to `mainsail-variables-extension.conf`
- Reloads nginx (only if changes were made)

**Uninstall (`--uninstall`):**
- Removes the two symlinks
- Removes the `include` line from the nginx config
- Reloads nginx

The install script is idempotent — running it multiple times is safe. It checks symlink targets and skips if already correct.

## Routing Behavior

- Mainsail's existing nginx `try_files $uri $uri/ /index.html;` fallback already routes `/variables` to the main SPA shell, so no custom nginx location is required for this extension route.
- The injected script treats `/variables` as the extension route and keeps the iframe source at `/variables.html`.
- Clicking the injected Variables item uses the History API to push `/variables` into the browser bar.
- Opening `/variables` directly loads the normal Mainsail shell, then the injected script detects the pathname and auto-selects Variables.
- A `popstate` listener keeps browser back/forward navigation in sync with showing or hiding the iframe view.

## Key Technical Details

### Moonraker API Endpoints Used

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `/printer/objects/list` | GET | List all available printer objects |
| `/printer/objects/query` | POST | Query all object attributes (JSON body: `{objects: {name: null, ...}}`) |
| `/printer/gcode/script` | POST | Execute gcode commands (for editing values) |

POST is used for `/printer/objects/query` because object names contain spaces and the full list exceeds URL length limits.

### Editable Values

Two types of values can be edited:

1. **gcode_macro variables** — Sent via `SET_GCODE_VARIABLE MACRO=<name> VARIABLE=<var> VALUE=<value>`
2. **save_variables** — Sent via `SAVE_VARIABLE VARIABLE=<name> VALUE=<value>`

Detection is path-based:
- `gcode_macro <MACRO_NAME>.<variable_name>` → gcode_macro variable
- `save_variables.variables.<key>` → save_variable

The `save_variables` object from Klipper's API returns a single `variables` dict containing all saved variables. The `flatten()` function has a special case to expand `save_variables.variables` into individual rows (e.g., `save_variables.variables.my_var`) so each one is independently editable. Both `SET_GCODE_VARIABLE` and `SAVE_VARIABLE` use Python's `ast.literal_eval` to parse the VALUE parameter, so the same `toPythonRepr()` formatting applies to both. `SAVE_VARIABLE` additionally requires the variable name to be lowercase (enforced by Klipper).

### Default Value Comparison

gcode_macro variables have defaults stored in `configfile.config["gcode_macro NAME"]["variable_<name>"]`. The comparison uses `parsePythonValue()` to parse the config string into a native JS value, then `deepEqual()` to compare against `row.rawValue` (the actual runtime value from the API). This approach avoids all formatting/string comparison issues.

`parsePythonValue()` handles:
- Stripping outer single quotes (configfile serialization wrapper)
- JSON parsing (handles `"string"`, arrays, objects)
- Python syntax: `True`/`False`/`None` → `true`/`false`/`null`
- Trailing commas in Python dicts/lists
- Shorthand floats: `0.` → `0.0`
- Bare comma-separated numbers: `16.5, 304.90` → `[16.5, 304.9]` (only when all parts are numeric and value wasn't explicitly quoted)
- Explicitly quoted values (`'toolchange,runout,...'`) are returned as strings without further parsing

Key distinction: if the config value is wrapped in single quotes (e.g., `'toolchange,runout,...'`), it's treated as a string literal and the comma-separated array fallback is skipped. This prevents string values containing commas from being incorrectly parsed as arrays.

### Sending Values to Klipper

`SET_GCODE_VARIABLE VALUE=` is parsed by Klipper's gcode command parser (splits on spaces for key=value) and then evaluated with Python's `ast.literal_eval`. This means:

- Numbers pass directly: `VALUE=42`
- Booleans use Python syntax: `VALUE=True`, `VALUE=False`
- Strings need single-quote wrapping around double quotes: `VALUE='"mystring"'`
- Arrays/objects need single-quote wrapping: `VALUE='[1, 2, 3]'`, `VALUE='{"key": "val"}'`
- Values containing spaces MUST be quoted or the gcode parser will split them

`formatValueForGcode(val)` takes a native JS value and produces the correctly formatted string for the VALUE= parameter. `formatGcodeValue(val)` does the same but takes a string input (from the inline editor) and tries to detect the type.

For reset-to-default: the config default is first parsed with `parsePythonValue()` into a native JS value, then formatted with `formatValueForGcode()`. This ensures correct quoting regardless of how the value was originally written in the config file.

### Sidebar Injection (`mainsail-variables-extension.js`)

- Injects nav item **outside** the `.v-list` element, appending to its parent (`overlay-scrollbars` container) instead. This is critical because Vue's virtual DOM diffing re-patches `.v-list` children on every reactive update, which would remove any element injected inside the list.
- Uses a `MutationObserver` on `document.body` (subtree, childList) to detect when the nav drawer is re-created (e.g., after reconnect). Throttled via `requestAnimationFrame` and short-circuits if the element still exists.
- Clones classes from a non-active `.v-list-item` to match Vuetify styling
- Click handler hides Mainsail's `.v-main` children and shows an iframe
- Click handler also updates browser history to `/variables`
- Listens for clicks on other nav items (inside the `.v-list`) to hide the iframe and restore content
- Active state management: adds/removes `v-list-item--active` class appropriately
- On initial load and browser `popstate`, the script checks `window.location.pathname` and shows/hides Variables accordingly
- Blue bar override: Mainsail uses `border-right: 4px solid` on `.active-nav-item` (Vue Router-driven, scoped). Since we can't remove Vue Router's active state, a `<style>` element with `body.mainsail-variables-active .active-nav-item { border-right-color: transparent }` hides it when Variables is selected. Our item gets its own `border-right` via `#mainsail-variables-nav-item.v-list-item--active`.
- On reconnect (element re-injection), the script re-checks the current pathname and only resets Variables if the browser is no longer on `/variables`.

**Why outside the v-list**: Mainsail's nav items are rendered via Vue's `v-for` over a reactive `visibleNaviPoints` computed property. Vue 2's patch algorithm compares vnodes to DOM children and removes any "extra" DOM nodes it doesn't recognize. Placing our element as a sibling of the `.v-list` (inside the scroll container) means Vue never touches it during normal re-renders. The MutationObserver handles the case where the entire drawer component is destroyed and recreated (full reconnect).

### Filters

The variables page has checkbox filters (persisted to `localStorage`):

| Filter | Default | Shows |
|--------|---------|-------|
| Show hidden (_) | ON | Objects starting with `_` |
| Show gcode_macro | ON | All `gcode_macro *` entries |
| Show LED effects | ON | `led_effect`, `_led_effect`, `neopixel` |
| Show MMU internals | ON | `_MMU_*`, `MMU__*`, `mmu_encoder`, `mmu_servo`, etc. |
| Show temperature sensors | ON | `temperature_sensor *`, `temperature_host *` |
| Show bed_mesh profiles | ON | `bed_mesh.profiles.*` |
| Show configfile | ON | `configfile.*` |
| Editable only | ON | Shows only editable values |

Filters are "enable" toggles — checked means shown, unchecked means hidden. A "Reset" button restores all filters to defaults and clears the search box.

### UI Features

- **Sticky header** — Search bar and filters stay visible while scrolling
- **Inline editing** — Click an editable value to edit in-place (Save/Cancel/Escape)
- **Expand modal** — Values >100 chars get an "expand" button opening a full textarea modal
- **Reset to default** — "↺ Reset" button in actions column for values differing from config default, with confirmation dialog
- **Toast notifications** — Success/error feedback for save/reset operations

## Style Conventions

- Dark theme matching Mainsail (`#1e1e1e` background, `#e0e0e0` text)
- Primary action color: Material blue `#2196F3`
- Monospace font for paths/values: Fira Code / Cascadia Code
- Section titles: white `#ffffff`

## Dependencies

- nginx with `sub_filter` module (standard in most nginx builds)
- Mainsail static files at `~/mainsail/`
- Moonraker running and proxied at `/printer/`, `/api/`, etc. (standard mainsail nginx config)
- Klipper running (required for API to return data)

## Common Issues

- **"Unexpected token '<'" JSON error** — Usually means the nginx proxy isn't routing `/printer/` paths to moonraker. Check the nginx location block for `~ ^/(printer|api|access|machine|server)/`.
- **Sidebar item always highlighted** — The injection script copies classes from existing nav items. If it picks an active item as template, strip `v-list-item--active` from the class list.
- **Reset button showing when values match** — The `normalizeForComparison` function may need updating for new edge cases in how Klipper's configfile stores values vs how they appear at runtime.
- **sub_filter not working** — nginx's `sub_filter` doesn't work if the response is gzipped. The mainsail nginx config has gzip enabled, but `sub_filter` applies before compression so it should work. If issues arise, check that `sub_filter_types` includes `text/html`.
