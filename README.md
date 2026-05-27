# Mainsail Variables Extension

A extension for [Mainsail](https://github.com/mainsail-crew/mainsail) that adds a "Variables" page to the sidebar, allowing you to view and edit all Klipper printer object variables in real time.

![Dark themed table UI with search, filters, and inline editing](screenshot.png)

## Warnings

🔴 ** Important Information:  Please Read ** 🔴

1.  This thing was 100% vibe coded.  It could cause your machine to crash or the heaters to run away.  USE IT AT YOUR OWN RISK.  Even better, don't use it at all :)
2.  Mainsail doesn't really have an extension API, so this kind of does some injection and funny business with nginx.  Again, see point 1.
3.  This project is a means to an end for the author:  To tweak some settings live without having to restart Klipper.  Once I'm done, I probably won't revisit it much, so please don't consider this under active support.

## Disclaimer

In addition to the disclaimers provided by the GPL-3.0 license, THE AUTHOR MAKES NO WARRANTIES, EXPRESS OR IMPLIED, IN FACT OR IN LAW, INCLUDING, BUT NOT LIMITED TO, ANY IMPLIED WARRANTIES OF MERCHANTABILITY OR FITNESS FOR A PARTICULAR PURPOSE.

THE AUTHOR makes no warranty that the Software Product will meet your requirements or operate under your specific conditions of use. THE AUTHOR makes no warranty that operation of the Software Product will be secure, error-free, or free from interruption. YOU MUST DETERMINE WHETHER THE SOFTWARE PRODUCT SUFFICIENTLY MEETS YOUR REQUIREMENTS FOR SAFETY, SECURITY, AND UNINTERRUPTABILITY. YOU BEAR SOLE RESPONSIBILITY AND ALL LIABILITY FOR ANY LOSS OR INJURY INCURRED DUE TO FAILURE OF THE SOFTWARE PRODUCT TO MEET YOUR REQUIREMENTS. THE AUTHOR WILL NOT, UNDER ANY CIRCUMSTANCES, BE RESPONSIBLE OR LIABLE FOR THE LOSS OF DATA ON ANY COMPUTER, MOBILE DEVICE, OR INFORMATION STORAGE DEVICE. THE AUTHOR WILL NOT, UNDER ANY CIRCUMSTANCES, BE RESPONSIBLE OR LIABLE FOR PERSONAL INJURY OR PROPERTY DAMAGE INCURRED DURING THE USE OF THIS SOFTWARE PRODUCT.

UNDER NO CIRCUMSTANCES SHALL THE AUTHOR OR THE AUTHOR'S ASSOCIATES BE LIABLE TO YOU OR ANY OTHER PARTY FOR INDIRECT, CONSEQUENTIAL, SPECIAL, INCIDENTAL, PUNITIVE, OR EXEMPLARY DAMAGES OF ANY KIND (INCLUDING LOST REVENUES OR PROFITS OR LOSS OF BUSINESS) RESULTING FROM THE FURNISHING, PERFORMANCE, INSTALLATION, OR USE OF THE SOFTWARE PRODUCT, WHETHER DUE TO A BREACH OF CONTRACT, BREACH OF WARRANTY, OR THE NEGLIGENCE OF THE AUTHOR OR ANY OTHER PARTY, EVEN IF THE AUTHOR IS ADVISED BEFOREHAND OF THE POSSIBILITY OF SUCH DAMAGES. TO THE EXTENT THAT THE APPLICABLE JURISDICTION LIMITS THE AUTHOR'S ABILITY TO DISCLAIM ANY IMPLIED WARRANTIES, THIS DISCLAIMER SHALL BE EFFECTIVE TO THE MAXIMUM EXTENT PERMITTED.

## Features

- **View all printer variables** — Every Klipper printer object and its attributes displayed in a searchable, filterable table
- **Inline editing** — Click any editable value (`gcode_macro` variables and `save_variables`) to modify it directly
- **Reset to default** — One-click reset for gcode_macro variables that have drifted from their config defaults
- **Smart filters** — Hide internal objects, LED effects, MMU internals, temperature sensors, and more
- **Expand long values** — Modal viewer/editor for large JSON objects or long strings
- **Persistent preferences** — Filter state saved to localStorage across sessions
- **Seamless integration** — Appears as a native sidebar item; mainsail's topbar and navigation remain fully functional
- **Clean URL** — Selecting Variables updates the browser URL to `/variables`, and opening `/variables` directly restores the Variables view

## Requirements

- Mainsail (static install at `~/mainsail/`)
- Moonraker (running and proxied via nginx)
- Klipper (running)
- nginx with `sub_filter` module (included in standard nginx packages)

## Installation

```bash
cd ~/mainsail-variables-extension
./install.sh
```

## Uninstallation

```bash
cd ~/mainsail-variables-extension
./install.sh --uninstall
```

## What the installer does

**Install:**

1. Creates a symlink `~/mainsail/variables.html` → `<project_dir>/variables.html`
2. Creates a symlink `~/mainsail/mainsail-variables-extension.js` → `<project_dir>/mainsail-variables-extension.js`
3. Adds one `include` line to `/etc/nginx/sites-enabled/mainsail` that references the `mainsail-variables-extension.conf` snippet
4. Reloads nginx

**Uninstall:**

1. Removes the two symlinks from `~/mainsail/`
2. Removes the `include` line from the nginx config
3. Reloads nginx

No files in `~/mainsail/`, `~/klipper/`, or `~/moonraker/` are modified. The only edit to the system is the single `include` line added to the nginx site config, which is cleanly removed on uninstall.

The installer is idempotent — running it multiple times is safe. It verifies symlink targets and skips steps that are already complete.

Before installing, the script runs preflight checks to verify:
- nginx is installed and running
- Mainsail is installed at `~/mainsail/` with an `index.html`
- The nginx site config exists at `/etc/nginx/sites-enabled/mainsail`
- The nginx config serves mainsail and proxies moonraker API endpoints
- All required project files are present

If any check fails, the script reports all errors and exits without making changes.

## How it works

Mainsail is a pre-built Vue SPA with no plugin system. This extension uses nginx's `sub_filter` directive to inject a small script (`mainsail-variables.js`) into Mainsail's `index.html` at serve time. That script:

1. Waits for Mainsail's Vuetify sidebar to render (via MutationObserver)
2. Injects a "Variables" navigation item matching the existing sidebar style
3. When clicked, updates the URL to `/variables`, hides Mainsail's main content area, and displays the variables page in an iframe
4. Opening `/variables` directly loads the normal Mainsail shell and auto-selects Variables
5. Clicking any other sidebar item restores the original content

The variables page (`variables.html`) queries Moonraker's API to fetch all printer objects and displays them in a flat table with columns for path, type, and value.

## Editing values

Two types of variables can be edited:

| Type | Detection | Command sent |
|------|-----------|-------------|
| gcode_macro variables | Path matches `gcode_macro <NAME>.<var>` | `SET_GCODE_VARIABLE MACRO=<NAME> VARIABLE=<var> VALUE=<value>` |
| save_variables | Path matches `save_variables.variables.<key>` | `SAVE_VARIABLE VARIABLE=<key> VALUE=<value>` |

Klipper's `save_variables` object returns all saved variables as a single dict. The extension expands this into individual rows (e.g., `save_variables.variables.my_var`) so each can be edited independently. Note that `SAVE_VARIABLE` requires variable names to be lowercase.

## Filters

| Filter | Default | Description |
|--------|---------|-------------|
| Show hidden (_) | ON | Objects with names starting with `_` |
| Show gcode_macro | ON | All `gcode_macro` entries |
| Show LED effects | ON | `led_effect`, `_led_effect`, `neopixel` entries |
| Show MMU internals | ON | MMU-related internal macros and objects |
| Show temperature sensors | ON | `temperature_sensor` and `temperature_host` entries |
| Show bed_mesh profiles | ON | `bed_mesh.profiles` data |
| Show configfile | ON | `configfile.config` and `configfile.settings` |
| Editable only | ON | Show only values that can be edited |

A "Reset" button clears the search box and restores all filters to defaults.

## Troubleshooting

**Page shows "Failed to fetch printer objects"**
- Ensure Klipper is running
- Check that Moonraker is accessible at `/printer/objects/list` through nginx

**Sidebar item doesn't appear**
- Hard-refresh the browser (Ctrl+Shift+R) to bypass cached `index.html`
- Verify the script is being injected: view page source and look for `mainsail-variables-extension.js` in the `<head>`

**sub_filter not working**
- Run `nginx -t` to check config syntax
- Ensure the `include` line is inside the `server { }` block in `/etc/nginx/sites-enabled/mainsail`

## License

GPL-3.0
