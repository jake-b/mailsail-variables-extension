#!/bin/bash
# Mainsail Variables Extension - Install/Uninstall Script
# Creates symlinks to integrate the variables page into mainsail
# and adds an nginx include for script injection.

set -e

PROJECT_DIR="$(cd "$(dirname "$0")" && pwd)"
MAINSAIL_DIR="$HOME/mainsail"
NGINX_SITE="/etc/nginx/sites-enabled/mainsail"
INCLUDE_LINE="    include ${PROJECT_DIR}/mainsail-variables-extension.conf;"

# Symlinks to create: source -> target
declare -A SYMLINKS=(
    ["${PROJECT_DIR}/variables.html"]="${MAINSAIL_DIR}/variables.html"
    ["${PROJECT_DIR}/mainsail-variables-extension.js"]="${MAINSAIL_DIR}/mainsail-variables-extension.js"
)

usage() {
    echo "Usage: $0 [--uninstall]"
    echo ""
    echo "  (no args)    Install mainsail-variables-extension"
    echo "  --uninstall  Remove mainsail-variables-extension"
    exit 1
}

preflight_checks() {
    local errors=0

    # Check nginx is installed
    if ! command -v nginx &>/dev/null; then
        echo "ERROR: nginx is not installed."
        errors=1
    fi

    # Check nginx is running
    if ! systemctl is-active --quiet nginx 2>/dev/null; then
        echo "ERROR: nginx is not running."
        errors=1
    fi

    # Check mainsail directory exists and has index.html
    if [ ! -d "$MAINSAIL_DIR" ]; then
        echo "ERROR: Mainsail directory not found at $MAINSAIL_DIR"
        errors=1
    elif [ ! -f "$MAINSAIL_DIR/index.html" ]; then
        echo "ERROR: $MAINSAIL_DIR/index.html not found. Is mainsail properly installed?"
        errors=1
    fi

    # Check nginx site config exists
    if [ ! -f "$NGINX_SITE" ]; then
        echo "ERROR: Nginx site config not found at $NGINX_SITE"
        errors=1
    else
        # Verify it's serving mainsail (check for root directive pointing to mainsail)
        if ! grep -q "root.*mainsail" "$NGINX_SITE" 2>/dev/null; then
            echo "ERROR: $NGINX_SITE does not appear to serve mainsail (no 'root' directive pointing to mainsail)."
            errors=1
        fi

        # Verify moonraker proxy is configured
        if ! grep -qE "location.*(printer|api)" "$NGINX_SITE" 2>/dev/null; then
            echo "ERROR: $NGINX_SITE does not appear to proxy moonraker API endpoints."
            errors=1
        fi
    fi

    # Check project files exist
    for file in variables.html mainsail-variables-extension.js mainsail-variables-extension.conf; do
        if [ ! -f "$PROJECT_DIR/$file" ]; then
            echo "ERROR: Required file missing: $PROJECT_DIR/$file"
            errors=1
        fi
    done

    if [ "$errors" -ne 0 ]; then
        echo ""
        echo "Preflight checks failed. Please resolve the above errors and try again."
        exit 1
    fi
}

install() {
    echo "Running preflight checks..."
    preflight_checks
    echo "  All checks passed."
    echo ""
    echo "Installing mainsail-variables-extension..."

    local changes_made=0

    # Create symlinks
    for src in "${!SYMLINKS[@]}"; do
        target="${SYMLINKS[$src]}"
        if [ -L "$target" ]; then
            # Verify the symlink points to the correct source
            local current_target
            current_target="$(readlink "$target")"
            if [ "$current_target" = "$src" ]; then
                echo "  OK: $target -> $src"
            else
                echo "  Fixing symlink: $target (was -> $current_target)"
                rm "$target"
                ln -s "$src" "$target"
                changes_made=1
            fi
        elif [ -e "$target" ]; then
            echo "  ERROR: $target already exists and is not a symlink. Aborting."
            exit 1
        else
            ln -s "$src" "$target"
            echo "  Created symlink: $target -> $src"
            changes_made=1
        fi
    done

    # Add include line to nginx config
    if grep -qF "mainsail-variables-extension.conf" "$NGINX_SITE" 2>/dev/null; then
        echo "  OK: Nginx include already present."
    else
        sudo sed -i "/^server {/a\\${INCLUDE_LINE}" "$NGINX_SITE"
        echo "  Added include to $NGINX_SITE"
        changes_made=1
    fi

    # Only reload nginx if changes were made
    if [ "$changes_made" -eq 1 ]; then
        sudo nginx -t && sudo systemctl reload nginx
        echo ""
        echo "Installation complete! Navigate to your mainsail instance to see the Variables item in the sidebar."
    else
        echo ""
        echo "Already installed. No changes needed."
    fi
}

uninstall() {
    echo "Uninstalling mainsail-variables-extension..."

    # Remove symlinks
    for src in "${!SYMLINKS[@]}"; do
        target="${SYMLINKS[$src]}"
        if [ -L "$target" ]; then
            rm "$target"
            echo "  Removed symlink: $target"
        else
            echo "  Symlink not found (skipping): $target"
        fi
    done

    # Remove include line from nginx config
    if grep -qF "mainsail-variables-extension.conf" "$NGINX_SITE" 2>/dev/null; then
        sudo sed -i "\|mainsail-variables-extension.conf|d" "$NGINX_SITE"
        echo "  Removed include from $NGINX_SITE"
    else
        echo "  Nginx include not found (skipping)."
    fi

    # Reload nginx
    sudo nginx -t && sudo systemctl reload nginx
    echo ""
    echo "Uninstall complete."
}

case "${1:-}" in
    --uninstall)
        uninstall
        ;;
    "")
        install
        ;;
    *)
        usage
        ;;
esac
