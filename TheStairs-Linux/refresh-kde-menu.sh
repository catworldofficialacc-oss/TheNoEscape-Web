#!/bin/sh
# Refresh KDE's application menu cache (Arch/KDE).
# Set NOESCAPE_QUIET=1 to suppress GUI install prompts.

APPS="$HOME/.local/share/applications"

can_popup() {
  [ "$NOESCAPE_QUIET" = "1" ] && return 1
  command -v zenity >/dev/null 2>&1 && { [ -n "$DISPLAY" ] || [ -n "$WAYLAND_DISPLAY" ]; }
}

popup_error() {
  if can_popup; then
    zenity --error --title="The No Escape — error" --text="$1" 2>/dev/null
  else
    printf '%b\n' "$1" >&2
  fi
}

ask_install_pkg() {
  pkg="$1"
  cmd="$2"
  MSG="Missing: $pkg\n\nInstall command: $cmd\n\nInstall $pkg now?"

  if can_popup; then
    zenity --question --title="The No Escape — error" --text="$MSG" \
      --ok-label="Install $pkg" --cancel-label="Cancel" 2>/dev/null || return 1

    if command -v pkexec >/dev/null 2>&1 && command -v pacman >/dev/null 2>&1; then
      pkexec pacman -S "$pkg" --needed --noconfirm || popup_error "Could not install $pkg. Run:\n\n$cmd"
    else
      popup_error "Please run this in a terminal:\n\n$cmd"
      return 1
    fi
  else
    popup_error "$MSG"
    return 1
  fi
}

if ! command -v update-desktop-database >/dev/null 2>&1; then
  ask_install_pkg "desktop-file-utils" "sudo pacman -S desktop-file-utils" || true
fi

if command -v update-desktop-database >/dev/null 2>&1; then
  update-desktop-database "$APPS"
fi

if command -v kbuildsycoca6 >/dev/null 2>&1; then
  kbuildsycoca6 --noincremental
elif command -v kbuildsycoca5 >/dev/null 2>&1; then
  kbuildsycoca5 --noincremental
else
  popup_error "KDE menu cache tool not found.\n\nLog out and back in once, or install your KDE frameworks package."
fi

touch "$HOME/.config/menus/applications-kmenuedit.menu" 2>/dev/null || true
echo "KDE menu refresh attempted."
